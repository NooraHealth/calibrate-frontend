/**
 * Showing a picture, video or voice note that is kept inside the item itself (media.data, plain base64).
 *
 * Only a few safe types are drawn, never SVG (which can carry script). The data: address is built here from the
 * allowed type and the message's kind, never taken from the item. A file whose text is not plain base64, or is
 * larger than the cap, is not drawn and the old "cannot be played here" line stays.
 */

/** The most base64 text one inline file may carry (about 6 MB of file). A larger one is not drawn. */
export const MAX_INLINE_BASE64_CHARS = 8 * 1024 * 1024;

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** The types that are drawn, and the kind of message each belongs to. */
const ALLOWED = {
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
  "audio/ogg": "audio",
  "audio/mpeg": "audio",
  "video/mp4": "video",
  "video/webm": "video",
} as const;

type AllowedType = keyof typeof ALLOWED;

/** "audio/ogg; codecs=opus" becomes "audio/ogg", when that is one of the types drawn. */
function allowedType(mime: unknown): AllowedType | null {
  if (typeof mime !== "string") return null;
  const bare = mime.split(";")[0].trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(ALLOWED, bare)
    ? (bare as AllowedType)
    : null;
}

/**
 * A data: address the browser can show, or null when the file cannot be drawn: a type that is not allowed, a type
 * that does not match the message's kind, no data, data that is not plain base64, or data over the cap.
 */
export function inlineMediaSrc(
  kind: string,
  mime: unknown,
  data: unknown,
): string | null {
  const type = allowedType(mime);
  if (!type || ALLOWED[type] !== kind || typeof data !== "string") return null;
  if (
    data.length === 0 ||
    data.length > MAX_INLINE_BASE64_CHARS ||
    data.length % 4 !== 0
  ) {
    return null;
  }
  return BASE64.test(data) ? `data:${type};base64,${data}` : null;
}
