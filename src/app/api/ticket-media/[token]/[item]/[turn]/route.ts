// GET /api/ticket-media/<job token>/<item id>/<turn index>
//
// Streams a picture or voice note that came with one message of a ticket, to a rater who holds the job link.
// The messaging provider's credential (TURN_API_TOKEN) is read here, on the server, and goes nowhere else:
// not into a response, not into an error, not into the page. See src/lib/ticketMedia.ts for the rules on ids and types.
import {
  ALLOWED_MEDIA_TYPES,
  ITEM_ID,
  JOB_TOKEN,
  MAX_MEDIA_BYTES,
  TURN_INDEX,
  allowedMediaType,
  mediaOfTurn,
  turnMediaUrl,
} from "@/lib/ticketMedia";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ token: string; item: string; turn: string }> };

const FAIL_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

/** A refusal. The body is the same short fixed text for every cause, so nothing upstream or secret can leak through it. */
function refuse(status: 400 | 404 | 413 | 429 | 502 | 503, extra?: HeadersInit) {
  const text: Record<number, string> = {
    400: "Bad request",
    404: "Not found",
    413: "Too large",
    429: "Too many requests",
    502: "Unavailable",
    503: "Unavailable",
  };
  return new Response(text[status], {
    status,
    headers: { ...FAIL_HEADERS, "Content-Type": "text/plain; charset=utf-8", ...extra },
  });
}

// ---- Per-link rate limit (best effort: each server instance keeps its own count) ----
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 120;
const hits = new Map<string, { start: number; n: number }>();
function limited(token: string, now = Date.now()): boolean {
  const h = hits.get(token);
  if (!h || now - h.start >= WINDOW_MS) {
    if (hits.size > 5000) hits.clear();
    hits.set(token, { start: now, n: 1 });
    return false;
  }
  h.n += 1;
  return h.n > MAX_PER_WINDOW;
}

// ---- A job's items, kept for a minute so a page of pictures asks the backend once ----
type Job = { items?: { uuid?: unknown; payload?: unknown }[] };
const JOB_TTL_MS = 60_000;
const jobs = new Map<string, { at: number; job: Job }>();
async function loadJob(token: string): Promise<Job | null> {
  const now = Date.now();
  const hit = jobs.get(token);
  if (hit && now - hit.at < JOB_TTL_MS) return hit.job;
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL;
  if (!backend) return null;
  try {
    const res = await fetch(
      `${backend.replace(/\/+$/, "")}/public/annotation-jobs/${encodeURIComponent(token)}`,
      { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(15_000) },
    );
    if (!res.ok) return null;
    const job = (await res.json()) as Job;
    if (jobs.size > 200) jobs.clear();
    jobs.set(token, { at: now, job });
    return job;
  } catch {
    return null;
  }
}

/** Counts bytes and stops the stream if a file turns out larger than the cap, whatever it claimed. */
function capped(body: ReadableStream<Uint8Array>, limit: number) {
  let seen = 0;
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        seen += chunk.byteLength;
        if (seen > limit) controller.error(new Error("too large"));
        else controller.enqueue(chunk);
      },
    }),
  );
}

export async function GET(req: Request, ctx: Ctx) {
  const { token, item, turn } = await ctx.params;
  if (!JOB_TOKEN.test(token) || !ITEM_ID.test(item) || !TURN_INDEX.test(turn)) return refuse(400);
  if (limited(token)) return refuse(429, { "Retry-After": "60" });

  // 1. The link must be a real job, the item must be in it, and the turn must carry a file of an allowed type.
  const job = await loadJob(token);
  if (!job) return refuse(404);
  const found = (job.items ?? []).find(
    (i) => typeof i.uuid === "string" && i.uuid.toLowerCase() === item.toLowerCase(),
  );
  const media = found ? mediaOfTurn(found.payload, Number(turn)) : null;
  if (!media) return refuse(404);

  // 2. The credential lives only in this server's environment. Without it the page falls back to its placeholder.
  const secret = process.env.TURN_API_TOKEN;
  if (!secret) return refuse(503);

  // 3. A fixed host, a validated id, the credential in a header, no redirects followed.
  const headers: Record<string, string> = { Authorization: `Bearer ${secret}`, Accept: media.mime };
  const range = req.headers.get("range");
  if (range && /^bytes=\d*-\d*$/.test(range)) headers.Range = range;
  let up: Response;
  try {
    up = await fetch(turnMediaUrl(media.id), {
      headers,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return refuse(502);
  }
  if ((up.status !== 200 && up.status !== 206) || !up.body) {
    up.body?.cancel().catch(() => {});
    return refuse(up.status === 404 ? 404 : 502);
  }

  // 4. Only an allowed type, and only up to the size cap.
  const type = allowedMediaType(up.headers.get("content-type"));
  const length = Number(up.headers.get("content-length") ?? "");
  if (!type || !(ALLOWED_MEDIA_TYPES as readonly string[]).includes(type)) {
    up.body.cancel().catch(() => {});
    return refuse(502);
  }
  if (Number.isFinite(length) && length > MAX_MEDIA_BYTES) {
    up.body.cancel().catch(() => {});
    return refuse(413);
  }

  // 5. Send the bytes on with headers we choose, never the provider's.
  const out: Record<string, string> = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Referrer-Policy": "no-referrer",
  };
  if (Number.isFinite(length) && length >= 0) out["Content-Length"] = String(length);
  const cr = up.headers.get("content-range");
  if (up.status === 206 && cr && /^bytes \d+-\d+\/(\d+|\*)$/.test(cr)) out["Content-Range"] = cr;
  return new Response(capped(up.body, MAX_MEDIA_BYTES), { status: up.status, headers: out });
}
