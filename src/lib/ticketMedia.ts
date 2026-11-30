/**
 * Pictures and voice notes that came with a ticket's messages.
 *
 * An item keeps only the file's name at the messaging provider (`media.id`). The bytes are never stored with
 * the item. A rater's browser asks this site for them at /api/ticket-media/<job token>/<item>/<turn>, and the
 * server fetches them with a credential that never leaves the server. Everything here is pure so the route
 * and the page agree on what a valid id, address and type look like.
 */

/** The only host the server ever fetches media from. */
export const TURN_MEDIA_ORIGIN = "https://whatsapp.turn.io";
export const TURN_MEDIA_PATH = "/v1/media/";

/** A media file's name at the provider: 10 to 20 digits and an optional short extension. Nothing else is accepted. */
const MEDIA_ID = /^[0-9]{10,20}(\.[a-z0-9]{2,5})?$/;
export const isMediaId = (v: unknown): v is string =>
  typeof v === "string" && MEDIA_ID.test(v);

/** What the route will send to a browser. Anything else is refused, even if the provider says so. */
export const ALLOWED_MEDIA_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "audio/ogg",
  "audio/mpeg",
] as const;
export type AllowedMediaType = (typeof ALLOWED_MEDIA_TYPES)[number];

/** "audio/ogg; codecs=opus" -> "audio/ogg". Returns null for a type that is not allowed. */
export function allowedMediaType(raw: unknown): AllowedMediaType | null {
  if (typeof raw !== "string") return null;
  const bare = raw.split(";")[0]?.trim().toLowerCase() ?? "";
  return (ALLOWED_MEDIA_TYPES as readonly string[]).includes(bare)
    ? (bare as AllowedMediaType)
    : null;
}

/** The most base64 text one inline file may carry (about 6 MB of file). A larger one is not drawn. */
export const MAX_INLINE_BASE64_CHARS = 8 * 1024 * 1024;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * A file kept inside the item itself as base64, turned into a data: address the browser can show.
 * Only the five allowed types are drawn, never SVG (which can carry script), and only when the text is
 * plain base64 of a sensible size. The prefix is built here from the allowed type, never taken from the item.
 */
export function inlineMediaSrc(mime: unknown, data: unknown): string | null {
  const type = allowedMediaType(mime);
  if (!type || typeof data !== "string") return null;
  if (data.length === 0 || data.length > MAX_INLINE_BASE64_CHARS || data.length % 4 !== 0) return null;
  return BASE64.test(data) ? `data:${type};base64,${data}` : null;
}

/** The largest file the route passes on. */
export const MAX_MEDIA_BYTES = 16 * 1024 * 1024;

/** What a job link is made of. Checked before it is used in any address. */
export const JOB_TOKEN = /^[A-Za-z0-9_-]{16,128}$/;
export const ITEM_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TURN_INDEX = /^[0-9]{1,5}$/;

/** The address a page uses for one media turn. */
export function ticketMediaSrc(
  token: string,
  itemId: string,
  turn: number,
): string {
  return `/api/ticket-media/${encodeURIComponent(token)}/${encodeURIComponent(itemId)}/${turn}`;
}

/** The provider address for one id. Built only from a validated id and the fixed host. */
export function turnMediaUrl(id: string): string {
  return `${TURN_MEDIA_ORIGIN}${TURN_MEDIA_PATH}${id}`;
}

/**
 * The media on one turn of an item's transcript, when it can be fetched:
 * a message turn whose `media` has a valid id and an allowed type.
 */
export function mediaOfTurn(
  payload: unknown,
  turn: number,
): { id: string; mime: AllowedMediaType } | null {
  const transcript = (payload as { transcript?: unknown } | null)?.transcript;
  if (!Array.isArray(transcript)) return null;
  const t = transcript[turn] as
    | { kind?: unknown; media?: { id?: unknown; mime?: unknown } | null }
    | undefined;
  if (!t || t.kind !== "message" || !t.media) return null;
  const mime = allowedMediaType(t.media.mime);
  return isMediaId(t.media.id) && mime ? { id: t.media.id, mime } : null;
}
