import React from "react";
import { render, screen, setupUser, within } from "@/test-utils";
import { istToMs } from "@/lib/ticketView";
import {
  RESPONSES_TITLE_SIMILAR,
  RESPONSES_TITLE_TWO,
  SIMILAR_HIDE_DIFF,
  SIMILAR_SEE_DIFF,
  TicketItemPane,
} from "../TicketItemPane";

const QUERY = "2026-11-16 19:01:00";
const turn = (
  role: string,
  label: string,
  kind: string,
  content: string,
  offset = 0,
  versions?: Record<string, string>,
) => ({
  role,
  label,
  kind,
  content,
  ...(versions ? { versions } : {}),
  at_ist: QUERY,
  ts: istToMs(QUERY) + offset,
});
const meta = [
  { key: "Opened", value: "2026-11-16 18:00:00" },
  { key: "Closed", value: "2026-11-16 20:00:00" },
];
const payloadOf = (one: string, two: string, oneEnglish?: string) => ({
  name: "t1",
  transcript: [
    turn("user", "User", "message", "Is my baby ok"),
    turn("note", "Response 1", "note", one, 1, oneEnglish ? { "English translation": oneEnglish } : undefined),
    turn("note", "Response 2", "note", two, 2),
  ],
});
const CLOSE_1 = "Give the baby only breast milk and keep the baby warm";
const CLOSE_2 = "Give the baby only breast milk and keep the baby very warm today";
const FAR_1 = "Drink water";
const FAR_2 = "Please go to the clinic tomorrow morning for a check";

function renderPane(
  one: string,
  two: string,
  similar?: { on: boolean; onChange: (on: boolean) => void },
  oneEnglish?: string,
) {
  return render(
    <TicketItemPane payload={payloadOf(one, two, oneEnglish)} metadata={meta} similar={similar} />,
  );
}

describe("TicketItemPane similar responses", () => {
  it("shows no switch without the prop", () => {
    renderPane(CLOSE_1, CLOSE_2);
    expect(screen.queryByTestId("ticket-similar-switch")).not.toBeInTheDocument();
    expect(screen.getAllByTestId("ticket-response")).toHaveLength(2);
  });

  it("shows no switch when the two are identical", () => {
    renderPane("Same words", "Same words", { on: false, onChange: jest.fn() });
    expect(screen.queryByTestId("ticket-similar-switch")).not.toBeInTheDocument();
  });

  it("shows the switch off by default, even for very different responses, and calls onChange", async () => {
    const onChange = jest.fn();
    const user = setupUser();
    renderPane(FAR_1, FAR_2, { on: false, onChange });
    const sw = screen.getByTestId("ticket-similar-switch");
    expect(sw).toHaveAttribute("role", "switch");
    expect(sw).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("Use one review for both")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Layout of the responses" })).toBeInTheDocument();
    expect(screen.getByTestId("ticket-responses-title")).toHaveTextContent(RESPONSES_TITLE_TWO);
    expect(screen.getAllByTestId("ticket-response")).toHaveLength(2);
    await user.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("calls onChange(false) when on and clicked", async () => {
    const onChange = jest.fn();
    const user = setupUser();
    renderPane(CLOSE_1, CLOSE_2, { on: true, onChange });
    const sw = screen.getByTestId("ticket-similar-switch");
    expect(sw).toHaveAttribute("aria-checked", "true");
    await user.click(sw);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("on and close: one response, the longer one, with the note and no layout group", () => {
    renderPane(CLOSE_1, CLOSE_2, { on: true, onChange: jest.fn() });
    expect(screen.getByTestId("ticket-responses-title")).toHaveTextContent(RESPONSES_TITLE_SIMILAR);
    const shown = screen.getAllByTestId("ticket-response");
    expect(shown).toHaveLength(1);
    expect(within(shown[0]).getByText("Response")).toBeInTheDocument();
    expect(within(shown[0]).queryByText(/Response [12]/)).not.toBeInTheDocument();
    expect(within(shown[0]).getByText(CLOSE_2)).toBeInTheDocument();
    expect(
      within(shown[0]).getByText("Showing the longer of the two. You answer once for both"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Layout of the responses" })).not.toBeInTheDocument();
  });

  it("on and close with Response 1 longer or tied shows Response 1, with the original under the English", () => {
    renderPane("Pani piyen", "Drink water now", { on: true, onChange: jest.fn() }, "Drink water now please");
    // Close enough? Compare as read first: English vs Response 2.
    const shown = screen.getAllByTestId("ticket-response");
    expect(shown).toHaveLength(1);
    expect(within(shown[0]).getByText("Response")).toBeInTheDocument();
    expect(within(shown[0]).getByText("Pani piyen")).toBeInTheDocument();
  });

  it("see what differs shows both with underlined words and hides again", async () => {
    const user = setupUser();
    renderPane(CLOSE_1, CLOSE_2, { on: true, onChange: jest.fn() });
    await user.click(screen.getByTestId("ticket-similar-diff-toggle"));
    const box = screen.getByTestId("ticket-responses");
    expect(within(box).getAllByTestId("ticket-similar-diff-response")).toHaveLength(2);
    expect(box.querySelectorAll("u").length).toBeGreaterThan(0);
    expect(within(box).getByText("Words that differ are underlined. Your answers still apply to both")).toBeInTheDocument();
    expect(screen.getByTestId("ticket-similar-diff-toggle")).toHaveTextContent(SIMILAR_HIDE_DIFF);
    await user.click(screen.getByTestId("ticket-similar-diff-toggle"));
    expect(screen.queryByTestId("ticket-similar-diff")).not.toBeInTheDocument();
    expect(screen.getByTestId("ticket-similar-diff-toggle")).toHaveTextContent(SIMILAR_SEE_DIFF);
  });

  it("on and far apart: both shown with underlines, the two-response title and no hide link", () => {
    renderPane(FAR_1, FAR_2, { on: true, onChange: jest.fn() });
    const box = screen.getByTestId("ticket-responses");
    expect(screen.getByTestId("ticket-responses-title")).toHaveTextContent(RESPONSES_TITLE_TWO);
    expect(within(box).getAllByTestId("ticket-similar-diff-response")).toHaveLength(2);
    expect(box.querySelectorAll("u").length).toBeGreaterThan(0);
    expect(within(box).getByText("Words that differ are underlined. Your answers still apply to both")).toBeInTheDocument();
    expect(screen.queryByTestId("ticket-similar-diff-toggle")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ticket-response")).not.toBeInTheDocument();
  });

  it("shows the original under the first-read text in the differences view", async () => {
    const user = setupUser();
    renderPane("Pani piyen", "Drink clean water now", { on: true, onChange: jest.fn() }, "Drink clean water now");
    // Identical first-read wording but different originals: close, so open the differences.
    await user.click(screen.getByTestId("ticket-similar-diff-toggle"));
    expect(within(screen.getByTestId("ticket-similar-diff")).getByText("Pani piyen")).toBeInTheDocument();
  });
});
