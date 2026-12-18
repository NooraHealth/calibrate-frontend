"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { toast } from "sonner";
import { Tooltip } from "@/components/Tooltip";
import { reportError } from "@/lib/reportError";
import {
  dayAndTime,
  dayMonth,
  gapLabel,
  hourMinute,
  ticketTitle,
  type Ticket,
  type TicketStep,
  istToMs,
} from "@/lib/ticketView";
import { conditionName } from "@/lib/conditionAreas";
import { TicketInfoTabs } from "./TicketInfoTabs";

/**
 * Where the reader is in the job, and the two ways to move. The Overview line
 * of the band draws them, right-aligned beside the find button.
 */
export type TicketNav = {
  /** Position in the job, counting from 1. */
  position: number;
  total: number;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  /** The ticket's full ID, which the copy button beside "Ticket n of N" puts on the clipboard. Absent: no button. */
  ticketId?: string;
};

export type TicketFind = {
  inputRef: RefObject<HTMLInputElement | null>;
  open: boolean;
  query: string;
  /** How many places the words appear, and which one the reader is on (from 0). */
  count: number;
  cursor: number;
  searching: boolean;
  onOpen: () => void;
  onClose: () => void;
  onType: (value: string) => void;
  onStep: (direction: 1 | -1) => void;
};

const ICON =
  "h-[18px] w-[18px] shrink-0 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.8]";

function Svg({ children, size }: { children: ReactNode; size?: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={ICON}
      style={size ? { width: size, height: size } : undefined}
    >
      {children}
    </svg>
  );
}

const ICON_BUTTON =
  "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted/60 outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 disabled:cursor-not-allowed disabled:opacity-40 noora:h-11 noora:w-11 noora:md:h-8 noora:md:w-8 noora:hover:bg-surface-container noora:focus-visible:ring-secondary";

const CHIP =
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium";

/** The small heading that names each part of the band. */
const SECTION_LABEL = "text-xs font-semibold tracking-wide text-muted-foreground";

/** Puts the ticket's full ID on the clipboard and says so. A copy the browser refuses changes nothing on screen. */
async function copyTicketId(id: string) {
  try {
    await navigator.clipboard.writeText(id);
    toast.success("Ticket ID copied");
  } catch (error) {
    reportError("Copying the ticket ID failed", error);
  }
}

const COPY_ICON = (
  <>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V6a2 2 0 0 1 2-2h9" />
  </>
);

/** A small clipboard button beside "Ticket n of N" that copies the ticket's full ID. */
function CopyTicketIdButton({ id }: { id: string }) {
  return (
    <Tooltip content="Copy ticket ID" position="bottom">
      <button
        type="button"
        data-testid="copy-ticket-id-band"
        aria-label="Copy ticket ID"
        onClick={() => copyTicketId(id)}
        className={`${ICON_BUTTON} ml-1`}
      >
        <Svg size={16}>{COPY_ICON}</Svg>
      </button>
    </Tooltip>
  );
}

/**
 * The ticket's ID as a chip, in the calm head of the review page. It shows the
 * short form a rater can read out ("Ticket" and the first eight characters of a
 * long ID) and a click copies the whole ID.
 */
function TicketIdChip({ id }: { id: string }) {
  const shown = ticketTitle(id);
  return (
    <Tooltip content="Copy ticket ID" position="bottom" className="flex min-w-0">
      <button
        type="button"
        data-testid="ticket-id-chip"
        aria-label={`${shown}, copy ticket ID`}
        onClick={() => copyTicketId(id)}
        className="inline-flex h-11 max-w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg bg-[#F1ECE6] px-2.5 text-[12.5px] tabular-nums text-[#5E5A56] outline-none transition-colors hover:bg-[#E6DFD7] hover:text-[#383838] focus-visible:ring-2 focus-visible:ring-[#00607F] motion-reduce:transition-none md:h-8"
      >
        <span className="truncate">{shown}</span>
        <Svg size={14}>{COPY_ICON}</Svg>
      </button>
    </Tooltip>
  );
}

