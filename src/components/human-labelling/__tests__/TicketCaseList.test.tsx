import { useState } from "react";
import { render, screen, setupUser, within } from "@/test-utils";
import { fireEvent, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { reportError } from "@/lib/reportError";
import { filterCases, NO_CASE_FILTERS, type CaseFilters } from "@/lib/caseFilters";
import { TicketCaseList, type CaseRow } from "../TicketCaseList";

jest.mock("../../../lib/reportError", () => ({ reportError: jest.fn() }));
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const rows: CaseRow[] = [
  { uuid: "a", position: 1, title: "Ticket aaaa", status: null, preview: "Fever since yesterday", keyword: "Antenatal care", conditionCode: "anc", country: "India", emergency: true, escalated: false, flagOrder: "", searchText: "ticket aaaa fever since yesterday" },
  { uuid: "b", position: 2, title: "Ticket bbbb", status: "in progress", preview: "Baby will not feed", keyword: "Hypertension", conditionCode: "ncd_htn", country: "Nepal", emergency: false, escalated: true, flagOrder: "", searchText: "ticket bbbb baby will not feed" },
  { uuid: "c", position: 3, title: "Ticket cccc", conditionCode: "", status: "completed", preview: "", country: "India", emergency: true, escalated: true, flagOrder: "emergency-first", searchText: "ticket cccc" },
];

/** Owns the filters the way the labelling page does, so the list is exercised end to end. */
function Held({
  currentUuid,
  onSelect,
  startFolded = false,
  data = rows,
  onFilters,
}: {
  currentUuid: string | null;
  onSelect: (uuid: string) => void;
  startFolded?: boolean;
  data?: CaseRow[];
  onFilters?: (f: CaseFilters) => void;
}) {
  const [folded, setFolded] = useState(startFolded);
  const [filters, setFilters] = useState<CaseFilters>(NO_CASE_FILTERS);
  return (
    <TicketCaseList
      rows={data}
      shown={filterCases(data, filters)}
      filters={filters}
      onFiltersChange={(f) => {
        onFilters?.(f);
        setFilters(f);
      }}
      currentUuid={currentUuid}
      onSelect={onSelect}
      folded={folded}
      onFoldedChange={setFolded}
    />
  );
}

/** The list with fixed filters, for tests that rerender it by hand. */
function plain(currentUuid: string | null, data: CaseRow[] = rows) {
  return (
    <TicketCaseList
      rows={data}
      shown={data}
      filters={NO_CASE_FILTERS}
      onFiltersChange={jest.fn()}
      currentUuid={currentUuid}
      onSelect={jest.fn()}
      folded={false}
      onFoldedChange={jest.fn()}
    />
  );
}

function setup(currentUuid: string | null = "a", startFolded = false) {
  const onSelect = jest.fn();
  const user = setupUser();
  render(<Held currentUuid={currentUuid} onSelect={onSelect} startFolded={startFolded} />);
  return { onSelect, user };
}

describe("TicketCaseList", () => {
  beforeEach(() => window.localStorage.clear());

  it("shows each case with what the user wrote, its timing and its state", () => {
    setup();
    expect(screen.getByText("Fever since yesterday")).toBeInTheDocument();
    // A case with no preview falls back to its title.
    expect(screen.getByText("Ticket cccc")).toBeInTheDocument();
    // The summary is the title on one line, with the condition in small grey under it, and no ticket id or copy button.
    expect(screen.getByText("Antenatal care", { selector: "span" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copy ticket id" })).toBeNull();
    expect(screen.getByText("Fever since yesterday")).toHaveClass("truncate");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Case 2, in progress" })).toHaveTextContent("2Baby will not feedHypertension");
    expect(screen.getByRole("button", { name: "Case 1, not answered" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Case 2, in progress" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Case 3, completed" })).toBeInTheDocument();
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
  });

  it("marks the case being read and opens another when it is picked", async () => {
    const { onSelect, user } = setup("b");
    expect(screen.getByRole("button", { name: "Case 2, in progress" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Case 1, not answered" })).not.toHaveAttribute("aria-current");
    await user.click(screen.getByRole("button", { name: "Case 3, completed" }));
    expect(onSelect).toHaveBeenCalledWith("c");
  });

  it("searches the whole ticket, and says so when nothing matches", async () => {
    const { user } = setup();
    await user.type(screen.getByRole("searchbox", { name: "Search cases" }), "FEED");
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    expect(screen.getByText("Baby will not feed")).toBeInTheDocument();
    expect(screen.queryByText("Fever since yesterday")).not.toBeInTheDocument();
    await user.type(screen.getByRole("searchbox", { name: "Search cases" }), "zzz");
    expect(screen.getByText("No cases match these filters. Clear a filter to see more cases")).toBeInTheDocument();
  });

  it("clears the search with Escape", async () => {
    const { user } = setup();
    const box = screen.getByRole("searchbox", { name: "Search cases" });
    await user.type(box, "feed");
    await user.keyboard("{Escape}");
    expect(box).toHaveValue("");
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
  });

  it("narrows to the cases still to do, or to the finished ones", async () => {
    const { user } = setup();
    expect(screen.getByRole("radio", { name: "Unfinished 2" })).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Unfinished 2" }));
    expect(screen.getByTestId("case-count")).toHaveTextContent("2 of 3 cases");
    expect(screen.queryByRole("button", { name: "Case 3, completed" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Finished 1" }));
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    expect(screen.getByRole("button", { name: "Case 3, completed" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Case 1, not answered" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "All 3" }));
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
  });

  it("jumps to a case by its number", async () => {
    const { user } = setup();
    await user.type(screen.getByRole("searchbox", { name: "Search cases" }), "2");
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    expect(screen.getByRole("button", { name: "Case 2, in progress" })).toBeInTheDocument();
  });

  it("draws a different bar for each state, and counts how many are done", () => {
    setup();
    const states = Array.from(document.querySelectorAll("span[data-status]")).map((el) => el.getAttribute("data-status"));
    expect(states).toEqual(["none", "in progress", "completed"]);
    expect(screen.getByTestId("case-progress")).toHaveTextContent("1 of 3 done");
  });

  type U = ReturnType<typeof setupUser>;
  const openPanel = async (user: U) => {
    await user.click(screen.getByRole("button", { name: "Filter cases" }));
    return screen.getByRole("dialog", { name: "Filter cases" });
  };
  /** The header button of a group; its name carries the ticked-count pill when there is one. */
  const header = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });
  const expand = async (user: U, name: string) => {
    if (header(name).getAttribute("aria-expanded") === "false") await user.click(header(name));
  };
  const tick = async (user: U, group: string, name: RegExp | string) => {
    await expand(user, group);
    const g = screen.getByRole("group", { name: group });
    await user.click(within(g).getByRole("checkbox", { name }));
  };
  const apply = (user: U, name: RegExp = /^(Show \d+ cases?|No cases match)$/) =>
    user.click(screen.getByRole("button", { name }));
  const chipRow = () => screen.queryByTestId("filter-chips");

  it("opens a panel with every group, nothing ticked, no badge and no chips", async () => {
    const { user } = setup();
    expect(screen.queryByTestId("filter-count")).toBeNull();
    expect(chipRow()).toBeNull();
    const panel = await openPanel(user);
    expect(within(panel).getByText("Filter cases")).toBeInTheDocument();
    // Every group starts folded.
    for (const name of ["Condition", "Country", "Emergency and escalation"])
      expect(within(panel).queryByRole("group", { name })).toBeNull();
    for (const name of ["Condition", "Country", "Emergency and escalation"]) await expand(user, name);
    for (const name of ["Condition", "Country", "Emergency and escalation"])
      expect(within(panel).getByRole("group", { name })).toBeInTheDocument();
    for (const box of within(panel).getAllByRole("checkbox"))
      expect(box).toHaveAttribute("aria-checked", "false");
    expect(within(panel).getByRole("checkbox", { name: /^India/ })).toBeInTheDocument();
    expect(within(panel).getByRole("checkbox", { name: /^Nepal/ })).toBeInTheDocument();
  });

  it("shows how many cases carry each choice", async () => {
    const { user } = setup();
    const panel = await openPanel(user);
    for (const g of ["Condition", "Country", "Emergency and escalation"]) await expand(user, g);
    const count = (name: RegExp) => within(within(panel).getByRole("checkbox", { name })).getByText(/^\d+$/);
    expect(count(/^India/)).toHaveTextContent("2");
    expect(count(/^Nepal/)).toHaveTextContent("1");
    expect(count(/^Antenatal care/)).toHaveTextContent("1");
    expect(count(/^Hypertension/)).toHaveTextContent("1");
    // A case with both flags (case 3) counts under each.
    expect(count(/^Emergency/)).toHaveTextContent("2");
    expect(count(/^Escalated/)).toHaveTextContent("2");
  });

  it("draws a check mark in a ticked row and moves nothing until Apply", async () => {
    const { user } = setup();
    await openPanel(user);
    await expand(user, "Condition");
    await tick(user, "Condition", /^Hypertension/);
    const box = screen.getByRole("checkbox", { name: /^Hypertension/ });
    expect(box).toHaveAttribute("aria-checked", "true");
    expect(box.querySelector("svg")).not.toBeNull();
    expect(screen.getByRole("checkbox", { name: /^Antenatal care/ }).querySelector("svg")).toBeNull();
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
    await tick(user, "Condition", /^Hypertension/);
    expect(box).toHaveAttribute("aria-checked", "false");
  });

  it("gives the union within a group", async () => {
    const { user } = setup();
    await openPanel(user);
    await tick(user, "Country", /^India/);
    await tick(user, "Country", /^Nepal/);
    await apply(user, /^Show 3 cases$/);
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
    expect(screen.getByTestId("filter-count")).toHaveTextContent("2");
  });

  it("gives the intersection across groups", async () => {
    const { user } = setup();
    await openPanel(user);
    await tick(user, "Country", /^India/);
    await tick(user, "Emergency and escalation", /^Emergency/);
    await apply(user, /^Show 2 cases$/);
    expect(screen.getByTestId("case-count")).toHaveTextContent("2 of 3 cases");
    expect(screen.getByRole("button", { name: "Case 1, not answered" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Case 3, completed" })).toBeInTheDocument();
    expect(screen.getByTestId("filter-count")).toHaveTextContent("2");
  });

  it("combines several flags and conditions", async () => {
    const { user } = setup();
    await openPanel(user);
    await tick(user, "Emergency and escalation", /^Emergency/);
    await tick(user, "Emergency and escalation", /^Escalated/);
    await tick(user, "Condition", /^Hypertension/);
    await apply(user, /^Show 1 case$/);
    expect(screen.getByRole("button", { name: "Case 2, in progress" })).toBeInTheDocument();
  });

  it("labels Apply with what the draft would show: plural, singular, none", async () => {
    const { user } = setup();
    await openPanel(user);
    expect(screen.getByRole("button", { name: "Show 3 cases" })).toBeEnabled();
    await tick(user, "Country", /^India/);
    expect(screen.getByRole("button", { name: "Show 2 cases" })).toBeEnabled();
    await tick(user, "Emergency and escalation", /^Escalated/);
    // India cases 1 and 3; only case 3 is also escalated.
    expect(screen.getByRole("button", { name: "Show 1 case" })).toBeEnabled();
    await tick(user, "Country", /^India/);
    await tick(user, "Country", /^Nepal/);
    await tick(user, "Condition", /^Antenatal care/);
    const none = screen.getByRole("button", { name: "No cases match" });
    expect(none).toBeDisabled();
    await user.click(none);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
  });

  it("counts the Apply label within the search and the status tab", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("radio", { name: "Unfinished 2" }));
    await openPanel(user);
    await tick(user, "Country", /^India/);
    // India has cases 1 and 3, and only case 1 is unfinished.
    expect(screen.getByRole("button", { name: "Show 1 case" })).toBeInTheDocument();
  });

  it("clears the draft with Clear all in the panel, and nothing applies until Apply", async () => {
    const { user } = setup();
    await openPanel(user);
    await tick(user, "Country", /^Nepal/);
    await apply(user);
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    const panel = await openPanel(user);
    expect(within(panel).getByRole("checkbox", { name: /^Nepal/ })).toHaveAttribute("aria-checked", "true");
    await user.click(within(panel).getByRole("button", { name: "Clear all" }));
    expect(within(panel).getByRole("checkbox", { name: /^Nepal/ })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    await apply(user, /^Show 3 cases$/);
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
    expect(screen.queryByTestId("filter-count")).toBeNull();
    expect(chipRow()).toBeNull();
  });

  it("keeps the search and the status tab when the panel applies", async () => {
    const onFilters = jest.fn();
    const user = setupUser();
    render(<Held currentUuid="a" onSelect={jest.fn()} onFilters={onFilters} />);
    await user.type(screen.getByRole("searchbox", { name: "Search cases" }), "t");
    await user.click(screen.getByRole("radio", { name: "Unfinished 2" }));
    await openPanel(user);
    await tick(user, "Country", /^India/);
    await apply(user);
    expect(onFilters).toHaveBeenLastCalledWith({
      status: "unfinished",
      conditions: [],
      countries: ["India"],
      flags: [],
      query: "t",
    });
  });

  it("reports the search and tabs through onFiltersChange", async () => {
    const onFilters = jest.fn();
    const user = setupUser();
    render(<Held currentUuid="a" onSelect={jest.fn()} onFilters={onFilters} />);
    await user.type(screen.getByRole("searchbox", { name: "Search cases" }), "f");
    expect(onFilters).toHaveBeenLastCalledWith({ ...NO_CASE_FILTERS, query: "f" });
    await user.click(screen.getByRole("radio", { name: "Finished 0" }));
    expect(onFilters).toHaveBeenLastCalledWith({ ...NO_CASE_FILTERS, query: "f", status: "finished" });
  });

  it("counts the All, Unfinished and Finished tabs within the other filters", async () => {
    const { user } = setup();
    expect(screen.getByRole("radio", { name: "All 3" })).toBeInTheDocument();
    await openPanel(user);
    await tick(user, "Country", /^India/);
    await apply(user);
    expect(screen.getByRole("radio", { name: "All 2" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Unfinished 1" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Finished 1" })).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Finished 1" }));
    expect(screen.getByRole("radio", { name: "All 2" })).toBeInTheDocument();
    expect(screen.getByTestId("case-progress")).toHaveTextContent("1 of 3 done");
    await user.type(screen.getByRole("searchbox", { name: "Search cases" }), "fever");
    expect(screen.getByRole("radio", { name: "All 1" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Finished 0" })).toBeInTheDocument();
  });

  it.each([
    ["Emergency", [1, 3]],
    ["Escalated", [2, 3]],
  ] as const)("applies the emergency and escalation choice %s", async (label, positions) => {
    const { user } = setup();
    await openPanel(user);
    await tick(user, "Emergency and escalation", new RegExp(`^${label}`));
    await apply(user);
    expect(screen.getByTestId("case-count")).toHaveTextContent(`${positions.length} of 3 cases`);
    for (const n of positions) expect(screen.getByLabelText(new RegExp(`^Case ${n},`))).toBeInTheDocument();
  });

  it("keeps the header and footer outside the scrolling body", async () => {
    const { user } = setup();
    const panel = await openPanel(user);
    const body = screen.getByTestId("filter-panel-body");
    expect(body).toHaveClass("overflow-y-auto");
    expect(panel).toHaveClass("max-h-[70vh]", "flex-col");
    const applyButton = screen.getByRole("button", { name: "Show 3 cases" });
    const cancel = screen.getByRole("button", { name: "Cancel" });
    const clearAll = within(panel).getByRole("button", { name: "Clear all" });
    for (const el of [applyButton, cancel, clearAll, within(panel).getByText("Filter cases")])
      expect(body.contains(el)).toBe(false);
    expect(panel.contains(applyButton)).toBe(true);
  });

  it("drops the draft on Cancel, on Escape and on a click elsewhere", async () => {
    const { user } = setup();
    await openPanel(user);
    await tick(user, "Country", /^Nepal/);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
    await openPanel(user);
    await expand(user, "Country");
    expect(screen.getByRole("checkbox", { name: /^Nepal/ })).toHaveAttribute("aria-checked", "false");
    await tick(user, "Country", /^Nepal/);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await openPanel(user);
    await expand(user, "Country");
    expect(screen.getByRole("checkbox", { name: /^Nepal/ })).toHaveAttribute("aria-checked", "false");
    await tick(user, "Country", /^Nepal/);
    await user.click(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
    expect(screen.queryByTestId("filter-count")).toBeNull();
    expect(chipRow()).toBeNull();
  });

  it("closes the panel when its own button is pressed again", async () => {
    const { user } = setup();
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Filter cases" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows one chip per applied choice, and a chip removes only its own choice", async () => {
    const { user } = setup();
    await openPanel(user);
    await tick(user, "Country", /^India/);
    await tick(user, "Country", /^Nepal/);
    await tick(user, "Condition", /^Antenatal care/);
    await tick(user, "Emergency and escalation", /^Emergency/);
    await apply(user);
    expect(screen.getByTestId("filter-count")).toHaveTextContent("4");
    const chips = within(chipRow()!);
    for (const l of ["India", "Nepal", "Antenatal care", "Emergency"])
      expect(chips.getByRole("button", { name: `Remove filter ${l}` })).toBeInTheDocument();
    await user.click(chips.getByRole("button", { name: "Remove filter Nepal" }));
    expect(screen.getByTestId("filter-count")).toHaveTextContent("3");
    expect(screen.queryByRole("button", { name: "Remove filter Nepal" })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove filter India" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove filter Antenatal care" }));
    await user.click(screen.getByRole("button", { name: "Remove filter Emergency" }));
    expect(screen.getByTestId("filter-count")).toHaveTextContent("1");
    await user.click(screen.getByRole("button", { name: "Remove filter India" }));
    expect(chipRow()).toBeNull();
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
  });

  it("clears every chip with Clear all, keeping the status tab and the search", async () => {
    const onFilters = jest.fn();
    const user = setupUser();
    render(<Held currentUuid="a" onSelect={jest.fn()} onFilters={onFilters} />);
    await user.type(screen.getByRole("searchbox", { name: "Search cases" }), "t");
    await user.click(screen.getByRole("radio", { name: "Unfinished 2" }));
    await openPanel(user);
    await tick(user, "Country", /^India/);
    await tick(user, "Emergency and escalation", /^Emergency/);
    await apply(user);
    await user.click(within(chipRow()!).getByRole("button", { name: "Clear all" }));
    expect(onFilters).toHaveBeenLastCalledWith({
      status: "unfinished",
      conditions: [],
      countries: [],
      flags: [],
      query: "t",
    });
    expect(chipRow()).toBeNull();
    expect(screen.queryByTestId("filter-count")).toBeNull();
  });

  it("names a condition chip by its keyword, falling back to the code", () => {
    const f: CaseFilters = { ...NO_CASE_FILTERS, conditions: ["ncd_htn", "unknown_code"] };
    render(
      <TicketCaseList
        rows={rows}
        shown={rows}
        filters={f}
        onFiltersChange={jest.fn()}
        currentUuid={null}
        onSelect={jest.fn()}
        folded={false}
        onFoldedChange={jest.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Remove filter Hypertension" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove filter unknown_code" })).toBeInTheDocument();
  });

  it("starts every group folded, and a header toggles aria-expanded", async () => {
    const { user } = setup();
    await openPanel(user);
    expect(header("Condition")).toHaveAttribute("aria-expanded", "false");
    expect(header("Country")).toHaveAttribute("aria-expanded", "false");
    expect(header("Emergency and escalation")).toHaveAttribute("aria-expanded", "false");
    await user.click(header("Country"));
    expect(header("Country")).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByRole("checkbox", { name: /^Hypertension/ })).toBeNull();
    await user.click(header("Condition"));
    expect(header("Condition")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("checkbox", { name: /^Hypertension/ })).toBeInTheDocument();
    await user.click(header("Condition"));
    expect(header("Condition")).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("checkbox", { name: /^Hypertension/ })).toBeNull();
    // Country can be folded again.
    await user.click(header("Country"));
    expect(screen.queryByRole("group", { name: "Country" })).toBeNull();
  });

  it("starts the Condition group open when a condition is already applied", async () => {
    const user = setupUser();
    render(
      <TicketCaseList
        rows={rows}
        shown={rows}
        filters={{ ...NO_CASE_FILTERS, conditions: ["ncd_htn"] }}
        onFiltersChange={jest.fn()}
        currentUuid={null}
        onSelect={jest.fn()}
        folded={false}
        onFoldedChange={jest.fn()}
      />,
    );
    await openPanel(user);
    expect(header("Condition")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("checkbox", { name: /^Hypertension/ })).toHaveAttribute("aria-checked", "true");
  });

  it("shows how many choices are ticked in a group on its header", async () => {
    const { user } = setup();
    await openPanel(user);
    const note = (name: string) => within(header(name)).getByText(/chosen$/);
    expect(note("Country")).toHaveTextContent("None chosen");
    await tick(user, "Country", /^India/);
    expect(note("Country")).toHaveTextContent("1 chosen");
    await tick(user, "Country", /^Nepal/);
    expect(note("Country")).toHaveTextContent("2 chosen");
    expect(note("Emergency and escalation")).toHaveTextContent("None chosen");
    await tick(user, "Emergency and escalation", /^Escalated/);
    expect(note("Emergency and escalation")).toHaveTextContent("1 chosen");
    await tick(user, "Country", /^Nepal/);
    expect(note("Country")).toHaveTextContent("1 chosen");
    await tick(user, "Country", /^India/);
    expect(note("Country")).toHaveTextContent("None chosen");
  });

  it("opens a group with ticks already applied and leaves the others folded", async () => {
    const user = setupUser();
    render(
      <TicketCaseList
        rows={rows}
        shown={rows}
        filters={{ ...NO_CASE_FILTERS, countries: ["India"] }}
        onFiltersChange={jest.fn()}
        currentUuid={null}
        onSelect={jest.fn()}
        folded={false}
        onFoldedChange={jest.fn()}
      />,
    );
    await openPanel(user);
    expect(header("Country")).toHaveAttribute("aria-expanded", "true");
    expect(within(header("Country")).getByText("1 chosen")).toBeInTheDocument();
    expect(header("Condition")).toHaveAttribute("aria-expanded", "false");
    expect(header("Emergency and escalation")).toHaveAttribute("aria-expanded", "false");
  });

  it("scrolls an opened group inside its own capped height", async () => {
    const { user } = setup();
    await openPanel(user);
    await expand(user, "Condition");
    expect(screen.getByRole("group", { name: "Condition" })).toHaveClass("max-h-[150px]", "overflow-y-auto");
  });

  describe("live option counts", () => {
    const countOf = (name: RegExp) =>
      within(screen.getByRole("checkbox", { name })).getByText(/^\d+$/);

    it("recounts the other groups within what is ticked, and dims an option with no cases", async () => {
      const { user } = setup();
      await openPanel(user);
      for (const g of ["Condition", "Country", "Emergency and escalation"]) await expand(user, g);
      expect(countOf(/^Antenatal care/)).toHaveTextContent("1");
      expect(screen.getByRole("checkbox", { name: /^Antenatal care/ })).not.toHaveClass("opacity-50");
      await tick(user, "Country", /^Nepal/);
      // Within Nepal: only case 2 (Hypertension, escalated) is left.
      expect(countOf(/^Antenatal care/)).toHaveTextContent("0");
      expect(countOf(/^Hypertension/)).toHaveTextContent("1");
      expect(countOf(/^Emergency/)).toHaveTextContent("0");
      expect(countOf(/^Escalated/)).toHaveTextContent("1");
      expect(screen.getByRole("checkbox", { name: /^Antenatal care/ })).toHaveClass("opacity-50");
      expect(screen.getByRole("checkbox", { name: /^Emergency/ })).toHaveClass("opacity-50");
      expect(screen.getByRole("checkbox", { name: /^Hypertension/ })).not.toHaveClass("opacity-50");
      expect(screen.getByRole("checkbox", { name: /^Escalated/ })).not.toHaveClass("opacity-50");
      // Unticking brings the numbers back.
      await tick(user, "Country", /^Nepal/);
      expect(countOf(/^Antenatal care/)).toHaveTextContent("1");
      expect(countOf(/^Emergency/)).toHaveTextContent("2");
      expect(screen.getByRole("checkbox", { name: /^Antenatal care/ })).not.toHaveClass("opacity-50");
    });

    it("does not dim a ticked option even when it leaves no cases", async () => {
      const { user } = setup();
      await openPanel(user);
      await tick(user, "Country", /^Nepal/);
      await tick(user, "Emergency and escalation", /^Emergency/);
      // Emergency has 0 cases within Nepal, but it is ticked.
      expect(countOf(/^Emergency/)).toHaveTextContent("0");
      expect(screen.getByRole("checkbox", { name: /^Emergency/ })).not.toHaveClass("opacity-50");
    });

    it("keeps a group's own counts when another choice in it is ticked", async () => {
      const { user } = setup();
      await openPanel(user);
      await tick(user, "Country", /^Nepal/);
      // Union within a group: ticking Nepal leaves India's own count alone.
      expect(countOf(/^India/)).toHaveTextContent("2");
      expect(countOf(/^Nepal/)).toHaveTextContent("1");
      expect(screen.getByRole("checkbox", { name: /^India/ })).not.toHaveClass("opacity-50");
      await tick(user, "Emergency and escalation", /^Escalated/);
      expect(countOf(/^Emergency/)).toHaveTextContent("0");
      expect(countOf(/^Escalated/)).toHaveTextContent("1");
      await tick(user, "Emergency and escalation", /^Emergency/);
      expect(countOf(/^Escalated/)).toHaveTextContent("1");
      expect(countOf(/^Emergency/)).toHaveTextContent("0");
    });
  });

  it("hides the condition and country groups when no case carries one", async () => {
    const bare = rows.map((r) => ({ ...r, conditionCode: "", country: "" }));
    const user = setupUser();
    render(<Held data={bare} currentUuid="a" onSelect={jest.fn()} />);
    await openPanel(user);
    expect(screen.queryByRole("group", { name: "Condition" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Country" })).toBeNull();
    expect(header("Emergency and escalation")).toBeInTheDocument();
  });

  it("jumps to the search box on /, but not while typing somewhere else", async () => {
    const { user } = setup();
    const box = screen.getByRole("searchbox", { name: "Search cases" });
    await user.keyboard("/");
    expect(box).toHaveFocus();
    expect(box).toHaveValue("");

    box.blur();
    const other = document.createElement("input");
    document.body.appendChild(other);
    other.focus();
    fireEvent.keyDown(other, { key: "/" });
    expect(other).toHaveFocus();
    other.remove();

    fireEvent.keyDown(window, { key: "/", ctrlKey: true });
    expect(box).not.toHaveFocus();
  });

  it("has a fixed width of 320px and no divider to drag", () => {
    window.localStorage.clear();
    setup();
    const list = screen.getByTestId("ticket-case-list");
    expect(list).toHaveClass("md:w-80", "shrink-0");
    expect(list.getAttribute("style")).toBeNull();
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
  });

  it("folds with the labelled Hide cases button into a rail, and Show cases brings it back", async () => {
    const { user } = setup();
    const list = screen.getByTestId("ticket-case-list");
    const hide = screen.getByRole("button", { name: "Hide cases" });
    expect(hide).toHaveTextContent("Hide cases");
    expect(hide).toHaveClass("h-8", "rounded-lg", "text-xs", "font-semibold");
    await user.click(hide);
    expect(list).toHaveClass("md:w-14");
    expect(list).not.toHaveClass("md:w-80");
    // The list itself is hidden on a wide screen while folded.
    expect(list.querySelector(".md\\:hidden.min-h-0")).not.toBeNull();
    const show = screen.getByRole("button", { name: "Show cases" });
    expect(show).toHaveTextContent("Show cases");
    expect(screen.getByTestId("fold-count")).toHaveTextContent("3");
    await user.click(show);
    expect(list).toHaveClass("md:w-80");
    expect(screen.getByRole("button", { name: "Hide cases" })).toBeInTheDocument();
  });

  it("opens a folded list when / is pressed to search", () => {
    setup("a", true);
    expect(screen.getByRole("button", { name: "Show cases" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "/" });
    expect(screen.getByRole("button", { name: "Hide cases" })).toBeInTheDocument();
  });

  describe("copying a ticket ID", () => {
    const withIds = rows.map((r) => ({ ...r, ticketId: `full-id-${r.uuid}` }));
    const drawWithIds = () => {
      const onSelect = jest.fn();
      render(<Held data={withIds} currentUuid="b" onSelect={onSelect} />);
      return onSelect;
    };
    beforeEach(() => jest.clearAllMocks());
    afterEach(() => jest.restoreAllMocks());

    it("draws no copy button for a row with no ticket ID", () => {
      setup();
      expect(screen.queryByTestId("copy-ticket-id")).not.toBeInTheDocument();
    });

    it("copies the full ID, says so, and does not select the row", async () => {
      const user = setupUser();
      const writeText = jest.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
      const onSelect = drawWithIds();
      const buttons = screen.getAllByRole("button", { name: "Copy ticket ID" });
      expect(buttons).toHaveLength(3);
      // Only the selected row stays visible on a touch screen.
      expect(buttons[1].closest(".absolute")).toHaveClass("[@media(hover:none)]:opacity-100");
      expect(buttons[0].closest(".absolute")).not.toHaveClass("[@media(hover:none)]:opacity-100");
      await user.click(buttons[0]);
      expect(writeText).toHaveBeenCalledWith("full-id-a");
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Ticket ID copied"));
      expect(onSelect).not.toHaveBeenCalled();
    });

    it("stays silent when the browser refuses the copy", async () => {
      const user = setupUser();
      const writeText = jest.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
      drawWithIds();
      await user.click(screen.getAllByRole("button", { name: "Copy ticket ID" })[0]);
      await waitFor(() => expect(writeText).toHaveBeenCalled());
      expect(toast.success).not.toHaveBeenCalled();
      expect(reportError).toHaveBeenCalled();
    });
  });

  it("opens behind an All cases button on a phone, and closes once a case is picked", async () => {
    const { onSelect, user } = setup();
    const toggle = screen.getByRole("button", { name: /All cases/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("2 unfinished");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await user.click(within(screen.getByTestId("ticket-case-list")).getByRole("button", { name: "Case 2, in progress" }));
    expect(onSelect).toHaveBeenCalledWith("b");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps the case being read in view as the list scrolls", () => {
    const { rerender } = render(plain("a"));
    const list = screen.getByRole("list");
    Object.defineProperty(list, "clientHeight", { configurable: true, value: 100 });
    const rowB = screen.getByRole("button", { name: "Case 2, in progress" });
    Object.defineProperty(rowB, "offsetTop", { configurable: true, value: 300 });
    Object.defineProperty(rowB, "offsetHeight", { configurable: true, value: 50 });
    rerender(plain("b"));
    expect(list.scrollTop).toBe(250);
    list.scrollTop = 600;
    rerender(plain(null));
    rerender(plain("b"));
    expect(list.scrollTop).toBe(300);
  });
});

describe("flagged cases", () => {
  const flaggedRows: CaseRow[] = rows.map((r, i) => (i === 1 ? { ...r, flagged: true } : r));

  it("marks only the flagged case with a flag", () => {
    render(plain("a", flaggedRows));
    const marks = screen.getAllByTestId("case-flagged");
    expect(marks).toHaveLength(1);
    expect(marks[0]).toHaveAccessibleName("Flagged");
    expect(within(marks[0].closest("li") as HTMLElement).getByText("Baby will not feed")).toBeInTheDocument();
  });

  it("offers Flagged as a choice with its count, and narrows the list to those cases", async () => {
    const user = setupUser();
    render(<Held currentUuid="a" onSelect={jest.fn()} data={flaggedRows} />);
    await user.click(screen.getByRole("button", { name: /Filter/ }));
    await user.click(screen.getByRole("button", { name: /Emergency and escalation/ }));
    const group = screen.getByRole("button", { name: /Emergency and escalation/ }).closest("div") as HTMLElement;
    const flagged = within(group.parentElement as HTMLElement).getByRole("checkbox", { name: /^Flagged/ });
    expect(flagged).toHaveAccessibleName(/1$/);
    await user.click(flagged);
    await user.click(screen.getByRole("button", { name: /^Show 1 case/ }));
    const list = screen.getByTestId("ticket-case-list");
    expect(within(list).getAllByRole("button", { name: /^Case \d/ })).toHaveLength(1);
    expect(within(list).getByRole("button", { name: "Case 2, in progress" })).toBeInTheDocument();
  });
});

describe("TicketCaseList inside the cases drawer", () => {
  /** Owns the filters, the way the drawer's parent does. No fold props: a drawer has none. */
  function InDrawer({
    onSelect = jest.fn(),
    data = rows,
    currentUuid = "a",
    folded,
    onFoldedChange,
  }: {
    onSelect?: (uuid: string) => void;
    data?: CaseRow[];
    currentUuid?: string | null;
    folded?: boolean;
    onFoldedChange?: (folded: boolean) => void;
  }) {
    const [filters, setFilters] = useState<CaseFilters>(NO_CASE_FILTERS);
    return (
      <TicketCaseList
        variant="drawer"
        rows={data}
        shown={filterCases(data, filters)}
        filters={filters}
        onFiltersChange={setFilters}
        currentUuid={currentUuid}
        onSelect={onSelect}
        folded={folded}
        onFoldedChange={onFoldedChange}
      />
    );
  }
  const list = () => screen.getByTestId("ticket-case-list");
  const search = () => screen.getByRole("searchbox", { name: "Search cases" });

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("is a plain block that fills the drawer, not a second named part of the page", () => {
    render(<InDrawer />);
    expect(list().tagName).toBe("DIV");
    expect(list()).not.toHaveAttribute("aria-label");
    expect(list()).not.toHaveAttribute("data-tutorial");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(list()).toHaveClass("flex", "h-full", "min-h-0", "w-full", "flex-col");
    // No fixed width, no border and no background of its own.
    expect(list()).not.toHaveClass("md:w-80");
    expect(list().className).not.toMatch(/border|bg-|shrink-0/);
  });

  it("has no heading of its own, no Hide cases button and no All cases button", () => {
    render(<InDrawer />);
    expect(screen.queryByText("Cases")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hide cases" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Show cases/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /All cases/ })).not.toBeInTheDocument();
  });

  it("is always drawn, on every width, and only the rows scroll", () => {
    render(<InDrawer />);
    const panel = list().firstElementChild as HTMLElement;
    expect(panel).toHaveClass("flex", "min-h-0", "flex-1", "flex-col");
    expect(panel.className).not.toMatch(/hidden/);
    const rowsList = screen.getByRole("list");
    expect(rowsList).toHaveClass("relative", "min-h-0", "flex-1", "overflow-y-auto");
    expect(rowsList.className).not.toMatch(/max-h/);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("ignores folded and onFoldedChange", () => {
    const onFoldedChange = jest.fn();
    render(<InDrawer folded onFoldedChange={onFoldedChange} />);
    // Folded would have hidden the list and drawn a Show cases rail.
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /Show cases/ })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "/" });
    expect(search()).toHaveFocus();
    expect(onFoldedChange).not.toHaveBeenCalled();
  });

  it("jumps to the search box on /, and clears the search with Escape", async () => {
    const user = setupUser();
    render(<InDrawer />);
    await user.keyboard("/");
    expect(search()).toHaveFocus();
    expect(search()).toHaveValue("");
    await user.keyboard("feed");
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    await user.keyboard("{Escape}");
    expect(search()).toHaveValue("");
    expect(search()).not.toHaveFocus();
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
  });

  it("jumps to a case by its number and says so when nothing matches", async () => {
    const user = setupUser();
    render(<InDrawer />);
    await user.type(search(), "2");
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    expect(screen.getByRole("button", { name: "Case 2, in progress" })).toBeInTheDocument();
    await user.type(search(), "zzz");
    expect(screen.getByText("No cases match these filters. Clear a filter to see more cases")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("keeps the tabs and the progress line", async () => {
    const user = setupUser();
    render(<InDrawer />);
    expect(screen.getByTestId("case-progress")).toHaveTextContent("1 of 3 done");
    await user.click(screen.getByRole("radio", { name: "Unfinished 2" }));
    expect(screen.getByTestId("case-count")).toHaveTextContent("2 of 3 cases");
    await user.click(screen.getByRole("radio", { name: "Finished 1" }));
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    await user.click(screen.getByRole("radio", { name: "All 3" }));
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
  });

  it("keeps the filter panel and its chips", async () => {
    const user = setupUser();
    render(<InDrawer />);
    await user.click(screen.getByRole("button", { name: "Filter cases" }));
    expect(screen.getByRole("dialog", { name: "Filter cases" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Country/ }));
    await user.click(within(screen.getByRole("group", { name: "Country" })).getByRole("checkbox", { name: /^Nepal/ }));
    await user.click(screen.getByRole("button", { name: "Show 1 case" }));
    expect(screen.queryByRole("dialog", { name: "Filter cases" })).not.toBeInTheDocument();
    expect(screen.getByTestId("filter-count")).toHaveTextContent("1");
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    await user.click(screen.getByRole("button", { name: "Remove filter Nepal" }));
    expect(screen.queryByTestId("filter-chips")).not.toBeInTheDocument();
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
  });

  it("marks the case being read, opens the one picked and copies a ticket ID", async () => {
    const user = setupUser();
    const onSelect = jest.fn();
    const writeText = jest.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    const withIds = rows.map((r) => ({ ...r, ticketId: `full-id-${r.uuid}` }));
    render(<InDrawer data={withIds} currentUuid="b" onSelect={onSelect} />);
    expect(screen.getByRole("button", { name: "Case 2, in progress" })).toHaveAttribute("aria-current", "true");
    await user.click(screen.getAllByRole("button", { name: "Copy ticket ID" })[0]);
    expect(writeText).toHaveBeenCalledWith("full-id-a");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Ticket ID copied"));
    expect(onSelect).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Case 3, completed" }));
    expect(onSelect).toHaveBeenCalledWith("c");
  });

  it("draws an empty job without a list or a filled progress bar", () => {
    render(<InDrawer data={[]} currentUuid={null} />);
    expect(screen.getByTestId("case-progress")).toHaveTextContent("0 of 0 done");
    expect(screen.getByTestId("case-count")).toHaveTextContent("0 of 0 cases");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(list().querySelector('[style="width: 0%;"]')).not.toBeNull();
  });

  it("keeps the case being read in view as the rows scroll", () => {
    const draw = (currentUuid: string | null) => (
      <TicketCaseList
        variant="drawer"
        rows={rows}
        shown={rows}
        filters={NO_CASE_FILTERS}
        onFiltersChange={jest.fn()}
        currentUuid={currentUuid}
        onSelect={jest.fn()}
      />
    );
    const { rerender } = render(draw("a"));
    const rowsList = screen.getByRole("list");
    Object.defineProperty(rowsList, "clientHeight", { configurable: true, value: 100 });
    const rowB = screen.getByRole("button", { name: "Case 2, in progress" });
    Object.defineProperty(rowB, "offsetTop", { configurable: true, value: 300 });
    Object.defineProperty(rowB, "offsetHeight", { configurable: true, value: 50 });
    rerender(draw("b"));
    expect(rowsList.scrollTop).toBe(250);
  });
});
