import fs from "fs";
import path from "path";
import {
  MAX_INLINE_BASE64_CHARS,
  inlineMediaSrc,
  allowedMediaType,
  isMediaId,
  mediaOfTurn,
  ticketMediaSrc,
  turnMediaUrl,
} from "../ticketMedia";
import { isPublicPath } from "../routes";
import { parseTicket } from "../ticketView";

describe("ticket media rules", () => {
  it("accepts only the exact shape of a provider file name", () => {
    expect(isMediaId("1234567890123456.jpg")).toBe(true);
    expect(isMediaId("1234567890123456")).toBe(true);
    for (const bad of ["", "12345", "../1234567890123456.jpg", "1234567890123456.jpg/x", "1234567890123456.JPG", "abc1234567890123.jpg", "1234567890123456.jpeg.exe", "1234567890123456.jpg?x=1", undefined, 123, null])
      expect(isMediaId(bad)).toBe(false);
  });

  it("allows five types and strips parameters", () => {
    expect(allowedMediaType("audio/ogg; codecs=opus")).toBe("audio/ogg");
    expect(allowedMediaType("IMAGE/JPEG")).toBe("image/jpeg");
    for (const bad of ["text/html", "image/svg+xml", "video/mp4", "application/octet-stream", "", null, 5]) expect(allowedMediaType(bad)).toBeNull();
  });

  it("builds the provider address only from the fixed host and a valid id", () => {
    expect(turnMediaUrl("1234567890123456.jpg")).toBe("https://whatsapp.turn.io/v1/media/1234567890123456.jpg");
    expect(ticketMediaSrc("tok", "item-1", 7)).toBe("/api/ticket-media/tok/item-1/7");
  });

  it("finds the media of a message turn and nothing else", () => {
    const payload = { transcript: [{ kind: "message", media: { mime: "image/jpeg", id: "1234567890123456.jpg" } }, { kind: "note", media: { mime: "image/jpeg", id: "1234567890123456.jpg" } }] };
    expect(mediaOfTurn(payload, 0)).toEqual({ id: "1234567890123456.jpg", mime: "image/jpeg" });
    expect(mediaOfTurn(payload, 1)).toBeNull();
    expect(mediaOfTurn(payload, 5)).toBeNull();
    expect(mediaOfTurn(null, 0)).toBeNull();
  });

  it("reads the turn number and a valid id into the ticket, and drops a bad id", () => {
    const t = parseTicket(
      {
        name: "n",
        transcript: [
          { role: "user", label: "User", kind: "message", content: "[image message]", placeholder: true, at_ist: "2026-11-01 10:00:00", ts: 1, media: { type: "image", mime: "image/jpeg", id: "1234567890123456.jpg" } },
          { role: "user", label: "User", kind: "message", content: "[image message]", placeholder: true, at_ist: "2026-11-01 10:00:01", ts: 2, media: { type: "image", mime: "image/jpeg", id: "../x" } },
        ],
      },
      [{ key: "Opened", value: "2026-11-01 09:00:00" }],
    )!;
    const msgs = [...t.earlier, ...t.during, ...t.later].filter((e) => e.kind === "message") as { media: { id: string | null } | null; turn: number }[];
    expect(msgs.map((m) => [m.turn, m.media?.id])).toEqual([[0, "1234567890123456.jpg"], [1, null]]);
  });

  it("is a public path, so a rater who is not signed in can load it", () => {
    expect(isPublicPath("/api/ticket-media/tok/item/3")).toBe(true);
  });
});

describe("a file kept inside the item", () => {
  const PNG = "iVBORw0KGgo="; // synthetic bytes, not a real picture
  it("becomes a data address for each of the five allowed types", () => {
    expect(inlineMediaSrc("image/png", PNG)).toBe(`data:image/png;base64,${PNG}`);
    for (const m of ["image/jpeg", "image/webp", "audio/ogg", "audio/mpeg"]) expect(inlineMediaSrc(m, PNG)).toBe(`data:${m};base64,${PNG}`);
    expect(inlineMediaSrc("audio/ogg; codecs=opus", PNG)).toBe(`data:audio/ogg;base64,${PNG}`);
  });
  it("never draws SVG or any other type, and builds the prefix itself", () => {
    for (const m of ["image/svg+xml", "image/gif", "text/html", "video/mp4", "application/pdf", "", undefined, null]) expect(inlineMediaSrc(m, PNG)).toBeNull();
    expect(inlineMediaSrc("image/png;base64,AAAA", PNG)).toBe(`data:image/png;base64,${PNG}`); // a smuggled suffix is dropped, not kept
    expect(inlineMediaSrc("data:image/svg+xml", PNG)).toBeNull();
  });
  it("accepts only plain base64 of a sensible size", () => {
    for (const bad of ["", "abc", "AAAA AAAA", "AAAA\nAAAA", 'AA"AA', "<svg/>AA", "AAA=AAAA", "A".repeat(MAX_INLINE_BASE64_CHARS + 4), 5, null, undefined, {}])
      expect(inlineMediaSrc("image/png", bad)).toBeNull();
  });
});

describe("the credential stays on the server", () => {
  const root = path.resolve(__dirname, "../..");
  const files: string[] = [];
  (function walk(dir: string) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|tsx|js|jsx)$/.test(e.name) && !/\.test\./.test(e.name) && !p.includes("__tests__")) files.push(p);
    }
  })(root);

  it("is named in exactly one source file, the route", () => {
    const hits = files.filter((f) => fs.readFileSync(f, "utf8").includes("TURN_API_TOKEN"));
    expect(hits.map((f) => path.relative(root, f))).toEqual([path.join("app", "api", "ticket-media", "[token]", "[item]", "[turn]", "route.ts")]);
  });

  it("is never given a NEXT_PUBLIC_ name, and no client file reads it", () => {
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      expect(src).not.toMatch(/NEXT_PUBLIC_TURN/);
    }
    const routeFile = files.find((f) => f.endsWith("route.ts") && f.includes("ticket-media"))!;
    expect(fs.readFileSync(routeFile, "utf8")).not.toMatch(/^"use client"/m);
  });
});
