import React from "react";
import { render, screen, fireEvent } from "@/test-utils";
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
});
