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

  const openPanel = async (user: ReturnType<typeof setupUser>) => {
    await user.click(screen.getByRole("button", { name: "Filter cases" }));
    return screen.getByRole("dialog", { name: "Filter cases" });
  };
  const pick = async (user: ReturnType<typeof setupUser>, group: string, name: string) => {
    const g = screen.getByRole("radiogroup", { name: group });
    await user.click(within(g).getByRole("radio", { name }));
  };
  const apply = (user: ReturnType<typeof setupUser>) => user.click(screen.getByRole("button", { name: "Apply" }));

  it("opens a panel with every group and nothing applied, and no badge", async () => {
    const { user } = setup();
    expect(screen.queryByTestId("filter-count")).toBeNull();
    const panel = await openPanel(user);
    expect(within(panel).getByText("Filter cases")).toBeInTheDocument();
    for (const name of ["Condition", "Country", "Emergency and escalation"])
      expect(within(panel).getByRole("radiogroup", { name })).toBeInTheDocument();
    expect(within(panel).getByRole("radio", { name: "All conditions" })).toHaveAttribute("aria-checked", "true");
    expect(within(panel).getByRole("radio", { name: "All countries" })).toHaveAttribute("aria-checked", "true");
    expect(within(panel).getByRole("radio", { name: "All cases" })).toHaveAttribute("aria-checked", "true");
    expect(within(panel).getByRole("radio", { name: "India" })).toBeInTheDocument();
    expect(within(panel).getByRole("radio", { name: "Nepal" })).toBeInTheDocument();
  });

  it("filters by condition only once Apply is pressed, and shows a badge", async () => {
    const { user } = setup();
    await openPanel(user);
    await pick(user, "Condition", "Hypertension");
    expect(screen.getByRole("radio", { name: "Hypertension" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
    await apply(user);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("filter-count")).toHaveTextContent("1");
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    expect(screen.getByRole("button", { name: "Case 2, in progress" })).toBeInTheDocument();
  });

  it("filters by country and counts each applied group in the badge", async () => {
    const { user } = setup();
    await openPanel(user);
    await pick(user, "Country", "India");
    await apply(user);
    expect(screen.getByTestId("case-count")).toHaveTextContent("2 of 3 cases");
    expect(screen.getByTestId("filter-count")).toHaveTextContent("1");
    await openPanel(user);
    // Reopening starts from what is applied.
    expect(screen.getByRole("radio", { name: "India" })).toHaveAttribute("aria-checked", "true");
    await pick(user, "Condition", "Antenatal care");
    await pick(user, "Emergency and escalation", "Emergency only");
    await apply(user);
    expect(screen.getByTestId("filter-count")).toHaveTextContent("3");
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    expect(screen.getByRole("button", { name: "Case 1, not answered" })).toBeInTheDocument();
  });

  it("counts the All, Unfinished and Finished tabs within the other filters", async () => {
    const { user } = setup();
    expect(screen.getByRole("radio", { name: "All 3" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Unfinished 2" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Finished 1" })).toBeInTheDocument();
    await openPanel(user);
    await pick(user, "Country", "India");
    await apply(user);
    // India holds cases 1 (not started) and 3 (completed).
    expect(screen.getByRole("radio", { name: "All 2" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Unfinished 1" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Finished 1" })).toBeInTheDocument();
    // The tab being open does not change the counts, and the overall progress stays whole.
    await user.click(screen.getByRole("radio", { name: "Finished 1" }));
    expect(screen.getByRole("radio", { name: "All 2" })).toBeInTheDocument();
    expect(screen.getByTestId("case-progress")).toHaveTextContent("1 of 3 done");
    // The search narrows the counts too.
    await user.type(screen.getByRole("searchbox", { name: "Search cases" }), "fever");
    expect(screen.getByRole("radio", { name: "All 1" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Finished 0" })).toBeInTheDocument();
  });

  it.each([
    ["All cases", [1, 2, 3]],
    ["Emergency only", [1]],
    ["Escalated only", [2]],
    ["Emergency, then escalated", [3]],
    ["Escalated, then emergency", []],
    ["Neither", []],
  ] as const)("applies the emergency and escalation choice %s", async (label, positions) => {
    const { user } = setup();
    await openPanel(user);
    await pick(user, "Emergency and escalation", label);
    await apply(user);
    expect(screen.getByTestId("case-count")).toHaveTextContent(`${positions.length} of 3 cases`);
    for (const n of positions) expect(screen.getByLabelText(new RegExp(`^Case ${n},`))).toBeInTheDocument();
    if (positions.length === 0)
      expect(screen.getByText("No cases match these filters. Clear a filter to see more cases")).toBeInTheDocument();
  });

  it("clears the draft with Clear and applies it with Apply", async () => {
    const { user } = setup();
    await openPanel(user);
    await pick(user, "Country", "Nepal");
    await apply(user);
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByRole("radio", { name: "All countries" })).toHaveAttribute("aria-checked", "true");
    // Clear only resets the draft, so nothing has changed yet.
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    await apply(user);
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
    expect(screen.queryByTestId("filter-count")).toBeNull();
  });

  it("keeps the search and the status tab when the panel applies", async () => {
    const onFilters = jest.fn();
    const user = setupUser();
    render(<Held currentUuid="a" onSelect={jest.fn()} onFilters={onFilters} />);
    await user.type(screen.getByRole("searchbox", { name: "Search cases" }), "t");
    await user.click(screen.getByRole("radio", { name: "Unfinished 2" }));
    await openPanel(user);
    await pick(user, "Country", "India");
    await apply(user);
    expect(onFilters).toHaveBeenLastCalledWith({ status: "unfinished", condition: "", country: "India", flag: "all", query: "t" });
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

  it("closes the panel on Escape and on a click elsewhere", async () => {
    const { user } = setup();
    await openPanel(user);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await openPanel(user);
    await user.click(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
    // Closing without Apply drops the draft.
    await openPanel(user);
    await pick(user, "Country", "Nepal");
    await user.keyboard("{Escape}");
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
    expect(screen.queryByTestId("filter-count")).toBeNull();
  });

  it("closes the panel when its own button is pressed again", async () => {
    const { user } = setup();
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Filter cases" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("hides the condition and country groups when no case carries one", async () => {
    const bare = rows.map((r) => ({ ...r, conditionCode: "", country: "" }));
    const user = setupUser();
    render(<Held data={bare} currentUuid="a" onSelect={jest.fn()} />);
    await openPanel(user);
    expect(screen.queryByRole("radiogroup", { name: "Condition" })).toBeNull();
    expect(screen.queryByRole("radiogroup", { name: "Country" })).toBeNull();
    expect(screen.getByRole("radiogroup", { name: "Emergency and escalation" })).toBeInTheDocument();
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
