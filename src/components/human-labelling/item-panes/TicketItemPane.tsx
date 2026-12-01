"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
} from "react";
import { NOORA_CARD } from "../noora";
import type { TicketDensity } from "@/hooks/useTicketDensity";
import { scrollToTopOfParent } from "@/lib/scrollToTopOfParent";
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
  const ticket = parseTicket(payload, metadata);
  const [showEnglish, setShowEnglish] = useState(true);
  const openedRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const flags = useTicketViewFlags();
  // Which timeline step was last asked for. A fold that holds its message opens itself.
  const [jump, setJump] = useState<{ id: string; n: number } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const hashRead = useRef(false);
  const landing = ticket?.landsOnOpened ?? false;
  const nameOf = (payload as { name?: unknown } | null)?.name;
  const ticketKey = itemKey ?? (typeof nameOf === "string" ? nameOf : "");
  // A ticket with candidate responses always opens with its "Ticket opened"
  // section at the top and the earlier messages folded above it, whatever was
  // scrolled to on the ticket before it or on this one before. Moving to another
  // ticket is the only thing that does it again, never a re-draw of the same one.
  useLayoutEffect(() => {
    if (!landing || !openedRef.current) return;
    scrollToTopOfParent(openedRef.current, OPENED_TOP_GAP);
  }, [landing, ticketKey]);
  const steps = ticket?.steps;
  const goToStep = useCallback((step: TicketStep) => {
    if (!step.targetId) return;
    setJump((j) => ({ id: step.targetId as string, n: (j?.n ?? 0) + 1 }));
    setAnnouncement(
      `Jumped to ${step.label.toLowerCase()}, ${dayAndTime(step.at)}`,
    );
    // The address names the step, so a link to this view can be shared or reloaded onto it.
    try {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}#${HASH_KEY}=${step.key}`,
      );
    } catch {
      /* a page that cannot change its address still jumps */
    }
  }, []);
  // Scroll to it, light it, and hand focus to it so a screen reader reads where it landed.
  useEffect(() => {
    if (!jump) return;
    // A fold that holds the message was opened while drawing, so it is here by now.
    const el = findJumpTarget(rootRef.current, jump.id);
    if (!el) return;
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
    const m = new RegExp(`${HASH_KEY}=([a-z-]+)`).exec(window.location.hash);
    const step = m ? steps.find((t) => t.key === m[1]) : undefined;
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
          key={landing ? `earlier-${ticketKey}` : undefined}
          events={ticket.earlier}
          word="earlier"
          openFor={jump}
          showEnglish={showEnglish}
          firstResponse={firstResponse}
          s={s}
        />
        <Pill
          className={PILL_BLUE}
          s={s}
          innerRef={openedRef}
          testId="ticket-opened"
          jumpId="opened"
        >
          Ticket opened
          {ticket.openedAt ? ` · ${dayAndTime(ticket.openedAt)} IST` : ""}
        </Pill>
        <Events
          events={ticket.during}
          showEnglish={showEnglish}
          firstResponse={firstResponse}
          s={s}
        />
        <Pill className={PILL_GREEN} s={s} jumpId="closed">
          Ticket closed
          {ticket.closedAt ? ` · ${dayAndTime(ticket.closedAt)} IST` : ""}
        </Pill>
        <FoldedEvents
          key={landing ? `later-${ticketKey}` : undefined}
          events={ticket.later}
          word="later"
          openFor={jump}
          showEnglish={showEnglish}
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

function Pill({
  className,
  s,
  children,
  innerRef,
  testId,
  jumpId,
}: {
  className: string;
  s: Spacing;
  children: React.ReactNode;
  innerRef?: Ref<HTMLDivElement>;
  testId?: string;
  /** What a timeline step names to scroll here. */
  jumpId?: string;
}) {
  return (
    <div
      ref={innerRef}
      data-testid={testId}
      data-jump-id={jumpId}
      className="flex scroll-mt-20 justify-center rounded-xl"
    >
      <span
        className={`inline-flex items-center rounded-full border text-xs font-medium ${s.pill} ${className}`}
      >
        {children}
      </span>
    </div>
  );
}

/** Messages from before the ticket opened or after it closed, kept out of the way until asked for. */
function FoldedEvents({
  events,
  word,
  openFor,
  showEnglish,
  firstResponse,
  s,
}: {
  events: TicketEvent[];
  word: "earlier" | "later";
  /** The event a timeline step has just asked for. This fold opens when it holds it. */
  openFor: { id: string; n: number } | null;
  showEnglish: boolean;
  firstResponse: TicketNote | null;
  s: Spacing;
}) {
  const [open, setOpen] = useState(false);
  const topButton = useRef<HTMLButtonElement>(null);
  // Opened from here, while drawing, so the message is there by the time the page scrolls to it.
  const [openedFor, setOpenedFor] = useState(0);
  if (
    openFor &&
    openFor.n !== openedFor &&
    events.some((e) => e.id === openFor.id)
  ) {
    setOpenedFor(openFor.n);
    setOpen(true);
  }
  if (events.length === 0) return null;
  const n = events.length;
  const label = `${open ? "Hide" : "Show"} ${n} ${word} message${n === 1 ? "" : "s"}`;
  const buttonClass = `w-full noora:min-h-11 noora:md:min-h-0 rounded-xl border border-dashed border-border text-sm text-muted-foreground hover:bg-muted/50 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 noora:rounded-lg noora:border-outline-variant noora:text-secondary noora:hover:bg-primary-container noora:focus-visible:ring-secondary ${s.fold}`;
  return (
    <div className={s.stack}>
      <button
        ref={topButton}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={buttonClass}
      >
        {label}
      </button>
      {open && (
        <>
          <Events
            events={events}
            showEnglish={showEnglish}
            firstResponse={firstResponse}
            s={s}
          />
          {/* The same button at the far end, so a long run can be put away
              without scrolling back up to its start. */}
          <button
            type="button"
            aria-expanded
            onClick={() => {
              setOpen(false);
              // Bring the top button back into view, so the reader is not left
              // somewhere further down the ticket than where they were.
              topButton.current?.scrollIntoView?.({ block: "nearest" });
            }}
            className={buttonClass}
          >
            {label}
          </button>
        </>
      )}
    </div>
  );
}

function Events({
  events,
  showEnglish,
  firstResponse,
  s,
}: {
  events: TicketEvent[];
  showEnglish: boolean;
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
          <div key={`${e.kind}-${e.ts}-${i}`} className={s.stack}>
            {heading}
            <div data-jump-id={e.id} className="scroll-mt-20 rounded-xl">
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
                  className={`rounded-xl border ${s.bubble} ${PILL_AMBER} bg-amber-50 dark:bg-amber-500/10 noora:rounded-xl`}
                >
                  <p className={`${s.body} font-semibold`}>
                    {e.label} · {hourMinute(e.atIst)}
                  </p>
                  <p
                    className={`mt-1 ${s.body} whitespace-pre-wrap break-words`}
                  >
                    {e.text}
                  </p>
                </div>
              ) : (
                <Message m={e} showEnglish={showEnglish} s={s} />
              )}
            </div>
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
        className={`rounded-xl border border-border ${s.bubble} ${MSE_SURFACE} noora:rounded-xl noora:border-outline-variant`}
      >
        <p className="text-xs">
          <span className="font-medium text-foreground">{note.label}</span>
        </p>
        <p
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
  s,
}: {
  m: TicketMessage;
  showEnglish: boolean;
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
  const folded = foldable && !open;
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
        className={`rounded-xl border border-border ${s.bubble} ${surface} noora:rounded-xl noora:border-outline-variant`}
      >
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{m.label}</span>
          {m.atIst ? ` · ${hourMinute(m.atIst)}` : ""}
        </p>
        {/* A file with no words of its own is drawn as the note below, not as "[Audio message]". */}
        {!(m.media && m.placeholder) && (
          <p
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
            className={`mt-2 border-t border-border pt-2 ${s.body} whitespace-pre-wrap break-words text-muted-foreground`}
          >
            {original}
          </p>
        )}
        {foldable && (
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
