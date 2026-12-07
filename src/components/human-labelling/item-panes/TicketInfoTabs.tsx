"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import type { Ticket, TicketFact, TicketPanelNote } from "@/lib/ticketView";

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.8]"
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

const TAB_ICONS: Record<TabId, ReactNode> = {
  details: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  summary: (
    <>
      <path d="M7 3h7l4 4v14H7z" />
      <path d="M14 3v4h4M10 12h5M10 16h5" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
};

const TAB_LABELS: Record<TabId, string> = {
  details: "Case details",
  summary: "Full chat summary",
  profile: "Profile",
};

const TAB_ORDER: TabId[] = ["details", "summary", "profile"];

/** The band's own colour: the open tab wears it, and the panel starts from it so the two read as one. */
const TAB_BG = "bg-background noora:bg-surface-lowest";
/** The panel fades from the band's colour towards the chat's, and stops short of it. */
const PANEL_BG =
  "bg-linear-to-b from-background to-[#F5F3F0] noora:from-surface-lowest noora:to-[#F5F3F0]";

/**
 * The three small panels under the band: the case details, the summary of what
 * the user asked and what is known about them. All three tabs are always
 * drawn, like the tabs of a browser: the open one is joined to its panel and
 * the others sit lower on the strip. A tab with nothing in it says "None"
 * instead of going missing. The panel is short and scrolls inside itself.
 */
export function TicketInfoTabs({ ticket }: { ticket: Ticket }) {
  const facts = caseFacts(ticket.facts);
  const summary = summaryNotes(ticket.panel);
  const profile = profileNotes(ticket.panel);
  const [active, setActive] = useState<TabId>("details");

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = TAB_ORDER.indexOf(active);
    const to =
      e.key === "ArrowRight"
        ? (at + 1) % TAB_ORDER.length
        : e.key === "ArrowLeft"
          ? (at - 1 + TAB_ORDER.length) % TAB_ORDER.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? TAB_ORDER.length - 1
              : -1;
    if (to < 0) return;
    e.preventDefault();
    setActive(TAB_ORDER[to]);
    document.getElementById(`ticket-tab-${TAB_ORDER[to]}`)?.focus();
  };

  const notes = active === "summary" ? summary : profile;
  const empty = active === "details" ? facts.length === 0 : notes.length === 0;
  return (
    <section
      aria-label="Ticket information"
      data-tutorial="job-summary"
      data-testid="ticket-info"
      className="mt-2 -mx-4 md:-mx-6"
    >
      <div
        role="tablist"
        aria-label="Ticket information"
        onKeyDown={onKeyDown}
        className="flex items-end gap-0.5 overflow-x-auto border-t border-border bg-[#EFEBE6] px-4 pt-1.5 md:px-6"
      >
        {TAB_ORDER.map((id, i) => {
          const on = id === active;
          const next = TAB_ORDER[i + 1];
          return (
            <span key={id} className="flex shrink-0 items-end gap-0.5">
              <button
                id={`ticket-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls="ticket-tabpanel"
                tabIndex={on ? 0 : -1}
                onClick={() => setActive(id)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-3.5 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-foreground/30 noora:focus-visible:ring-secondary ${
                  on
                    ? `h-9 rounded-t-[10px] ${TAB_BG} font-semibold text-[#00607F] shadow-[0_-1px_0_#E3E0DB,-1px_0_0_#E3E0DB,1px_0_0_#E3E0DB]`
                    : "mb-0 h-[30px] rounded-lg font-medium text-muted-foreground hover:bg-black/5 noora:max-md:h-11"
                }`}
              >
                <Svg>{TAB_ICONS[id]}</Svg>
                {TAB_LABELS[id]}
              </button>
              {/* A thin line between two tabs that are both closed, as in a browser. */}
              {next && !on && next !== active && (
                <span
                  aria-hidden
                  data-testid="ticket-tab-divider"
                  className="mb-2 h-3.5 w-px bg-[#CFC9C1]"
                />
              )}
            </span>
          );
        })}
      </div>
      <div
        id="ticket-tabpanel"
        role="tabpanel"
        aria-labelledby={`ticket-tab-${active}`}
        data-testid="ticket-tabpanel"
        // Focusable, so someone using a keyboard can scroll a long text. Never taller than about four lines.
        tabIndex={0}
        className={`max-h-24 overflow-y-auto overscroll-contain border-b border-border ${PANEL_BG} px-4 py-3 text-[13px] leading-snug outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 md:px-6`}
      >
        {empty ? (
          <p data-testid="ticket-tab-none" className="text-muted-foreground">
            None
          </p>
        ) : active === "details" ? (
          <ul className="flex flex-wrap gap-x-7 gap-y-2.5">
            {facts.map((f) => (
              <li key={f.label} className="inline-flex items-center gap-2">
                <span className="text-muted-foreground">
                  <Svg>{FACT_ICON[f.label] ?? PERSON_ICON}</Svg>
                </span>
                <span className="text-muted-foreground">{f.label}</span>
                <span className="font-semibold text-foreground">{f.value}</span>
              </li>
            ))}
          </ul>
        ) : (
          notes.map((n, i) => (
            <p
              key={`${n.label}-${i}`}
              className="whitespace-pre-wrap break-words text-[#1F4E63]"
            >
              {n.text}
            </p>
          ))
        )}
      </div>
    </section>
  );
}
