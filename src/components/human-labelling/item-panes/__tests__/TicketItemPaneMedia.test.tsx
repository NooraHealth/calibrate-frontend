import React from "react";
import { render, screen, fireEvent, setupUser, within } from "@/test-utils";
import { istToMs } from "@/lib/ticketView";
import { TicketItemPane } from "../TicketItemPane";
import { ItemPane } from "../../AnnotationJobView";
import type { Item } from "../../AnnotationJobView";

const at = (s: string) => ({ at_ist: s, ts: istToMs(s) });
const meta = [{ key: "Opened", value: "2026-11-01 09:00:00" }];

const payload = {
  name: "synthetic",
  transcript: [
    { role: "user", label: "User", kind: "message", content: "[image message]", placeholder: true, message_type: "image", tags: [], emergency_tag: false, media: { type: "image", mime: "image/jpeg", id: "1234567890123456.jpg" }, ...at("2026-11-01 10:00:00") },
    { role: "user", label: "User", kind: "message", content: "[audio message]", placeholder: true, message_type: "audio", tags: [], emergency_tag: false, media: { type: "audio", mime: "audio/ogg", id: "6543210987654321.ogg" }, ...at("2026-11-01 10:01:00") },
    { role: "assistant", label: "Automated", kind: "message", content: "[audio message]", placeholder: true, message_type: "audio", tags: [], emergency_tag: false, media: { type: "audio", mime: "" }, ...at("2026-11-01 10:02:00") },
    { role: "user", label: "User", kind: "message", content: "[video message]", placeholder: true, message_type: "video", tags: [], emergency_tag: false, media: { type: "video", mime: "video/mp4", id: "1234567890123456.mp4" }, ...at("2026-11-01 10:03:00") },
  ],
};

