/**
 * The filters of the list of cases on a ticket job, and the one rule that says
 * which cases they leave in. The list on screen, the previous and next arrows
 * and the keyboard keys all read the result of `filterCases`, so they cannot
 * disagree about which cases are in play.
 */

/** A flag a case can carry: the emergency tag, being escalated, or a reviewer flagging it as wrong or impossible to rate. */
export type FlagFilter = "emergency" | "escalated" | "flagged";

export type StatusFilter = "all" | "unfinished" | "finished";

/**
 * Within one group a case needs to match ANY of the choices ticked; across
 * groups it needs to match every group that has something ticked. An empty
 * group is no filter.
 */
export type CaseFilters = {
  status: StatusFilter;
  /** Stored condition codes. */
  conditions: string[];
  /** Countries as the tickets name them. */
  countries: string[];
  flags: FlagFilter[];
  /** What was typed in the search box. */
  query: string;
};

export const NO_CASE_FILTERS: CaseFilters = {
  status: "all",
  conditions: [],
  countries: [],
  flags: [],
  query: "",
};

/** The words the panel shows for each choice, in the order it lists them. */
export const FLAG_FILTER_OPTIONS: { value: FlagFilter; label: string }[] = [
  { value: "emergency", label: "Emergency" },
  { value: "escalated", label: "Escalated" },
  { value: "flagged", label: "Flagged" },
];

/** What a case needs to carry for the filters to read it. */
export type FilterableCase = {
  position: number;
  status: "completed" | "in progress" | null;
  conditionCode: string;
  country: string;
  emergency: boolean;
  escalated: boolean;
  /** A reviewer flagged the case as wrong or impossible to rate. Absent reads as not flagged. */
  flagged?: boolean;
  /** Which came first on a case that has both; "" when it has only one or neither. */
  flagOrder: "emergency-first" | "escalated-first" | "";
  searchText: string;
};

/** True when the case carries the flag; a case with both matches either choice. */
export function matchesFlag(c: FilterableCase, flag: FlagFilter): boolean {
  if (flag === "flagged") return c.flagged === true;
  return flag === "emergency" ? c.emergency : c.escalated;
}

/** The cases the filters leave in, in their original order. */
export function filterCases<T extends FilterableCase>(
  rows: T[],
  f: CaseFilters,
): T[] {
  const q = f.query.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (f.status === "all" || (f.status === "finished") === (r.status === "completed")) &&
      (f.conditions.length === 0 || f.conditions.includes(r.conditionCode)) &&
      (f.countries.length === 0 || f.countries.includes(r.country)) &&
      (f.flags.length === 0 || f.flags.some((flag) => matchesFlag(r, flag))) &&
      // A number alone is a case number, so typing 12 jumps to case 12.
      (!q || r.searchText.includes(q) || String(r.position) === q),
  );
}

/** How many choices are ticked across the three panel groups (condition, country, emergency and escalation). */
export function panelFilterCount(f: CaseFilters): number {
  return f.conditions.length + f.countries.length + f.flags.length;
}

/** Adds the value to the list when it is not there and takes it out when it is. */
export function toggled<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/** True when anything narrows the list, including the search and the status tabs. */
export function anyCaseFilter(f: CaseFilters): boolean {
  return panelFilterCount(f) > 0 || f.status !== "all" || f.query.trim() !== "";
}
