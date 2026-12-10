import {
  FLAG_FILTER_OPTIONS,
  NO_CASE_FILTERS,
  anyCaseFilter,
  filterCases,
  matchesFlag,
  panelFilterCount,
  type FilterableCase,
} from "../caseFilters";

const mk = (position: number, over: Partial<FilterableCase> = {}): FilterableCase => ({
  position,
  status: null,
  conditionCode: "newborn_care",
  country: "India",
  emergency: false,
  escalated: false,
  flagOrder: "",
  searchText: `case ${position} baby`,
  ...over,
});

const rows: FilterableCase[] = [
  mk(1, { country: "Nepal", emergency: true, escalated: true, flagOrder: "emergency-first" }),
  mk(2, { emergency: true }),
  mk(3, { status: "completed", conditionCode: "ncd_htn" }),
  mk(4, { country: "Bangladesh", emergency: true, escalated: true, flagOrder: "escalated-first" }),
  mk(5, { country: "Indonesia", escalated: true, status: "in progress" }),
];

const only = (f: Partial<typeof NO_CASE_FILTERS>) =>
  filterCases(rows, { ...NO_CASE_FILTERS, ...f }).map((r) => r.position);

describe("filterCases", () => {
  it("leaves every case in when nothing is on", () => {
    expect(only({})).toEqual([1, 2, 3, 4, 5]);
  });

  it("narrows by country, condition and status", () => {
    expect(only({ country: "Nepal" })).toEqual([1]);
    expect(only({ condition: "ncd_htn" })).toEqual([3]);
    expect(only({ status: "finished" })).toEqual([3]);
    expect(only({ status: "unfinished" })).toEqual([1, 2, 4, 5]);
  });

  it("puts each case in exactly one of the five kinds", () => {
    expect(only({ flag: "emergency" })).toEqual([2]);
    expect(only({ flag: "escalated" })).toEqual([5]);
    expect(only({ flag: "emergency-then-escalated" })).toEqual([1]);
    expect(only({ flag: "escalated-then-emergency" })).toEqual([4]);
    expect(only({ flag: "neither" })).toEqual([3]);
    const kinds = FLAG_FILTER_OPTIONS.filter((o) => o.value !== "all");
    const counted = kinds.flatMap((o) => only({ flag: o.value }));
    expect([...counted].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("combines filters and reads a number alone as a case number", () => {
    expect(only({ country: "Nepal", flag: "emergency" })).toEqual([]);
    expect(only({ query: " 4 " })).toEqual([4]);
    expect(only({ query: "baby" })).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("matchesFlag", () => {
  it("treats an unknown value as no filter", () => {
    expect(matchesFlag(rows[0], "all")).toBe(true);
  });
});

describe("filter counts", () => {
  it("counts only the three panel choices", () => {
    expect(panelFilterCount(NO_CASE_FILTERS)).toBe(0);
    expect(panelFilterCount({ ...NO_CASE_FILTERS, country: "Nepal", flag: "neither", condition: "x" })).toBe(3);
    expect(panelFilterCount({ ...NO_CASE_FILTERS, status: "finished", query: "a" })).toBe(0);
  });

  it("says when anything narrows the list", () => {
    expect(anyCaseFilter(NO_CASE_FILTERS)).toBe(false);
    expect(anyCaseFilter({ ...NO_CASE_FILTERS, status: "finished" })).toBe(true);
    expect(anyCaseFilter({ ...NO_CASE_FILTERS, query: " x" })).toBe(true);
    expect(anyCaseFilter({ ...NO_CASE_FILTERS, country: "Nepal" })).toBe(true);
  });
});
