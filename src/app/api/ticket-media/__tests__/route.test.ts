/** @jest-environment node */
// The media route, with the backend and the messaging provider both mocked. Every id, token and file here is synthetic.
import { GET } from "../[token]/[item]/[turn]/route";

const SECRET = "SECRET_SENTINEL_VALUE_12345";
const TOKEN = "tok_synthetic_0123456789abcdef";
const ITEM = "11111111-2222-4333-8444-555555555555";
const OTHER_ITEM = "99999999-2222-4333-8444-555555555555";
const IMG_ID = "1234567890123456.jpg";
const AUDIO_ID = "6543210987654321.ogg";
const BACKEND = "https://backend.example.test";

const job = {
  items: [
    {
      uuid: ITEM,
      payload: {
        name: "synthetic",
        transcript: [
          { kind: "message", content: "[image message]", media: { type: "image", mime: "image/jpeg", id: IMG_ID } }, // 0
          { kind: "message", content: "[audio message]", media: { type: "audio", mime: "audio/ogg", id: AUDIO_ID } }, // 1
          { kind: "message", content: "no media" }, // 2
          { kind: "message", content: "[image message]", media: { type: "image", mime: "image/jpeg", id: "../../etc/passwd" } }, // 3
          { kind: "message", content: "[video message]", media: { type: "video", mime: "video/mp4", id: IMG_ID } }, // 4
          { kind: "note", label: "Response 1", content: "x", media: { type: "image", mime: "image/jpeg", id: IMG_ID } }, // 5
          { kind: "message", content: "[image message]", media: { type: "image", mime: "image/jpeg" } }, // 6 no id
        ],
      },
    },
  ],
};

type Call = { url: string; init?: RequestInit };
let calls: Call[];
let turnReply: () => Response;
let jobReply: () => Response;

function install() {
  calls = [];
  jobReply = () => Response.json(job);
  turnReply = () =>
    new Response(new Uint8Array([1, 2, 3, 4]), {
      status: 200,
      headers: { "content-type": "image/jpeg", "content-length": "4", "set-cookie": "x=y", server: "upstream-secret-name" },
    });
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.startsWith(BACKEND)) return jobReply();
    if (url.startsWith("https://whatsapp.turn.io/")) return turnReply();
    throw new Error("unexpected fetch " + url);
  }) as unknown as typeof fetch;
}

let n = 0;
/** Each test uses its own token so the per-link limiter and job cache never leak between tests. */
function call(turn: string | number, opts: { token?: string; item?: string; headers?: Record<string, string> } = {}) {
  const token = opts.token ?? `${TOKEN}_${n++}`;
  return GET(new Request("http://localhost/x", { headers: opts.headers }), {
    params: Promise.resolve({ token, item: opts.item ?? ITEM, turn: String(turn) }),
  });
}
const everything = async (r: Response) => JSON.stringify([...r.headers.entries()]) + (await r.clone().text().catch(() => ""));

beforeEach(() => {
  process.env.NEXT_PUBLIC_BACKEND_URL = BACKEND;
  process.env.TURN_API_TOKEN = SECRET;
  install();
});
afterEach(() => {
  delete process.env.TURN_API_TOKEN;
});

