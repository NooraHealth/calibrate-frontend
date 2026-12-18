import React from "react";
import { act } from "@testing-library/react";
import { render, screen, setupUser, within } from "@/test-utils";
import { istToMs } from "@/lib/ticketView";
import type { StageFocus } from "@/components/human-labelling/questionStagesTypes";
import {
  RESPONSES_TITLE_SAME,
  RESPONSES_TITLE_SIMILAR,
  RESPONSES_TITLE_TWO,
  SIMILAR_SEE_DIFF,
  SIMILAR_SHOWING,
  TicketItemPane,
} from "../TicketItemPane";

const LAYOUT_KEY = "calibrate:ticket-responses-layout";
const QUERY = "2026-11-16 19:01:00";
const turn = (
  role: string,
  label: string,
  kind: "message" | "note",
  content: string,
  when = QUERY,
  offset = 0,
) => ({ role, label, kind, content, at_ist: when, ts: istToMs(when) + offset });

const meta = [
  { key: "Opened", value: "2026-11-16 19:00:00" },
  { key: "Closed", value: "2026-11-16 20:00:00" },
  { key: "Country", value: "India" },
  { key: "Language", value: "Hindi" },
];
const FAR_1 = "Drink water";
const FAR_2 = "Please go to the clinic tomorrow morning for a check";
const CLOSE_1 = "Give the baby only breast milk and keep the baby warm";
const CLOSE_2 = "Give the baby only breast milk and keep the baby very warm today";

/** A rubric ticket: one message from before it opened, the user's question, then the two candidates. */
const ticketOf = (name: string, one = FAR_1, two = FAR_2) => ({
  name,
  transcript: [
    turn("assistant", "Automated", "message", `Welcome to ${name}`, "2026-11-15 10:00:00"),
    turn("user", "User", "message", `Is my baby feeding enough, asks ${name}`),
    turn("note", "Response 1", "note", one, QUERY, 1),
    turn("note", "Response 2", "note", two, QUERY, 2),
  ],
});

type PaneProps = Partial<React.ComponentProps<typeof TicketItemPane>> & {
  name?: string;
  one?: string;
  two?: string;
  focus?: StageFocus;
  /** False draws the pane as it is outside the review page. */
  inReview?: boolean;
};
function pane({ name = "t1", one, two, focus = null, inReview = true, ...rest }: PaneProps = {}) {
  return (
    <TicketItemPane
      payload={ticketOf(name, one, two)}
      metadata={meta}
      itemKey={name}
      review={inReview ? { focus } : undefined}
      {...rest}
    />
  );
}

const tags = () => screen.queryAllByTestId("reviewing-now");
const marked = () => Array.from(document.querySelectorAll<HTMLElement>('[data-reviewing="true"]'));
const cards = () => screen.getAllByTestId("ticket-response");
const box = () => screen.getByTestId("ticket-responses");

let scrolled: { el: Element; arg: ScrollIntoViewOptions }[] = [];
const hadScroll = Object.prototype.hasOwnProperty.call(Element.prototype, "scrollIntoView");

beforeEach(() => {
  window.localStorage.clear();
  scrolled = [];
  Element.prototype.scrollIntoView = function (this: Element, arg?: boolean | ScrollIntoViewOptions) {
    scrolled.push({ el: this, arg: arg as ScrollIntoViewOptions });
  };
});
afterEach(() => {
  jest.restoreAllMocks();
  if (!hadScroll) delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});

