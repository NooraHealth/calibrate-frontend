import React from "react";
import { render, screen, within } from "@/test-utils";
import { istToMs } from "@/lib/ticketView";
import { TicketItemPane } from "../TicketItemPane";

const at = (s: string) => ({ at_ist: s, ts: istToMs(s) });
const meta = [{ key: "Opened", value: "2026-11-01 09:00:00" }];
const msg = (role: "user" | "assistant", label: string, content: string, time: string, extra: object = {}) => ({
  role,
  label,
  kind: "message",
  content,
  tags: [],
  emergency_tag: false,
  ...at(time),
  ...extra,
});
const note = (label: string, content: string, time: string) => ({ role: "note", label, kind: "note", content, ...at(time) });

const messages = [
  msg("user", "User", "USER words", "2026-11-01 10:00:00"),
  msg("assistant", "Automated", "AUTOMATED words", "2026-11-01 10:01:00"),
  msg("assistant", "MSE", "NURSE words", "2026-11-01 10:02:00"),
];
const rubric = {
  name: "synthetic",
  transcript: [
    ...messages,
    note("Summarized query (English)", "SUMMARY words", "2026-11-01 10:03:00"),
    note("Response 1", "FIRST response", "2026-11-01 10:03:00"),
    note("Response 2", "SECOND response", "2026-11-01 10:03:00"),
  ],
};
const plain = { name: "synthetic", transcript: messages };
const wrapperOf = (text: string) => screen.getByText(text).closest('[data-testid="ticket-message"]') as HTMLElement;
const bubbleOf = (text: string) => screen.getByText(text).closest("div.rounded-xl") as HTMLElement;

describe("a rubric ticket is drawn as a chat", () => {
  beforeEach(() => {
    render(<TicketItemPane payload={rubric} metadata={meta} />);
  });

  it("puts the Noora side (automated and nurse) on the right and the user on the left", () => {
    expect(wrapperOf("AUTOMATED words")).toHaveAttribute("data-side", "right");
    expect(wrapperOf("NURSE words")).toHaveAttribute("data-side", "right");
    expect(wrapperOf("USER words")).toHaveAttribute("data-side", "left");
    for (const t of ["AUTOMATED words", "NURSE words"]) expect(wrapperOf(t).className).toMatch(/(^|\s)ml-auto(\s|$)/);
    expect(wrapperOf("USER words").className).toMatch(/(^|\s)mr-auto(\s|$)/);
  });

  it("keeps each bubble to about 80% (a little more on a phone) and only as wide as its words", () => {
    for (const t of ["USER words", "AUTOMATED words", "NURSE words"]) {
      const c = wrapperOf(t).className;
      expect(c).toContain("w-fit");
      expect(c).toContain("md:max-w-[80%]");
      expect(c).toContain("max-w-[92%]");
    }
  });

  it("tints the Noora side with brand blue at low opacity and a matching border, and leaves the user's bubble neutral", () => {
    for (const t of ["AUTOMATED words", "NURSE words"]) {
      const c = bubbleOf(t).className;
      expect(c).toContain("bg-[#00B9EA]/20");
      expect(c).toContain("border-[#00B9EA]/60");
      expect(c).not.toContain("noora:border-outline-variant");
    }
    const user = bubbleOf("USER words").className;
    expect(user).toContain("bg-background");
    expect(user).not.toContain("00B9EA");
  });

  it("keeps the label and the time on every bubble", () => {
    for (const [text, label, hm] of [["USER words", "User", "10:00"], ["AUTOMATED words", "Automated", "10:01"], ["NURSE words", "MSE", "10:02"]]) {
      const head = bubbleOf(text).querySelector("p")!;
      expect(head.textContent).toContain(label);
      expect(head.textContent).toMatch(new RegExp(hm.replace(":", ":")));
    }
  });

  it("leaves the Response 1 and Response 2 bubbles as they were, and different from the new style", () => {
    const responses = screen.getAllByTestId("ticket-response");
    expect(responses).toHaveLength(2);
    for (const r of responses) {
      const bubble = within(r).getByText(/response (1|2)/i).closest("div.rounded-xl") as HTMLElement;
      expect(bubble.className).toContain("noora:bg-secondary-container");
      expect(bubble.className).toContain("noora:border-outline-variant");
      expect(bubble.className).not.toContain("00B9EA");
      expect(r.className).toBe("max-w-full md:max-w-[75%] md:ml-auto");
      expect(r).not.toHaveAttribute("data-side");
    }
    expect(bubbleOf("AUTOMATED words").className).not.toContain("noora:bg-secondary-container");
  });

  it("says nothing about which side is an AI", () => {
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/\bAI\b|co-?pilot|artificial|chatbot|\bbot\b|assistant|generated/i);
  });
});

describe("a ticket without candidate responses keeps its old layout", () => {
  it("does not tint or move its messages", () => {
    render(<TicketItemPane payload={plain} metadata={meta} />);
    for (const t of ["AUTOMATED words", "NURSE words", "USER words"]) {
      expect(wrapperOf(t)).toHaveAttribute("data-side", "left");
      expect(wrapperOf(t).className).toContain("md:max-w-[88%]");
      expect(wrapperOf(t).className).not.toContain("w-fit");
      expect(bubbleOf(t).className).not.toContain("00B9EA");
    }
    expect(wrapperOf("NURSE words").className).toContain("md:ml-auto");
  });
});
