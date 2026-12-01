import { occurrenceStarts, MIN_FIND_LENGTH, type FindHit } from "./ticketFind";

/** The page-wide list of highlights some browsers offer; the words are marked with it. */
type HighlightRegistry = {
  set(name: string, value: unknown): void;
  delete(name: string): void;
};
type HighlightCtor = new (...ranges: Range[]) => unknown;

const STYLE_ID = "ticket-find-styles";

/**
 * The colours of the marked words. They are added from here and not written in
 * the stylesheet, because the build's CSS parser does not know `::highlight`
 * and stops on it.
 */
export function ensureFindStyles(): void {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent =
    "::highlight(ticket-find){background-color:rgba(250,163,27,0.35);color:inherit}" +
    "::highlight(ticket-find-current){background-color:#faa31b;color:#383838}";
  document.head.appendChild(style);
}

/** Every hit of the typed words in one event, in the order the page draws them. */
function rangesIn(eventEl: Element, needle: string): Range[] {
  const ranges: Range[] = [];
  eventEl.querySelectorAll("[data-find-text]").forEach((box) => {
    const node = box.firstChild;
    if (!node || node.nodeType !== Node.TEXT_NODE) return;
    const text = node.textContent ?? "";
    for (const at of occurrenceStarts(text, needle)) {
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + needle.length);
      ranges.push(range);
    }
  });
  return ranges;
}

/**
 * Marks every place the typed words appear among the events drawn right now,
 * and the one the reader is on more strongly, using the browser's text
 * highlights so no message has to be redrawn. Returns the element holding the
 * current hit, so the page can scroll to it, or null when it is not on screen.
 * A browser without text highlights still gets the element to scroll to.
 */
export function markFinds(
  root: HTMLElement | null,
  query: string,
  current: FindHit | null,
  registry: HighlightRegistry | undefined = typeof CSS !== "undefined"
    ? (CSS as unknown as { highlights?: HighlightRegistry }).highlights
    : undefined,
  Ctor: HighlightCtor | undefined = (
    globalThis as { Highlight?: HighlightCtor }
  ).Highlight,
): HTMLElement | null {
  const needle = query.trim().toLowerCase();
  const clear = () => {
    registry?.delete("ticket-find");
    registry?.delete("ticket-find-current");
  };
  if (!root || needle.length < MIN_FIND_LENGTH) {
    clear();
    return null;
  }
  const all: Range[] = [];
  let now: Range | null = null;
  root.querySelectorAll<HTMLElement>("[data-jump-id]").forEach((el) => {
    const ranges = rangesIn(el, needle);
    all.push(...ranges);
    if (current && el.dataset.jumpId === current.id) {
      now = ranges[current.nth] ?? null;
    }
  });
  if (registry && Ctor) {
    ensureFindStyles();
    registry.set("ticket-find", new Ctor(...all));
    if (now) registry.set("ticket-find-current", new Ctor(now));
    else registry.delete("ticket-find-current");
  }
  const found = now as Range | null;
  return found ? (found.startContainer.parentElement as HTMLElement) : null;
}

/** Takes the highlights away, for when the ticket is left. */
export function clearFinds(
  registry: HighlightRegistry | undefined = typeof CSS !== "undefined"
    ? (CSS as unknown as { highlights?: HighlightRegistry }).highlights
    : undefined,
) {
  registry?.delete("ticket-find");
  registry?.delete("ticket-find-current");
}
