"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
  useMemo,
} from "react";
import { Legend, TicketBand, useBandHeight, type TicketNav } from "./TicketBand";
import type { TicketDensity } from "@/hooks/useTicketDensity";
import { scrollParentOf, scrollToTopOfParent } from "@/lib/scrollToTopOfParent";
import {
  MIN_FIND_LENGTH,
  findOccurrences,
  hashTarget,
  messageOrder,
  neighbour,
  shownTexts,
} from "@/lib/ticketFind";
import { clearFinds, markFinds } from "@/lib/ticketHighlight";
import { useTicketViewFlags } from "@/hooks/useTicketViewFlags";
import { nooraVersionLabel } from "@/lib/noora/version";
import { Tooltip } from "@/components/Tooltip";
import type { StageFocus } from "@/components/human-labelling/questionStagesTypes";
import {
  diffTexts,
  SIMILARITY_THRESHOLD,
  responseToShow,
  wordSimilarity,
  type TextPiece,
} from "@/lib/similarResponses";
import {
  dayAndTime,
  dayHeading,
  hourMinute,
  isAiTag,
  parseTicket,
  responseNotes,
  responsesAreIdentical,
  type TicketEvent,
  type TicketMedia,
  type TicketMessage,
  type TicketNote,
  type TicketStep,
} from "@/lib/ticketView";

const PILL_AMBER =
  "border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300 noora:border-transparent noora:bg-warning-container noora:text-on-warning-container";
const PILL_BLUE =
  "border-sky-300 bg-sky-100 text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/20 dark:text-sky-300 noora:border-transparent noora:bg-primary-container noora:text-secondary";
const PILL_GREEN =
  "border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-300 noora:border-transparent noora:bg-tertiary-container noora:text-on-tertiary-container";

/** What a nurse's reply sits on. Shared by the MSE message bubble and the candidate responses, so the two always look alike. */
const MSE_SURFACE =
  "rounded-2xl rounded-br-md border-[#00607F]/25 bg-[#E3F4FB] noora:bg-[#E3F4FB] noora:border-[#00607F]/30";

/** The titles of the box holding the candidate responses. They must not say where either response came from. */
export const RESPONSES_TITLE_TWO = "Two responses to review for this query";
export const RESPONSES_TITLE_ONE = "One response to review";
export const RESPONSES_TITLE_SAME =
  "One response to review: both responses are exactly the same";
export const RESPONSES_TITLE_SIMILAR = "One response to review for this query";
export const SIMILAR_QUESTION = "Use one review for both";
export const SIMILAR_TOOLTIP =
  "Turn this on if the two responses say the same thing. You answer once and the same answers are saved for both";
export const SIMILAR_SHOWING = "Showing the longer of the two. You answer once for both";
export const SIMILAR_SEE_DIFF = "See what differs between the two";
export const SIMILAR_HIDE_DIFF = "Hide the differences";
export const SIMILAR_DIFF_NOTE =
  "Words that differ are underlined. Your answers still apply to both";
export const RESPONSES_FOOTER = "Translated to English (automatic)";

const LAYOUT_KEY = "calibrate:ticket-responses-layout";
type ResponsesLayout = "stacked" | "side";

/** Starts stacked, and stays however the rater last left it in this browser. */
function readLayout(): ResponsesLayout {
  try {
    return window.localStorage.getItem(LAYOUT_KEY) === "side"
      ? "side"
      : "stacked";
  } catch {
    return "stacked";
  }
}

const MEDIA_LABEL = {
  audio: "Audio message",
  image: "Image",
  video: "Video",
  document: "Document",
  other: "Attachment",
} as const;

/** The room each part of a ticket takes. Comfortable is the everyday look;
 *  compact fits more of the ticket on the screen. The one place both are written. */
const SPACING = {
  comfortable: {
    root: "space-y-4 pt-4",
    stack: "space-y-3",
    box: "px-4 py-3",
    bubble: "px-4 py-3",
    fold: "px-3 py-2",
    pill: "px-3 py-1",
    body: "text-sm",
  },
  compact: {
    root: "space-y-2 pt-2",
    stack: "space-y-1.5",
    box: "px-3 py-2",
    bubble: "px-3 py-1.5",
    fold: "px-3 py-1",
    pill: "px-2.5 py-0.5",
    body: "text-sm leading-5",
  },
} as const;
type Spacing = (typeof SPACING)[TicketDensity];

/** How far below the top edge the "Ticket opened" section lands, so it does not touch it. */
const OPENED_TOP_GAP = 8;

/** How long a message the timeline has scrolled to stays lit. */
const FLASH_MS = 1200;
/** The part of the address after "#" that names a timeline step: `#ticket-step=probed`. */
const HASH_KEY = "ticket-step";

/** Whether a key press is meant for a box the reader is typing in. */
const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return (
    !!el &&
    (el.tagName === "INPUT" ||
      el.tagName === "TEXTAREA" ||
      el.tagName === "SELECT" ||
      el.isContentEditable)
  );
};

const reducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where a jump lands: below the band on a wide screen, where it stays at the top. */
const SCROLL_MARGIN =
  "scroll-mt-20 md:scroll-mt-[calc(var(--band-h,10rem)+0.75rem)]";

/** The small tag on the part of the ticket the open stage of the review is about. */
function ReviewingNow() {
  return (
    <span
      data-testid="reviewing-now"
      className="whitespace-nowrap rounded-full bg-[#E3F6FC] px-2.5 py-[3px] text-xs font-medium text-[#00607F]"
    >
      Reviewing now
    </span>
  );
}

/** The 2px deep blue ring around the response, or the box of responses, being reviewed. */
const REVIEW_RING = "ring-2 ring-[#00607F]";

/**
 * The part of the ticket a stage of the review is about, among what is drawn
 * right now: the "Conversation" row on top of the ticket's own messages for the
 * message and its summary, otherwise whatever carries the ring.
 */
