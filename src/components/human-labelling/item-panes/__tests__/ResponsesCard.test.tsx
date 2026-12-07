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
const card = (notes: TicketNote[], language = "hindi") => (
  <ResponsesCard notes={notes} language={language} bubbleClass="px-4 py-3" />
);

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
    expect(two.className).toContain("border-t-2");
    expect(two.className).toContain("border-dotted");
    expect(two.className).toContain("@min-[720px]:border-l-2");
    expect(two.className).toContain("@min-[720px]:border-t-0");
    expect(one.className).not.toContain("border-dotted");
  });

  it("draws the divider about 2px, dotted and dark enough to see, in both layouts", async () => {
    const user = setupUser();
    render(card(BOTH));
    const root = screen.getByTestId("ticket-responses");
    const second = () => within(root).getAllByTestId("ticket-response")[1];
    expect(second().className).toMatch(/border-t-2/);
    expect(second().className).toContain("border-dotted");
    expect(second().className).toContain("border-[#5f6b76]");
    await user.click(screen.getByRole("button", { name: "Side by side" }));
    expect(second().className).toMatch(/border-l-2/);
    expect(second().className).toContain("border-dotted");
    expect(second().className).toContain("border-[#5f6b76]");
    expect(second().className).not.toMatch(/(^|\s)border-t-2/);
  });

  it("gives the sections room: more space between them and around the columns", async () => {
    const user = setupUser();
    render(card(BOTH));
    const second = () => within(screen.getByTestId("ticket-responses")).getAllByTestId("ticket-response")[1];
    expect(second().className).toContain("mt-7");
    expect(second().className).toContain("pt-7");
    await user.click(screen.getByRole("button", { name: "Side by side" }));
    expect(second().className).toContain("pl-4");
    expect(second().className).toContain("@min-[480px]:pl-8");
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
    expect(two.className).toContain("border-l-2");
    expect(two.className).not.toContain("mt-7");
    expect(one.className).toContain("pr-4");
    expect(one.className).toContain("@min-[480px]:pr-8");
    expect(window.localStorage.getItem(RESPONSES_LAYOUT_KEY)).toBe("side");
    unmount();
    // a later visit starts the way the rater left it
    render(card(BOTH));
    expect(screen.getByTestId("ticket-responses")).toHaveAttribute("data-layout", "side");
    await user.click(screen.getByRole("button", { name: "Stacked" }));
    expect(window.localStorage.getItem(RESPONSES_LAYOUT_KEY)).toBe("stacked");
    expect((within(screen.getByTestId("ticket-responses")).getAllByTestId("ticket-response")[1].parentElement as HTMLElement).className).toContain("grid-cols-1");
  });

  it("is a small, quiet control in the card header and operable from the keyboard", async () => {
    const user = setupUser();
    render(card(BOTH));
    const group = screen.getByTestId("ticket-responses-layout");
    expect(group.className).toContain("text-[11px]");
    // in the header, with the title line, above the responses
    const title = screen.getByTestId("ticket-response-comparison");
    expect(title.parentElement).toContainElement(group);
    const side = screen.getByRole("button", { name: "Side by side" });
    expect(side.className).toContain("focus-visible:outline");
    side.focus();
    await user.keyboard("{Enter}");
    expect(side).toHaveAttribute("aria-pressed", "true");
    const stacked = screen.getByRole("button", { name: "Stacked" });
    stacked.focus();
    await user.keyboard(" ");
    expect(stacked).toHaveAttribute("aria-pressed", "true");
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
    act(() => callback(undefined as unknown as ResizeObserverEntry[], {} as ResizeObserver)); // a callback with no entries is harmless
    global.ResizeObserver = original;
  });
});