describe("TicketItemPane on the review page: the head", () => {
  it("draws the calm head in place of the Overview line, with no ticket switcher", () => {
    render(
      pane({
        name: "77286594-f7cd-4880-4d30-40705fd6c6e8",
        nav: {
          position: 2, total: 9, hasPrev: true, hasNext: true, onPrev: jest.fn(), onNext: jest.fn(),
          ticketId: "77286594-f7cd-4880-4d30-40705fd6c6e8",
        },
      }),
    );
    expect(screen.getByTestId("ticket-id-chip")).toHaveTextContent("Ticket 77286594");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Is my baby feeding enough");
    expect(screen.getByTestId("meta-country")).toHaveTextContent("India");
    expect(screen.getByTestId("meta-language")).toHaveTextContent("Hindi");
    expect(screen.queryByRole("region", { name: "Overview" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Switch ticket" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Ticket timeline" })).not.toBeInTheDocument();
    // Find is still the pane's own.
    expect(screen.getByRole("button", { name: "Find in chat" })).toBeInTheDocument();
  });

  it("keeps the band as it was when the page is not the review page", () => {
    render(pane({ inReview: false }));
    expect(screen.getByRole("region", { name: "Overview" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Ticket timeline" })).toBeInTheDocument();
    expect(screen.queryByTestId("case-details-toggle")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ticket-conversation-label")).not.toBeInTheDocument();
    expect(tags()).toHaveLength(0);
    expect(marked()).toHaveLength(0);
    // The responses keep their dotted rule and are not cards.
    expect(cards()[1].className).toContain("border-dotted");
    expect(cards()[0].className).not.toContain("bg-white");
    expect(box().className).not.toContain("scroll-mt");
  });

  it("closes Case details again on the next ticket", async () => {
    const user = setupUser();
    const { rerender } = render(pane({ name: "a" }));
    await user.click(screen.getByTestId("case-details-toggle"));
    expect(screen.getByTestId("case-details")).toBeInTheDocument();
    rerender(pane({ name: "a", focus: "summary" }));
    expect(screen.getByTestId("case-details")).toBeInTheDocument();
    rerender(pane({ name: "b", focus: "summary" }));
    expect(screen.queryByTestId("case-details")).not.toBeInTheDocument();
  });

  it("keeps the room left under the band in step with it when Case details opens", async () => {
    const user = setupUser();
    const observers: { cb: () => void }[] = [];
    (global as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
      constructor(cb: () => void) { observers.push({ cb }); }
      observe() {}
      disconnect() {}
    };
    let height = 130;
    jest.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => height);
    try {
      render(pane());
      const root = screen.getByTestId("ticket-pane");
      expect(root.style.getPropertyValue("--band-h")).toBe("130px");
      const band = screen.getByTestId("ticket-band");
      await user.click(screen.getByTestId("case-details-toggle"));
      // The same band grew, which is what the watcher is told about.
      expect(screen.getByTestId("ticket-band")).toBe(band);
      height = 290;
      act(() => observers.forEach((o) => o.cb()));
      expect(root.style.getPropertyValue("--band-h")).toBe("290px");
    } finally {
      delete (global as unknown as { ResizeObserver?: unknown }).ResizeObserver;
    }
  });

  it("keeps the two lines at the very bottom", () => {
    render(pane());
    expect(screen.getByTestId("ticket-keys")).toHaveTextContent("j and k move between messages");
    expect(screen.getByTestId("ticket-version")).toHaveTextContent("Ticket view");
  });
});

describe("TicketItemPane on the review page: one review for both", () => {
  it("leaves the switch to the questions panel, and still shows the two as they are when it is off", () => {
    render(pane({ similar: { on: false, onChange: jest.fn() } }));
    expect(screen.queryByTestId("ticket-similar-switch")).not.toBeInTheDocument();
    expect(screen.queryByText("Use one review for both")).not.toBeInTheDocument();
    expect(screen.getByTestId("ticket-responses-title")).toHaveTextContent(RESPONSES_TITLE_TWO);
    expect(cards()).toHaveLength(2);
    expect(screen.getByRole("group", { name: "Layout of the responses" })).toBeInTheDocument();
  });

  it("still merges two close responses into the longer one when it is on, with the link to what differs", async () => {
    const user = setupUser();
    render(pane({ one: CLOSE_1, two: CLOSE_2, similar: { on: true, onChange: jest.fn() } }));
    expect(screen.queryByTestId("ticket-similar-switch")).not.toBeInTheDocument();
    expect(screen.getByTestId("ticket-responses-title")).toHaveTextContent(RESPONSES_TITLE_SIMILAR);
    expect(cards()).toHaveLength(1);
    // One card stands for both, so it is named for neither.
    expect(within(cards()[0]).getByText("Response")).toBeInTheDocument();
    expect(within(cards()[0]).queryByText(/Response [12]/)).not.toBeInTheDocument();
    expect(within(cards()[0]).getByText(SIMILAR_SHOWING)).toBeInTheDocument();
    const link = screen.getByTestId("ticket-similar-diff-toggle");
    expect(link).toHaveTextContent(SIMILAR_SEE_DIFF);
    await user.click(link);
    expect(screen.getAllByTestId("ticket-similar-diff-response")).toHaveLength(2);
    expect(box().querySelectorAll("u").length).toBeGreaterThan(0);
  });

  it("names two identical responses for both, merged or not", () => {
    render(pane({ one: CLOSE_1, two: CLOSE_1, similar: { on: true, onChange: jest.fn() } }));
    expect(cards()).toHaveLength(1);
    expect(within(cards()[0]).getByText("Response 1 and Response 2")).toBeInTheDocument();
  });

  it("reads the messages on the page itself, where the pane outside the review page keeps its grey ground", () => {
    const { unmount } = render(pane());
    expect(screen.getByTestId("ticket-messages").className).not.toMatch(/bg-\[#EFEDE9\]/);
    unmount();
    render(pane({ inReview: false }));
    expect(screen.getByTestId("ticket-messages")).toHaveClass("bg-[#EFEDE9]/60", "noora:bg-[#EFEDE9]");
  });

  it("still shows two far-apart responses by their differences when it is on", () => {
    render(pane({ similar: { on: true, onChange: jest.fn() } }));
    expect(screen.queryByTestId("ticket-similar-switch")).not.toBeInTheDocument();
    expect(screen.getAllByTestId("ticket-similar-diff-response")).toHaveLength(2);
    expect(screen.queryByTestId("ticket-response")).not.toBeInTheDocument();
    expect(box().querySelectorAll("u").length).toBeGreaterThan(0);
  });

  it("puts the differences away when the reader stops using one review for both", async () => {
    const user = setupUser();
    const { rerender } = render(
      pane({ one: CLOSE_1, two: CLOSE_2, similar: { on: true, onChange: jest.fn() } }),
    );
    await user.click(screen.getByTestId("ticket-similar-diff-toggle"));
    expect(screen.getByTestId("ticket-similar-diff")).toBeInTheDocument();
    rerender(pane({ one: CLOSE_1, two: CLOSE_2, similar: { on: false, onChange: jest.fn() } }));
    expect(screen.queryByTestId("ticket-similar-diff")).not.toBeInTheDocument();
    expect(cards()).toHaveLength(2);
    // Turning it on again starts from the merged card, not from the differences.
    rerender(pane({ one: CLOSE_1, two: CLOSE_2, similar: { on: true, onChange: jest.fn() } }));
    expect(screen.queryByTestId("ticket-similar-diff")).not.toBeInTheDocument();
    expect(cards()).toHaveLength(1);
  });

  it("keeps the switch where it was outside the review page", () => {
    render(pane({ inReview: false, similar: { on: false, onChange: jest.fn() } }));
    expect(screen.getByTestId("ticket-similar-switch")).toBeInTheDocument();
  });
});

describe("TicketItemPane on the review page: what is being reviewed", () => {
  it("heads the ticket's own messages with a Conversation label, directly on top of the Ticket opened mark", () => {
    render(pane());
    const label = screen.getByTestId("ticket-conversation-label");
    expect(within(label).getByRole("heading", { level: 3, name: "Conversation" })).toBeInTheDocument();
    expect(label.nextElementSibling).toBe(screen.getByTestId("ticket-opened"));
    expect(screen.getByTestId("ticket-messages")).toContainElement(label);
  });

  it("marks nothing when the stage is about no part of the ticket", () => {
    render(pane({ focus: null }));
    expect(tags()).toHaveLength(0);
    expect(marked()).toHaveLength(0);
    // In review every response is a card of its own.
    for (const card of cards()) expect(card).toHaveClass("border", "bg-white", "border-[#E0D9D1]");
  });

  it("tags the conversation for the user's message, with no ring", () => {
    render(pane({ focus: "message" }));
    expect(tags()).toHaveLength(1);
    expect(tags()[0]).toHaveTextContent("Reviewing now");
    expect(screen.getByTestId("ticket-conversation-label")).toContainElement(tags()[0]);
    expect(marked()).toHaveLength(0);
  });

  it("keeps the label but tags nothing for the summary", () => {
    render(pane({ focus: "summary" }));
    expect(screen.getByTestId("ticket-conversation-label")).toBeInTheDocument();
    expect(tags()).toHaveLength(0);
    expect(marked()).toHaveLength(0);
  });

  it.each([
    ["response-1", 0, "Response 1"],
    ["response-2", 1, "Response 2"],
  ] as const)("tags and rings the card of %s", (focus, index, label) => {
    render(pane({ focus }));
    expect(marked()).toEqual([cards()[index]]);
    expect(cards()[index]).toHaveClass("ring-2", "ring-[#00607F]", "border-transparent");
    expect(within(cards()[index]).getByText(label)).toBeInTheDocument();
    expect(tags()).toHaveLength(1);
    expect(cards()[index]).toContainElement(tags()[0]);
    expect(cards()[1 - index]).not.toHaveClass("ring-2");
    expect(box()).not.toHaveAttribute("data-reviewing");
  });

  it.each(["response-1", "response-2"] as const)(
    "marks the one card for %s when the two responses are exactly the same",
    (focus) => {
      render(pane({ focus, one: "Same words", two: "Same words" }));
      expect(screen.getByTestId("ticket-responses-title")).toHaveTextContent(RESPONSES_TITLE_SAME);
      expect(cards()).toHaveLength(1);
      expect(marked()).toEqual([cards()[0]]);
      expect(cards()[0]).toContainElement(tags()[0]);
    },
  );

  it("marks the one card when the reader merged the two, whichever of them it shows", async () => {
    const user = setupUser();
    // The merged card shows Response 2, the longer one, and the stage is about Response 1.
    render(pane({ focus: "response-1", one: CLOSE_1, two: CLOSE_2, similar: { on: true, onChange: jest.fn() } }));
    expect(cards()).toHaveLength(1);
    expect(marked()).toEqual([cards()[0]]);
    expect(tags()).toHaveLength(1);
    // Opening the differences does not mark a second thing.
    await user.click(screen.getByTestId("ticket-similar-diff-toggle"));
    expect(marked()).toEqual([cards()[0]]);
    expect(tags()).toHaveLength(1);
  });

  it("marks the right one of the two when they are shown only by their differences", () => {
    render(pane({ focus: "response-2", similar: { on: true, onChange: jest.fn() } }));
    const shown = screen.getAllByTestId("ticket-similar-diff-response");
    expect(marked()).toEqual([shown[1]]);
    expect(shown[1]).toHaveClass("ring-2", "ring-[#00607F]");
    expect(shown[1]).toContainElement(tags()[0]);
    expect(shown[0]).toHaveClass("border-[#E0D9D1]");
    expect(shown[0]).not.toHaveClass("ring-2");
  });

  it.each(["responses", "compare"] as const)("tags the heading and rings the whole box for %s", (focus) => {
    render(pane({ focus }));
    expect(marked()).toEqual([box()]);
    expect(box()).toHaveClass("ring-2", "ring-[#00607F]");
    expect(tags()).toHaveLength(1);
    // The tag follows the title, outside it, so the title still reads as it did.
    const title = screen.getByTestId("ticket-responses-title");
    expect(title.nextElementSibling).toBe(tags()[0]);
    expect(title).toHaveTextContent(new RegExp(`^${RESPONSES_TITLE_TWO}$`));
    for (const card of cards()) expect(card).not.toHaveAttribute("data-reviewing");
  });

  it("moves the mark as the stage changes", () => {
    const { rerender } = render(pane({ focus: "message" }));
    rerender(pane({ focus: "response-1" }));
    expect(marked()).toEqual([cards()[0]]);
    rerender(pane({ focus: "compare" }));
    expect(marked()).toEqual([box()]);
    rerender(pane({ focus: null }));
    expect(marked()).toHaveLength(0);
    expect(tags()).toHaveLength(0);
  });
});

describe("TicketItemPane on the review page: comparing the two", () => {
  const pressed = (name: string) =>
    within(screen.getByRole("group", { name: "Layout of the responses" })).getByRole("button", { name });

  it("shows the two side by side while comparing, without touching the reader's own choice", () => {
    const { rerender } = render(pane({ focus: "response-2" }));
    expect(box()).toHaveAttribute("data-layout", "stacked");
    rerender(pane({ focus: "compare" }));
    expect(box()).toHaveAttribute("data-layout", "side");
    expect(pressed("Side by side")).toHaveAttribute("aria-pressed", "true");
    expect(pressed("Stacked")).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem(LAYOUT_KEY)).toBeNull();
    // Leaving the comparison goes back to what the reader had.
    rerender(pane({ focus: "response-1" }));
    expect(box()).toHaveAttribute("data-layout", "stacked");
    expect(pressed("Stacked")).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(LAYOUT_KEY)).toBeNull();
  });

  it("goes back to side by side after the comparison when that is the reader's own choice", () => {
    window.localStorage.setItem(LAYOUT_KEY, "side");
    const { rerender } = render(pane({ focus: "compare" }));
    expect(box()).toHaveAttribute("data-layout", "side");
    rerender(pane({ focus: "responses" }));
    expect(box()).toHaveAttribute("data-layout", "side");
    expect(window.localStorage.getItem(LAYOUT_KEY)).toBe("side");
  });

  it("lets a press on Stacked win while comparing, and saves it as it always did", async () => {
    const user = setupUser();
    const { rerender } = render(pane({ focus: "compare" }));
    await user.click(pressed("Stacked"));
    expect(box()).toHaveAttribute("data-layout", "stacked");
    expect(pressed("Stacked")).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(LAYOUT_KEY)).toBe("stacked");
    // The choice holds for this ticket, on coming back to the comparison too.
    rerender(pane({ focus: "response-1" }));
    rerender(pane({ focus: "compare" }));
    expect(box()).toHaveAttribute("data-layout", "stacked");
    await user.click(pressed("Side by side"));
    expect(box()).toHaveAttribute("data-layout", "side");
    expect(window.localStorage.getItem(LAYOUT_KEY)).toBe("side");
    await user.click(pressed("Stacked"));
    // The next ticket's comparison starts side by side again, and the saved choice is still the reader's.
    rerender(pane({ name: "t2", focus: "compare" }));
    expect(box()).toHaveAttribute("data-layout", "side");
    expect(window.localStorage.getItem(LAYOUT_KEY)).toBe("stacked");
  });

  it("saves a press outside the comparison as before, and still compares side by side", async () => {
    const user = setupUser();
    const { rerender } = render(pane({ focus: "response-1" }));
    await user.click(pressed("Side by side"));
    await user.click(pressed("Stacked"));
    expect(window.localStorage.getItem(LAYOUT_KEY)).toBe("stacked");
    rerender(pane({ focus: "compare" }));
    expect(box()).toHaveAttribute("data-layout", "side");
  });

  it("has nothing to put side by side when only one card is on screen", () => {
    render(pane({ focus: "compare", one: "Same words", two: "Same words" }));
    expect(cards()).toHaveLength(1);
    expect(box()).toHaveAttribute("data-layout", "stacked");
    expect(screen.queryByRole("group", { name: "Layout of the responses" })).not.toBeInTheDocument();
  });

  it("does not force anything outside the review page", () => {
    render(pane({ inReview: false }));
    expect(box()).toHaveAttribute("data-layout", "stacked");
  });
});

describe("TicketItemPane on the review page: scrolling to the stage", () => {
  const rectAt = (top: number, height = 40): DOMRect =>
    ({ top, bottom: top + height, height, left: 0, right: 300, width: 300, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
  /** Says where things are on the screen, by test id; anything not named has no size. */
  const layOut = (places: Record<string, DOMRect>) =>
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return places[this.getAttribute("data-testid") ?? ""] ?? rectAt(0, 0);
    });
  const reduceMotion = (reduce: boolean) => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({
      matches: reduce && q.includes("reduce"),
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    return () => {
      window.matchMedia = original;
    };
  };

  it("does not scroll when a ticket first opens: where it opens is the landing's", () => {
    render(pane({ focus: "response-2" }));
    expect(scrolled).toHaveLength(0);
  });

  it("scrolls the response of the new stage into view, below the band, when the stage changes", () => {
    const { rerender } = render(pane({ focus: "message" }));
    rerender(pane({ focus: "response-1" }));
    expect(scrolled).toHaveLength(1);
    expect(scrolled[0].el).toBe(cards()[0]);
    expect(scrolled[0].arg).toEqual({ block: "start", behavior: "smooth" });
    // The room under the band is the one every jump on the ticket leaves.
    expect(cards()[0].className).toContain("md:scroll-mt-[calc(var(--band-h,10rem)+0.75rem)]");
    rerender(pane({ focus: "response-2" }));
    expect(scrolled[1].el).toBe(cards()[1]);
  });

  it.each(["responses", "compare"] as const)("goes to the box of responses for %s", (focus) => {
    const { rerender } = render(pane({ focus: "message" }));
    rerender(pane({ focus }));
    expect(scrolled).toHaveLength(1);
    expect(scrolled[0].el).toBe(box());
    expect(box().className).toContain("md:scroll-mt-[calc(var(--band-h,10rem)+0.75rem)]");
  });

  it.each(["message", "summary"] as const)("goes to the top of the ticket's own messages for %s", (focus) => {
    const { rerender } = render(pane({ focus: "compare" }));
    rerender(pane({ focus }));
    expect(scrolled).toHaveLength(1);
    const label = screen.getByTestId("ticket-conversation-label");
    expect(scrolled[0].el).toBe(label);
    expect(label.nextElementSibling).toBe(screen.getByTestId("ticket-opened"));
    expect(label.className).toContain("md:scroll-mt-[calc(var(--band-h,10rem)+0.75rem)]");
  });

  it("does not scroll again while the stage stays the same, or when it is about no part of the ticket", () => {
    const { rerender } = render(pane({ focus: "message" }));
    rerender(pane({ focus: "response-1" }));
    rerender(pane({ focus: "response-1", density: "compact" }));
    expect(scrolled).toHaveLength(1);
    rerender(pane({ focus: null }));
    expect(scrolled).toHaveLength(1);
    // Coming back from the review at the end is a change again.
    rerender(pane({ focus: "response-1" }));
    expect(scrolled).toHaveLength(2);
  });

  it("does not scroll when the ticket itself changes, even with another stage open", () => {
    const { rerender } = render(pane({ name: "a", focus: "compare" }));
    rerender(pane({ name: "b", focus: "message" }));
    expect(scrolled).toHaveLength(0);
    rerender(pane({ name: "b", focus: "response-1" }));
    expect(scrolled).toHaveLength(1);
    rerender(pane({ name: "c", focus: "response-1" }));
    expect(scrolled).toHaveLength(1);
  });

  it("has nowhere to go when the part is not on the screen", () => {
    // A ticket with no candidate responses, at a stage about one.
    const bare = {
      name: "bare",
      transcript: [turn("user", "User", "message", "Only a question here")],
    };
    const { rerender } = render(
      <TicketItemPane payload={bare} metadata={meta} itemKey="bare" review={{ focus: "message" }} />,
    );
    rerender(<TicketItemPane payload={bare} metadata={meta} itemKey="bare" review={{ focus: "response-1" }} />);
    expect(scrolled).toHaveLength(0);
  });

  it("draws nothing, and does not fail, for something that is not a ticket", () => {
    const { rerender, container } = render(
      <TicketItemPane payload={null} itemKey="x" review={{ focus: "message" }} />,
    );
    rerender(<TicketItemPane payload={null} itemKey="x" review={{ focus: "response-1" }} />);
    expect(container).toBeEmptyDOMElement();
    expect(scrolled).toHaveLength(0);
  });

  it("never scrolls outside the review page", () => {
    const { rerender } = render(pane({ inReview: false }));
    rerender(pane({ inReview: false, density: "compact" }));
    expect(scrolled).toHaveLength(0);
    // Turning the review on is not a change of stage either.
    rerender(pane({ focus: "response-1" }));
    expect(scrolled).toHaveLength(0);
    rerender(pane({ focus: "response-2" }));
    expect(scrolled).toHaveLength(1);
  });

  it("jumps instead of gliding for a reader who asked for less motion", () => {
    const restore = reduceMotion(true);
    try {
      const { rerender } = render(pane({ focus: "message" }));
      rerender(pane({ focus: "compare" }));
      expect(scrolled[0].arg).toEqual({ block: "start", behavior: "auto" });
    } finally {
      restore();
    }
  });

  it("leaves the page where it is when the part is already in full view", () => {
    // Nothing around the pane scrolls, so the window is what it is seen through: 768px tall.
    layOut({ "ticket-response": rectAt(200, 300), "ticket-responses": rectAt(150, 900) });
    const { rerender } = render(pane({ focus: "message" }));
    rerender(pane({ focus: "response-1" }));
    expect(scrolled).toHaveLength(0);
    // The box runs off the bottom of the window, so it is brought up.
    rerender(pane({ focus: "responses" }));
    expect(scrolled).toHaveLength(1);
    expect(scrolled[0].el).toBe(box());
  });

  it("counts what the band covers as out of view, inside whatever scrolls the pane", () => {
    // A scroller from 100 to 700 on the screen, with a 150px band staying at its top.
    layOut({ scroller: rectAt(100, 600), "ticket-response": rectAt(200, 100), "ticket-conversation-label": rectAt(260, 28) });
    jest.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => 150);
    const inScroller = (ui: React.ReactElement) => (
      <div data-testid="scroller" style={{ overflowY: "auto" }}>
        {ui}
      </div>
    );
    const { rerender } = render(inScroller(pane({ focus: "summary" })));
    // The card starts at 200, above the band's lower edge at 250.
    screen.getByTestId("ticket-band").style.position = "sticky";
    rerender(inScroller(pane({ focus: "response-1" })));
    expect(scrolled).toHaveLength(1);
    expect(scrolled[0].el).toBe(cards()[0]);
    // The label at 260 is clear of the band and inside the scroller.
    rerender(inScroller(pane({ focus: "message" })));
    expect(scrolled).toHaveLength(1);
    // On a phone the band scrolls away with the page, so the same card is in view.
    screen.getByTestId("ticket-band").style.position = "";
    rerender(inScroller(pane({ focus: "response-2" })));
    expect(scrolled).toHaveLength(1);
  });

  it("does not fail where the browser cannot scroll an element into view", () => {
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    const { rerender } = render(pane({ focus: "message" }));
    expect(() => rerender(pane({ focus: "response-1" }))).not.toThrow();
    expect(marked()).toEqual([cards()[0]]);
  });
});

describe("TicketItemPane on the review page: where a ticket opens", () => {
  const rect = (top: number): DOMRect =>
    ({ top, bottom: top, left: 0, right: 0, width: 0, height: 0, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
  const inScroller = (ui: React.ReactElement) => (
    <div data-testid="scroller" style={{ overflowY: "auto" }}>
      {ui}
    </div>
  );

  it("opens on the Conversation label, so the mark under it and the tag on it are both in view", () => {
    // The label sits 900px down a scroller whose top edge is at 100px.
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const id = this.getAttribute("data-testid");
      if (id === "scroller") return rect(100);
      if (id === "ticket-conversation-label")
        return rect(900 - (document.querySelector('[data-testid="scroller"]') as HTMLElement).scrollTop);
      return rect(0);
    });
    const lands = 900 - 100 - 8;
    const { rerender } = render(inScroller(pane({ name: "a", focus: "message" })));
    const scroller = screen.getByTestId("scroller");
    expect(scroller.scrollTop).toBe(lands);
    expect(screen.queryByText("Welcome to a")).not.toBeInTheDocument();
    // The next ticket lands there again, and a new stage on the same ticket does not land again.
    scroller.scrollTop = 40;
    rerender(inScroller(pane({ name: "b", focus: "message" })));
    expect(scroller.scrollTop).toBe(lands);
    scroller.scrollTop = 321;
    rerender(inScroller(pane({ name: "b", focus: "summary" })));
    expect(scroller.scrollTop).toBe(321);
    // On a wide screen the head stays at the top, so the label lands below it.
    screen.getByTestId("ticket-band").style.position = "sticky";
    jest.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => 120);
    scroller.scrollTop = 0;
    rerender(inScroller(pane({ name: "c", focus: "message" })));
    expect(scroller.scrollTop).toBe(lands - 120);
  });
});