/** Previous and next arrows around "Ticket n of N". */
function TicketSwitcher({ nav }: { nav: TicketNav }) {
  return (
    <div
      role="group"
      aria-label="Switch ticket"
      className="flex items-center gap-1"
    >
      <Tooltip content="Previous ticket" position="bottom">
        <button
          type="button"
          data-testid="ticket-prev"
          aria-label="Previous ticket"
          disabled={!nav.hasPrev}
          onClick={nav.onPrev}
          className={ICON_BUTTON}
        >
          <Svg size={16}>
            <path d="m15 18-6-6 6-6" />
          </Svg>
        </button>
      </Tooltip>
      <span className="whitespace-nowrap text-xs font-medium tabular-nums text-foreground">
        Ticket {nav.position} of {nav.total}
      </span>
      {nav.ticketId && <CopyTicketIdButton id={nav.ticketId} />}
      <Tooltip content="Next ticket" position="bottom">
        <button
          type="button"
          data-testid="ticket-next"
          aria-label="Next ticket"
          disabled={!nav.hasNext}
          onClick={nav.onNext}
          className={ICON_BUTTON}
        >
          <Svg size={16}>
            <path d="m9 18 6-6-6-6" />
          </Svg>
        </button>
      </Tooltip>
    </div>
  );
}

/**
 * Everything about a ticket that stays on the screen while its messages scroll:
 * the area, language and flags as chips, find in the chat, the timeline with
 * the time between its steps, a few small tabs of case information, and the
 * legend for the colours below it.
 *
 * With `compact` it is the calm head of the review page instead: the ticket's
 * ID and find, what the user first wrote as the title, one line of facts and
 * flags, and the timeline and tabs folded behind "Case details".
 */
export function TicketBand({
  ticket,
  find,
  onJump,
  nav,
  compact,
  ticketKey,
}: {
  ticket: Ticket;
  /** Absent when the band is shown on its own, with no job around it. */
  nav?: TicketNav;
  /** Absent in the classic view, which has no find. */
  find?: TicketFind;
  /** Absent in the classic view, where the steps are plain text. */
  onJump?: (step: TicketStep) => void;
  /** The head of the review page: no ticket switcher (the page's top bar has it), and the timeline and tabs open from "Case details". */
  compact?: boolean;
  /** Which ticket this is, so "Case details" closes again on the next one. Left out, the ID in `nav` says it, else the ticket itself. Only read with `compact`. */
  ticketKey?: string;
}) {
  const hasChips = hasAnyChip(ticket);
  return (
    <div
      data-testid="ticket-band"
      data-tutorial="item-details"
      className={`md:sticky md:top-0 md:z-20 -mx-4 md:-mx-6 bg-background px-4 md:px-6 ${
        // The review page's head sits on the page, with a hairline under it and no card of its own.
        compact
          ? "border-b border-[#E0D9D1] pb-3"
          : "pb-0 md:shadow-[0_3px_8px_-3px_rgba(56,56,56,0.22)] noora:bg-surface-lowest"
      }`}
    >
      {compact ? (
        <CompactHead
          ticket={ticket}
          find={find}
          onJump={onJump}
          ticketId={nav?.ticketId}
          resetKey={ticketKey ?? nav?.ticketId ?? ticket}
        />
      ) : (
        <>
          {(hasChips || find || nav) && (
            <section
              aria-label="Overview"
              className="flex min-h-9 flex-nowrap items-center gap-3 pt-2"
            >
              <h3 className={`${SECTION_LABEL} flex-none`}>Overview</h3>
              {hasChips && <Chips ticket={ticket} onJump={onJump} />}
              <div className="ml-auto flex flex-none items-center gap-1">
                {nav && <TicketSwitcher nav={nav} />}
                {nav && find && (
                  <span aria-hidden className="mx-1 h-5 w-px bg-border" />
                )}
                {find && <FindControl find={find} />}
              </div>
            </section>
          )}
          <Timeline ticket={ticket} onJump={onJump} />
          <TicketInfoTabs ticket={ticket} />
        </>
      )}
    </div>
  );
}

/** Find in the chat: a button until it is opened, then the field in its place. */
function FindControl({ find }: { find: TicketFind }) {
  if (find.open) return <FindField find={find} />;
  return (
    <Tooltip content="Find in chat" position="bottom">
      <button
        type="button"
        data-testid="ticket-find-open"
        aria-label="Find in chat"
        onClick={find.onOpen}
        className={ICON_BUTTON}
      >
        <Svg size={16}>
          <circle cx="11" cy="11" r="6" />
          <path d="M20 20l-4.5-4.5" />
        </Svg>
      </button>
    </Tooltip>
  );
}

