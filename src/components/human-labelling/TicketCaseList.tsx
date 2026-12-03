"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { ResizeHandle } from "@/components/test-results/shared";
import { useSavedColumnWidth } from "@/hooks/useSavedColumnWidth";
import { typingInto } from "@/lib/typingInto";
import { PaneFoldButton } from "./PaneFoldButton";

const WIDTH_KEY = "calibrate:ticket-case-list-width";
const MIN_PERCENT = 14;
const MAX_PERCENT = 40;

export type CaseStatus = "completed" | "in progress" | null;

export type CaseRow = {
  uuid: string;
  /** Its place in the job, from 1. */
  position: number;
  title: string;
  status: CaseStatus;
  preview: string;
  /** A short keyword shown under the title, such as the condition area. */
  keyword?: string;
  /** Lower case, everything a search looks through. */
  searchText: string;
};

const STATUS_WORDS: Record<Exclude<CaseStatus, null>, string> = {
  completed: "Completed",
  "in progress": "In progress",
};

/**
 * A small checkbox in three states, so a case's state never rests on colour
 * alone and the icons do not read as the round pins of the question list:
 * empty (not started), half amber (in progress), green tick (completed).
 */
function StatusIcon({ status }: { status: CaseStatus }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="h-5 w-5 shrink-0"
      fill="none"
      strokeWidth="1.75"
      data-status={status ?? "none"}
    >
      {status === "completed" ? (
        <>
          <rect x="2.5" y="2.5" width="15" height="15" rx="4" stroke="#00986B" />
          <path d="M6.2 10.3l2.7 2.7 5-5.6" stroke="#00986B" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : status === "in progress" ? (
        <>
          <rect x="2.5" y="2.5" width="15" height="15" rx="4" className="stroke-amber-600" />
          <path d="M2.5 10h15v3.5a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4z" className="fill-amber-500 stroke-amber-600" />
        </>
      ) : (
        <rect x="2.5" y="2.5" width="15" height="15" rx="4" className="stroke-outline" />
      )}
    </svg>
  );
}

/**
 * The list of cases on the left of a ticket job, in the style of the standalone
 * safety viewer: one row per ticket with what the user first wrote, when it
 * opened and how long it stayed open, and its state. It can be searched (press
 * `/`), narrowed to the cases still to do, folded away with the arrow on its
 * edge, and made wider or narrower by dragging that edge. On a phone it sits
 * above the ticket behind an "All cases" button.
 */
