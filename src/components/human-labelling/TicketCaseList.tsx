"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { toast } from "sonner";
import { Tooltip } from "@/components/Tooltip";
import { reportError } from "@/lib/reportError";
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
  /** A short form of the ticket id, shown under the title. */
  shortId?: string;
  /** The whole ticket id, which the copy button on a row puts on the clipboard. */
  ticketId?: string;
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
            {conditions.length > 0 && (
              <ConditionFilter
                conditions={conditions}
                value={condition}
                onChange={setCondition}
              />
            )}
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
                <li
                  key={r.uuid}
                  className="group relative border-b border-border last:border-b-0"
                >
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
                      <span className="block truncate text-sm font-medium text-foreground">
                        {r.preview || r.title}
                      </span>
                      <span className="mt-0.5 flex items-baseline justify-between gap-2 text-xs text-on-surface-variant">
                        <span className="truncate">{r.keyword}</span>
                        {r.shortId && (
                          <span className="shrink-0 font-mono">{r.shortId}</span>
                        )}
                      </span>
                    </span>
                  </button>
                  {r.ticketId && <CopyIdButton id={r.ticketId} />}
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

/** Puts a ticket's whole id on the clipboard. Shown over the short id while the row is hovered or focused. */
function CopyIdButton({ id }: { id: string }) {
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
    <div className="absolute bottom-2 right-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
      <Tooltip content="Copy ticket id" position="top">
        <button
          type="button"
          aria-label="Copy ticket id"
          onClick={copy}
          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-border bg-background text-on-surface-variant outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-secondary"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V6a2 2 0 0 1 2-2h9" />
          </svg>
        </button>
      </Tooltip>
    </div>
  );
}

/** A funnel button beside the search box that opens a short list of conditions. A dot on it says a condition is picked. */
function ConditionFilter({
  conditions,
  value,
  onChange,
}: {
  conditions: [string, string][];
  value: string;
  onChange: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const pick = (code: string) => {
    onChange(code);
    setOpen(false);
  };
  const item = (code: string, name: string) => (
    <li key={code || "all"}>
      <button
        type="button"
        role="option"
        aria-selected={value === code}
        onClick={() => pick(code)}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-sm outline-none hover:bg-surface-container focus-visible:bg-surface-container ${
          value === code ? "font-medium text-foreground" : "text-on-surface-variant"
        }`}
      >
        <span className="truncate">{name}</span>
        {value === code && <span aria-hidden="true">✓</span>}
      </button>
    </li>
  );
  return (
    <div ref={ref} className="relative shrink-0">
      <Tooltip content="Filter by condition" position="bottom">
        <button
          type="button"
          aria-label="Filter by condition"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className={`relative flex h-11 w-11 md:h-10 md:w-10 cursor-pointer items-center justify-center rounded-lg border border-transparent outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
            value ? "bg-primary-container text-foreground" : "bg-surface-container text-on-surface-variant hover:text-foreground"
          }`}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 5h18l-7 8v6l-4-2v-4L3 5z" />
          </svg>
          {value && (
            <span data-testid="condition-active" className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-secondary" />
          )}
        </button>
      </Tooltip>
      {open && (
        <ul
          role="listbox"
          aria-label="Condition"
          className="absolute right-0 top-full z-20 mt-1 max-h-64 w-60 overflow-y-auto rounded-lg border border-border bg-background py-1 shadow-lg"
        >
          {item("", "All conditions")}
          {conditions.map(([code, name]) => item(code, name))}
        </ul>
      )}
    </div>
  );
}