/**
 * The head of a ticket on the review page. The first row holds the ticket's ID
 * and find, then comes what the user first wrote, then one line with where the
 * ticket is from, what it is about and its language, the flags, and the link
 * that opens the timeline and the tabs of case information.
 */
function CompactHead({
  ticket,
  find,
  onJump,
  ticketId,
  resetKey,
}: {
  ticket: Ticket;
  find?: TicketFind;
  onJump?: (step: TicketStep) => void;
  ticketId?: string;
  /** Changes when the reader moves to another ticket. */
  resetKey: unknown;
}) {
  const detailsId = useId();
  const [open, setOpen] = useState(false);
  // Case details start closed on every ticket. Put back while drawing, so the
  // next ticket never shows the last one's open panel for a frame.
  const [seenKey, setSeenKey] = useState(resetKey);
  if (seenKey !== resetKey) {
    setSeenKey(resetKey);
    setOpen(false);
  }
  const facts = [
    { id: "country", text: ticket.country },
    { id: "area", text: areaOf(ticket) },
    { id: "language", text: ticket.language },
  ].filter((f) => f.text);
  return (
    <>
      <div className="pb-2.5 pt-1">
        <div className="flex min-h-11 min-w-0 items-center gap-2">
          {ticketId && <TicketIdChip id={ticketId} />}
          <span className="flex-1" />
          {find && <FindControl find={find} />}
        </div>
        {ticket.title && (
          <h2
            data-testid="ticket-title"
            className="mb-2.5 mt-1 break-words text-[19px] font-semibold leading-[1.3] text-[#383838] [text-wrap:balance] md:text-[22px]"
          >
            {ticket.title}
          </h2>
        )}
        {/* The link keeps its place at the right while the facts and flags wrap beside it; on a phone it has a line of its own. */}
        <div
          data-testid="ticket-meta"
          className="flex flex-col gap-y-1 text-[13.5px] text-[#5E5A56] md:flex-row md:items-start md:gap-x-2.5"
        >
          <div className="flex min-h-7 min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-2 empty:hidden">
            {facts.map((f, i) => (
              <span
                key={f.id}
                className="inline-flex min-w-0 items-center gap-2.5"
              >
                {i > 0 && (
                  <span
                    aria-hidden
                    className="h-[3px] w-[3px] flex-none rounded-full bg-[#B9B2A8]"
                  />
                )}
                <span data-testid={`meta-${f.id}`} className="break-words">
                  {f.text}
                </span>
                {i < facts.length - 1 && <span className="sr-only">, </span>}
              </span>
            ))}
            {hasAnyFlag(ticket) && (
              <Chips ticket={ticket} onJump={onJump} flagsOnly />
            )}
          </div>
          <button
            type="button"
            data-testid="case-details-toggle"
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={() => setOpen((o) => !o)}
            className="inline-flex min-h-11 flex-none cursor-pointer items-center self-start whitespace-nowrap rounded text-[13.5px] font-medium text-[#00607F] underline underline-offset-[3px] outline-none hover:text-[#004A63] focus-visible:ring-2 focus-visible:ring-[#00607F] md:ml-auto md:min-h-7 md:min-w-[7.75rem] md:justify-end"
          >
            {open ? "Hide case details" : "Case details"}
          </button>
        </div>
      </div>
      {open && (
        <div
          id={detailsId}
          data-testid="case-details"
          className="mt-3 rounded-xl border border-[#E0D9D1] bg-white px-5 py-[18px]"
        >
          <Timeline ticket={ticket} onJump={onJump} inCard />
          <TicketInfoTabs ticket={ticket} inCard />
        </div>
      )}
    </>
  );
}

