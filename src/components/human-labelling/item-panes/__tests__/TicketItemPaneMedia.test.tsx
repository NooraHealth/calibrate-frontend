import React from "react";
import { render, screen, fireEvent, within } from "@/test-utils";
import { istToMs } from "@/lib/ticketView";
import { TicketItemPane } from "../TicketItemPane";

const at = (s: string) => ({ at_ist: s, ts: istToMs(s) });
const PNG = "iVBORw0KGgo="; // synthetic bytes, not a real file
const OGG = "T2dnUwACAAAAAAAA";
const MP4 = "AAAAGGZ0eXA=";

const turn = (media: object, when = "2026-11-16 19:01:00", content = "[file]", placeholder = true) => ({
  role: "user",
  label: "User",
  kind: "message",
  content,
  placeholder,
  media,
  ...at(when),
});

const show = (transcript: object[]) => render(<TicketItemPane payload={{ name: "synthetic", transcript }} metadata={[]} />);

describe("a picture, video or voice note kept inside the item (media.data)", () => {
  it("draws a picture inline with no description and no note line", () => {
    show([turn({ type: "image", mime: "image/png", data: PNG })]);
    const img = screen.getByTestId("ticket-media-image");
    expect(img).toHaveAttribute("src", `data:image/png;base64,${PNG}`);
    expect(screen.queryByTestId("ticket-media")).toBeNull();
    expect(screen.queryByTestId("ticket-media-transcript")).toBeNull();
  });

  it("draws a video with controls", () => {
    show([turn({ type: "video", mime: "video/mp4", data: MP4 })]);
    const video = screen.getByTestId("ticket-media-video");
    expect(video).toHaveAttribute("src", `data:video/mp4;base64,${MP4}`);
    expect(video).toHaveAttribute("controls");
    expect(screen.queryByTestId("ticket-media")).toBeNull();
  });

  it("draws audio with its transcript, the English first and the original under it", () => {
    show([turn({ type: "audio", mime: "audio/ogg; codecs=opus", data: OGG, transcript: "ORIGINAL words", transcript_english: "ENGLISH words" })]);
    const audio = screen.getByTestId("ticket-media-audio");
    expect(audio).toHaveAttribute("src", `data:audio/ogg;base64,${OGG}`);
    expect(audio).toHaveAttribute("controls");
    const box = screen.getByTestId("ticket-media-transcript");
    expect(within(box).getByText("Transcript (automatic)")).toBeInTheDocument();
    const text = box.textContent ?? "";
    expect(text.indexOf("ENGLISH words")).toBeGreaterThan(-1);
    expect(text.indexOf("ORIGINAL words")).toBeGreaterThan(text.indexOf("ENGLISH words"));
    expect(audio.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows a transcript with no translation once", () => {
    show([turn({ type: "audio", mime: "audio/ogg", data: OGG, transcript: "ONLY words", transcript_english: "ONLY words" })]);
    expect(screen.getByTestId("ticket-media-transcript").textContent?.match(/ONLY words/g)).toHaveLength(1);
  });

  it("shows no transcript box for audio without a transcript", () => {
    show([turn({ type: "audio", mime: "audio/ogg", data: OGG })]);
    expect(screen.getByTestId("ticket-media-audio")).toBeInTheDocument();
    expect(screen.queryByTestId("ticket-media-transcript")).toBeNull();
  });

  it("never shows a transcript for a picture or a video, even if the item carries one", () => {
    show([
      turn({ type: "image", mime: "image/png", data: PNG, transcript: "IMAGE words", transcript_english: "IMAGE english" }),
      turn({ type: "video", mime: "video/mp4", data: MP4, transcript: "VIDEO words" }, "2026-11-16 19:02:00"),
    ]);
    expect(screen.getByTestId("ticket-media-image")).toBeInTheDocument();
    expect(screen.getByTestId("ticket-media-video")).toBeInTheDocument();
    expect(screen.queryByTestId("ticket-media-transcript")).toBeNull();
    expect(document.body.textContent).not.toContain("IMAGE words");
    expect(document.body.textContent).not.toContain("VIDEO words");
  });

  it("keeps the placeholder line for a media turn with no data", () => {
    show([turn({ type: "image", mime: "image/jpeg" }), turn({ type: "audio", mime: "audio/ogg" }, "2026-11-16 19:02:00")]);
    expect(screen.getAllByTestId("ticket-media").map((n) => n.textContent)).toEqual([
      "Image · cannot be played here",
      "Audio message · cannot be played here",
    ]);
    expect(screen.queryByTestId("ticket-media-image")).toBeNull();
    expect(screen.queryByTestId("ticket-media-audio")).toBeNull();
  });

  it("keeps the placeholder line for SVG, bad base64, a type that does not match its kind, and a document", () => {
    show([
      turn({ type: "image", mime: "image/svg+xml", data: PNG }, "2026-11-16 19:01:00"),
      turn({ type: "image", mime: "image/jpeg", data: "not base64!!" }, "2026-11-16 19:02:00"),
      turn({ type: "image", mime: "audio/ogg", data: OGG }, "2026-11-16 19:03:00"),
      turn({ type: "document", mime: "application/pdf", data: PNG }, "2026-11-16 19:04:00"),
    ]);
    expect(screen.getAllByTestId("ticket-media").map((n) => n.textContent)).toEqual([
      "Image · cannot be played here",
      "Image · cannot be played here",
      "Image · cannot be played here",
      "Document · cannot be played here",
    ]);
    expect(screen.queryByTestId("ticket-media-image")).toBeNull();
  });

  it("still shows a voice note's transcript when the file itself cannot be drawn", () => {
    show([turn({ type: "audio", mime: "audio/amr", data: OGG, transcript: "ORIGINAL words" })]);
    expect(screen.getByTestId("ticket-media")).toHaveTextContent("Audio message · cannot be played here");
    expect(screen.getByTestId("ticket-media-transcript")).toHaveTextContent("ORIGINAL words");
  });

  it("falls back to the note line if the file fails to load", () => {
    show([turn({ type: "image", mime: "image/png", data: PNG })]);
    fireEvent.error(screen.getByTestId("ticket-media-image"));
    expect(screen.queryByTestId("ticket-media-image")).toBeNull();
    expect(screen.getByTestId("ticket-media")).toHaveTextContent("Image · cannot be played here");
  });

  it("keeps the words of a picture that has a caption, with the picture drawn", () => {
    show([turn({ type: "image", mime: "image/png", data: PNG }, "2026-11-16 19:01:00", "This is the powder", false)]);
    expect(screen.getByText("This is the powder")).toBeInTheDocument();
    expect(screen.getByTestId("ticket-media-image")).toBeInTheDocument();
  });

  it("changes nothing for a ticket with no media", () => {
    show([turn(undefined as unknown as object, "2026-11-16 19:01:00", "Hello there", false)]);
    expect(screen.getByText("Hello there")).toBeInTheDocument();
    expect(screen.queryByTestId("ticket-media")).toBeNull();
    expect(screen.queryByTestId("ticket-media-image")).toBeNull();
    expect(screen.queryByTestId("ticket-media-audio")).toBeNull();
    expect(screen.queryByTestId("ticket-media-video")).toBeNull();
  });
});
