import { useState } from "react";
import type { ComponentProps } from "react";
import { fireEvent, render, screen, setupUser, within } from "@/test-utils";
import { filterCases, NO_CASE_FILTERS, type CaseFilters } from "@/lib/caseFilters";
import { CaseDrawer } from "../CaseDrawer";
import type { CaseRow } from "../TicketCaseList";

jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

// The real list, except in the one test that needs a drawer with no search box.
const mockList = { bare: false };
jest.mock("../TicketCaseList", () => {
  const actual = jest.requireActual("../TicketCaseList");
  return {
    ...actual,
    TicketCaseList: (props: ComponentProps<typeof actual.TicketCaseList>) =>
      mockList.bare ? <p data-testid="bare-list">No list</p> : <actual.TicketCaseList {...props} />,
  };
});

const rows: CaseRow[] = [
  { uuid: "a", position: 1, title: "Ticket aaaa", status: null, preview: "Fever since yesterday", keyword: "Antenatal care", conditionCode: "anc", country: "India", emergency: true, escalated: false, flagOrder: "", searchText: "ticket aaaa fever since yesterday" },
  { uuid: "b", position: 2, title: "Ticket bbbb", status: "in progress", preview: "Baby will not feed", keyword: "Hypertension", conditionCode: "ncd_htn", country: "Nepal", emergency: false, escalated: true, flagOrder: "", searchText: "ticket bbbb baby will not feed" },
  { uuid: "c", position: 3, title: "Ticket cccc", conditionCode: "", status: "completed", preview: "", country: "India", emergency: true, escalated: true, flagOrder: "emergency-first", searchText: "ticket cccc" },
];

type HeldProps = {
  startOpen?: boolean;
  startFilters?: CaseFilters;
  currentUuid?: string | null;
  onSelect?: (uuid: string) => void;
  onClose?: () => void;
  onFilters?: (filters: CaseFilters) => void;
};

/** Owns the open state and the filters the way the labelling page does, with the button that opens the drawer. */
function Held({
  startOpen = true,
  startFilters = NO_CASE_FILTERS,
  currentUuid = "a",
  onSelect = jest.fn(),
  onClose,
  onFilters,
}: HeldProps) {
  const [open, setOpen] = useState(startOpen);
  const [filters, setFilters] = useState<CaseFilters>(startFilters);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Case 1 of 3
      </button>
      <button type="button">Next case</button>
      <CaseDrawer
        open={open}
        onClose={() => {
          onClose?.();
          setOpen(false);
        }}
        rows={rows}
        shown={filterCases(rows, filters)}
        filters={filters}
        onFiltersChange={(f) => {
          onFilters?.(f);
          setFilters(f);
        }}
        currentUuid={currentUuid}
        onSelect={onSelect}
      />
    </div>
  );
}

function setup(props: HeldProps = {}) {
  const onClose = jest.fn();
  const onSelect = jest.fn();
  const onFilters = jest.fn();
  const user = setupUser();
  render(<Held onClose={onClose} onSelect={onSelect} onFilters={onFilters} {...props} />);
  return { onClose, onSelect, onFilters, user };
}

const drawer = () => screen.getByRole("dialog", { name: "List of cases" });
const closed = () => expect(screen.queryByTestId("case-drawer")).not.toBeInTheDocument();
const opener = () => screen.getByRole("button", { name: "Case 1 of 3" });
const search = () => screen.getByRole("searchbox", { name: "Search cases" });
const closeButton = () => screen.getByTestId("case-drawer-close");
const lastRow = () => screen.getByRole("button", { name: "Case 3, completed" });

