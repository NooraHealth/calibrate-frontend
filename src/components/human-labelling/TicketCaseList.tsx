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
  matchesFlag,
  panelFilterCount,
  toggled,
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
  /** A reviewer flagged the ticket as wrong or impossible to rate. */
  flagged?: boolean;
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

const NOTHING_TO_FOLD = () => {};

/**
 * The list of cases on the left of a ticket job, in the style of the standalone
 * safety viewer: one row per ticket with what the user first wrote, its
 * condition area and its state. It has a fixed width. It can be searched (press
 * `/`), narrowed to the cases still to do, and folded away with the "Hide cases"
 * button into a narrow rail. Each row has a button that copies the ticket's ID.
 * On a phone it sits above the ticket behind an "All cases" button.
 *
 * With `variant="drawer"` it is the inside of the cases drawer instead: it
 * fills the drawer, is always drawn on every width, and has no heading, no
 * "Hide cases" button and no "All cases" button, since the drawer has its own
 * heading and close button. The drawer is the named part of the page, so the
 * list is then a plain block rather than a second "List of cases".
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
  variant = "column",
}: {
  /** Every case in the job. */
  rows: CaseRow[];
  /** The cases the filters leave in, worked out by the parent with `filterCases`. */
  shown: CaseRow[];
  filters: CaseFilters;
  onFiltersChange: (filters: CaseFilters) => void;
  currentUuid: string | null;
  onSelect: (uuid: string) => void;
} & (
  | {
      /** The fixed column on the left of the page. */
      variant?: "column";
      folded: boolean;
      onFoldedChange: (folded: boolean) => void;
    }
  | {
      /** The inside of the cases drawer, which cannot be folded. */
      variant: "drawer";
      folded?: boolean;
      onFoldedChange?: (folded: boolean) => void;
    }
)) {
  const inDrawer = variant === "drawer";
  // A drawer has nothing to fold, so both are left alone there.
  const isFolded = !inDrawer && folded === true;
  const setFolded = (inDrawer ? undefined : onFoldedChange) ?? NOTHING_TO_FOLD;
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

  // One chip per applied choice, countries first, then conditions, then flags.
  const chips = [
    ...filters.countries.map((v) => ({
      key: `country:${v}`,
      label: v,
      remove: () => onFiltersChange({ ...filters, countries: toggled(filters.countries, v) }),
    })),
    ...filters.conditions.map((v) => ({
      key: `condition:${v}`,
      label: conditions.find(([code]) => code === v)?.[1] ?? v,
      remove: () => onFiltersChange({ ...filters, conditions: toggled(filters.conditions, v) }),
    })),
    ...filters.flags.map((v) => ({
      key: `flag:${v}`,
      label: FLAG_FILTER_OPTIONS.find((o) => o.value === v)?.label ?? v,
      remove: () => onFiltersChange({ ...filters, flags: toggled(filters.flags, v) }),
    })),
  ];

  // "/" jumps to the search box, as in the safety viewer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (typingInto(e.target)) return;
      e.preventDefault();
      setFolded(false);
      setPhoneOpen(true);
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setFolded]);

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
  const panelClass = inDrawer
    ? "flex"
    : `${phoneOpen ? "flex" : "hidden"} ${isFolded ? "md:hidden" : "md:flex"}`;
  const Root = inDrawer ? "div" : "nav";
  return (
    <Root
      aria-label={inDrawer ? undefined : "List of cases"}
      data-tutorial={inDrawer ? undefined : "case-list"}
      data-testid="ticket-case-list"
      className={
        inDrawer
          ? "flex h-full min-h-0 w-full flex-col"
          : `relative shrink-0 border-b md:border-b-0 md:border-r border-border bg-surface-low md:flex md:flex-col md:min-h-0 ${
              isFolded ? "md:w-14" : "md:w-80"
            }`
      }
    >
      {/* Phone: one button opens the list above the ticket. */}
      {!inDrawer && (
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
      )}

      {/* Desktop, folded away: a narrow rail with one pill brings it back. */}
      {isFolded && (
        <div className="hidden justify-center p-2 md:flex">
          <PaneFoldButton
            pane="cases"
            folded
            count={rows.length}
            onClick={() => setFolded(false)}
          />
        </div>
      )}

      <div
        className={`${panelClass} min-h-0 flex-1 flex-col`}
      >
        {!inDrawer && (
          <div className="hidden h-12 items-center justify-between border-b border-border pl-3 pr-2 md:flex">
            <span className="text-sm font-bold text-foreground">Cases</span>
            <PaneFoldButton
              pane="cases"
              folded={false}
              onClick={() => setFolded(true)}
            />
          </div>
        )}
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
              rows={rows}
              conditions={conditions}
              countries={countries}
              filters={filters}
              onApply={(next) => onFiltersChange({ ...filters, ...next })}
            />
          </div>
          {panelFilterCount(filters) > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" data-testid="filter-chips">
              {chips.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  aria-label={`Remove filter ${c.label}`}
                  onClick={c.remove}
                  className="flex min-h-11 md:min-h-8 max-w-full cursor-pointer items-center gap-1 rounded-full bg-primary-container px-2.5 text-xs font-medium text-foreground outline-none hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-secondary"
                >
                  <span className="truncate">{c.label}</span>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              ))}
              <button
                type="button"
                onClick={() => onFiltersChange({ ...filters, conditions: [], countries: [], flags: [] })}
                className="min-h-11 md:min-h-8 cursor-pointer px-1.5 text-xs font-medium text-secondary underline outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              >
                Clear all
              </button>
            </div>
          )}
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
            className={
              inDrawer
                ? "relative min-h-0 flex-1 overflow-y-auto border-t border-border"
                : "relative max-h-[60vh] overflow-y-auto border-t border-border md:max-h-none md:flex-1"
            }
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
                      <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        {r.flagged && (
                          <Tooltip content="Flagged: this ticket can't be rated" position="right">
                            <span
                              role="img"
                              aria-label="Flagged"
                              data-testid="case-flagged"
                              className="shrink-0 text-[#DD3E77]"
                            >
                              <svg
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M4 22V4" fill="none" />
                                <path d="M4 4h13l-2 4 2 4H4z" />
                              </svg>
                            </span>
                          </Tooltip>
                        )}
                        <span className="truncate">{r.preview || r.title}</span>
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
    </Root>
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

