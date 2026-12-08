import { MAX_INLINE_BASE64_CHARS, inlineMediaSrc } from "../ticketMedia";

const PNG = "iVBORw0KGgo=";

describe("inlineMediaSrc", () => {
  it("builds the data address from the allowed type, ignoring a codec suffix and letter case", () => {
    expect(inlineMediaSrc("image", "image/png", PNG)).toBe(`data:image/png;base64,${PNG}`);
    expect(inlineMediaSrc("audio", "Audio/OGG; codecs=opus", PNG)).toBe(`data:audio/ogg;base64,${PNG}`);
    expect(inlineMediaSrc("video", "video/webm", PNG)).toBe(`data:video/webm;base64,${PNG}`);
  });

  it("refuses SVG, unknown types, a type that does not match the kind, and a type that is not text", () => {
    expect(inlineMediaSrc("image", "image/svg+xml", PNG)).toBeNull();
    expect(inlineMediaSrc("document", "application/pdf", PNG)).toBeNull();
    expect(inlineMediaSrc("image", "audio/ogg", PNG)).toBeNull();
    expect(inlineMediaSrc("image", "toString", PNG)).toBeNull();
    expect(inlineMediaSrc("image", 5, PNG)).toBeNull();
  });

  it("refuses data that is missing, not text, not plain base64, or the wrong length", () => {
    expect(inlineMediaSrc("image", "image/png", undefined)).toBeNull();
    expect(inlineMediaSrc("image", "image/png", 12)).toBeNull();
    expect(inlineMediaSrc("image", "image/png", "")).toBeNull();
    expect(inlineMediaSrc("image", "image/png", "not base64!!")).toBeNull();
    expect(inlineMediaSrc("image", "image/png", "abc")).toBeNull();
  });

  it("refuses a file over the cap", () => {
    expect(inlineMediaSrc("image", "image/png", "A".repeat(MAX_INLINE_BASE64_CHARS + 4))).toBeNull();
  });
});