/** The find field, opened in place of the empty space in the top row. */
function FindField({ find }: { find: TicketFind }) {
  const { inputRef, onClose } = find;
  // Opening it hands the keyboard to the field, so typing starts straight away.
  useEffect(() => {
    inputRef.current?.focus();
  }, [inputRef]);
  const stepClass =
    "inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 disabled:cursor-not-allowed disabled:opacity-40 noora:md:h-8 noora:hover:bg-surface-container noora:focus-visible:ring-secondary";
  return (
    <div
      role="search"
      aria-label="Find in chat"
      className="flex w-[340px] max-w-[65%] shrink-0 items-center justify-end"
    >
      <div className="flex w-full max-w-[320px] items-center gap-1.5 border-b-2 border-secondary px-1 text-sm">
        <Svg size={15}>
          <circle cx="11" cy="11" r="6" />
          <path d="M20 20l-4.5-4.5" />
        </Svg>
        <input
          ref={inputRef}
          type="search"
          value={find.query}
          aria-label="Find in chat"
          placeholder="Find"
          onChange={(e) => find.onType(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              find.onStep(e.shiftKey ? -1 : 1);
            } else if (e.key === "Escape") {
              e.preventDefault();
              // The first Escape clears the words, the next puts the field away.
              if (find.query) find.onType("");
              else onClose();
            }
          }}
          className="min-w-[6rem] flex-1 bg-transparent py-2 text-sm text-foreground outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        <span
          aria-live="polite"
          className="whitespace-nowrap text-xs tabular-nums text-muted-foreground"
        >
          {find.searching
            ? find.count === 0
              ? "No matches"
              : `${find.cursor + 1} of ${find.count}`
            : ""}
        </span>
        <button
          type="button"
          aria-label="Previous match"
          disabled={find.count === 0}
          onClick={() => find.onStep(-1)}
          className={stepClass}
        >
          <Svg size={16}>
            <path d="M6 15l6-6 6 6" />
          </Svg>
        </button>
        <button
          type="button"
          aria-label="Next match"
          disabled={find.count === 0}
          onClick={() => find.onStep(1)}
          className={stepClass}
        >
          <Svg size={16}>
            <path d="M6 9l6 6 6-6" />
          </Svg>
        </button>
        <button
          type="button"
          aria-label="Close find"
          onClick={onClose}
          className={stepClass}
        >
          <Svg size={14}>
            <path d="M6 6l12 12M18 6L6 18" />
          </Svg>
        </button>
      </div>
    </div>
  );
}

const AREA_CHIP = "bg-[#E2F3EC] text-[#00634A]";
const LANGUAGE_CHIP = "bg-[#F1E8FB] text-[#5B2A86]";

/** The condition area in plain words, by the same names the list of cases and its filter use. */
function areaOf(ticket: Ticket): string {
  const fact = ticket.facts.find((f) => f.label === "Condition area");
  return fact ? conditionName(fact.value) : "";
}

function hasAnyFlag(ticket: Ticket): boolean {
  const { emergency, escalated, probed } = ticket.flags;
  return !!(emergency || escalated || probed);
}

function hasAnyChip(ticket: Ticket): boolean {
  return !!(ticket.country || areaOf(ticket) || ticket.language || hasAnyFlag(ticket));
}

/**
 * Country, area, language, emergency, escalated and probed, drawn only for the ones that apply, on one line that scrolls sideways.
 * With `flagsOnly` it is the last three alone, which wrap with the line they sit in: the head of the review page writes the rest as plain text.
 */