function reviewTarget(
  root: HTMLElement,
  focus: StageFocus,
): HTMLElement | null {
  if (!focus) return null;
  return root.querySelector<HTMLElement>(
    focus === "message" || focus === "summary"
      ? "[data-review-row=conversation]"
      : '[data-reviewing="true"]',
  );
}

/**
 * Whether all of `el` can be read where it is: inside whatever scrolls it (the
 * window when nothing does) and below the band when the band stays at the top.
 * An element with no size has not been laid out, so nothing says it is in view.
 */
function inFullView(el: HTMLElement, band: HTMLElement | null): boolean {
  const box = el.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) return false;
  const parent = scrollParentOf(el)?.getBoundingClientRect();
  const sticky =
    band && getComputedStyle(band).position === "sticky"
      ? band.offsetHeight
      : 0;
  const top = (parent ? parent.top : 0) + sticky;
  const bottom = parent ? parent.bottom : window.innerHeight;
  return box.top >= top && box.bottom <= bottom;
}

/** The element a timeline step points at, among the ones drawn right now. */
function findJumpTarget(
  root: HTMLElement | null,
  id: string,
): HTMLElement | null {
  if (!root) return null;
  for (const el of Array.from(
    root.querySelectorAll<HTMLElement>("[data-jump-id]"),
  )) {
    if (el.dataset.jumpId === id) return el;
  }
  return null;
}