describe("GET /api/ticket-media", () => {
  it("streams an image with the headers we choose and never the provider's", async () => {
    const r = await call(0);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/jpeg");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("cache-control")).toMatch(/^private/);
    expect(r.headers.get("accept-ranges")).toBe("bytes");
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(r.headers.get("server")).toBeNull();
    expect([...new Uint8Array(await r.arrayBuffer())]).toEqual([1, 2, 3, 4]);
  });

  it("sends the credential only to the fixed host, with the exact id, and follows no redirect", async () => {
    await call(0);
    const turn = calls.find((c) => c.url.includes("whatsapp.turn.io"))!;
    expect(turn.url).toBe(`https://whatsapp.turn.io/v1/media/${IMG_ID}`);
    expect((turn.init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${SECRET}`);
    expect(turn.init?.redirect).toBe("error");
    // the backend lookup never carries it
    const backend = calls.find((c) => c.url.startsWith(BACKEND))!;
    expect(JSON.stringify(backend.init)).not.toContain(SECRET);
    expect(backend.url).toBe(`${BACKEND}/public/annotation-jobs/${calls[0].url.split("/").pop()}`);
  });

  it("never puts the credential in a response, success or failure", async () => {
    const replies = [
      await call(0),
      await call(2), // no media
      await call(99), // no such turn
    ];
    turnReply = () => new Response(`upstream says ${SECRET}`, { status: 500, headers: { "x-secret": SECRET } });
    replies.push(await call(1));
    delete process.env.TURN_API_TOKEN;
    replies.push(await call(0));
    for (const r of replies) expect(await everything(r)).not.toContain(SECRET);
  });

  it("passes a valid Range on for audio and returns the partial answer", async () => {
    turnReply = () =>
      new Response(new Uint8Array([9, 9]), {
        status: 206,
        headers: { "content-type": "audio/ogg; codecs=opus", "content-length": "2", "content-range": "bytes 0-1/100" },
      });
    const r = await call(1, { headers: { range: "bytes=0-1" } });
    const turn = calls.find((c) => c.url.includes("whatsapp.turn.io"))!;
    expect((turn.init?.headers as Record<string, string>).Range).toBe("bytes=0-1");
    expect(r.status).toBe(206);
    expect(r.headers.get("content-type")).toBe("audio/ogg");
    expect(r.headers.get("content-range")).toBe("bytes 0-1/100");
  });

  it("ignores a malformed Range", async () => {
    await call(0, { headers: { range: "bytes=0-1,5-9; evil" } });
    const turn = calls.find((c) => c.url.includes("whatsapp.turn.io"))!;
    expect((turn.init?.headers as Record<string, string>).Range).toBeUndefined();
  });

  it.each([
    ["a token that is too short", { token: "short" }, 0],
    ["a token with a slash-like character", { token: "tok/../../0123456789abcdef" }, 0],
    ["an item that is not a uuid", { item: "not-a-uuid" }, 0],
    ["a turn that is not a number", {}, "abc"],
  ] as const)("refuses %s with 400 and calls nothing", async (_n, opts, turn) => {
    const r = await call(turn, opts);
    expect(r.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("answers 404 for a job that does not exist", async () => {
    jobReply = () => new Response("nope", { status: 404 });
    expect((await call(0)).status).toBe(404);
    expect(calls.some((c) => c.url.includes("whatsapp.turn.io"))).toBe(false);
  });

  it("answers 404 for an item that is not in the job", async () => {
    expect((await call(0, { item: OTHER_ITEM })).status).toBe(404);
    expect(calls.some((c) => c.url.includes("whatsapp.turn.io"))).toBe(false);
  });

  it.each([
    ["a turn that does not exist", 99],
    ["a turn with no media", 2],
    ["a media id with the wrong shape", 3],
    ["a type that is not allowed (video)", 4],
    ["a note, not a message", 5],
    ["a media block with no id", 6],
  ])("answers 404 for %s and never calls the provider", async (_n, turn) => {
    expect((await call(turn)).status).toBe(404);
    expect(calls.some((c) => c.url.includes("whatsapp.turn.io"))).toBe(false);
  });

  it("answers 503 with no detail when the credential is not set, and does not call the provider", async () => {
    delete process.env.TURN_API_TOKEN;
    const r = await call(0);
    expect(r.status).toBe(503);
    expect(await r.text()).toBe("Unavailable");
    expect(calls.some((c) => c.url.includes("whatsapp.turn.io"))).toBe(false);
  });

  it("hides the provider's errors behind a plain 502, and passes a 404 as 404", async () => {
    turnReply = () => new Response("secret upstream detail", { status: 500 });
    const a = await call(0);
    expect(a.status).toBe(502);
    expect(await a.text()).toBe("Unavailable");
    turnReply = () => new Response("gone", { status: 404 });
    expect((await call(0)).status).toBe(404);
  });

  it("refuses a type that is not on the list, even when the provider says it is fine", async () => {
    turnReply = () => new Response("<script>1</script>", { status: 200, headers: { "content-type": "text/html" } });
    const r = await call(0);
    expect(r.status).toBe(502);
    expect(r.headers.get("content-type")).toMatch(/^text\/plain/);
  });

  it("refuses a file that says it is larger than the cap", async () => {
    turnReply = () => new Response(new Uint8Array([1]), { status: 200, headers: { "content-type": "image/jpeg", "content-length": String(17 * 1024 * 1024) } });
    expect((await call(0)).status).toBe(413);
  });

  it("stops a stream that grows past the cap even when it claimed to be small", async () => {
    const big = new Uint8Array(1024 * 1024);
    turnReply = () =>
      new Response(
        new ReadableStream({
          pull(c) {
            c.enqueue(big);
          },
        }),
        { status: 200, headers: { "content-type": "image/jpeg" } },
      );
    const r = await call(0);
    await expect(r.arrayBuffer()).rejects.toBeDefined();
  });

  it("turns a network failure into a plain 502", async () => {
    turnReply = () => {
      throw new Error(`connect failed with ${SECRET}`);
    };
    const r = await call(0);
    expect(r.status).toBe(502);
    expect(await everything(r)).not.toContain(SECRET);
  });

  it("limits each link, not all links together", async () => {
    const token = `${TOKEN}_limit`;
    let last = 200;
    for (let i = 0; i < 125; i++) last = (await call(2, { token })).status; // cheap 404s still count
    expect(last).toBe(429);
    const limited = await call(2, { token });
    expect(limited.headers.get("retry-after")).toBe("60");
    expect((await call(0, { token: `${TOKEN}_other` })).status).toBe(200);
  });

  it("asks the backend once for a page of pictures", async () => {
    const token = `${TOKEN}_cache`;
    await call(0, { token });
    await call(1, { token });
    await call(0, { token });
    expect(calls.filter((c) => c.url.startsWith(BACKEND))).toHaveLength(1);
  });
});