function Chips({
  ticket,
  onJump,
  flagsOnly = false,
}: {
  ticket: Ticket;
  onJump?: (step: TicketStep) => void;
  flagsOnly?: boolean;
}) {
  const { emergency, escalated, probed } = ticket.flags;
  // The probed chip stands for a step on the timeline, so a click on it goes to that question.
  const step = ticket.steps.find((t) => t.key === "probed" && t.targetId);
  const probeJump =
    onJump && step ? { step, go: () => onJump(step) } : undefined;
  const area = areaOf(ticket);
  const chip = (
    testId: string,
    tone: string,
    tip: string,
    icon: ReactNode,
    text: string,
    jump?: { step: TicketStep; go: () => void },
  ) => {
    const inner = (
      <>
        <Svg size={15}>{icon}</Svg>
        {text}
      </>
    );
    // On the review page a chip is 28px tall, and one that can be pressed takes a thumb-sized area on a phone without growing.
    const review = flagsOnly
      ? ` min-h-7${jump ? " relative max-md:before:absolute max-md:before:inset-x-0 max-md:before:-inset-y-2 max-md:before:content-['']" : ""}`
      : "";
    const classes = `${CHIP} whitespace-nowrap ${tone} outline-none focus-visible:ring-2 focus-visible:ring-secondary${review}`;
    return (
      <li key={testId} className="shrink-0">
        <Tooltip content={tip} position="bottom">
          {jump ? (
            <button
              type="button"
              data-testid={`ticket-step-${jump.step.key}`}
              aria-label={`Jump to ${jump.step.label.toLowerCase()}, ${dayAndTime(jump.step.at)}`}
              onClick={jump.go}
              className={`${classes} cursor-pointer`}
            >
              {inner}
            </button>
          ) : (
            <span data-testid={testId} tabIndex={0} className={classes}>
              {inner}
            </span>
          )}
        </Tooltip>
      </li>
    );
  };
  return (
    <ul
      aria-label="Flags"
      className={
        flagsOnly
          ? "flex min-w-0 flex-wrap items-center gap-1.5"
          : "flex min-w-0 flex-initial flex-nowrap items-center gap-1.5 overflow-x-auto"
      }
    >
      {!flagsOnly &&
        ticket.country &&
        chip(
          "chip-country",
          "bg-[#EAF0F4] text-[#2C5568]",
          "Country",
          <>
            <circle cx="12" cy="12" r="10" />
            <path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" />
          </>,
          ticket.country,
        )}
      {!flagsOnly &&
        area &&
        chip(
          "chip-area",
          AREA_CHIP,
          "Condition area",
          <>
            <path d="M6 3v6a4 4 0 0 0 8 0V3M10 13v3a4 4 0 0 0 8 0v-2" />
            <circle cx="18" cy="12" r="2" />
          </>,
          area,
        )}
      {!flagsOnly &&
        ticket.language &&
        chip(
          "chip-language",
          LANGUAGE_CHIP,
          "Language",
          <>
            <path d="M4 5h9M8.5 3v2M6 5c.5 3.5 3 6 6 7M11 5c-.5 3-3 6-7 8" />
            <path d="m12 20 4.5-10L21 20M13.7 16.5h5.6" />
          </>,
          ticket.language,
        )}
      {emergency &&
        chip(
          "flag-emergency",
          "bg-[#FBE3EC] text-[#8F1745]",
          "A message on this ticket carries the emergency tag",
          <>
            <path d="M12 3 2 20h20Z" />
            <path d="M12 10v4M12 17h.01" />
          </>,
          "Emergency",
        )}
      {escalated &&
        chip(
          "flag-escalated",
          "bg-[#FEF1D8] text-[#7A4B00]",
          escalated.toMedicalOfficer
            ? "Sent to a Medical Officer"
            : "Escalated inside the team",
          <path d="M7 17 17 7M7 7h10v10" />,
          hourMinute(escalated.at) ? `Escalated · ${hourMinute(escalated.at)}` : "Escalated",
        )}
      {probed &&
        chip(
          "flag-probed",
          "bg-[#E3F4FB] text-[#00607F]",
          "The MSE asked a question",
          <>
            <path d="M4 5h16v11H10l-4 4v-4H4z" />
            <path d="M10 9.5a2 2 0 1 1 3 1.7c-.6.3-1 .7-1 1.3M12 14.3h.01" />
          </>,
          "Probed",
          probeJump,
        )}
    </ul>
  );
}

/** The icon each timeline step is drawn with. Its name is in the hover text and the spoken label. */
const STEP_ICON: Record<string, ReactNode> = {
  opened: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="m10 8 6 4-6 4Z" />
    </>
  ),
  escalated: <path d="M7 17 17 7M7 7h10v10" />,
  // A speech bubble with a question mark: the MSE asked the user something.
  probed: (
    <>
      <path d="M4 5h16v11H10l-4 4v-4H4z" />
      <path d="M10 9.5a2 2 0 1 1 3 1.7c-.6.3-1 .7-1 1.3M12 14.3h.01" />
    </>
  ),
  closed: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
};

