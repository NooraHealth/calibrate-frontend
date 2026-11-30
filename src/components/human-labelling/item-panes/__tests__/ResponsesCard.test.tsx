import React from "react";
import { act, render, screen, setupUser, within } from "@/test-utils";
import { ResponsesCard, RESPONSES_LAYOUT_KEY, responsesForQuestion, RESPONSE_COMPARISON_NOTE } from "../ResponsesCard";
import type { TicketNote } from "@/lib/ticketView";

const note = (label: string, text: string, english: string | null): TicketNote => ({
  kind: "note",
  ts: 1,
  atIst: "2026-11-01 10:00:00",
  label,
  text,
  english,
  variant: "response",
});
// Synthetic text only.
const BOTH = [note("Response 1", "ORIGINAL one", "ENGLISH one"), note("Response 2", "ORIGINAL two", "ENGLISH two")];
const ENGLISH_ONLY = [note("Response 1", "ENGLISH one", null), note("Response 2", "ENGLISH two", null)];
const card = (notes: TicketNote[], language = "hindi") => <ResponsesCard notes={notes} language={language} comparison bubbleClass="px-4 py-3" />;

beforeEach(() => {
  window.localStorage.clear();
});

describe("the layout", () => {
  it("is chosen by a container query on the pane, with two columns from about 720px", () => {
    render(card(BOTH));
    const root = screen.getByTestId("ticket-responses");
    expect(root.className).toContain("@container");
    const grid = within(root).getAllByTestId("ticket-response")[0].parentElement as HTMLElement;
    expect(grid.className).toContain("grid-cols-1");
    expect(grid.className).toContain("@min-[720px]:grid-cols-2");
    const [one, two] = within(root).getAllByTestId("ticket-response");
    // the dotted divider is a line above the second response when stacked and a vertical line beside it when wide
    expect(two.className).toContain("border-t");
    expect(two.className).toContain("border-dotted");
    expect(two.className).toContain("@min-[720px]:border-l");
    expect(two.className).toContain("@min-[720px]:border-t-0");
    expect(one.className).not.toContain("border-dotted");
  });

  it("lets the rater override it, with real toggle buttons, and remembers the choice", async () => {
    const user = setupUser();
    const { unmount } = render(card(BOTH));
    const group = screen.getByRole("group", { name: "Layout of the responses" });
    const side = within(group).getByRole("button", { name: "Side by side" });
    const stacked = within(group).getByRole("button", { name: "Stacked" });
    expect(stacked).toHaveAttribute("aria-pressed", "true"); // jsdom has no width, so the pane counts as narrow
    expect(side).toHaveAttribute("aria-pressed", "false");
    await user.click(side);
    expect(side).toHaveAttribute("aria-pressed", "true");
    expect(stacked).toHaveAttribute("aria-pressed", "false");
    const root = screen.getByTestId("ticket-responses");
    expect(root).toHaveAttribute("data-layout", "side");
    const [one, two] = within(root).getAllByTestId("ticket-response");
    expect((two.parentElement as HTMLElement).className).toContain("grid-cols-2");
    expect(two.className).toContain("border-l");
    expect(two.className).toContain("border-dotted");
    expect(two.className).not.toContain("border-t");
    expect(one.className).toContain("pr-3");
    expect(one.className).toContain("@min-[480px]:pr-5");
    expect(window.localStorage.getItem(RESPONSES_LAYOUT_KEY)).toBe("side");
    unmount();
    // a later visit starts the way the rater left it
    render(card(BOTH));
    expect(screen.getByTestId("ticket-responses")).toHaveAttribute("data-layout", "side");
    await user.click(screen.getByRole("button", { name: "Stacked" }));
    expect(window.localStorage.getItem(RESPONSES_LAYOUT_KEY)).toBe("stacked");
    expect((within(screen.getByTestId("ticket-responses")).getAllByTestId("ticket-response")[1].parentElement as HTMLElement).className).toContain("grid-cols-1");
  });

  it("is operable from the keyboard", async () => {
    const user = setupUser();
    render(card(BOTH));
    const side = screen.getByRole("button", { name: "Side by side" });
    side.focus();
    await user.keyboard("{Enter}");
    expect(side).toHaveAttribute("aria-pressed", "true");
    const original = screen.getByRole("button", { name: "Original (Hindi)" });
    original.focus();
    await user.keyboard(" ");
    expect(original).toHaveAttribute("aria-pressed", "true");
  });

  it("still works when storage cannot be read or written", async () => {
    const user = setupUser();
    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(card(BOTH));
    await user.click(screen.getByRole("button", { name: "Side by side" }));
    expect(screen.getByTestId("ticket-responses")).toHaveAttribute("data-layout", "side");
    expect(screen.getByRole("button", { name: "Side by side" })).toHaveAttribute("aria-pressed", "true");
    get.mockRestore();
    set.mockRestore();
  });

  it("ignores a stored value that is not a layout", () => {
    window.localStorage.setItem(RESPONSES_LAYOUT_KEY, "diagonal");
    render(card(BOTH));
    expect(screen.getByTestId("ticket-responses")).toHaveAttribute("data-layout", "stacked");
  });

  it("follows the pane width when the rater has not chosen", () => {
    let callback: ResizeObserverCallback = () => {};
    const original = global.ResizeObserver;
    global.ResizeObserver = class {
      constructor(cb: ResizeObserverCallback) {
        callback = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    render(card(BOTH));
    expect(screen.getByTestId("ticket-responses")).toHaveAttribute("data-layout", "stacked");
    act(() => callback([{ contentRect: { width: 760 } } as ResizeObserverEntry], {} as ResizeObserver));
    expect(screen.getByTestId("ticket-responses")).toHaveAttribute("data-layout", "side");
    expect(screen.getByRole("button", { name: "Side by side" })).toHaveAttribute("aria-pressed", "true");
    act(() => callback([{ contentRect: { width: 500 } } as ResizeObserverEntry], {} as ResizeObserver));
    expect(screen.getByTestId("ticket-responses")).toHaveAttribute("data-layout", "stacked");
    global.ResizeObserver = original;
  });
});

describe("the card", () => {
  it("has a title line, an accent only on the header label, and no side", () => {
    render(card(BOTH));
    const root = screen.getByTestId("ticket-responses");
    expect(screen.getByTestId("ticket-response-comparison")).toHaveTextContent(RESPONSE_COMPARISON_NOTE);
    const header = within(root).getByText("Responses to review");
    expect(header.className).toContain("border-[#ED2777]");
    expect(root.innerHTML.match(/#ED2777/g)?.length).toBe(2); // the dot and the underline, both on the header label
    expect(root.className).toContain("mr-auto");
    expect(root.className).not.toContain("ml-auto");
    const surface = root.querySelector("div.rounded-xl") as HTMLElement;
    expect(surface.className).toContain("bg-[#F8F9FA]");
    expect(surface.className).toContain("border-[#879099]");
    expect(surface.className).toContain("px-4 py-3");
  });

  it("gives both responses the same chip, sticky while a long response scrolls, on one top edge", () => {
    render(card(BOTH));
    const chips = ["Response 1", "Response 2"].map((t) => screen.getByText(t));
    expect(chips[0].className).toBe(chips[1].className);
    for (const c of chips) expect((c.parentElement as HTMLElement).className).toMatch(/sticky top-0/);
    const grid = screen.getAllByTestId("ticket-response")[0].parentElement as HTMLElement;
    expect(grid.className).toContain("items-start");
  });

  it("reads comfortably: 16px, 1.6 line height, line breaks, bullets and emoji exactly as written, the Noto Sans face", () => {
    const text = "First line\n• a bullet\n- another\n\nSecond paragraph 🙂";
    render(card([note("Response 1", text, null), note("Response 2", "other", null)], "english"));
    const p = screen.getByText((_, el) => el?.tagName === "P" && el.textContent === text);
    expect(p.className).toContain("text-base");
    expect(p.className).toContain("leading-[1.6]");
    expect(p.className).toContain("whitespace-pre-wrap");
    expect(p.className).toContain("break-words");
    expect(p.className).toContain("response-text");
    expect(p.className).toContain("max-w-[68ch]");
    expect(p.textContent).toBe(text);
  });

  it("marks the language of what it shows", async () => {
    const user = setupUser();
    render(card(BOTH, "kannada"));
    const texts = () => screen.getAllByText(/(ENGLISH|ORIGINAL) (one|two)/);
    for (const p of texts()) expect(p).toHaveAttribute("lang", "en");
    await user.click(screen.getByRole("button", { name: "Original (Kannada)" }));
    for (const p of texts()) expect(p).toHaveAttribute("lang", "kn");
  });
});

describe("the language control", () => {
  it("shows English by default, with a tiny caption under each text", async () => {
    const user = setupUser();
    render(card(BOTH));
    expect(screen.getAllByText("Translated to English (automatic)")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Original (Hindi)" }));
    expect(screen.getAllByText("Original · Hindi")).toHaveLength(2);
    expect(screen.queryByText("Translated to English (automatic)")).toBeNull();
  });

  it("has no control, and says so quietly, when the responses have no original", () => {
    render(card(ENGLISH_ONLY));
    expect(screen.queryByTestId("ticket-responses-language")).toBeNull();
    expect(screen.getByTestId("ticket-responses-english-only")).toHaveTextContent("Shown in English (automatic translation)");
    expect(screen.queryByText("Translated to English (automatic)")).toBeNull();
    expect(screen.getByText("ENGLISH one")).toBeInTheDocument();
  });

  it("has no control when only one of the two has an original, and shows the English of both", () => {
    render(card([note("Response 1", "ORIGINAL one", "ENGLISH one"), note("Response 2", "ENGLISH two", null)]));
    expect(screen.queryByTestId("ticket-responses-language")).toBeNull();
    expect(screen.getByText("ENGLISH one")).toBeInTheDocument();
    expect(screen.getByText("ENGLISH two")).toBeInTheDocument();
    expect(screen.queryByText("ORIGINAL one")).toBeNull();
  });

  it("makes no claim of a translation on a ticket that is in English", () => {
    render(card(ENGLISH_ONLY, "english"));
    expect(screen.queryByTestId("ticket-responses-english-only")).toBeNull();
  });

  it("is a real toggle group", () => {
    render(card(BOTH));
    const group = screen.getByRole("group", { name: "Language of the responses" });
    const buttons = within(group).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["English", "Original (Hindi)"]);
    for (const b of buttons) expect(b).toHaveAttribute("aria-pressed");
    expect(buttons[0].className).toContain("focus-visible:outline");
  });
});

describe("linked focus", () => {
  const Question = ({ id, name }: { id: string; name: string }) => (
    <div role="group" aria-labelledby={id}>
      <span id={id}>{name}</span>
      <button type="button">answer {name}</button>
    </div>
  );
  const outlined = () => screen.getAllByTestId("ticket-response").map((s) => s.className.includes("outline-[#00B9EA]/70"));

  it("outlines Response 1 for a Response 1 question, Response 2 for a Response 2 question, and both for a preference question", async () => {
    const user = setupUser();
    render(
      <div>
        {card(BOTH)}
        <Question id="q1" name="Response 1 – Clinical accuracy" />
        <Question id="q2" name="Response 2 – Communication quality" />
        <Question id="q3" name="Clinical preference between responses" />
        <Question id="q4" name="Urgency of the case" />
      </div>,
    );
    expect(outlined()).toEqual([false, false]);
    await user.click(screen.getByRole("button", { name: /answer Response 1/ }));
    expect(outlined()).toEqual([true, false]);
    await user.click(screen.getByRole("button", { name: /answer Response 2/ }));
    expect(outlined()).toEqual([false, true]);
    await user.click(screen.getByRole("button", { name: /answer Clinical preference/ }));
    expect(outlined()).toEqual([true, true]);
    await user.click(screen.getByRole("button", { name: /answer Urgency/ }));
    expect(outlined()).toEqual([false, false]);
    await user.click(screen.getByRole("button", { name: /answer Response 1/ }));
    expect(outlined()).toEqual([true, false]);
    await user.tab(); // out of the question group, onto the next one
    await user.click(document.body);
    expect(outlined()).toEqual([false, false]);
  });

  it("picks the responses a question is about from its name only", () => {
    expect(responsesForQuestion("Response 1 – Clinical accuracy")).toEqual([1]);
    expect(responsesForQuestion("Response 2 – Relevance and completeness")).toEqual([2]);
    expect(responsesForQuestion("Communication preference between responses")).toEqual([1, 2]);
    expect(responsesForQuestion("Summarized query: is it accurate?")).toEqual([]);
    expect(responsesForQuestion("Response 3 – x")).toEqual([]);
  });

  it("moves the outline with no animation for a rater who asks for reduced motion", () => {
    render(card(BOTH));
    for (const s of screen.getAllByTestId("ticket-response")) {
      expect(s.className).toContain("motion-safe:transition-colors");
      expect(s.className).not.toMatch(/(^|\s)transition(-colors)?(\s|$)/);
    }
  });
});

describe("what it does not tell the rater", () => {
  it("has no word counts, length cues, or wording about which side is an AI", () => {
    render(card(BOTH));
    const text = screen.getByTestId("ticket-responses").textContent ?? "";
    expect(text).not.toMatch(/\bAI\b|co-?pilot|artificial|\bbot\b|assistant|generated|draft|nurse|MSE|human/i);
    expect(text).not.toMatch(/\d+\s*(words?|characters?|chars?|lines?|letters?)/i);
    expect(text.replace(/Response [12]/g, "")).not.toMatch(/\d/);
  });

  it("gives both responses the same typography whatever their length", () => {
    render(card([note("Response 1", "short", null), note("Response 2", "long ".repeat(200), null)], "english"));
    const [a, b] = screen.getAllByTestId("ticket-response").map((s) => s.querySelector("p.response-text") as HTMLElement);
    expect(a.className).toBe(b.className);
  });
});
