/**
 * The filters of the list of cases on a ticket job, and the one rule that says
 * which cases they leave in. The list on screen, the previous and next arrows
 * and the keyboard keys all read the result of `filterCases`, so they cannot
 * disagree about which cases are in play.
 */

/** Which of the emergency and escalation cases to show. */
export type FlagFilter =
  | "all"
  | "emergency"
  | "escalated"
  | "emergency-then-escalated"
  | "escalated-then-emergency"
  | "neither";

export type StatusFilter = "all" | "unfinished" | "finished";

export type CaseFilters = {
  status: StatusFilter;
  /** A stored condition code, or "" for every condition. */
  condition: string;
  /** A country as the tickets name it, or "" for every country. */
  country: string;
  flag: FlagFilter;
  /** What was typed in the search box. */
  query: string;
};

export const NO_CASE_FILTERS: CaseFilters = {
  status: "all",
  condition: "",
  country: "",
  flag: "all",
  query: "",
};

/** The words the panel shows for each choice, in the order it lists them. */
export const FLAG_FILTER_OPTIONS: { value: FlagFilter; label: string }[] = [
  { value: "all", label: "All cases" },
  { value: "emergency", label: "Emergency only" },
  { value: "escalated", label: "Escalated only" },
  { value: "emergency-then-escalated", label: "Emergency, then escalated" },
  { value: "escalated-then-emergency", label: "Escalated, then emergency" },
  { value: "neither", label: "Neither" },
];

/** What a case needs to carry for the filters to read it. */
export type FilterableCase = {
  position: number;
  status: "completed" | "in progress" | null;
  conditionCode: string;
  country: string;
  emergency: boolean;
  escalated: boolean;
  /** Which came first on a case that has both; "" when it has only one or neither. */
  flagOrder: "emergency-first" | "escalated-first" | "";
  searchText: string;
};

/**
 * "Emergency only" is a case with the emergency tag that was never escalated,
 * and "Escalated only" the other way round, so every case is in exactly one of
 * the five choices that name a kind.
 */
export function matchesFlag(c: FilterableCase, flag: FlagFilter): boolean {
  switch (flag) {
    case "emergency":
      return c.emergency && !c.escalated;
    case "escalated":
      return c.escalated && !c.emergency;
    case "emergency-then-escalated":
      return c.emergency && c.escalated && c.flagOrder === "emergency-first";
    case "escalated-then-emergency":
      return c.emergency && c.escalated && c.flagOrder === "escalated-first";
    case "neither":
      return !c.emergency && !c.escalated;
    default:
      return true;
  }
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
      (!f.condition || r.conditionCode === f.condition) &&
      (!f.country || r.country === f.country) &&
      matchesFlag(r, f.flag) &&
      // A number alone is a case number, so typing 12 jumps to case 12.
      (!q || r.searchText.includes(q) || String(r.position) === q),
  );
}

/** How many of the three panel choices (condition, country, emergency and escalation) are on. */
export function panelFilterCount(f: CaseFilters): number {
  return (f.condition ? 1 : 0) + (f.country ? 1 : 0) + (f.flag !== "all" ? 1 : 0);
}

/** True when anything narrows the list, including the search and the status tabs. */
export function anyCaseFilter(f: CaseFilters): boolean {
  return panelFilterCount(f) > 0 || f.status !== "all" || f.query.trim() !== "";
}