function Timeline({
  ticket,
  onJump,
  inCard = false,
}: {
  ticket: Ticket;
  onJump?: (step: TicketStep) => void;
  /** Inside the case details card: no rule above it, and the steps wrap. */
  inCard?: boolean;
}) {
  // The line holds the steps that have an icon: opened, escalated, probed and closed. The first reply is not drawn.
  // A step whose time cannot be read has no place on the line.
  const steps = ticket.steps.filter(
    (t) => t.key in STEP_ICON && !Number.isNaN(istToMs(t.at)),
  );
  if (steps.length === 0) return null;
  return (
    <section
      aria-label="Ticket timeline"
      className={
        inCard
          ? "flex flex-wrap items-center gap-x-3 gap-y-1"
          : "mt-1.5 flex items-center gap-3 border-t border-border pt-2.5"
      }
    >
      <h3 className={SECTION_LABEL}>Timeline</h3>
      <ol
        className={
          inCard
            ? "flex min-w-0 flex-wrap items-center gap-y-1"
            : "flex min-w-0 flex-nowrap items-center overflow-x-auto"
        }
      >
        {steps.map((step, i) => {
          const body = (
            <span className="inline-flex items-center gap-1.5 text-xs leading-snug">
              <span className="text-muted-foreground">
                <Svg size={16}>{STEP_ICON[step.key]}</Svg>
              </span>
              <span className="sr-only">{step.label} </span>
              <span className="inline-flex items-baseline gap-1.5 leading-tight">
                <span className="font-medium tabular-nums text-foreground">
                  {hourMinute(step.at)}
                </span>
                <span className="text-xs font-medium text-[#4A4A4A]">
                  {dayMonth(step.at)}
                </span>
              </span>
            </span>
          );
          const next = steps[i + 1];
          return (
            <li key={step.key} className="flex shrink-0 items-center">
              <Tooltip content={step.label} position="bottom">
                {onJump && step.targetId ? (
                  <button
                    type="button"
                    data-testid={`ticket-step-${step.key}`}
                    aria-label={`Jump to ${step.label.toLowerCase()}, ${dayAndTime(step.at)}`}
                    onClick={() => onJump(step)}
                    className="inline-flex min-h-7 cursor-pointer items-center rounded-md px-2 text-left transition-colors hover:bg-muted/60 outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 noora:min-h-11 noora:md:min-h-7 noora:hover:bg-surface-container noora:focus-visible:ring-secondary"
                  >
                    {body}
                  </button>
                ) : (
                  <span className="inline-flex min-h-7 items-center px-2">
                    {body}
                  </span>
                )}
              </Tooltip>
              {/* The line to the next step carries how long it took to get there. */}
              {next && (
                <span
                  data-testid={`ticket-gap-${step.key}`}
                  className="mx-3.5 inline-flex items-center gap-1 text-xs tabular-nums text-muted-foreground"
                >
                  <span aria-hidden className="h-px w-3 bg-[#A89E91]" />
                  {gapLabel(step.at, next.at)}
                  <span aria-hidden className="h-px w-3 bg-[#A89E91]" />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const LEGEND = [
  {
    name: "User",
    swatch: "border-[#CFC7BD] bg-white",
  },
  {
    name: "MSE",
    swatch: "border-[#BFE6F5] bg-[#E3F4FB]",
  },
  {
    name: "Automated",
    swatch: "border-dashed border-[#A89E91] bg-[#EFEAE3]",
  },
  {
    name: "Internal note",
    swatch: "border-[#F3D9A0] bg-[#FEF1D8]",
  },
] as const;

/** What each message colour below the band means. */
export function Legend() {
  return (
    <ul
      aria-label="Message colours"
      className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
    >
      {LEGEND.map((l) => (
        <li key={l.name} className="flex items-center gap-1.5">
          <i
            aria-hidden
            className={`inline-block h-3 w-4 rounded-md border ${l.swatch}`}
          />
          {l.name}
        </li>
      ))}
    </ul>
  );
}

/** Keeps a ref's element height in a CSS variable, so jumps leave room under the band. */
export function useBandHeight(
  bandHost: RefObject<HTMLElement | null>,
  name: string,
  /** Anything that means the band was drawn anew, so it is looked for again. */
  drawn: unknown,
) {
  const last = useRef(0);
  useEffect(() => {
    const host = bandHost.current;
    const band = host?.querySelector<HTMLElement>("[data-testid=ticket-band]");
    if (!host || !band) return;
    const apply = () => {
      const h = band.offsetHeight;
      if (h === last.current) return;
      last.current = h;
      host.style.setProperty(name, `${h}px`);
    };
    apply();
    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(apply);
    watcher.observe(band);
    return () => watcher.disconnect();
  }, [bandHost, name, drawn]);
}
