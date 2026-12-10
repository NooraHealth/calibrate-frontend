"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import { toast } from "sonner";
import { Tooltip } from "@/components/Tooltip";
import { reportError } from "@/lib/reportError";
import { typingInto } from "@/lib/typingInto";
import {
  FLAG_FILTER_OPTIONS,
  filterCases,
  panelFilterCount,
  type CaseFilters,
  type FlagFilter,
  type StatusFilter,
} from "@/lib/caseFilters";
import { PaneFoldButton } from "./PaneFoldButton";

export type CaseStatus = "completed" | "in progress" | null;

export type CaseRow = {
  uuid: string;
  /** Its place in the job, from 1. */
  position: number;
  title: string;
  /** The ticket's full ID, which the row's copy button puts on the clipboard. */
  ticketId?: string;
  status: CaseStatus;
  preview: string;
  /** A short keyword shown under the title, such as the condition area. */
  keyword?: string;
  /** The stored condition code the Condition filter groups by. */
  conditionCode: string;
  /** The country the ticket came from; empty when none is stored. */
  country: string;
  emergency: boolean;
  escalated: boolean;
  /** Which came first on a ticket that has both; empty otherwise. */
  flagOrder: "emergency-first" | "escalated-first" | "";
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
 * safety viewer: one row per ticket with what the user first wrote, its
 * condition area and its state. It has a fixed width. It can be searched (press
 * `/`), narrowed to the cases still to do, and folded away with the "Hide cases"
 * button into a narrow rail. Each row has a button that copies the ticket's ID.
 * On a phone it sits above the ticket behind an "All cases" button.
 */
export function TicketCaseList({
  rows,
  shown,
  filters,
  onFiltersChange,
  currentUuid,
  onSelect,
  folded,
  onFoldedChange,
}: {
  /** Every case in the job. */
  rows: CaseRow[];
  /** The cases the filters leave in, worked out by the parent with `filterCases`. */
  shown: CaseRow[];
  filters: CaseFilters;
  onFiltersChange: (filters: CaseFilters) => void;
  currentUuid: string | null;
  onSelect: (uuid: string) => void;
  folded: boolean;
  onFoldedChange: (folded: boolean) => void;
}) {
  const [phoneOpen, setPhoneOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLOListElement>(null);

  // Overall progress, whatever is filtered.
  const finished = rows.filter((r) => r.status === "completed").length;
  // The tabs count within the other filters (condition, country, emergency and
  // escalation, search), so each number is what its tab would show right now.
  const inScope = useMemo(
    () => filterCases(rows, { ...filters, status: "all" }),
    [rows, filters],
  );
  const scopeFinished = inScope.filter((r) => r.status === "completed").length;
  const scopeUnfinished = inScope.length - scopeFinished;
  // The conditions and countries the cases carry, for the filter panel.
  const conditions = useMemo(() => {
    const byCode = new Map<string, string>();
    for (const r of rows)
      if (r.conditionCode && !byCode.has(r.conditionCode))
        byCode.set(r.conditionCode, r.keyword || r.conditionCode);
    return [...byCode.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);
  const countries = useMemo(
    () =>
      [...new Set(rows.map((r) => r.country).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [rows],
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
    <nav
      aria-label="List of cases"
      data-tutorial="case-list"
      data-testid="ticket-case-list"
      className={`relative shrink-0 border-b md:border-b-0 md:border-r border-border bg-surface-low md:flex md:flex-col md:min-h-0 ${
        folded ? "md:w-14" : "md:w-80"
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
          {scopeUnfinished} unfinished {phoneOpen ? "▴" : "▾"}
        </span>
      </button>

      {/* Desktop, folded away: a narrow rail with one pill brings it back. */}
      {folded && (
        <div className="hidden justify-center p-2 md:flex">
          <PaneFoldButton
            pane="cases"
            folded
            count={rows.length}
            onClick={() => onFoldedChange(false)}
          />
        </div>
      )}

      <div
        className={`${panelClass} min-h-0 flex-1 flex-col`}
      >
        <div className="hidden h-12 items-center justify-between border-b border-border pl-3 pr-2 md:flex">
          <span className="text-sm font-bold text-foreground">Cases</span>
          <PaneFoldButton
            pane="cases"
            folded={false}
            onClick={() => onFoldedChange(true)}
          />
        </div>
        <div className="space-y-2 p-3">
          <div className="flex items-center gap-2">
            <input
              ref={searchRef}
              type="search"
              value={filters.query}
              onChange={(e) => onFiltersChange({ ...filters, query: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  onFiltersChange({ ...filters, query: "" });
                  e.currentTarget.blur();
                }
              }}
              aria-label="Search cases"
              placeholder="Search or type a number ( / )"
              className="h-11 md:h-10 min-w-0 flex-1 rounded-lg border border-transparent bg-surface-container px-3 text-sm text-foreground outline-none placeholder:text-on-surface-variant focus-visible:ring-2 focus-visible:ring-secondary"
            />
            <FilterPanel
              conditions={conditions}
              countries={countries}
              filters={filters}
              onApply={(next) => onFiltersChange({ ...filters, ...next })}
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
                ["all", "All", inScope.length],
                ["unfinished", "Unfinished", scopeUnfinished],
                ["finished", "Finished", scopeFinished],
              ] as const
            ).map(([value, label, count]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={filters.status === value}
                onClick={() => onFiltersChange({ ...filters, status: value as StatusFilter })}
                className={`-mb-px min-h-11 md:min-h-8 cursor-pointer border-b-2 px-0.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                  filters.status === value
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
            No cases match these filters. Clear a filter to see more cases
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
                      <span className="mt-0.5 block truncate text-xs text-on-surface-variant">
                        {r.keyword}
                      </span>
                    </span>
                  </button>
                  {r.ticketId && (
                    <CopyIdButton
                      id={r.ticketId}
                      selected={current}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </nav>
  );
}

/**
 * The clipboard button at the right end of a row, shown while the row is hovered
 * or holds the keyboard focus, and always on the selected row of a touch screen.
 * It copies the ticket's full ID without selecting the row. A copy the browser
 * refuses changes nothing on screen.
 */
function CopyIdButton({ id, selected }: { id: string; selected: boolean }) {
  const copy = async (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(id);
      toast.success("Ticket ID copied");
    } catch (error) {
      reportError("Copying the ticket ID failed", error);
    }
  };
  return (
    <span
      className={`absolute right-2 top-1/2 -translate-y-1/2 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 ${
        selected ? "[@media(hover:none)]:opacity-100" : ""
      }`}
    >
      <Tooltip content="Copy ticket ID" position="left">
        <button
          type="button"
          aria-label="Copy ticket ID"
          data-testid="copy-ticket-id"
          onClick={copy}
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-outline-variant bg-background text-on-surface-variant outline-none hover:bg-primary-container hover:text-secondary focus-visible:ring-2 focus-visible:ring-secondary"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V6a2 2 0 0 1 2-2h9" />
          </svg>
        </button>
      </Tooltip>
    </span>
  );
}

type PanelChoice = Pick<CaseFilters, "condition" | "country" | "flag">;

/** One group of radio choices in the panel, each with a filled dot when picked. */
function RadioGroup({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-semibold text-foreground">{label}</p>
      <div role="radiogroup" aria-label={label} className="space-y-0.5">
        {options.map((o) => {
          const picked = value === o.value;
          return (
            <button
              key={o.value || "all"}
              type="button"
              role="radio"
              aria-checked={picked}
              onClick={() => onChange(o.value)}
              className={`flex min-h-11 md:min-h-9 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-sm outline-none hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-secondary ${
                picked ? "bg-primary-container font-medium text-foreground" : "text-on-surface-variant"
              }`}
            >
              <span
                aria-hidden="true"
                className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-outline-variant"
              >
                {picked && <span className="h-2 w-2 rounded-full bg-secondary" />}
              </span>
              <span className="min-w-0 truncate">{o.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * A funnel button beside the search box that opens one panel with the
 * condition, country and emergency and escalation choices. The choices are a
 * draft until Apply, so the list does not move while someone is still picking.
 * A number on the button says how many of the three are on.
 */
function FilterPanel({
  conditions,
  countries,
  filters,
  onApply,
}: {
  conditions: [string, string][];
  countries: string[];
  filters: CaseFilters;
  onApply: (choice: PanelChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<PanelChoice>({
    condition: filters.condition,
    country: filters.country,
    flag: filters.flag,
  });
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
  const count = panelFilterCount(filters);
  const toggle = () => {
    if (!open)
      setDraft({
        condition: filters.condition,
        country: filters.country,
        flag: filters.flag,
      });
    setOpen((o) => !o);
  };
  return (
    <div ref={ref} className="relative shrink-0">
      <Tooltip content="Filter cases" position="bottom">
        <button
          type="button"
          aria-label="Filter cases"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={toggle}
          className={`relative flex h-11 w-11 md:h-10 md:w-10 cursor-pointer items-center justify-center rounded-lg border border-transparent outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
            count > 0
              ? "bg-primary-container text-foreground"
              : "bg-surface-container text-on-surface-variant hover:text-foreground"
          }`}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 5h18l-7 8v6l-4-2v-4L3 5z" />
          </svg>
          {count > 0 && (
            <span
              data-testid="filter-count"
              className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-secondary px-1 text-[10px] font-semibold leading-none text-on-primary"
            >
              {count}
            </span>
          )}
        </button>
      </Tooltip>
      {open && (
        <div
          role="dialog"
          aria-label="Filter cases"
          className="absolute right-0 top-full z-20 mt-1 max-h-[70vh] w-72 space-y-3 overflow-y-auto rounded-lg border border-border bg-background p-3 shadow-lg"
        >
          <p className="text-sm font-bold text-foreground">Filter cases</p>
          {conditions.length > 0 && (
            <RadioGroup
              label="Condition"
              value={draft.condition}
              options={[
                { value: "", label: "All conditions" },
                ...conditions.map(([code, name]) => ({ value: code, label: name })),
              ]}
              onChange={(condition) => setDraft((d) => ({ ...d, condition }))}
            />
          )}
          {countries.length > 0 && (
            <RadioGroup
              label="Country"
              value={draft.country}
              options={[
                { value: "", label: "All countries" },
                ...countries.map((c) => ({ value: c, label: c })),
              ]}
              onChange={(country) => setDraft((d) => ({ ...d, country }))}
            />
          )}
          <RadioGroup
            label="Emergency and escalation"
            value={draft.flag}
            options={FLAG_FILTER_OPTIONS}
            onChange={(flag) => setDraft((d) => ({ ...d, flag: flag as FlagFilter }))}
          />
          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={() => setDraft({ condition: "", country: "", flag: "all" })}
              className="h-11 md:h-9 cursor-pointer rounded-lg border border-outline-variant px-3 text-sm font-medium text-foreground outline-none hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-secondary"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(draft);
                setOpen(false);
              }}
              className="h-11 md:h-9 cursor-pointer rounded-lg bg-secondary px-3 text-sm font-medium text-on-primary outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2"
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