describe("the card", () => {
  it("has one title line with the pink dot, the toggle in the header, and is as wide as its container", () => {
    render(card(BOTH));
    const root = screen.getByTestId("ticket-responses");
    const lines = screen.getAllByTestId("ticket-response-comparison");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toHaveTextContent(RESPONSE_COMPARISON_NOTE);
    expect(RESPONSE_COMPARISON_NOTE).toBe("Two responses to review for this query");
    // no second header text
    expect(root.textContent).not.toMatch(/Responses to review/);
    expect(root.textContent).not.toMatch(/There are two responses/);
    // the pink is only the small dot on that line
    expect(root.innerHTML.match(/#ED2777/g)?.length).toBe(1);
    expect(lines[0].querySelector('[aria-hidden="true"]')?.className).toContain("bg-[#ED2777]");
    // full width: no side, no maximum
    expect(root.className).toContain("w-full");
    expect(root.className).not.toMatch(/max-w-|ml-auto|mr-auto/);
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

  it("marks the language of what it shows", () => {
    render(card(BOTH, "kannada"));
    for (const p of screen.getAllByText(/ENGLISH (one|two)/)) expect(p).toHaveAttribute("lang", "en");
    for (const p of screen.getAllByText(/ORIGINAL (one|two)/)) expect(p).toHaveAttribute("lang", "kn");
  });
});

describe("English first, the original under it, and no language switch", () => {
  it("has no control of its own for the language, and no switch", () => {
    render(card(BOTH));
    expect(screen.queryByTestId("ticket-responses-language")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("button", { name: /^English$/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Original/ })).toBeNull();
  });

  it("shows the English of both responses with the original of both under it, behind a dotted line", () => {
    render(card(BOTH, "hindi"));
    const sections = screen.getAllByTestId("ticket-response");
    const originals = screen.getAllByTestId("ticket-response-original");
    expect(originals).toHaveLength(2);
    ["one", "two"].forEach((word, i) => {
      const english = within(sections[i]).getByText(`ENGLISH ${word}`);
      const original = within(originals[i]).getByText(`ORIGINAL ${word}`);
      expect(sections[i]).toContainElement(originals[i]);
      expect(english.compareDocumentPosition(original) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(originals[i].className).toContain("border-dotted");
    });
  });

  it("keeps English alone in both when only one has an original", () => {
    const one = [note("Response 1", "ORIGINAL one", "ENGLISH one"), note("Response 2", "ENGLISH two", null)];
    render(card(one, "hindi"));
    expect(screen.getByText("ENGLISH one")).toBeInTheDocument();
    expect(screen.getByText("ENGLISH two")).toBeInTheDocument();
    expect(screen.queryByText("ORIGINAL one")).toBeNull();
    expect(screen.queryByTestId("ticket-response-original")).toBeNull();
  });

  it("keeps English alone when no response has an original", () => {
    render(card(ENGLISH_ONLY, "hindi"));
    expect(screen.getByText("ENGLISH one")).toBeInTheDocument();
    expect(screen.queryByTestId("ticket-response-original")).toBeNull();
  });

  it("draws no original under a response whose original is the same text as its English", () => {
    render(card([note("Response 1", "SAME one", "SAME one"), note("Response 2", "ORIGINAL two", "ENGLISH two")], "hindi"));
    expect(screen.getAllByTestId("ticket-response-original")).toHaveLength(1);
  });
});

describe("the one caption", () => {
  it("is a single line at the bottom of the card, not under each response", () => {
    render(card(BOTH, "hindi"));
    const root = screen.getByTestId("ticket-responses");
    const captions = screen.getAllByTestId("ticket-responses-caption");
    expect(captions).toHaveLength(1);
    expect(captions[0]).toHaveTextContent("Translated to English (automatic), with the original in Hindi under it");
    // after the responses in the page, and not inside either of them
    const sections = within(root).getAllByTestId("ticket-response");
    for (const s of sections) {
      expect(s).not.toContainElement(captions[0]);
      expect(s.compareDocumentPosition(captions[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(screen.queryAllByText("Translated to English (automatic), with the original in Hindi under it")).toHaveLength(1);
  });

  it("says quietly, when no original exists, that the English is an automatic translation", () => {
    render(card(ENGLISH_ONLY, "hindi"));
    expect(screen.getByTestId("ticket-responses-caption")).toHaveTextContent("Shown in English (automatic translation)");
  });

  it("makes no claim of a translation on a ticket that is in English", () => {
    render(card(ENGLISH_ONLY, "english"));
    expect(screen.queryByTestId("ticket-responses-caption")).toBeNull();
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
