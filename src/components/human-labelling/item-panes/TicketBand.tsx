"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { toast } from "sonner";
import { Tooltip } from "@/components/Tooltip";
import { reportError } from "@/lib/reportError";
import {
  dayAndTime,
  dayMonth,
  gapLabel,
  hourMinute,
  type Ticket,
  type TicketStep,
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

/**
 * A small clipboard button beside "Ticket n of N" that copies the ticket's full
 * ID. A copy the browser refuses changes nothing on screen.
 */
function CopyTicketIdButton({ id }: { id: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(id);
      toast.success("Ticket ID copied");
    } catch (error) {
      reportError("Copying the ticket ID failed", error);
    }
  };
  return (
    <Tooltip content="Copy ticket ID" position="bottom">
      <button
        type="button"
        data-testid="copy-ticket-id-band"
        aria-label="Copy ticket ID"
        onClick={copy}
        className={`${ICON_BUTTON} ml-1`}
      >
        <Svg size={16}>
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15V6a2 2 0 0 1 2-2h9" />
        </Svg>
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
 */
export function TicketBand({
  ticket,
  find,
  onJump,
  nav,
}: {
  ticket: Ticket;
  /** Absent when the band is shown on its own, with no job around it. */
  nav?: TicketNav;
  /** Absent in the classic view, which has no find. */
  find?: TicketFind;
  /** Absent in the classic view, where the steps are plain text. */
  onJump?: (step: TicketStep) => void;
}) {
  const hasChips = hasAnyChip(ticket);
  return (
    <div
      data-testid="ticket-band"
      data-tutorial="item-details"
      className="md:sticky md:top-0 md:z-20 -mx-4 md:-mx-6 bg-background px-4 pb-0 md:px-6 md:shadow-[0_3px_8px_-3px_rgba(56,56,56,0.22)] noora:bg-surface-lowest"
    >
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
            {find?.open ? (
              <FindField find={find} />
            ) : (
              find && (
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
              )
            )}
          </div>
        </section>
      )}
      <Timeline ticket={ticket} onJump={onJump} />
      <TicketInfoTabs ticket={ticket} />
    </div>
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

function hasAnyChip(ticket: Ticket): boolean {
  const { emergency, escalated, probed } = ticket.flags;
  return !!(ticket.country || areaOf(ticket) || ticket.language || emergency || escalated || probed);
}

/** Country, area, language, emergency, escalated and probed, drawn only for the ones that apply, on one line that scrolls sideways. */
function Chips({
  ticket,
  onJump,
}: {
  ticket: Ticket;
  onJump?: (step: TicketStep) => void;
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
    const classes = `${CHIP} whitespace-nowrap ${tone} outline-none focus-visible:ring-2 focus-visible:ring-secondary`;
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
      className="flex min-w-0 flex-initial flex-nowrap items-center gap-1.5 overflow-x-auto"
    >
      {ticket.country &&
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
      {area &&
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
      {ticket.language &&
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
          `Escalated · ${hourMinute(escalated.at)}`,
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
}: {
  ticket: Ticket;
  onJump?: (step: TicketStep) => void;
}) {
  // The line holds the steps that have an icon: opened, escalated, probed and closed. The first reply is not drawn.
  const steps = ticket.steps.filter((t) => t.key in STEP_ICON);
  if (steps.length === 0) return null;
  return (
    <section
      aria-label="Ticket timeline"
      className="mt-1.5 flex items-center gap-3 border-t border-border pt-2.5"
    >
      <h3 className={SECTION_LABEL}>Timeline</h3>
      <ol className="flex min-w-0 flex-nowrap items-center overflow-x-auto">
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
