"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { toast } from "sonner";
import { Tooltip } from "@/components/Tooltip";
import { reportError } from "@/lib/reportError";
import {
  dayAndTime,
  hourMinute,
  ticketTitle,
  type Ticket,
  type TicketStep,
} from "@/lib/ticketView";

/** Where the reader is in the job, and the two ways to move. Absent for a reviewer, whose page header carries them. */
export type TicketNav = {
  /** Position in the job, counting from 1. */
  position: number;
  total: number;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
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

/** The label a case detail is shown under. */
function factLabel(label: string): string {
  return label === "Condition area" ? "Area" : label;
}

const QUIET_BUTTON =
  "inline-flex min-h-10 items-center gap-2 rounded-md px-3 text-xs text-foreground transition-colors hover:bg-muted/60 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 disabled:cursor-not-allowed disabled:opacity-40 noora:min-h-11 noora:md:min-h-10 noora:hover:bg-surface-container noora:focus-visible:ring-secondary";

const ICON_BUTTON =
  "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted/60 outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 disabled:cursor-not-allowed disabled:opacity-40 noora:h-11 noora:w-11 noora:md:h-8 noora:md:w-8 noora:hover:bg-surface-container noora:focus-visible:ring-secondary";

const CHIP =
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium";

/** The part of a ticket's id a rater can read out: the first eight characters of a long id. */
function shortId(id: string): string {
  const shown = ticketTitle(id);
  return shown.startsWith("Ticket ") ? shown.slice("Ticket ".length) : shown;
}

/**
 * Everything about a ticket that stays on the screen while its messages scroll:
 * how to move between tickets, find in the chat, the ticket's name and flags,
 * the case details, the timeline and the legend for the colours below it.
 */
export function TicketBand({
  ticket,
  ticketId,
  nav,
  find,
  onJump,
}: {
  ticket: Ticket;
  /** The ticket's own id, copied by the chip. */
  ticketId: string;
  nav?: TicketNav;
  /** Absent in the classic view, which has no find. */
  find?: TicketFind;
  /** Absent in the classic view, where the steps are plain text. */
  onJump?: (step: TicketStep) => void;
}) {
  const title = ticket.title || ticketTitle(ticketId) || "Ticket";
  return (
    <div
      data-testid="ticket-band"
      className="md:sticky md:top-0 md:z-20 -mx-4 md:-mx-6 bg-background px-4 pb-2 md:px-6 md:shadow-[0_3px_8px_-3px_rgba(56,56,56,0.22)] noora:bg-surface-lowest"
    >
      <div className="flex min-h-10 flex-wrap items-center gap-1 pt-1 md:pt-2">
        {nav && <NavButtons nav={nav} />}
        {find?.open ? (
          <FindField find={find} />
        ) : (
          <>
            <span className="flex-1" />
            {find && (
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
            )}
          </>
        )}
        {ticketId && <IdChip id={ticketId} />}
      </div>
      <h2 className="line-clamp-2 text-base font-semibold leading-snug text-foreground">
        {title}
      </h2>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Flags ticket={ticket} />
        <CaseDetails ticket={ticket} />
      </div>
      <Timeline ticket={ticket} onJump={onJump} />
    </div>
  );
}

function NavButtons({ nav }: { nav: TicketNav }) {
  return (
    <>
      <Tooltip content="Previous ticket" position="bottom">
        <button
          type="button"
          aria-label="Previous"
          onClick={nav.onPrev}
          disabled={!nav.hasPrev}
          className={ICON_BUTTON}
        >
          <Svg size={16}>
            <path d="M15 6l-6 6 6 6" />
          </Svg>
        </button>
      </Tooltip>
      <span
        data-testid="ticket-position"
        className="whitespace-nowrap px-1 text-xs tabular-nums text-muted-foreground"
      >
        Ticket {nav.position} of {nav.total}
      </span>
      <Tooltip content="Next ticket" position="bottom">
        <button
          type="button"
          aria-label="Next"
          onClick={nav.onNext}
          disabled={!nav.hasNext}
          className={ICON_BUTTON}
        >
          <Svg size={16}>
            <path d="M9 6l6 6-6 6" />
          </Svg>
        </button>
      </Tooltip>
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
      className="ml-2 flex min-w-0 flex-1 items-center justify-end"
    >
      <div className="flex w-full max-w-[220px] items-center gap-1.5 border-b-2 border-secondary px-1 text-sm">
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
          className="min-w-0 flex-1 bg-transparent py-2 text-sm text-foreground outline-none [&::-webkit-search-cancel-button]:hidden"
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

/** The ticket's id as a small chip. One click copies the whole id. */
function IdChip({ id }: { id: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(id);
      toast.success("Ticket ID copied");
    } catch (error) {
      reportError("Copying the ticket ID failed", error);
      toast.error("Could not copy the ticket ID");
    }
  };
  return (
    <Tooltip content="Copy the ticket ID" position="bottom">
      <button
        type="button"
        data-testid="ticket-id-chip"
        aria-label={`Copy ticket ID ${id}`}
        onClick={copy}
        className={`${QUIET_BUTTON} font-mono`}
      >
        {shortId(id)}
        <Svg size={14}>
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15V6a2 2 0 0 1 2-2h9" />
        </Svg>
      </button>
    </Tooltip>
  );
}

/** Emergency, escalated and probed, drawn only for the ones that apply. */
function Flags({ ticket }: { ticket: Ticket }) {
  const { emergency, escalated, probed } = ticket.flags;
  if (!emergency && !escalated && !probed) return null;
  return (
    <ul aria-label="Flags" className="flex flex-wrap gap-1.5">
      {emergency && (
        <li>
          <Tooltip content="Marked as an emergency" position="bottom">
            <span
              data-testid="flag-emergency"
              tabIndex={0}
              className={`${CHIP} bg-[#FDE8F0] text-[#B3125A] outline-none focus-visible:ring-2 focus-visible:ring-secondary`}
            >
              <Svg size={15}>
                <path d="M12 3l9 16H3z" />
                <path d="M12 10v4M12 17h.01" />
              </Svg>
              Emergency
            </span>
          </Tooltip>
        </li>
      )}
      {escalated && (
        <li>
          <Tooltip
            content={
              escalated.toMedicalOfficer
                ? "Sent to a Medical Officer"
                : "Escalated inside the team"
            }
            position="bottom"
          >
            <span
              data-testid="flag-escalated"
              tabIndex={0}
              className={`${CHIP} bg-[#FEF1D8] text-[#7A4B00] outline-none focus-visible:ring-2 focus-visible:ring-secondary`}
            >
              <Svg size={15}>
                <path d="M12 3v12M7 8l5-5 5 5M5 21h14" />
              </Svg>
              Escalated · {hourMinute(escalated.at)}
            </span>
          </Tooltip>
        </li>
      )}
      {probed && (
        <li>
          <Tooltip content="The MSE asked a question" position="bottom">
            <span
              data-testid="flag-probed"
              tabIndex={0}
              className={`${CHIP} bg-[#E3F4FB] text-[#00607F] outline-none focus-visible:ring-2 focus-visible:ring-secondary`}
            >
              <Svg size={15}>
                <circle cx="12" cy="12" r="9" />
                <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01" />
              </Svg>
              Probed
            </span>
          </Tooltip>
        </li>
      )}
    </ul>
  );
}

function CaseDetails({ ticket }: { ticket: Ticket }) {
  if (ticket.facts.length === 0) return null;
  return (
    <section aria-label="Case details" data-tutorial="item-details">
      <ul className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
        {ticket.facts.map((f) => (
          <li key={f.label}>
            <span className="text-muted-foreground">{factLabel(f.label)} </span>
            <span className="font-medium text-foreground">
              {f.label === "Condition area"
                ? f.value.replace(/_/g, " ")
                : f.value}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Timeline({
  ticket,
  onJump,
}: {
  ticket: Ticket;
  onJump?: (step: TicketStep) => void;
}) {
  if (ticket.steps.length === 0) return null;
  // The chat already names the day the ticket opened, so a step shows only its time, and adds the day when it is a different one.
  const firstDay = ticket.steps[0].at.slice(0, 10);
  const shownAt = (at: string) =>
    at.slice(0, 10) === firstDay ? hourMinute(at) : dayAndTime(at);
  return (
    <section
      aria-label="Ticket timeline"
      className="mt-1.5 border-t border-border pt-1.5"
    >
      <ol className="flex flex-wrap items-center gap-x-0.5">
        {ticket.steps.map((step, i) => {
          const body = (
            <span className="block text-xs leading-snug">
              <span className="text-muted-foreground">{step.label} </span>
              <span className="font-medium text-foreground">
                {shownAt(step.at)}
              </span>
              {step.note && (
                <span className="text-muted-foreground"> · {step.note}</span>
              )}
            </span>
          );
          return (
            <li key={step.key} className="flex items-center gap-1">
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
                <span className="inline-flex min-h-7 items-center px-2">{body}</span>
              )}
              {/* The chevron belongs to the step before it, so a wrapped line never starts with one. */}
              {i < ticket.steps.length - 1 && (
                <span aria-hidden className="text-[#A89E91]">
                  <Svg size={14}>
                    <path d="M9 6l6 6-6 6" />
                  </Svg>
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
