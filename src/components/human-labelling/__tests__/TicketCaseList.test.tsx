import { useState } from "react";
import { render, screen, setupUser, within } from "@/test-utils";
import { fireEvent } from "@testing-library/react";
import { TicketCaseList, type CaseRow } from "../TicketCaseList";

const rows: CaseRow[] = [
  { uuid: "a", position: 1, title: "Ticket aaaa", status: null, preview: "Fever since yesterday", keyword: "Antenatal care", shortId: "3f9a2c1e", ticketId: "3f9a2c1e-aaaa-bbbb-cccc-111122223333", conditionCode: "anc", searchText: "ticket aaaa fever since yesterday" },
  { uuid: "b", position: 2, title: "Ticket bbbb", status: "in progress", preview: "Baby will not feed", keyword: "Hypertension", conditionCode: "ncd_htn", searchText: "ticket bbbb baby will not feed" },
  { uuid: "c", position: 3, title: "Ticket cccc", status: "completed", preview: "", searchText: "ticket cccc" },
];

/** Holds the fold the way the labelling page does, so the arrows can be clicked. */
function Held({
  currentUuid,
  onSelect,
  startFolded = false,
}: {
  currentUuid: string | null;
  onSelect: (uuid: string) => void;
  startFolded?: boolean;
}) {
  const [folded, setFolded] = useState(startFolded);
  return (
    <TicketCaseList
      rows={rows}
      currentUuid={currentUuid}
      onSelect={onSelect}
      folded={folded}
      onFoldedChange={setFolded}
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
    // The summary is the title on one line, with the condition in small grey under it and the short ticket id beside that.
    expect(screen.getByText("Antenatal care", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("3f9a2c1e")).toBeInTheDocument();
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
    expect(screen.getByText(/No cases match/)).toBeInTheDocument();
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

  it("filters by condition from a funnel button, and says when one is picked", async () => {
    const { user } = setup();
    expect(screen.queryByTestId("condition-active")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Filter by condition" }));
    const list = screen.getByRole("listbox", { name: "Condition" });
    expect(within(list).getByRole("option", { name: "All conditions" })).toHaveAttribute("aria-selected", "true");
    await user.click(within(list).getByRole("option", { name: "Hypertension" }));
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByTestId("condition-active")).toBeInTheDocument();
    expect(screen.getByTestId("case-count")).toHaveTextContent("1 of 3 cases");
    expect(screen.getByRole("button", { name: "Case 2, in progress" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Filter by condition" }));
    await user.click(screen.getByRole("option", { name: "All conditions" }));
    expect(screen.getByTestId("case-count")).toHaveTextContent("3 of 3 cases");
  });

  it("closes the condition list on Escape and on a click elsewhere", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Filter by condition" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Filter by condition" }));
    await user.click(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("copies the whole ticket id from a row, and reports a failure", async () => {
    const user = setupUser();
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<Held currentUuid="a" onSelect={jest.fn()} startFolded={false} />);
    // Only the case that carries an id has the button.
    expect(screen.getAllByRole("button", { name: "Copy ticket id" })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Copy ticket id" }));
    expect(writeText).toHaveBeenCalledWith("3f9a2c1e-aaaa-bbbb-cccc-111122223333");
    writeText.mockRejectedValueOnce(new Error("no"));
    await user.click(screen.getByRole("button", { name: "Copy ticket id" }));
    expect(writeText).toHaveBeenCalledTimes(2);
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

  it("folds the list away with the arrow on its edge and brings it back", async () => {
    const { user } = setup();
    const list = screen.getByTestId("ticket-case-list");
    expect(list.className).toContain("md:w-[var(--case-list-width)]");
    await user.click(screen.getByRole("button", { name: "Hide the case list" }));
    expect(list.className).toContain("md:w-9");
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show the case list" }));
    expect(list.className).toContain("md:w-[var(--case-list-width)]");
    expect(screen.getByRole("separator", { name: "Resize the list of cases" })).toBeInTheDocument();
  });

  it("opens a folded list when / is pressed to search", () => {
    setup("a", true);
    expect(screen.getByRole("button", { name: "Show the case list" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "/" });
    expect(screen.getByRole("button", { name: "Hide the case list" })).toBeInTheDocument();
  });

  it("starts at about a fifth of the row, and is wider once dragged and saved", () => {
    window.localStorage.clear();
    setup();
    const list = screen.getByTestId("ticket-case-list");
    expect(list.style.getPropertyValue("--case-list-width")).toBe("22%");
    const handle = screen.getByRole("separator", { name: "Resize the list of cases" });
    handle.parentElement!.getBoundingClientRect = () =>
      ({ left: 0, width: 1000 }) as DOMRect;
    fireEvent.mouseDown(handle);
    fireEvent.mouseMove(document, { clientX: 300 });
    fireEvent.mouseUp(document);
    expect(list.style.getPropertyValue("--case-list-width")).toBe("30%");
    expect(window.localStorage.getItem("calibrate:ticket-case-list-width")).toBe("30");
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
    const { rerender } = render(
      <TicketCaseList rows={rows} currentUuid="a" onSelect={jest.fn()} folded={false} onFoldedChange={jest.fn()} />,
    );
    const list = screen.getByRole("list");
    Object.defineProperty(list, "clientHeight", { configurable: true, value: 100 });
    const rowB = screen.getByRole("button", { name: "Case 2, in progress" });
    Object.defineProperty(rowB, "offsetTop", { configurable: true, value: 300 });
    Object.defineProperty(rowB, "offsetHeight", { configurable: true, value: 50 });
    rerender(<TicketCaseList rows={rows} currentUuid="b" onSelect={jest.fn()} folded={false} onFoldedChange={jest.fn()} />);
    expect(list.scrollTop).toBe(250);
    list.scrollTop = 600;
    rerender(<TicketCaseList rows={rows} currentUuid={null} onSelect={jest.fn()} folded={false} onFoldedChange={jest.fn()} />);
    rerender(<TicketCaseList rows={rows} currentUuid="b" onSelect={jest.fn()} folded={false} onFoldedChange={jest.fn()} />);
    expect(list.scrollTop).toBe(300);
  });
});
