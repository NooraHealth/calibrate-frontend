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
  /** A short form of the ticket id, shown beside the keyword. */
  shortId?: string;
  /** The stored condition code the Condition filter groups by. */
  conditionCode?: string;
  /** Lower case, everything a search looks through. */
  searchText: string;
};

const STATUS_WORDS: Record<Exclude<CaseStatus, null>, string> = {
  completed: "Completed",
  "in progress": "In progress",
};

/**
 * A thin vertical bar on the row's left edge: an empty track (not started), a
 * half-filled amber one (in progress) or a solid green one (completed). The
 * fill height differs as well as the colour, so state never rests on colour.
 */
function StatusBar({ status }: { status: CaseStatus }) {
  return (
    <span
      aria-hidden="true"
      data-status={status ?? "none"}
      className="relative block w-1 shrink-0 self-stretch overflow-hidden rounded-full bg-outline-variant/60"
    >
      {status && (
        <span
          className={`absolute inset-x-0 bottom-0 rounded-full ${
            status === "completed" ? "h-full bg-[#00986B]" : "h-1/2 bg-amber-500"
          }`}
        />
      )}
    </span>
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
  const [condition, setCondition] = useState("");
  const [filter, setFilter] = useState<"all" | "unfinished" | "finished">("all");
  const [phoneOpen, setPhoneOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLOListElement>(null);

  const unfinished = rows.filter((r) => r.status !== "completed").length;
  const finished = rows.length - unfinished;
  // The conditions the cases carry, by name, for the Condition filter.
  const conditions = useMemo(() => {
    const byCode = new Map<string, string>();
    for (const r of rows)
      if (r.conditionCode && !byCode.has(r.conditionCode))
        byCode.set(r.conditionCode, r.keyword || r.conditionCode);
    return [...byCode.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      rows.filter(
        (r) =>
          (filter === "all" ||
            (filter === "finished") === (r.status === "completed")) &&
          (!condition || r.conditionCode === condition) &&
          // A number alone is a case number, so typing 12 jumps to case 12.
          (!q || r.searchText.includes(q) || String(r.position) === q),
      ),
    [rows, filter, condition, q],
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
            className="h-1 overflow-hidden rounded-full bg-outline-variant/60"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-[#00986B]"
              style={{ width: `${rows.length ? (finished / rows.length) * 100 : 0}%` }}
            />
          </div>
          <p className="text-xs font-medium text-foreground" data-testid="case-progress">
            {finished} of {rows.length} done
          </p>
          <div
            role="radiogroup"
            aria-label="Show cases"
            className="flex gap-3 border-b border-border"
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
                className={`-mb-px min-h-11 md:min-h-8 cursor-pointer border-b-2 px-0.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                  filter === value
                    ? "border-secondary text-foreground"
                    : "border-transparent text-on-surface-variant hover:text-foreground"
                }`}
              >
                {label} {count}
              </button>
            ))}
          </div>
          {conditions.length > 0 && (
            <select
              aria-label="Condition"
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              className="h-11 md:h-9 w-full cursor-pointer rounded-lg border border-transparent bg-surface-container px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            >
              <option value="">All conditions</option>
              {conditions.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          )}
          <p className="text-xs text-on-surface-variant" data-testid="case-count">
            {shown.length} of {rows.length} cases
          </p>
        </div>

        {shown.length === 0 ? (
          <p className="px-4 py-6 text-sm text-on-surface-variant">
            No cases match. Clear the search or the filters to see more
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
                    className={`flex w-full cursor-pointer items-stretch gap-3 px-3 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-secondary ${
                      current
                        ? "bg-primary-container"
                        : "hover:bg-surface-container"
                    }`}
                  >
                    <StatusBar status={r.status} />
                    <span
                      aria-hidden="true"
                      className="mt-0.5 w-7 shrink-0 text-right text-sm font-semibold tabular-nums text-on-surface-variant"
                    >
                      {r.position}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium text-foreground">
                          {r.keyword || "Ticket"}
                        </span>
                        {r.shortId && (
                          <span className="shrink-0 font-mono text-[11px] text-on-surface-variant">
                            {r.shortId}
                          </span>
                        )}
                      </span>
                      {(r.preview || r.title) && (
                        <span className="mt-0.5 block truncate text-xs text-on-surface-variant">
                          {r.preview || r.title}
                        </span>
                      )}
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