describe("CaseDrawer", () => {
  beforeEach(() => {
    mockList.bare = false;
    jest.clearAllMocks();
  });
  afterEach(() => jest.restoreAllMocks());

  it("draws nothing while it is closed, so the list's keys are off", () => {
    setup({ startOpen: false });
    closed();
    expect(screen.queryByTestId("case-drawer-scrim")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ticket-case-list")).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "/" });
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "Escape" });
    fireEvent.keyDown(document.body, { key: "Tab" });
    closed();
  });

  it("opens as a named window over the page, with a heading and the whole list inside", () => {
    setup();
    const panel = drawer();
    expect(panel).toHaveAttribute("aria-modal", "true");
    expect(panel).toHaveAttribute("data-testid", "case-drawer");
    expect(panel).toHaveAttribute("data-tutorial", "case-list");
    expect(within(panel).getByRole("heading", { name: "Cases" })).toBeInTheDocument();
    // The list is the drawer variant: no second "List of cases", no fold button.
    const list = within(panel).getByTestId("ticket-case-list");
    expect(list.tagName).toBe("DIV");
    expect(list).not.toHaveAttribute("aria-label");
    expect(document.querySelectorAll('[data-tutorial="case-list"]')).toHaveLength(1);
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hide cases" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /All cases/ })).not.toBeInTheDocument();
    expect(within(panel).getAllByRole("listitem")).toHaveLength(3);
  });

  it("is fixed to the left edge, full width on a phone and 360px from md up, above the page", () => {
    setup();
    expect(drawer()).toHaveClass("fixed", "inset-y-0", "left-0", "z-50", "w-full", "md:w-[360px]", "bg-white");
    expect(drawer().className).toMatch(/shadow-\[/);
    expect(screen.getByTestId("case-drawer-scrim")).toHaveClass("fixed", "inset-0", "z-50");
  });

  it("slides in with a short transition, and with none under reduced motion", () => {
    setup();
    expect(drawer()).toHaveClass(
      "translate-x-0",
      "starting:-translate-x-full",
      "transition-transform",
      "duration-200",
      "motion-reduce:transition-none",
    );
    expect(drawer().className).not.toMatch(/transition-all/);
    expect(screen.getByTestId("case-drawer-scrim")).toHaveClass(
      "starting:opacity-0",
      "transition-opacity",
      "motion-reduce:transition-none",
    );
  });

  it("closes from the dimmed page, which is not a stop for the Tab key", async () => {
    const { onClose, user } = setup();
    const scrim = screen.getByTestId("case-drawer-scrim");
    expect(scrim).toHaveAccessibleName("Close the list of cases");
    expect(scrim).toHaveAttribute("tabindex", "-1");
    expect(scrim).toHaveClass("cursor-pointer");
    expect(drawer()).not.toContainElement(scrim);
    await user.click(scrim);
    expect(onClose).toHaveBeenCalledTimes(1);
    closed();
  });

  it("closes from the close button in its header", async () => {
    const { onClose, user } = setup();
    expect(closeButton()).toHaveAccessibleName("Close the list of cases");
    expect(closeButton()).toHaveClass("cursor-pointer", "h-11", "w-11", "focus-visible:ring-2");
    expect(closeButton()).not.toHaveAttribute("title");
    await user.click(closeButton());
    expect(onClose).toHaveBeenCalledTimes(1);
    closed();
  });

  it("moves the focus to the search box on opening and back to the opener on closing", async () => {
    const { user } = setup({ startOpen: false });
    await user.click(opener());
    expect(search()).toHaveFocus();
    await user.click(closeButton());
    closed();
    expect(opener()).toHaveFocus();
  });

  it("puts the focus on the close button when there is no search box", async () => {
    mockList.bare = true;
    const { user } = setup({ startOpen: false });
    await user.click(opener());
    expect(screen.getByTestId("bare-list")).toBeInTheDocument();
    expect(closeButton()).toHaveFocus();
    // With one stop, Tab stays on it in both directions.
    await user.tab();
    expect(closeButton()).toHaveFocus();
    await user.tab({ shift: true });
    expect(closeButton()).toHaveFocus();
  });

  it("leaves the focus alone on closing when the opener is gone", async () => {
    const extra = document.createElement("button");
    document.body.appendChild(extra);
    extra.focus();
    const { user } = setup();
    expect(search()).toHaveFocus();
    extra.remove();
    await user.click(closeButton());
    closed();
    expect(document.body).toHaveFocus();
  });

  it("copes with nothing holding the focus when it opens", async () => {
    const nothing = jest.spyOn(document, "activeElement", "get").mockReturnValue(null);
    const { user } = setup();
    nothing.mockRestore();
    expect(search()).toHaveFocus();
    await user.click(closeButton());
    closed();
  });

  it("closes on Escape when the search is empty and the filter panel is shut", async () => {
    const { onClose, onFilters, user } = setup({ startOpen: false });
    await user.click(opener());
    const heard = jest.fn();
    document.addEventListener("keydown", heard);
    await user.keyboard("{Escape}");
    document.removeEventListener("keydown", heard);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onFilters).not.toHaveBeenCalled();
    closed();
    expect(opener()).toHaveFocus();
    // The page under the drawer never hears the key that closed it.
    expect(heard).not.toHaveBeenCalled();
  });

  it("lets Escape close the filter panel first, then clear the search, then close the drawer", async () => {
    const { onClose, user } = setup();
    await user.type(search(), "feed");
    await user.click(screen.getByRole("button", { name: "Filter cases" }));
    expect(screen.getByRole("dialog", { name: "Filter cases" })).toBeInTheDocument();

    // 1. The filter panel closes. The search and the drawer stay.
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Filter cases" })).not.toBeInTheDocument();
    expect(search()).toHaveValue("feed");
    expect(onClose).not.toHaveBeenCalled();

    // 2. From the search box, the box clears itself. The drawer stays.
    await user.click(search());
    await user.keyboard("{Escape}");
    expect(search()).toHaveValue("");
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
    expect(onClose).not.toHaveBeenCalled();
    expect(drawer()).toBeInTheDocument();

    // 3. Only now does it close, even though the search box let go of the focus.
    expect(document.body).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    closed();
  });

  it("clears a search on Escape from anywhere else in the drawer before it closes", async () => {
    const { onClose, onFilters, user } = setup({ startFilters: { ...NO_CASE_FILTERS, status: "unfinished", query: "feed" } });
    expect(search()).toHaveValue("feed");
    screen.getByRole("button", { name: "Case 2, in progress" }).focus();
    await user.keyboard("{Escape}");
    // Only the search goes; the tab that was picked stays.
    expect(onFilters).toHaveBeenLastCalledWith({ ...NO_CASE_FILTERS, status: "unfinished", query: "" });
    expect(search()).toHaveValue("");
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    closed();
  });

  it("clears a search on Escape when the key lands on the page itself", () => {
    const { onClose, onFilters } = setup({ startFilters: { ...NO_CASE_FILTERS, query: "feed" } });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onFilters).toHaveBeenLastCalledWith(NO_CASE_FILTERS);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("does not close on the Escape that cancels a word being composed, or on other keys", () => {
    const { onClose } = setup();
    fireEvent.keyDown(search(), { key: "Escape", isComposing: true });
    fireEvent.keyDown(search(), { key: "a" });
    fireEvent.keyDown(search(), { key: "Enter" });
    expect(onClose).not.toHaveBeenCalled();
    expect(drawer()).toBeInTheDocument();
  });

  it("keeps Tab inside the drawer, wrapping at both ends", async () => {
    const { user } = setup();
    // From the last stop, Tab goes to the first, not out to the page.
    lastRow().focus();
    await user.tab();
    expect(closeButton()).toHaveFocus();
    // From the first stop, Shift+Tab goes to the last.
    await user.tab({ shift: true });
    expect(lastRow()).toHaveFocus();
    // In between, Tab moves one stop as usual.
    closeButton().focus();
    await user.tab();
    expect(search()).toHaveFocus();
    await user.tab({ shift: true });
    expect(closeButton()).toHaveFocus();
    expect(screen.getByRole("button", { name: "Next case" })).not.toHaveFocus();
  });

  it("brings the focus back into the drawer when Tab is pressed from outside it", async () => {
    const { user } = setup();
    (document.activeElement as HTMLElement).blur();
    expect(document.body).toHaveFocus();
    await user.tab();
    expect(closeButton()).toHaveFocus();
    (document.activeElement as HTMLElement).blur();
    await user.tab({ shift: true });
    expect(lastRow()).toHaveFocus();
  });

  it("opens the case picked, then closes", async () => {
    const calls: string[] = [];
    const onSelect = jest.fn((uuid: string) => calls.push(`select ${uuid}`));
    const onClose = jest.fn(() => calls.push("close"));
    const { user } = setup({ startOpen: false, onSelect, onClose });
    await user.click(opener());
    await user.click(screen.getByRole("button", { name: "Case 2, in progress" }));
    expect(calls).toEqual(["select b", "close"]);
    closed();
    expect(opener()).toHaveFocus();
  });

  it("hands the cases, the case being read and the filters through to the list", async () => {
    const { onFilters, user } = setup({ currentUuid: "b", startFilters: { ...NO_CASE_FILTERS, status: "unfinished" } });
    expect(screen.getByRole("button", { name: "Case 2, in progress" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Case 1, not answered" })).not.toHaveAttribute("aria-current");
    // `shown` is what is listed; `rows` is what is counted.
    expect(screen.getByRole("radio", { name: "Unfinished 2" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("case-count")).toHaveTextContent("2 of 3 cases");
    expect(screen.getByTestId("case-progress")).toHaveTextContent("1 of 3 done");
    expect(screen.queryByRole("button", { name: "Case 3, completed" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "All 3" }));
    expect(onFilters).toHaveBeenLastCalledWith(NO_CASE_FILTERS);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("jumps to the search box on / while it is open", async () => {
    const { user } = setup();
    lastRow().focus();
    await user.keyboard("/");
    expect(search()).toHaveFocus();
    expect(search()).toHaveValue("");
  });
});
