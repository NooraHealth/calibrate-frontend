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
import { NOORA_CARD } from "../noora";
import type { TicketDensity } from "@/hooks/useTicketDensity";
import { scrollToTopOfParent } from "@/lib/scrollToTopOfParent";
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
import {
  dayAndTime,
  dayHeading,
  hourMinute,
  parseTicket,
  type Ticket,
  type TicketEvent,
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
  "bg-muted/40 noora:border-transparent noora:bg-secondary-container";

/** Said once, above the first candidate response. It must not say where either response came from. */
export const RESPONSE_COMPARISON_NOTE =
  "There are two responses to review for this query.";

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
    root: "space-y-4 pt-4 md:pt-6",
    stack: "space-y-3",
    box: "px-4 py-3",
    bubble: "px-4 py-3",
    fold: "px-3 py-2",
    pill: "px-3 py-1",
    body: "text-sm",
  },
  compact: {
    root: "space-y-2 pt-2 md:pt-3",
    stack: "space-y-1.5",
    box: "px-3 py-2",
    bubble: "px-3 py-1.5",
    fold: "px-3 py-1",
    pill: "px-2.5 py-0.5",
    body: "text-[13px] leading-5",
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
}: {
  payload: unknown;
  metadata?: { key: string; value: string }[] | null;
  density?: TicketDensity;
  /** Which ticket this is. Moving to another one is what resets the folds and the scroll. Falls back to the ticket's name. */
  itemKey?: string;
}) {
  const ticket = useMemo(
    () => parseTicket(payload, metadata),
    [payload, metadata],
  );
  const [showEnglish, setShowEnglish] = useState(true);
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
    scrollToTopOfParent(openedRef.current, OPENED_TOP_GAP);
  }, [landing, ticketKey]);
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
            ? "Ticket closed"
            : `Message ${n} of ${marks.length}`;
      jumpTo(id, null, said);
    },
    [jumpTo, order],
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
        findRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [classic, order, goToMessage]);
  // Every place the words appear, one entry each, so a message holding them twice is two stops.
  const hits = useMemo(
    () => (ticket ? findOccurrences(ticket, query, showEnglish) : []),
    [ticket, query, showEnglish],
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
    if (ticket) goToHit(findOccurrences(ticket, value, showEnglish), 0);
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
  }, [query, current?.id, current?.nth, jump?.n, showEnglish]); // eslint-disable-line react-hooks/exhaustive-deps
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

  const allEvents = [...ticket.earlier, ...ticket.during, ...ticket.later];
  const hasTranslation = allEvents.some(
    (e) => e.kind === "message" && e.english !== null,
  );
  // The comparison line goes above the first candidate response only, wherever
  // in the ticket it falls.
  const firstResponse =
    allEvents.find(
      (e): e is TicketNote => e.kind === "note" && e.variant === "response",
    ) ?? null;

  return (
    <div
      ref={rootRef}
      className={s.root}
      data-testid="ticket-pane"
      data-density={density}
    >
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <TicketFacts ticket={ticket} s={s} />
      <TicketSteps
        ticket={ticket}
        s={s}
        onJump={flags.classic ? undefined : goToStep}
      />
      {!flags.classic && (
        <FindBar
          inputRef={findRef}
          query={query}
          count={hits.length}
          cursor={Math.min(cursor, Math.max(hits.length - 1, 0))}
          onType={typeQuery}
          onStep={(d) => goToHit(hits, cursor + d)}
          onClear={() => typeQuery("")}
        />
      )}
      {hasTranslation && (
        <div className="flex justify-end">
          <button
            type="button"
            role="switch"
            aria-checked={showEnglish}
            onClick={() => setShowEnglish((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-full noora:rounded-lg noora:min-h-11 noora:md:min-h-0 border border-border bg-background px-3 py-1.5 text-sm text-foreground hover:bg-muted/50 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 noora:border-outline-variant noora:focus-visible:ring-secondary ${
              showEnglish
                ? "noora:border-transparent noora:bg-primary-container noora:text-on-primary-container"
                : "noora:bg-surface-lowest"
            }`}
          >
            English translation
            <span className="font-medium text-muted-foreground noora:text-current">
              {showEnglish ? "On" : "Off"}
            </span>
          </button>
        </div>
      )}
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
          showEnglish={showEnglish}
          find={query}
          firstResponse={firstResponse}
          s={s}
        />
        <Pill
          className={PILL_BLUE}
          s={s}
          innerRef={openedRef}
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
          showEnglish={showEnglish}
          find={query}
          firstResponse={firstResponse}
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
          Ticket closed
          {ticket.closedAt ? ` · ${dayAndTime(ticket.closedAt)} IST` : ""}
        </Pill>
        <FoldedEvents
          events={ticket.later}
          word="later"
          open={laterOpen}
          onHide={() => {
            setLaterOpen(false);
            foldButton("later")?.scrollIntoView?.({ block: "nearest" });
          }}
          showEnglish={showEnglish}
          find={query}
          firstResponse={firstResponse}
          s={s}
        />
      </div>
      <p
        data-testid="ticket-version"
        className="pb-2 text-center text-[11px] text-muted-foreground"
      >
        Ticket view {nooraVersionLabel()}
      </p>
      {!flags.classic && (
        <p
          data-testid="ticket-keys"
          className="-mt-1 pb-2 text-center text-[11px] text-muted-foreground"
        >
          j and k move between messages, f finds in the chat, the arrow keys
          change the case
        </p>
      )}
      {flags.debug && (
        <dl
          data-testid="ticket-debug"
          className="rounded-lg border border-dashed border-border p-2 text-[11px] text-muted-foreground"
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

/** The box that finds words in the chat, with the count and the steps between matches. */
function FindBar({
  inputRef,
  query,
  count,
  cursor,
  onType,
  onStep,
  onClear,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  query: string;
  count: number;
  cursor: number;
  onType: (value: string) => void;
  onStep: (direction: 1 | -1) => void;
  onClear: () => void;
}) {
  const searching = query.trim().length >= MIN_FIND_LENGTH;
  const stepClass =
    "rounded-lg border border-border bg-background px-2.5 py-1 text-sm text-foreground hover:bg-muted/50 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 noora:min-h-11 noora:md:min-h-0 noora:border-outline-variant noora:focus-visible:ring-secondary";
  return (
    <div
      role="search"
      aria-label="Find in chat"
      className="sticky top-0 z-10 flex flex-wrap items-center gap-2 bg-background py-2 shadow-[0_1px_0_0_var(--border)]"
    >
      <input
        ref={inputRef}
        type="search"
        value={query}
        aria-label="Find in chat"
        placeholder="Find in chat (f)"
        onChange={(e) => onType(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onStep(e.shiftKey ? -1 : 1);
          } else if (e.key === "Escape" && query) {
            e.preventDefault();
            onClear();
          }
        }}
        className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 noora:min-h-11 noora:md:min-h-0 noora:border-outline-variant noora:bg-surface-lowest noora:focus-visible:ring-secondary"
      />
      <span
        aria-live="polite"
        className="min-w-[4.5rem] text-sm text-muted-foreground"
      >
        {searching
          ? count === 0
            ? "No matches"
            : `${cursor + 1} of ${count}`
          : ""}
      </span>
      <button
        type="button"
        aria-label="Previous match"
        disabled={count === 0}
        onClick={() => onStep(-1)}
        className={stepClass}
      >
        ↑
      </button>
      <button
        type="button"
        aria-label="Next match"
        disabled={count === 0}
        onClick={() => onStep(1)}
        className={stepClass}
      >
        ↓
      </button>
    </div>
  );
}

function TicketFacts({ ticket, s }: { ticket: Ticket; s: Spacing }) {
  if (ticket.facts.length === 0) return null;
  return (
    <section
      aria-label="Case details"
      data-tutorial="item-details"
      className={`rounded-xl border border-border bg-muted/20 ${s.box} ${NOORA_CARD} noora:bg-surface-low`}
    >
      <h3 className={`text-sm font-semibold text-foreground noora:text-[15px]`}>
        Case details
      </h3>
      <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
        {ticket.facts.map((f) => (
          <div key={f.label}>
            <dt className="text-xs text-muted-foreground">
              {f.label === "Condition area" ? "Area" : f.label}
            </dt>
            <dd className="text-sm font-medium text-foreground">
              {f.label === "Condition area"
                ? f.value.replace(/_/g, " ")
                : f.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function TicketSteps({
  ticket,
  s,
  onJump,
}: {
  ticket: Ticket;
  s: Spacing;
  /** Absent in the classic view, where the steps are plain text. */
  onJump?: (step: TicketStep) => void;
}) {
  if (ticket.steps.length === 0) return null;
  return (
    <section
      aria-label="Ticket timeline"
      className={`rounded-xl border border-border bg-muted/20 ${s.box} ${NOORA_CARD} noora:bg-surface-low`}
    >
      <h3 className={`text-sm font-semibold text-foreground noora:text-[15px]`}>
        Ticket timeline
      </h3>
      <ol className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-3">
        {ticket.steps.map((step, i) => (
          <li key={step.key} className="flex items-center gap-2">
            {(() => {
              const body = (
                <>
                  <span className="block text-xs text-muted-foreground">
                    {step.label}
                  </span>
                  <span className="block text-sm font-medium text-foreground">
                    {dayAndTime(step.at)}
                  </span>
                  {step.note && (
                    <span className="block text-xs text-muted-foreground">
                      {step.note}
                    </span>
                  )}
                </>
              );
              if (!onJump || !step.targetId) return <span>{body}</span>;
              return (
                <button
                  type="button"
                  data-testid={`ticket-step-${step.key}`}
                  aria-label={`Jump to ${step.label.toLowerCase()}, ${dayAndTime(step.at)}`}
                  onClick={() => onJump(step)}
                  className="cursor-pointer rounded-lg px-2 py-1 text-left transition-colors hover:bg-muted/60 outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 noora:min-h-11 noora:md:min-h-0 noora:hover:bg-primary-container noora:focus-visible:ring-secondary"
                >
                  {body}
                </button>
              );
            })()}
            {/* The arrow belongs to the step before it, so a wrapped line never starts with one. */}
            {i < ticket.steps.length - 1 && (
              <span aria-hidden className="text-muted-foreground">
                ›
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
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
      className="flex scroll-mt-20 justify-center rounded-xl"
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
  showEnglish,
  find,
  firstResponse,
  s,
}: {
  events: TicketEvent[];
  word: "earlier" | "later";
  open: boolean;
  onHide: () => void;
  showEnglish: boolean;
  find: string;
  firstResponse: TicketNote | null;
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
        showEnglish={showEnglish}
        find={find}
        firstResponse={firstResponse}
        s={s}
      />
      {word === "later" && hide}
    </div>
  );
}

function Events({
  events,
  showEnglish,
  find,
  firstResponse,
  s,
}: {
  events: TicketEvent[];
  showEnglish: boolean;
  /** What the reader is finding; a message holding it is never folded. */
  find: string;
  firstResponse: TicketNote | null;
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
        const heading = startsDay[i] ? (
          <p className="text-center text-xs text-muted-foreground">
            {dayHeading(e.atIst)}
          </p>
        ) : null;
        return (
          <div
            key={`${e.kind}-${e.ts}-${i}`}
            data-jump-id={e.id}
            className={`${s.stack} scroll-mt-20 rounded-xl`}
          >
            {heading}
            {e.kind === "escalation" ? (
              <Pill className={PILL_AMBER} s={s}>
                {e.toMedicalOfficer
                  ? "Escalated to a Medical Officer (internal)"
                  : "Escalated (internal)"}
                {` · ${hourMinute(e.atIst)}`}
              </Pill>
            ) : e.kind === "note" && e.variant === "response" ? (
              <ResponseBubble
                note={e}
                comparison={e === firstResponse}
                s={s}
              />
            ) : e.kind === "note" ? (
              <div
                data-ticket-bubble
                className={`rounded-xl border ${s.bubble} ${PILL_AMBER} bg-amber-50 dark:bg-amber-500/10 noora:rounded-xl`}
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
              <Message m={e} showEnglish={showEnglish} find={find} s={s} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * A candidate response, drawn as an outgoing message: on the nurse's side, in the
 * nurse's colour, narrower than the pane. It has no time and no amber box. The
 * comparison line sits above the first one so a reader knows what they are
 * comparing. On a phone it takes the full width, like every other bubble.
 */
function ResponseBubble({
  note,
  comparison,
  s,
}: {
  note: TicketNote;
  comparison: boolean;
  s: Spacing;
}) {
  return (
    <div
      data-testid="ticket-response"
      className="max-w-full md:max-w-[75%] md:ml-auto"
    >
      {comparison && (
        <p
          data-testid="ticket-response-comparison"
          className="mb-2 text-xs text-muted-foreground"
        >
          {RESPONSE_COMPARISON_NOTE}
        </p>
      )}
      <div
        data-ticket-bubble
        className={`rounded-xl border border-border ${s.bubble} ${MSE_SURFACE} noora:rounded-xl noora:border-outline-variant`}
      >
        <p className="text-xs">
          <span className="font-medium text-foreground">{note.label}</span>
        </p>
        <p
          data-find-text
          className={`mt-1 ${s.body} whitespace-pre-wrap break-words text-foreground`}
        >
          {note.text}
        </p>
      </div>
    </div>
  );
}

/** An automated message longer than this folds to a few lines until opened. */
const LONG_AUTOMATED_CHARS = 280;

function Message({
  m,
  showEnglish,
  find,
  s,
}: {
  m: TicketMessage;
  showEnglish: boolean;
  find: string;
  s: Spacing;
}) {
  // With the translation on it reads first and the original sits underneath;
  // with it off only the original shows. A placeholder has no translation.
  const translated = showEnglish && !m.placeholder && m.english !== null;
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
    shownTexts(m, showEnglish).some((t) => t.toLowerCase().includes(needle));
  const folded = foldable && !open && !holdsFind;
  // Staff replies sit to the right and the user to the left, but only
  // where there is room: on a phone every bubble takes nearly the full width.
  const align = m.who === "mse" ? "md:ml-auto" : "md:mr-auto";
  // Material 3 chat roles: what the user wrote on a clean surface, the nurse's
  // reply on a brand-blue container, and automated messages on a neutral one.
  const surface =
    m.who === "user"
      ? "bg-background noora:bg-surface-lowest"
      : m.who === "mse"
        ? MSE_SURFACE
        : "bg-muted/20 noora:bg-surface-lowest";
  return (
    <div className={`max-w-full md:max-w-[88%] ${align}`}>
      <div
        data-ticket-bubble
        className={`rounded-xl border border-border ${s.bubble} ${surface} noora:rounded-xl noora:border-outline-variant`}
      >
        <p className="text-xs text-muted-foreground">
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
        {m.media && (
          <p
            data-testid="ticket-media"
            className="mt-1 inline-block rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"
          >
            {MEDIA_LABEL[m.media.kind]} · cannot be played here
          </p>
        )}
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
      {(m.tags.length > 0 || m.emergencyTag) && (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {m.tags.map((t) => (
            <span
              key={t}
              className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
            >
              {t}
            </span>
          ))}
          {m.emergencyTag && (
            <span
              className={`rounded-full border px-2 py-0.5 text-xs ${PILL_AMBER} noora:bg-[#FDE8F0] noora:font-medium noora:text-[#B3125A]`}
            >
              Marked as emergency
            </span>
          )}
        </div>
      )}
    </div>
  );
}