export function TicketCaseList({
  rows,
  currentUuid,
  onSelect,
  folded,
  onFoldedChange,
}: {
  rows: CaseRow[];
  currentUuid: string | null;
  onSelect: (uuid: string) => void;
  folded: boolean;
  onFoldedChange: (folded: boolean) => void;
}) {
  const { percent, startDrag } = useSavedColumnWidth(
    WIDTH_KEY,
    22,
    MIN_PERCENT,
    MAX_PERCENT,
    "left",
  );
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "unfinished" | "finished">("all");
  const [phoneOpen, setPhoneOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const unfinished = rows.filter((r) => r.status !== "completed").length;
  const finished = rows.length - unfinished;
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      rows.filter(
        (r) =>
          (filter === "all" ||
            (filter === "finished") === (r.status === "completed")) &&
          // A number alone is a case number, so typing 12 jumps to case 12.
          (!q || r.searchText.includes(q) || String(r.position) === q),
      ),
    [rows, filter, q],
  );

  // "/" jumps to the search box, as in the safety viewer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (typingInto(e.target)) return;
      e.preventDefault();
      onFoldedChange(false);
      setPhoneOpen(true);
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onFoldedChange]);

  // Keep the case being read in view. Moves only the list, never the page.
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !row) return;
    if (row.offsetTop < list.scrollTop)
      list.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
  }, [currentUuid, shown.length]);

  // Written out in full so Tailwind can see every class.
  const panelClass = `${phoneOpen ? "flex" : "hidden"} ${folded ? "md:hidden" : "md:flex"}`;
  return (
    <>
    <nav
      aria-label="List of cases"
      data-testid="ticket-case-list"
      style={
        folded
          ? undefined
          : ({ "--case-list-width": `${percent}%` } as CSSProperties)
      }
      className={`relative shrink-0 border-b md:border-b-0 md:border-r border-border bg-surface-low md:flex md:flex-col md:min-h-0 ${
        folded ? "md:w-9" : "md:w-[var(--case-list-width)]"
      }`}
    >
      {/* Phone: one button opens the list above the ticket. */}
      <button
        type="button"
        aria-expanded={phoneOpen}
        onClick={() => setPhoneOpen((o) => !o)}
        className="md:hidden flex w-full cursor-pointer items-center justify-between px-4 py-3 text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-secondary"
      >
        <span>All cases</span>
        <span className="text-on-surface-variant">
          {unfinished} unfinished {phoneOpen ? "▴" : "▾"}
        </span>
      </button>

      {/* Desktop, folded away: one arrow brings it back. */}
      {folded && (
        <PaneFoldButton
          pane="cases"
          folded
          onClick={() => onFoldedChange(false)}
          className="left-1.5"
        />
      )}

      <div
        className={`${panelClass} min-h-0 flex-1 flex-col`}
      >
        <div className="space-y-2 p-3">
          <div className="flex items-center gap-2">
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setQuery("");
                  e.currentTarget.blur();
                }
              }}
              aria-label="Search cases"
              placeholder="Search or type a number ( / )"
              className="h-11 md:h-10 min-w-0 flex-1 rounded-lg border border-transparent bg-surface-container px-3 text-sm text-foreground outline-none placeholder:text-on-surface-variant focus-visible:ring-2 focus-visible:ring-secondary"
            />
          </div>
          <div
            role="radiogroup"
            aria-label="Show cases"
            className="flex gap-1 rounded-lg bg-surface-container p-1"
          >
            {(
              [
                ["all", "All", rows.length],
                ["unfinished", "Unfinished", unfinished],
                ["finished", "Finished", finished],
              ] as const
            ).map(([value, label, count]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={filter === value}
                onClick={() => setFilter(value)}
                className={`min-h-11 md:min-h-8 flex-1 cursor-pointer rounded-md px-1.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                  filter === value
                    ? "bg-white text-foreground shadow-sm"
                    : "text-on-surface-variant hover:text-foreground"
                }`}
              >
                {label} {count}
              </button>
            ))}
          </div>
          <p className="text-xs text-on-surface-variant" data-testid="case-count">
            {shown.length} of {rows.length} cases
          </p>
        </div>

        {shown.length === 0 ? (
          <p className="px-4 py-6 text-sm text-on-surface-variant">
            No cases match. Clear the search or choose All to see more
          </p>
        ) : (
          <ol
            ref={listRef}
            className="relative max-h-[60vh] overflow-y-auto border-t border-border md:max-h-none md:flex-1"
          >
            {shown.map((r) => {
              const current = r.uuid === currentUuid;
              return (
                <li key={r.uuid} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    aria-current={current ? "true" : undefined}
                    aria-label={`Case ${r.position}${r.status ? `, ${STATUS_WORDS[r.status].toLowerCase()}` : ", not answered"}`}
                    onClick={() => {
                      onSelect(r.uuid);
                      setPhoneOpen(false);
                    }}
                    className={`flex w-full cursor-pointer items-start gap-3 border-l-4 px-3 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-secondary ${
                      current
                        ? "border-secondary bg-primary-container"
                        : "border-transparent hover:bg-surface-container"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="mt-0.5 w-7 shrink-0 text-right text-sm font-semibold tabular-nums text-on-surface-variant"
                    >
                      {r.position}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm font-medium text-foreground">
                        {r.preview || r.title}
                      </span>
                      {r.keyword && (
                        <span className="mt-0.5 block truncate text-xs text-on-surface-variant">
                          {r.keyword}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5">
                      <StatusIcon status={r.status} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </nav>
    {!folded && (
      <>
        <ResizeHandle
          onMouseDown={startDrag}
          label="Resize the list of cases"
        />
        <PaneFoldButton
          pane="cases"
          folded={false}
          onClick={() => onFoldedChange(true)}
          style={{ left: `calc(${percent}% - 12px)` }}
        />
      </>
    )}
    </>
  );
}