describe("pictures and voice notes in a ticket", () => {
  it("draws an image and an audio player that point at the media route, by job link, item and turn number", () => {
    render(<TicketItemPane payload={payload} metadata={meta} mediaBase={{ token: "tok_synthetic_0123456789abcdef", itemId: "11111111-2222-4333-8444-555555555555" }} />);
    expect(screen.getByTestId("ticket-media-image")).toHaveAttribute("src", "/api/ticket-media/tok_synthetic_0123456789abcdef/11111111-2222-4333-8444-555555555555/0");
    const audio = screen.getByTestId("ticket-media-audio");
    expect(audio).toHaveAttribute("src", "/api/ticket-media/tok_synthetic_0123456789abcdef/11111111-2222-4333-8444-555555555555/1");
    expect(audio).toHaveAttribute("controls");
    expect(audio).toHaveAttribute("preload", "none");
  });

  it("keeps today's note for a file with no id, and for a type that cannot be shown", () => {
    render(<TicketItemPane payload={payload} metadata={meta} mediaBase={{ token: "tok_synthetic_0123456789abcdef", itemId: "11111111-2222-4333-8444-555555555555" }} />);
    const notes = screen.getAllByTestId("ticket-media").map((n) => n.textContent);
    expect(notes).toEqual(["Audio message · cannot be played here", "Video · cannot be played here"]);
  });

  it("falls back to the note when the file fails to load", () => {
    render(<TicketItemPane payload={payload} metadata={meta} mediaBase={{ token: "tok_synthetic_0123456789abcdef", itemId: "11111111-2222-4333-8444-555555555555" }} />);
    fireEvent.error(screen.getByTestId("ticket-media-image"));
    expect(screen.queryByTestId("ticket-media-image")).toBeNull();
    expect(screen.getAllByTestId("ticket-media").map((n) => n.textContent)).toContain("Image · cannot be played here");
  });

  it("draws only notes when there is no job link (admin and read-only views)", () => {
    render(<TicketItemPane payload={payload} metadata={meta} />);
    expect(screen.queryByTestId("ticket-media-image")).toBeNull();
    expect(screen.queryByTestId("ticket-media-audio")).toBeNull();
    expect(screen.getAllByTestId("ticket-media")).toHaveLength(4);
  });

  it("ItemPane passes the job link only when it is given one", () => {
    const item = { uuid: "11111111-2222-4333-8444-555555555555", payload, metadata: meta } as unknown as Item;
    const { unmount } = render(<ItemPane item={item} taskType="conversation" mediaToken="tok_synthetic_0123456789abcdef" />);
    expect(screen.getByTestId("ticket-media-image").getAttribute("src")).toContain("/11111111-2222-4333-8444-555555555555/0");
    unmount();
    render(<ItemPane item={item} taskType="conversation" />);
    expect(screen.queryByTestId("ticket-media-image")).toBeNull();
  });

  describe("a file kept inside the item (media.data)", () => {
    const PNG = "iVBORw0KGgo="; // synthetic bytes
    const OGG = "T2dnUwACAAAAAAAA";
    const turn = (media: object, label = "User") => ({ role: "user", label, kind: "message", content: "[image message]", placeholder: true, message_type: "image", tags: [], emergency_tag: false, media, ...at("2026-11-01 10:00:00") });
    const base = { token: "tok_synthetic_0123456789abcdef", itemId: "11111111-2222-4333-8444-555555555555" };
    const inline = {
      name: "synthetic",
      transcript: [
        turn({ type: "image", mime: "image/png", data: PNG }),
        { ...turn({ type: "audio", mime: "audio/ogg", data: OGG }), ...at("2026-11-01 10:01:00") },
        { ...turn({ type: "image", mime: "image/svg+xml", data: PNG }), ...at("2026-11-01 10:02:00") },
        { ...turn({ type: "image", mime: "image/jpeg", data: "not base64!!" }), ...at("2026-11-01 10:03:00") },
        { ...turn({ type: "video", mime: "video/mp4", data: PNG }), ...at("2026-11-01 10:04:00") },
      ],
    };

    it("shows an image and an audio player from a data address, with no request to the media route", () => {
      render(<TicketItemPane payload={inline} metadata={meta} mediaBase={base} />);
      expect(screen.getByTestId("ticket-media-image")).toHaveAttribute("src", `data:image/png;base64,${PNG}`);
      const audio = screen.getByTestId("ticket-media-audio");
      expect(audio).toHaveAttribute("src", `data:audio/ogg;base64,${OGG}`);
      expect(audio).toHaveAttribute("controls");
      expect(document.body.innerHTML).not.toContain("/api/ticket-media/");
    });

    it("keeps the placeholder for SVG, bad base64 and a video", () => {
      render(<TicketItemPane payload={inline} metadata={meta} mediaBase={base} />);
      expect(screen.getAllByTestId("ticket-media-image")).toHaveLength(1);
      expect(screen.getAllByTestId("ticket-media").map((n) => n.textContent)).toEqual(["Image · cannot be played here", "Image · cannot be played here", "Video · cannot be played here"]);
    });

    it("shows nothing inline on a link that is not an annotator's (no base)", () => {
      render(<TicketItemPane payload={inline} metadata={meta} />);
      expect(screen.queryByTestId("ticket-media-image")).toBeNull();
      expect(screen.queryByTestId("ticket-media-audio")).toBeNull();
      expect(document.body.innerHTML).not.toContain("data:image");
      expect(screen.getAllByTestId("ticket-media")).toHaveLength(5);
    });

    it("falls back to the note if the data fails to decode", () => {
      render(<TicketItemPane payload={inline} metadata={meta} mediaBase={base} />);
      fireEvent.error(screen.getByTestId("ticket-media-image"));
      expect(screen.queryByTestId("ticket-media-image")).toBeNull();
    });

    it("prefers the inline file over the route when an item has both", () => {
      const both = { name: "s", transcript: [turn({ type: "image", mime: "image/png", data: PNG, id: "1234567890123456.jpg" })] };
      render(<TicketItemPane payload={both} metadata={meta} mediaBase={base} />);
      expect(screen.getByTestId("ticket-media-image").getAttribute("src")).toMatch(/^data:image\/png;base64,/);
    });
  });

  describe("the automatic transcript under a file", () => {
    const PNG = "iVBORw0KGgo="; // synthetic bytes
    const base = { token: "tok_synthetic_0123456789abcdef", itemId: "11111111-2222-4333-8444-555555555555" };
    const turn = (media: object) => ({ role: "user", label: "User", kind: "message", content: "[image message]", placeholder: true, message_type: "image", tags: [], emergency_tag: false, media, ...at("2026-11-01 10:00:00") });
    const withBoth = { name: "s", transcript: [turn({ type: "image", mime: "image/png", data: PNG, transcript: "ORIGINAL words here", transcript_english: "ENGLISH words here" })] };

    it("shows the English first with the original below it, under a caption that says it is automatic", () => {
      render(<TicketItemPane payload={withBoth} metadata={meta} mediaBase={base} />);
      const box = screen.getByTestId("ticket-media-transcript");
      expect(within(box).getByText("Transcript (automatic)")).toBeInTheDocument();
      const text = box.textContent ?? "";
      expect(text.indexOf("ENGLISH words here")).toBeGreaterThan(-1);
      expect(text.indexOf("ORIGINAL words here")).toBeGreaterThan(text.indexOf("ENGLISH words here"));
      // the box sits after the file in the document
      const img = screen.getByTestId("ticket-media-image");
      expect(img.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("follows the English switch: off shows only the original", async () => {
      const user = setupUser();
      render(<TicketItemPane payload={withBoth} metadata={meta} mediaBase={base} />);
      await user.click(screen.getByRole("switch"));
      const box = screen.getByTestId("ticket-media-transcript");
      expect(box.textContent).toContain("ORIGINAL words here");
      expect(box.textContent).not.toContain("ENGLISH words here");
    });

    it("shows a transcript that has no translation once, and nothing when there is no transcript", () => {
      const only = { name: "s", transcript: [turn({ type: "image", mime: "image/png", data: PNG, transcript: "ONLY words", transcript_english: "ONLY words" })] };
      const { unmount } = render(<TicketItemPane payload={only} metadata={meta} mediaBase={base} />);
      expect(screen.getByTestId("ticket-media-transcript").textContent?.match(/ONLY words/g)).toHaveLength(1);
      unmount();
      const none = { name: "s", transcript: [turn({ type: "image", mime: "image/png", data: PNG })] };
      render(<TicketItemPane payload={none} metadata={meta} mediaBase={base} />);
      expect(screen.queryByTestId("ticket-media-transcript")).toBeNull();
      expect(screen.queryByText("Transcript (automatic)")).toBeNull();
    });

    it("still shows the transcript when the file itself cannot be shown (no job link, or a failed load)", () => {
      render(<TicketItemPane payload={withBoth} metadata={meta} />);
      expect(screen.getByTestId("ticket-media")).toBeInTheDocument();
      expect(screen.getByTestId("ticket-media-transcript")).toBeInTheDocument();
    });

    it("ignores an empty or non-text transcript", () => {
      const bad = { name: "s", transcript: [turn({ type: "image", mime: "image/png", data: PNG, transcript: "   ", transcript_english: 5 })] };
      render(<TicketItemPane payload={bad} metadata={meta} mediaBase={base} />);
      expect(screen.queryByTestId("ticket-media-transcript")).toBeNull();
    });
  });
});