type PanelChoice = Pick<CaseFilters, "conditions" | "countries" | "flags">;

const EMPTY_CHOICE: PanelChoice = { conditions: [], countries: [], flags: [] };

const choiceOf = (f: CaseFilters): PanelChoice => ({
  conditions: f.conditions,
  countries: f.countries,
  flags: f.flags,
});

/**
 * One group of checkbox rows in the panel. Each row has a filled check mark box
 * when ticked, so a tick never rests on colour alone, and the number of cases
 * in the whole list that carry the choice on the right. Every group starts
 * folded and says how many choices are ticked; a group with ticks already
 * applied opens by itself. An opened group scrolls inside its own height so
 * the panel never takes over the case list.
 */
function CheckGroup({
  label,
  options,
  onToggle,
}: {
  label: string;
  options: { value: string; label: string; count: number; checked: boolean }[];
  onToggle: (value: string) => void;
}) {
  const ticked = options.filter((o) => o.checked).length;
  const [open, setOpen] = useState(ticked > 0);
  return (
    <div className="border-b border-outline-variant pb-1 last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 md:min-h-9 w-full cursor-pointer items-center gap-2 rounded-lg px-1 text-left text-xs font-semibold text-foreground outline-none hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-secondary"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
        <span className="flex-1">{label}</span>
        <span className="shrink-0 text-xs font-normal text-on-surface-variant">
          {ticked > 0 ? `${ticked} chosen` : "None chosen"}
        </span>
      </button>
      {open && (
        <div role="group" aria-label={label} className="max-h-[150px] overflow-y-auto pb-1">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="checkbox"
              aria-checked={o.checked}
              onClick={() => onToggle(o.value)}
              className={`flex min-h-11 md:min-h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-sm outline-none hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-secondary ${
                o.checked
                  ? "bg-primary-container font-medium text-foreground"
                  : o.count === 0
                    ? "text-on-surface-variant opacity-50"
                    : "text-on-surface-variant"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                  o.checked ? "border-primary bg-primary text-on-primary" : "border-outline-variant"
                }`}
              >
                {o.checked && (
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12l5 5L20 7" />
                  </svg>
                )}
              </span>
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              <span className="shrink-0 text-xs tabular-nums text-on-surface-variant">{o.count}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function FilterPanel({
  rows,
  conditions,
  countries,
  filters,
  onApply,
}: {
  rows: CaseRow[];
  conditions: [string, string][];
  countries: string[];
  filters: CaseFilters;
  onApply: (choice: PanelChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<PanelChoice>(choiceOf(filters));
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
    if (!open) setDraft(choiceOf(filters));
    setOpen((o) => !o);
  };
  const result = filterCases(rows, { ...filters, ...draft }).length;
  // The number beside a choice is how many cases it would leave in on top of
  // what is ticked in the OTHER groups (and the tab and search), so the numbers
  // move as the reader ticks.
  const within = (group: keyof PanelChoice) =>
    filterCases(rows, { ...filters, ...draft, [group]: [] });
  const conditionRows = within("conditions");
  const countryRows = within("countries");
  const flagRows = within("flags");
  const applyLabel =
    result === 0 ? "No cases match" : `Show ${result} ${result === 1 ? "case" : "cases"}`;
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
              className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-on-primary"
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
          className="absolute right-0 top-full z-20 mt-1 flex max-h-[70vh] w-72 flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface-lowest shadow-lg"
        >
          <div className="flex shrink-0 items-center justify-between border-b border-outline-variant px-3 py-2">
            <p className="text-sm font-bold text-foreground">Filter cases</p>
            <button
              type="button"
              onClick={() => setDraft(EMPTY_CHOICE)}
              className="min-h-11 md:min-h-8 cursor-pointer px-1 text-xs font-medium text-secondary underline outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            >
              Clear all
            </button>
          </div>
          <div
            data-testid="filter-panel-body"
            className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3"
          >
            {countries.length > 0 && (
              <CheckGroup
                label="Country"
                options={countries.map((c) => ({
                  value: c,
                  label: c,
                  count: countryRows.filter((r) => r.country === c).length,
                  checked: draft.countries.includes(c),
                }))}
                onToggle={(c) =>
                  setDraft((d) => ({ ...d, countries: toggled(d.countries, c) }))
                }
              />
            )}
            <CheckGroup
              label="Emergency and escalation"
              options={FLAG_FILTER_OPTIONS.map((o) => ({
                value: o.value,
                label: o.label,
                count: flagRows.filter((r) => matchesFlag(r, o.value)).length,
                checked: draft.flags.includes(o.value),
              }))}
              onToggle={(flag) =>
                setDraft((d) => ({ ...d, flags: toggled(d.flags, flag as FlagFilter) }))
              }
            />
            {conditions.length > 0 && (
              <CheckGroup
                label="Condition"
                options={conditions.map(([code, name]) => ({
                  value: code,
                  label: name,
                  count: conditionRows.filter((r) => r.conditionCode === code).length,
                  checked: draft.conditions.includes(code),
                }))}
                onToggle={(code) =>
                  setDraft((d) => ({ ...d, conditions: toggled(d.conditions, code) }))
                }
              />
            )}
          </div>
          <div className="flex shrink-0 justify-end gap-2 border-t border-outline-variant p-3">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-11 md:h-9 cursor-pointer rounded-lg bg-surface-container px-4 text-sm font-medium text-foreground outline-none hover:bg-surface-high focus-visible:ring-2 focus-visible:ring-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={result === 0}
              onClick={() => {
                onApply(draft);
                setOpen(false);
              }}
              className="h-11 md:h-9 cursor-pointer rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary outline-none hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {applyLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
