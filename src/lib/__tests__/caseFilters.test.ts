import {
  FLAG_FILTER_OPTIONS,
  NO_CASE_FILTERS,
  anyCaseFilter,
  filterCases,
  matchesFlag,
  panelFilterCount,
  toggled,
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
    expect(only({ countries: ["Nepal"] })).toEqual([1]);
    expect(only({ conditions: ["ncd_htn"] })).toEqual([3]);
    expect(only({ status: "finished" })).toEqual([3]);
    expect(only({ status: "unfinished" })).toEqual([1, 2, 4, 5]);
  });

  it("keeps the cases that carry the flag, so a case with both matches either choice", () => {
    expect(only({ flags: ["emergency"] })).toEqual([1, 2, 4]);
    expect(only({ flags: ["escalated"] })).toEqual([1, 4, 5]);
    expect(FLAG_FILTER_OPTIONS.map((o) => o.label)).toEqual(["Emergency", "Escalated"]);
  });

  it("combines filters and reads a number alone as a case number", () => {
    expect(only({ countries: ["Nepal"], flags: ["emergency"] })).toEqual([1]);
    expect(only({ countries: ["Nepal"], flags: ["escalated"], status: "finished" })).toEqual([]);
    expect(only({ query: " 4 " })).toEqual([4]);
    expect(only({ query: "baby" })).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("choosing several at once", () => {
  it("shows a case that matches any choice ticked in a group", () => {
    expect(only({ countries: ["Nepal", "Indonesia"] })).toEqual([1, 5]);
    expect(only({ conditions: ["ncd_htn", "newborn_care"] })).toEqual([1, 2, 3, 4, 5]);
    expect(only({ flags: ["emergency", "escalated"] })).toEqual([1, 2, 4, 5]);
  });

  it("needs a case to match every group that has something ticked", () => {
    expect(only({ countries: ["Nepal", "India"], flags: ["emergency"] })).toEqual([1, 2]);
    expect(only({ countries: ["Indonesia", "India"], flags: ["emergency", "escalated"] })).toEqual([2, 5]);
    expect(only({ countries: ["Nepal"], conditions: ["ncd_htn"] })).toEqual([]);
  });
});

describe("matchesFlag", () => {
  it("reads one kind at a time", () => {
    expect(matchesFlag(rows[0], "emergency")).toBe(true);
    expect(matchesFlag(rows[0], "escalated")).toBe(true);
    expect(matchesFlag(rows[1], "emergency")).toBe(true);
    expect(matchesFlag(rows[1], "escalated")).toBe(false);
    expect(matchesFlag(rows[2], "emergency")).toBe(false);
    expect(matchesFlag(rows[2], "escalated")).toBe(false);
  });
});

describe("toggled", () => {
  it("adds a value that is missing and removes one that is there", () => {
    expect(toggled(["a"], "b")).toEqual(["a", "b"]);
    expect(toggled(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("filter counts", () => {
  it("counts only the three panel choices", () => {
    expect(panelFilterCount(NO_CASE_FILTERS)).toBe(0);
    expect(panelFilterCount({ ...NO_CASE_FILTERS, countries: ["Nepal", "India"], flags: ["escalated"], conditions: ["x"] })).toBe(4);
    expect(panelFilterCount({ ...NO_CASE_FILTERS, status: "finished", query: "a" })).toBe(0);
  });

  it("says when anything narrows the list", () => {
    expect(anyCaseFilter(NO_CASE_FILTERS)).toBe(false);
    expect(anyCaseFilter({ ...NO_CASE_FILTERS, status: "finished" })).toBe(true);
    expect(anyCaseFilter({ ...NO_CASE_FILTERS, query: " x" })).toBe(true);
    expect(anyCaseFilter({ ...NO_CASE_FILTERS, countries: ["Nepal"] })).toBe(true);
  });
});
