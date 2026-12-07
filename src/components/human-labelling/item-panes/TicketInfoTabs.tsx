"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Tooltip } from "@/components/Tooltip";
import type { Ticket, TicketFact, TicketPanelNote } from "@/lib/ticketView";

const HIDDEN_KEY = "calibrate:ticket-info-hidden";

/** Starts open, and stays however the rater last left it in this browser. */
function readHidden(): boolean {
  try {
    return window.localStorage.getItem(HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5 shrink-0 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.8]"
    >
      {children}
    </svg>
  );
}

/** The case details the tab shows. Area and language are chips above the tabs, so they are not repeated. */
const FIXED_FACTS = ["Condition area", "Language"];

const FACT_ICON: Record<string, ReactNode> = {
  State: (
    <>
      <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  "Expected due date": (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M8 3v4M16 3v4" />
    </>
  ),
  "Time until due": (
    <>
      <path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9" />
    </>
  ),
};

/** Trimester, baby age and anything else that is about the person. */
const PERSON_ICON = (
  <>
    <circle cx="12" cy="5" r="2" />
    <path d="M12 8v7M9 21l3-6 3 6M8 11h8" />
  </>
);

/** The notes a tab shows: the English summary when there is one, else the original. */
export function summaryNotes(panel: TicketPanelNote[]): TicketPanelNote[] {
  const english = panel.filter((n) => n.label === "Summarized query (English)");
  return english.length > 0
    ? english
    : panel.filter((n) => n.label === "Summarized query");
}

export function profileNotes(panel: TicketPanelNote[]): TicketPanelNote[] {
  return panel.filter((n) => n.label === "Profile summary");
}

export function caseFacts(facts: TicketFact[]): TicketFact[] {
  return facts.filter((f) => !FIXED_FACTS.includes(f.label));
}

type TabId = "details" | "summary" | "profile";

/**
 * The three small panels under the band: the case details, the summary of what
 * the user asked and what is known about them. A tab with nothing to show is
 * not drawn, and with none the strip is not drawn at all. The arrow at the end
 * of the strip hides the panel to give the chat more room, and the choice is
 * kept in this browser. The panel is short and scrolls inside itself.
 */
export function TicketInfoTabs({ ticket }: { ticket: Ticket }) {
  const facts = caseFacts(ticket.facts);
  const summary = summaryNotes(ticket.panel);
  const profile = profileNotes(ticket.panel);
  const tabs = (
    [
      facts.length > 0 && {
        id: "details" as TabId,
        label: "Case details",
        icon: (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5M12 8h.01" />
          </>
        ),
      },
      summary.length > 0 && {
        id: "summary" as TabId,
        label: "Full chat summary",
        icon: (
          <>
            <path d="M7 3h7l4 4v14H7z" />
            <path d="M14 3v4h4M10 12h5M10 16h5" />
          </>
        ),
      },
      profile.length > 0 && {
        id: "profile" as TabId,
        label: "Profile",
        icon: (
          <>
            <circle cx="12" cy="8" r="3.5" />
            <path d="M5 20a7 7 0 0 1 14 0" />
          </>
        ),
      },
    ] as const
  ).filter(Boolean) as { id: TabId; label: string; icon: ReactNode }[];

  const [picked, setPicked] = useState<TabId>("details");
  const [hidden, setHidden] = useState(readHidden);
  if (tabs.length === 0) return null;
  // Case details first; when it is not there the first tab that is.
  const active = tabs.some((t) => t.id === picked) ? picked : tabs[0].id;

  const remember = (next: boolean) => {
    setHidden(next);
    try {
      window.localStorage.setItem(HIDDEN_KEY, next ? "1" : "0");
    } catch {
      // Not remembered; it still works for this visit.
    }
  };
  const choose = (id: TabId) => {
    setPicked(id);
    if (hidden) remember(false);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = tabs.findIndex((t) => t.id === active);
    const to =
      e.key === "ArrowRight"
        ? (at + 1) % tabs.length
        : e.key === "ArrowLeft"
          ? (at - 1 + tabs.length) % tabs.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? tabs.length - 1
              : -1;
    if (to < 0) return;
    e.preventDefault();
    choose(tabs[to].id);
    document.getElementById(`ticket-tab-${tabs[to].id}`)?.focus();
  };

  const notes = active === "summary" ? summary : profile;
  const arrowLabel = hidden ? "Show details" : "Hide details";
  return (
    <section
      aria-label="Ticket information"
      data-tutorial="job-summary"
      data-testid="ticket-info"
      className="mt-1.5 border-t border-border pt-1"
    >
      <div className="flex items-center gap-2">
        <div
          role="tablist"
          aria-label="Ticket information"
          onKeyDown={onKeyDown}
          className="flex min-w-0 flex-1 gap-1 overflow-x-auto"
        >
          {tabs.map((t) => {
            const on = t.id === active && !hidden;
            return (
              <button
                key={t.id}
                id={`ticket-tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={t.id === active}
                aria-controls="ticket-tabpanel"
                tabIndex={t.id === active ? 0 : -1}
                onClick={() => choose(t.id)}
                className={`inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-foreground/30 noora:min-h-11 noora:md:min-h-8 noora:focus-visible:ring-secondary ${
                  on
                    ? "bg-muted text-foreground noora:bg-primary-container noora:text-secondary"
                    : "text-muted-foreground hover:bg-muted/60 noora:hover:bg-surface-container"
                }`}
              >
                <Svg>{t.icon}</Svg>
                {t.label}
              </button>
            );
          })}
        </div>
        <Tooltip content={arrowLabel} position="left">
          <button
            type="button"
            data-testid="ticket-info-toggle"
            aria-label={arrowLabel}
            aria-expanded={!hidden}
            onClick={() => remember(!hidden)}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md bg-sky-100 text-[#00607F] outline-none transition-colors hover:bg-sky-200 focus-visible:ring-2 focus-visible:ring-secondary noora:bg-primary-container noora:text-secondary noora:max-md:h-11 noora:max-md:w-11"
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="h-4 w-4 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]"
            >
              <path d={hidden ? "M6 9l6 6 6-6" : "M6 15l6-6 6 6"} />
            </svg>
          </button>
        </Tooltip>
      </div>
      {!hidden && (
        <div
          id="ticket-tabpanel"
          role="tabpanel"
          aria-labelledby={`ticket-tab-${active}`}
          data-testid="ticket-tabpanel"
          // Focusable, so someone using a keyboard can scroll a long text. Never taller than about three lines.
          tabIndex={0}
          className="mt-1 max-h-[4.5rem] overflow-y-auto overscroll-contain text-xs leading-snug outline-none focus-visible:ring-2 focus-visible:ring-foreground/30"
        >
          {active === "details" ? (
            <ul className="flex flex-wrap gap-x-4 gap-y-1">
              {facts.map((f) => (
                <li key={f.label} className="inline-flex items-center gap-1.5">
                  <span className="text-muted-foreground">
                    <Svg>{FACT_ICON[f.label] ?? PERSON_ICON}</Svg>
                  </span>
                  <span className="text-muted-foreground">{f.label}</span>
                  <span className="font-medium text-foreground">{f.value}</span>
                </li>
              ))}
            </ul>
          ) : (
            notes.map((n, i) => (
              <p
                key={`${n.label}-${i}`}
                className="whitespace-pre-wrap break-words text-foreground"
              >
                {n.text}
              </p>
            ))
          )}
        </div>
      )}
    </section>
  );
}