/** A support ticket: who it is about, how it went, and the messages and staff notes in order. */
export function TicketItemPane({
  payload,
  metadata,
  density = "comfortable",
  itemKey,
  nav,
  similar,
  review,
}: {
  payload: unknown;
  metadata?: { key: string; value: string }[] | null;
  density?: TicketDensity;
  /** Which ticket this is. Moving to another one is what resets the folds and the scroll. Falls back to the ticket's name. */
  itemKey?: string;
  /** Where the reader is in the job and the two ways to move, drawn in the band's Overview line. */
  nav?: TicketNav;
  /** The rater's answer to "Use one review for both". Left out, the question is never asked. */
  similar?: { on: boolean; onChange: (on: boolean) => void };
  /**
   * The ticket review page, where the questions are answered a stage at a time. The band becomes the calm head, the
   * "Use one review for both" switch is left to the questions panel, and the part of the ticket named by `focus` is
   * marked "Reviewing now" and scrolled to when the stage changes. Left out, the pane is as it always was.
   */
  review?: { focus: StageFocus };
}) {
  const ticket = useMemo(
    () => parseTicket(payload, metadata),
    [payload, metadata],
  );
  const openedRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const flags = useTicketViewFlags();
  // Which timeline step was last asked for. A fold that holds its message opens itself.
  const [jump, setJump] = useState<{
    id: string;
    n: number;
    /** "find" only opens a fold that holds the words; the page scrolls to the words themselves. */
    kind: "go" | "find";
  } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const hashRead = useRef(false);
  // Where the reader last went on this ticket, for j and k to step on from.
  const currentId = useRef<string | null>(null);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const findRef = useRef<HTMLInputElement>(null);
  const [findOpen, setFindOpen] = useState(false);
  const landing = ticket?.landsOnOpened ?? false;
  const nameOf = (payload as { name?: unknown } | null)?.name;
  const ticketKey = itemKey ?? (typeof nameOf === "string" ? nameOf : "");
  // The folded groups open from the "Ticket opened" and "Ticket closed" marks,
  // from a timeline step or a find that lands inside one, and close from the
  // button at their far end. Their state lives here because the buttons do not.
  const [earlierOpen, setEarlierOpen] = useState(false);
  const [laterOpen, setLaterOpen] = useState(false);
  const [foldTicket, setFoldTicket] = useState(ticketKey);
  const [openedFor, setOpenedFor] = useState(0);
  // Both adjusted while drawing, so the message is there by the time the page scrolls to it.
  if (foldTicket !== ticketKey) {
    setFoldTicket(ticketKey);
    // A ticket that opens at its "Ticket opened" section always starts with both folded.
    if (landing) {
      setEarlierOpen(false);
      setLaterOpen(false);
    }
  }
  if (jump && jump.n !== openedFor) {
    setOpenedFor(jump.n);
    if (ticket?.earlier.some((e) => e.id === jump.id)) setEarlierOpen(true);
    if (ticket?.later.some((e) => e.id === jump.id)) setLaterOpen(true);
  }
  // A ticket with candidate responses always opens with its "Ticket opened"
  // section at the top and the earlier messages folded above it, whatever was
  // scrolled to on the ticket before it or on this one before. Moving to another
  // ticket is the only thing that does it again, never a re-draw of the same one.
  useLayoutEffect(() => {
    if (!landing || !openedRef.current) return;
    // On a wide screen the band stays at the top, so the section lands below it.
    const band = rootRef.current?.querySelector<HTMLElement>(
      "[data-testid=ticket-band]",
    );
    const sticky =
      band && getComputedStyle(band).position === "sticky"
        ? band.offsetHeight
        : 0;
    scrollToTopOfParent(openedRef.current, OPENED_TOP_GAP + sticky);
  }, [landing, ticketKey]);
  useBandHeight(rootRef, "--band-h", ticket !== null);
  // Moving to another stage of the review brings the part it is about into view.
  // Opening a ticket does not: where a ticket opens is the landing above.
  const inReview = review !== undefined;
  const focus = review?.focus ?? null;
  const lastFocus = useRef<{ ticket: string; focus: StageFocus } | null>(null);
  useEffect(() => {
    const last = lastFocus.current;
    lastFocus.current = inReview ? { ticket: ticketKey, focus } : null;
    if (!last || !inReview || last.ticket !== ticketKey || last.focus === focus)
      return;
    const root = rootRef.current;
    const el = root && reviewTarget(root, focus);
    if (!el) return;
    const band = root.querySelector<HTMLElement>("[data-testid=ticket-band]");
    if (inFullView(el, band)) return;
    el.scrollIntoView?.({
      block: "start",
      behavior: reducedMotion() ? "auto" : "smooth",
    });
  }, [inReview, focus, ticketKey]);
  const steps = ticket?.steps;
  const order = useMemo(() => (ticket ? messageOrder(ticket) : []), [ticket]);
  const jumpTo = useCallback(
    (
      id: string,
      fragment: string | null,
      said: string,
      kind: "go" | "find" = "go",
    ) => {
      currentId.current = id;
      setJump((j) => ({ id, n: (j?.n ?? 0) + 1, kind }));
      setAnnouncement(said);
      // A timeline step names itself in the address, so a link to it can be shared or reloaded onto it.
      if (fragment === null) return;
      try {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}#${fragment}`,
        );
      } catch {
        /* a page that cannot change its address still jumps */
      }
    },
    [],
  );
  const goToStep = useCallback(
    (step: TicketStep) => {
      if (!step.targetId) return;
      jumpTo(
        step.targetId,
        `${HASH_KEY}=${step.key}`,
        `Jumped to ${step.label.toLowerCase()}, ${dayAndTime(step.at)}`,
      );
    },
    [jumpTo],
  );
  // j and k move through the messages without touching the address.
  const goToMessage = useCallback(
    (id: string) => {
      const marks = order.filter((o) => o !== "opened" && o !== "closed");
      const n = marks.indexOf(id) + 1;
      const said =
        id === "opened"
          ? "Ticket opened"
          : id === "closed"
            ? ticket?.closedAt
              ? "Ticket closed"
              : "Ticket still open"
            : `Message ${n} of ${marks.length}`;
      jumpTo(id, null, said);
    },
    [jumpTo, order, ticket?.closedAt],
  );
  // j and k step through the messages, f goes to the find box.
  const classic = flags.classic;
  useEffect(() => {
    if (classic || order.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === "j" || e.key === "k") {
        const next = neighbour(
          order,
          currentId.current,
          e.key === "j" ? 1 : -1,
        );
        e.preventDefault();
        if (next) goToMessage(next);
      } else if (e.key === "f") {
        e.preventDefault();
        // Already open: the field only needs the keyboard back.
        if (findOpen) findRef.current?.focus();
        else setFindOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [classic, order, goToMessage, findOpen]);
  // Every place the words appear, one entry each, so a message holding them twice is two stops.
  const hits = useMemo(
    () => (ticket ? findOccurrences(ticket, query) : []),
    [ticket, query],
  );
  const scrollToHit = useRef(false);
  const goToHit = (list: typeof hits, at: number) => {
    if (list.length === 0) return;
    const i = ((at % list.length) + list.length) % list.length;
    setCursor(i);
    scrollToHit.current = true;
    jumpTo(list[i].id, null, `Match ${i + 1} of ${list.length}`, "find");
  };
  const typeQuery = (value: string) => {
    setQuery(value);
    setCursor(0);
    // Clearing the box also clears what the screen reader last said about it.
    if (value.trim().length < MIN_FIND_LENGTH) setAnnouncement("");
    if (ticket) goToHit(findOccurrences(ticket, value), 0);
  };
  // Mark the words, and scroll to the one the reader is on when they have just moved to it.
  // The page is watched while a search is open, so words in a fold opened later are marked too.
  const current = hits[Math.min(cursor, hits.length - 1)] ?? null;
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const mark = () => {
      const el = markFinds(root, query, current);
      if (el && scrollToHit.current) {
        scrollToHit.current = false;
        el.scrollIntoView?.({
          block: "center",
          behavior: reducedMotion() ? "auto" : "smooth",
        });
      }
    };
    const frame = requestAnimationFrame(mark);
    if (query.trim().length < MIN_FIND_LENGTH)
      return () => cancelAnimationFrame(frame);
    const watcher = new MutationObserver(() => requestAnimationFrame(mark));
    watcher.observe(root, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
    };
  }, [query, current?.id, current?.nth, jump?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => clearFinds, []);
  // Scroll to it, light it, and hand focus to it so a screen reader reads where it landed.
  useEffect(() => {
    if (!jump) return;
    // A fold that holds the message was opened while drawing, so it is here by now.
    const el = findJumpTarget(rootRef.current, jump.id);
    if (!el) return;
    // A find only opened the fold; the words themselves are scrolled to and marked.
    if (jump.kind === "find") return;
    el.scrollIntoView?.({
      block: jump.id === "closed" ? "end" : "start",
      behavior: reducedMotion() ? "auto" : "smooth",
    });
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
    el.dataset.ticketFlash = "on";
    const timer = setTimeout(() => {
      delete el.dataset.ticketFlash;
    }, FLASH_MS);
    return () => clearTimeout(timer);
  }, [jump]);
  // A link ending in #ticket-step=probed opens on that step, once, when the page first draws.
  useEffect(() => {
    if (hashRead.current || !steps) return;
    const step = steps.find(
      (t) => t.key === hashTarget(window.location.hash, steps)?.stepKey,
    );
    if (!step) {
      hashRead.current = true;
      return;
    }
    // On the next frame, once the ticket is on the screen.
    const frame = requestAnimationFrame(() => {
      hashRead.current = true;
      goToStep(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [steps, goToStep]);
  if (!ticket) return null;
  const s = SPACING[density];

  // The two responses are drawn together in one box, at the place of the first.
  const notes = responseNotes(ticket);
  const identical = responsesAreIdentical(ticket);
  const pair = similarPair(notes);
  const responses: ResponsesInfo = {
    notes,
    identical,
    review: review ? { focus: review.focus, ticketKey } : null,
    similar:
      similar && !identical && pair
        ? {
            ...similar,
            ...pair,
            close:
              wordSimilarity(pair.one.text, pair.two.text) >=
              SIMILARITY_THRESHOLD,
          }
        : null,
  };

  return (
    <div
      ref={rootRef}
      data-testid="ticket-pane"
      data-density={density}
    >
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <TicketBand
        ticket={ticket}
        nav={nav}
        compact={inReview}
        ticketKey={ticketKey || undefined}
        onJump={flags.classic ? undefined : goToStep}
        find={
          flags.classic
            ? undefined
            : {
                inputRef: findRef,
                open: findOpen,
                query,
                count: hits.length,
                cursor: Math.min(cursor, Math.max(hits.length - 1, 0)),
                searching: query.trim().length >= MIN_FIND_LENGTH,
                onOpen: () => setFindOpen(true),
                onClose: () => {
                  typeQuery("");
                  setFindOpen(false);
                },
                onType: typeQuery,
                onStep: (d) => goToHit(hits, cursor + d),
              }
        }
      />
      {/* What scrolls: the chat, on a quieter ground than the band above it. */}
      <div
        data-testid="ticket-messages"
        className={`-mx-4 px-4 pb-4 md:-mx-6 md:px-6 md:pb-6 ${
          // The review page reads on the page itself, with no ground of its own.
          review ? "" : "bg-[#EFEDE9]/60 noora:bg-[#EFEDE9]"
        } ${s.root}`}
      >
        <div className={s.stack}>
          <FoldedEvents
            events={ticket.earlier}
            word="earlier"
            open={earlierOpen}
            onHide={() => {
              setEarlierOpen(false);
              // Bring the mark back into view, so the reader is not left somewhere
              // further down the ticket than where they were.
              foldButton("earlier")?.scrollIntoView?.({ block: "nearest" });
            }}
            find={query}
            responses={responses}
            s={s}
          />
          {/* On the review page the ticket's own messages sit under a label, which is what a ticket opens on: it is
              directly on top of the "Ticket opened" mark, so the tag on it is never left under the band. */}
          {review && (
            <div
              ref={openedRef}
              data-testid="ticket-conversation-label"
              data-review-row="conversation"
              className={`flex min-h-7 items-center gap-2.5 ${SCROLL_MARGIN}`}
            >
              <h3 className="text-[13px] font-semibold text-[#5E5A56]">
                Conversation
              </h3>
              {review.focus === "message" && <ReviewingNow />}
            </div>
          )}
          <Pill
            className={PILL_BLUE}
            s={s}
            innerRef={review ? undefined : openedRef}
            testId="ticket-opened"
            jumpId="opened"
            fold={{
              word: "earlier",
              count: ticket.earlier.length,
              open: earlierOpen,
              onToggle: () => setEarlierOpen((o) => !o),
            }}
          >
            Ticket opened
            {ticket.openedAt ? ` · ${dayAndTime(ticket.openedAt)} IST` : ""}
          </Pill>
          <Events
            events={ticket.during}
            find={query}
            responses={responses}
            s={s}
          />
          <Pill
            className={PILL_GREEN}
            s={s}
            jumpId="closed"
            fold={{
              word: "later",
              count: ticket.later.length,
              open: laterOpen,
              onToggle: () => setLaterOpen((o) => !o),
            }}
          >
            {ticket.closedAt
              ? `Ticket closed · ${dayAndTime(ticket.closedAt)} IST`
              : "Ticket still open"}
          </Pill>
          <FoldedEvents
            events={ticket.later}
            word="later"
            open={laterOpen}
            onHide={() => {
              setLaterOpen(false);
              foldButton("later")?.scrollIntoView?.({ block: "nearest" });
            }}
            find={query}
            responses={responses}
            s={s}
          />
        </div>
      </div>
      {/* The colours, pinned under the chat so they stay in view without taking room from the band. The offset is the scrolling column's bottom padding (md:pb-6), so the strip sits flush at the bottom with no text showing beneath it. */}
      <div
        data-testid="ticket-legend"
        className="-mx-4 border-t border-border bg-background px-4 py-1.5 md:sticky md:-bottom-6 md:z-10 md:-mx-6 md:px-6 noora:bg-surface-lowest"
      >
        <Legend />
      </div>
      <p
        data-testid="ticket-version"
        className="pb-2 text-center text-xs text-muted-foreground"
      >
        Ticket view {nooraVersionLabel()}
      </p>
      {!flags.classic && (
        <p
          data-testid="ticket-keys"
          className="-mt-1 pb-2 text-center text-xs text-muted-foreground"
        >
          j and k move between messages, f finds in the chat, the arrow keys
          change the ticket
        </p>
      )}
      {flags.debug && (
        <dl
          data-testid="ticket-debug"
          className="rounded-lg border border-dashed border-border p-2 text-xs text-muted-foreground"
        >
          <dt className="font-medium">Ticket</dt>
          <dd>{ticketKey || "(no key)"}</dd>
          <dt className="mt-1 font-medium">
            Timeline steps and what they point at
          </dt>
          {ticket.steps.map((t) => (
            <dd key={t.key}>
              {t.key} → {t.targetId ?? "nothing"}
            </dd>
          ))}
          <dd className="mt-1">
            View:{" "}
            {flags.classic ? "classic (steps do not jump)" : "interactive"}
          </dd>
        </dl>
      )}
    </div>
  );
}

/** The Show or Hide button on a Ticket opened or Ticket closed mark, found when a far-end Hide bar puts its group away. */
function foldButton(word: "earlier" | "later"): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-fold-button="${word}"]`);
}

function Pill({
  className,
  s,
  children,
  innerRef,
  testId,
  jumpId,
  fold,
}: {
  className: string;
  s: Spacing;
  children: React.ReactNode;
  innerRef?: Ref<HTMLDivElement>;
  testId?: string;
  /** What a timeline step names to scroll here. */
  jumpId?: string;
  /** The messages folded away on this side of the mark, and the button that shows them. */
  fold?: {
    word: "earlier" | "later";
    count: number;
    open: boolean;
    onToggle: () => void;
  };
}) {
  return (
    <div
      ref={innerRef}
      data-testid={testId}
      data-jump-id={jumpId}
      className="flex scroll-mt-20 md:scroll-mt-[calc(var(--band-h,10rem)+0.75rem)] justify-center rounded-xl"
    >
      <span
        data-ticket-bubble
        className={`inline-flex items-center rounded-full border text-xs font-medium ${s.pill} ${className}`}
      >
        <span>{children}</span>
        {fold && fold.count > 0 && (
          <button
            data-fold-button={fold.word}
            type="button"
            aria-expanded={fold.open}
            onClick={fold.onToggle}
            className="-my-1 ml-3 min-h-6 cursor-pointer border-l border-current/25 pl-3 font-medium underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-secondary noora:max-md:min-h-11"
          >
            {`${fold.open ? "Hide" : "Show"} ${fold.count} ${fold.word} message${fold.count === 1 ? "" : "s"}`}
          </button>
        )}
      </span>
    </div>
  );
}

/**
 * Messages from before the ticket opened or after it closed, kept out of the way
 * until the button on the "Ticket opened" or "Ticket closed" mark asks for them.
 * Once open, one more button at the end of the run, away from the mark, puts
 * them away again without scrolling back to it.
 */
function FoldedEvents({
  events,
  word,
  open,
  onHide,
  find,
  responses,
  s,
}: {
  events: TicketEvent[];
  word: "earlier" | "later";
  open: boolean;
  onHide: () => void;
  find: string;
  responses: ResponsesInfo;
  s: Spacing;
}) {
  if (!open || events.length === 0) return null;
  const n = events.length;
  const hide = (
    <button
      type="button"
      aria-expanded
      onClick={onHide}
      className={`w-full noora:min-h-11 noora:md:min-h-0 rounded-xl border border-dashed border-border text-sm text-muted-foreground hover:bg-muted/50 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 noora:rounded-lg noora:border-outline-variant noora:text-secondary noora:hover:bg-primary-container noora:focus-visible:ring-secondary ${s.fold}`}
    >
      {`Hide ${n} ${word} message${n === 1 ? "" : "s"}`}
    </button>
  );
  return (
    <div className={s.stack}>
      {word === "earlier" && hide}
      <Events
        events={events}
        find={find}
        responses={responses}
        s={s}
      />
      {word === "later" && hide}
    </div>
  );
}

/** The candidate responses of the ticket, and whether the two say exactly the same. */
type ResponsesInfo = {
  notes: TicketNote[];
  identical: boolean;
  /** Set on the review page: the part the open stage is about, and which ticket this is. */
  review: { focus: StageFocus; ticketKey: string } | null;
  /** Set only when the rater is to be asked whether the two are similar. */
  similar: {
    on: boolean;
    onChange: (on: boolean) => void;
    one: SimilarSide;
    two: SimilarSide;
    /** The two overlap enough to be shown as one. Below that, yes opens the differences instead. */
    close: boolean;
  } | null;
};

/** One response as the rater reads it first, with its note. */
type SimilarSide = { label: string; text: string; note: TicketNote };

/** Response 1 and Response 2 as read first (the English when there is one), or null unless both are there. */
function similarPair(
  notes: TicketNote[],
): { one: SimilarSide; two: SimilarSide } | null {
  const find = (label: string): SimilarSide | null => {
    const note = notes.find((n) => n.label.trim() === label);
    return note ? { label, text: note.english ?? note.text, note } : null;
  };
  const one = find("Response 1");
  const two = find("Response 2");
  return one && two ? { one, two } : null;
}

/** A first-read text with the words that differ underlined in pink. The text itself is never changed. */
function MarkedText({ pieces }: { pieces: TextPiece[] }) {
  return (
    <>
      {pieces.map((piece, i) =>
        piece.changed ? (
          <u
            key={i}
            className="decoration-[#DD3E77] decoration-2 underline-offset-2"
          >
            {piece.text}
          </u>
        ) : (
          <span key={i}>{piece.text}</span>
        ),
      )}
    </>
  );
}

function Events({
  events,
  find,
  responses,
  s,
}: {
  events: TicketEvent[];
  /** What the reader is finding; a message holding it is never folded. */
  find: string;
  responses: ResponsesInfo;
  s: Spacing;
}) {
  // A date heading goes above the first event of each day.
  const startsDay = events.map((e, i) => {
    const d = e.atIst.slice(0, 10);
    return d !== "" && (i === 0 || d !== events[i - 1].atIst.slice(0, 10));
  });
  return (
    <div className={s.stack}>
      {events.map((e, i) => {
        // Every response is drawn inside the one box, which sits where the first one falls.
        if (e.kind === "note" && e.variant === "response") {
          return e === responses.notes[0] ? (
            <ResponsesBox
              key={`${e.kind}-${e.ts}-${i}`}
              responses={responses}
              s={s}
            />
          ) : null;
        }
        const heading = startsDay[i] ? (
          <p className="text-center text-xs text-muted-foreground">
            {dayHeading(e.atIst)}
          </p>
        ) : null;
        return (
          <div
            key={`${e.kind}-${e.ts}-${i}`}
            data-jump-id={e.id}
            className={`${s.stack} scroll-mt-20 md:scroll-mt-[calc(var(--band-h,10rem)+0.75rem)] rounded-xl`}
          >
            {heading}
            {e.kind === "escalation" ? (
              <Pill className={PILL_AMBER} s={s}>
                {e.toMedicalOfficer
                  ? "Escalated to a Medical Officer"
                  : "Escalated"}
                {` · ${hourMinute(e.atIst)}`}
              </Pill>
            ) : e.kind === "note" ? (
              <div
                data-ticket-bubble
                className={`rounded-xl border ${s.bubble} ${PILL_AMBER} bg-amber-50 dark:bg-amber-500/10 noora:rounded-xl noora:border-[#F3D9A0] noora:bg-[#FEF1D8] noora:text-[#7A4B00]`}
              >
                <p className={`${s.body} font-semibold`}>
                  {e.label} · {hourMinute(e.atIst)}
                </p>
                <p
                  data-find-text
                  className={`mt-1 ${s.body} whitespace-pre-wrap break-words`}
                >
                  {e.text}
                </p>
              </div>
            ) : (
              <Message m={e} find={find} s={s} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * The candidate responses, together in one box so a reader sees at a glance that
 * they are being compared. Stacked one above the other by default, or side by
 * side from the medium breakpoint (a phone is always stacked, and has no
 * switch); the choice is kept in this browser. Two responses that say exactly
 * the same thing are drawn as one. Each response shows its English translation
 * first with the original underneath, as the chat messages do.
 */
function ResponsesBox({
  responses,
  s,
}: {
  responses: ResponsesInfo;
  s: Spacing;
}) {
  const [layout, setLayout] = useState(readLayout);
  const [showDiff, setShowDiff] = useState(false);
  const similar = responses.similar;
  const review = responses.review;
  const focus = review?.focus ?? null;
  // The comparison reads best with the two next to each other, so that stage shows them side by side whatever the
  // reader's own choice is, without changing that choice. Pressing Stacked or Side by side there is the reader
  // choosing, so from then on this ticket follows the choice like any other stage.
  const comparing = focus === "compare";
  const [choseWhileComparing, setChoseWhileComparing] = useState<string | null>(
    null,
  );
  const shownLayout: ResponsesLayout =
    comparing && choseWhileComparing !== review?.ticketKey ? "side" : layout;
  const answeredYes = similar !== null && similar.on;
  const merged = answeredYes && similar.close;
  // Far apart: the differences are the only view, so nothing is hidden.
  const diffOnly = answeredYes && !similar.close;
  // The differences are only for the rater who said yes; turning it off puts them away.
  const [diffFor, setDiffFor] = useState(answeredYes);
  if (diffFor !== answeredYes) {
    setDiffFor(answeredYes);
    if (!answeredYes) setShowDiff(false);
  }
  const diff = useMemo(
    () =>
      similar && (showDiff || diffOnly)
        ? diffTexts(similar.one.text, similar.two.text)
        : null,
    [similar, showDiff, diffOnly],
  );
  const single = similar && merged ? responseToShow(similar.one, similar.two) : null;
  const shown = single
    ? [(single as SimilarSide).note]
    : responses.identical
      ? [responses.notes[0]]
      : responses.notes;
  const choose = (next: ResponsesLayout) => {
    setLayout(next);
    if (comparing && review) setChoseWhileComparing(review.ticketKey);
    try {
      window.localStorage.setItem(LAYOUT_KEY, next);
    } catch {
      // Not remembered; it still works for this visit.
    }
  };
  const title = merged
    ? RESPONSES_TITLE_SIMILAR
    : responses.identical
    ? RESPONSES_TITLE_SAME
    : shown.length === 1
      ? RESPONSES_TITLE_ONE
      : RESPONSES_TITLE_TWO;
  const side = shownLayout === "side" && shown.length > 1;
  // What the open stage of the review is about: the whole box, or one response in it.
  const boxNow = focus === "responses" || focus === "compare";
  const labelNow =
    focus === "response-1"
      ? "Response 1"
      : focus === "response-2"
        ? "Response 2"
        : null;
  /** A response on its own stands for both, so either stage marks it. */
  const isNow = (label: string, alone: boolean) =>
    labelNow !== null && (alone || label.trim() === labelNow);
  const segment = (value: ResponsesLayout, label: string) => (
    <button
      type="button"
      aria-pressed={shownLayout === value}
      onClick={() => choose(value)}
      className={`min-h-7 cursor-pointer rounded-md px-2.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
        shownLayout === value
          ? "bg-background text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
  return (
    <section
      data-testid="ticket-responses"
      data-layout={side ? "side" : "stacked"}
      aria-label={title}
      data-reviewing={boxNow ? "true" : undefined}
      className={`rounded-xl border border-border bg-background p-3 noora:border-[#383838]/15${
        review ? ` ${SCROLL_MARGIN}` : ""
      }${boxNow ? ` ${REVIEW_RING}` : ""}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <i
          aria-hidden
          className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#DD3E77]"
        />
        <h3
          data-testid="ticket-responses-title"
          className={`min-w-0 text-sm font-semibold text-foreground ${
            review ? "" : "flex-1"
          }`}
        >
          {title}
        </h3>
        {/* The tag sits straight after the title, and the space that the title took goes after it. */}
        {boxNow && <ReviewingNow />}
        {review && <span className="flex-1" />}
        {/* On the review page the questions panel asks this, beside the questions it changes. */}
        {similar && !review && (
          <Tooltip content={SIMILAR_TOOLTIP} position="top">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-[#00607F]">
                {SIMILAR_QUESTION}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={similar.on}
                aria-label={SIMILAR_QUESTION}
                data-testid="ticket-similar-switch"
                onClick={() => similar.onChange(!similar.on)}
                className={`relative h-6 w-10 shrink-0 cursor-pointer rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-secondary ${
                  similar.on ? "bg-[#00607F]" : "bg-[#B9B5B0]"
                }`}
              >
                <span
                  aria-hidden
                  className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    similar.on ? "translate-x-4" : ""
                  }`}
                />
              </button>
            </div>
          </Tooltip>
        )}
        {shown.length > 1 && !answeredYes && (
          <div
            role="group"
            aria-label="Layout of the responses"
            className="hidden shrink-0 items-center gap-0.5 rounded-lg bg-muted p-0.5 md:inline-flex"
          >
            {segment("stacked", "Stacked")}
            {segment("side", "Side by side")}
          </div>
        )}
      </div>
      {answeredYes && similar && diff && (
        <>
          <p className="mt-3 text-xs text-muted-foreground">{SIMILAR_DIFF_NOTE}</p>
          <div
            data-testid="ticket-similar-diff"
            className="mt-2 flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-4"
          >
            {[
              { side: similar.one, pieces: diff.a },
              { side: similar.two, pieces: diff.b },
            ].map(({ side: r, pieces }) => {
              // With both drawn only as their differences, these are the responses on screen.
              const now = diffOnly && isNow(r.label, false);
              return (
              <div
                key={r.label}
                data-testid="ticket-similar-diff-response"
                data-reviewing={now ? "true" : undefined}
                className={
                  review
                    ? `min-w-0 rounded-xl border bg-white p-3 ${SCROLL_MARGIN} ${
                        now ? `border-transparent ${REVIEW_RING}` : "border-[#E0D9D1]"
                      }`
                    : "min-w-0"
                }
              >
                <span
                  className={`inline-block rounded-full bg-[#E3F4FB] font-medium text-[#00607F] ${s.pill} text-xs`}
                >
                  {r.label}
                </span>
                {now && (
                  <span className="ml-2 inline-block align-middle">
                    <ReviewingNow />
                  </span>
                )}
                <div
                  data-ticket-bubble
                  className={`mt-2 border ${s.bubble} ${MSE_SURFACE}`}
                >
                  <p className={`${s.body} whitespace-pre-wrap break-words text-foreground`}>
                    <MarkedText pieces={pieces} />
                  </p>
                  {r.note.english !== null && (
                    <p
                      className={`mt-2 border-t border-border pt-2 ${s.body} whitespace-pre-wrap break-words text-muted-foreground`}
                    >
                      {r.note.text}
                    </p>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        </>
      )}
      {!diffOnly && (
      <div
        className={`mt-3 ${
          review
            ? // Each response is a card of its own, so the ring around the one being reviewed has an edge to follow.
              `flex flex-col gap-3 ${side ? "md:grid md:grid-cols-2" : ""}`
            : side
              ? "flex flex-col md:grid md:grid-cols-2 md:gap-4"
              : "flex flex-col"
        }`}
      >
        {shown.map((n, i) => {
          const now = isNow(n.label, shown.length === 1);
          return (
          <div
            key={n.id}
            data-testid="ticket-response"
            data-jump-id={n.id}
            data-reviewing={now ? "true" : undefined}
            className={`min-w-0 ${SCROLL_MARGIN} rounded-xl ${
              review
                ? `border bg-white p-3 transition-shadow motion-reduce:transition-none ${
                    now ? `border-transparent ${REVIEW_RING}` : "border-[#E0D9D1]"
                  }`
                : i === 0
                  ? ""
                  : side
                    ? "mt-3 border-t border-dotted border-border pt-3 md:mt-0 md:border-l md:border-t-0 md:pl-4 md:pt-0"
                    : "mt-3 border-t border-dotted border-border pt-3"
            }`}
          >
            <span
              className={`inline-block rounded-full bg-[#E3F4FB] font-medium text-[#00607F] ${s.pill} text-xs`}
            >
              {responses.identical
                ? "Response 1 and Response 2"
                : merged
                  ? "Response"
                  : n.label}
            </span>
            {now && (
              <span className="ml-2 inline-block align-middle">
                <ReviewingNow />
              </span>
            )}
            {merged && (
              <span className="ml-2 text-xs text-muted-foreground">
                {SIMILAR_SHOWING}
              </span>
            )}
            <div
              data-ticket-bubble
              className={`mt-2 border ${s.bubble} ${MSE_SURFACE}`}
            >
              <p
                data-find-text
                className={`${s.body} whitespace-pre-wrap break-words text-foreground`}
              >
                {n.english ?? n.text}
              </p>
              {n.english !== null && (
                <p
                  data-find-text
                  className={`mt-2 border-t border-border pt-2 ${s.body} whitespace-pre-wrap break-words text-muted-foreground`}
                >
                  {n.text}
                </p>
              )}
            </div>
          </div>
          );
        })}
      </div>
      )}
      {merged && (
        <button
          type="button"
          data-testid="ticket-similar-diff-toggle"
          onClick={() => setShowDiff((v) => !v)}
          className="mt-3 cursor-pointer text-sm text-[#00607F] underline outline-none focus-visible:ring-2 focus-visible:ring-secondary"
        >
          {showDiff ? SIMILAR_HIDE_DIFF : SIMILAR_SEE_DIFF}
        </button>
      )}
      {shown.some((n) => n.english !== null) && (
        <p
          data-testid="ticket-responses-footer"
          className="mt-3 text-xs text-muted-foreground"
        >
          {RESPONSES_FOOTER}
        </p>
      )}
    </section>
  );
}

/**
 * The file a message carried, drawn from the item's own data: a picture, a video or a voice note. A picture or video
 * is shown as it is, with no description. A voice note shows its transcript under the player, the English first and
 * the original under it. A file with no data (or one that cannot be drawn, or fails to load) keeps the old line.
 */
function MessageMedia({ media, s }: { media: TicketMedia; s: Spacing }) {
  const [failed, setFailed] = useState(false);
  const src = failed ? null : media.inlineSrc;
  const transcript = media.transcript;
  const first = media.transcriptEnglish ?? transcript;
  const second = media.transcriptEnglish !== null ? transcript : null;
  return (
    <>
      {src === null && (
        <p
          data-testid="ticket-media"
          className="mt-1 inline-block rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"
        >
          {MEDIA_LABEL[media.kind]} · cannot be played here
        </p>
      )}
      {src !== null && media.kind === "image" && (
        // eslint-disable-next-line @next/next/no-img-element -- a file kept in the item itself: the optimiser must not copy it
        <img
          data-testid="ticket-media-image"
          src={src}
          alt="Picture sent in the chat"
          onError={() => setFailed(true)}
          className="mt-2 max-h-80 max-w-full rounded-md"
        />
      )}
      {src !== null && media.kind === "video" && (
        <video
          data-testid="ticket-media-video"
          src={src}
          controls
          preload="metadata"
          onError={() => setFailed(true)}
          className="mt-2 max-h-80 max-w-full rounded-md"
        />
      )}
      {src !== null && media.kind === "audio" && (
        <audio
          data-testid="ticket-media-audio"
          src={src}
          controls
          preload="none"
          onError={() => setFailed(true)}
          className="mt-2 w-full"
        />
      )}
      {first !== null && (
        <div
          data-testid="ticket-media-transcript"
          className="mt-2 rounded-md bg-muted px-2 py-1.5"
        >
          <p className="text-xs font-medium text-muted-foreground">
            Transcript (automatic)
          </p>
          <p
            data-find-text
            className={`mt-1 ${s.body} whitespace-pre-wrap break-words text-foreground`}
          >
            {first}
          </p>
          {second !== null && (
            <p
              data-find-text
              className={`mt-2 border-t border-border pt-2 ${s.body} whitespace-pre-wrap break-words text-muted-foreground`}
            >
              {second}
            </p>
          )}
        </div>
      )}
    </>
  );
}

/** An automated message longer than this folds to a few lines until opened. */
const LONG_AUTOMATED_CHARS = 280;

function Message({
  m,
  find,
  s,
}: {
  m: TicketMessage;
  find: string;
  s: Spacing;
}) {
  // The translation reads first and the original sits underneath. A placeholder has no translation.
  const translated = !m.placeholder && m.english !== null;
  const main = translated ? m.english : m.text;
  const original = translated ? m.text : null;
  // Broadcasts and other automated messages can run to a whole page. They fold
  // to three lines (with the original language tucked away too) until opened.
  const [open, setOpen] = useState(false);
  const foldable =
    m.who === "automated" && (main ?? "").length > LONG_AUTOMATED_CHARS;
  // A hit inside the folded part could not be drawn or scrolled to, so find
  // keeps any message holding the typed words open.
  const needle = find.trim().toLowerCase();
  const holdsFind =
    needle.length >= MIN_FIND_LENGTH &&
    shownTexts(m).some((t) => t.toLowerCase().includes(needle));
  const folded = foldable && !open && !holdsFind;
  // Staff replies and automated messages sit to the right and the user to the
  // left, all the same width, but only where there is room: on a phone every
  // bubble takes nearly the full width.
  const align = m.who === "user" ? "md:mr-auto" : "md:ml-auto";
  // Chat-style corners: the one nearest the sender is squarer. The user's message
  // and the nurse's reply carry an equally faint outline; an automated message is
  // only dashed, so it reads as the system talking rather than a person.
  const surface =
    m.who === "user"
      ? "rounded-2xl rounded-bl-md border-border bg-[#F8F6F2] noora:bg-[#F8F6F2] noora:border-[#383838]/15"
      : m.who === "mse"
        ? MSE_SURFACE
        : "rounded-2xl rounded-br-md border-dashed border-[#C9C3BB] bg-transparent noora:bg-transparent noora:border-[#C9C3BB]";
  return (
    <div className={`max-w-full md:max-w-[78%] ${align}`}>
      <div data-ticket-bubble className={`border ${s.bubble} ${surface}`}>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{m.label}</span>
          {m.atIst ? ` · ${hourMinute(m.atIst)}` : ""}
        </p>
        {/* A file with no words of its own is drawn as the note below, not as "[Audio message]". */}
        {!(m.media && m.placeholder) && (
          <p
            data-find-text
            className={`mt-1 ${s.body} whitespace-pre-wrap break-words ${
              m.placeholder ? "italic text-muted-foreground" : "text-foreground"
            } ${folded ? "line-clamp-3" : ""}`}
          >
            {main}
          </p>
        )}
        {m.media && <MessageMedia media={m.media} s={s} />}
        {original && !folded && (
          <p
            data-find-text
            className={`mt-2 border-t border-border pt-2 ${s.body} whitespace-pre-wrap break-words text-muted-foreground`}
          >
            {original}
          </p>
        )}
        {foldable && !holdsFind && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="mt-1 inline-flex min-h-6 items-center noora:max-md:min-h-11 cursor-pointer text-sm text-secondary underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded"
          >
            {open ? "Show less" : "Read more"}
          </button>
        )}
      </div>
      {m.tags.length > 0 && (
        <ul
          aria-label="Tags"
          className={`mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground ${
            m.who === "user" ? "" : "justify-end"
          }`}
        >
          {m.tags.map((t) => (
            <li key={t} className="inline-flex items-center gap-1">
              <TagIcon ai={isAiTag(t)} />
              {t}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A robot for a tag the pipeline added, a stethoscope for one a person added. */
function TagIcon({ ai }: { ai: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      data-tag-icon={ai ? "ai" : "person"}
      className="h-3.5 w-3.5 shrink-0 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.8]"
    >
      {ai ? (
        <>
          <rect x="5" y="8" width="14" height="10" rx="3" />
          <path d="M12 4v4M9 13h.01M15 13h.01" />
        </>
      ) : (
        <>
          <path d="M6 3v6a4 4 0 0 0 8 0V3M10 13v3a4 4 0 0 0 8 0v-2" />
          <circle cx="18" cy="12" r="2" />
        </>
      )}
    </svg>
  );
}
