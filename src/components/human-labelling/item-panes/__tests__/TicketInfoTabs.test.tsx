import { render, screen, setupUser } from "@/test-utils";
import { istToMs, parseTicket } from "@/lib/ticketView";
import {
  TicketInfoTabs,
  caseFacts,
  profileNotes,
  summaryNotes,
} from "../TicketInfoTabs";

const at = (s: string) => ({ at_ist: s, ts: istToMs(s) });
const note = (label: string, text: string, ts: number) => ({
  role: "note",
  label,
  kind: "note",
  content: text,
  ...at("2026-11-16 19:01:00"),
  ts,
});
const user = {
  role: "user",
  label: "User",
  kind: "message",
  content: "Hello",
  ...at("2026-11-16 19:01:00"),
};
const facts = [
  { key: "Condition area", value: "anc_edd" },
  { key: "Language", value: "hindi" },
  { key: "State", value: "Bihar" },
  { key: "Expected due date", value: "2027-01-01" },
  { key: "Time until due", value: "6 weeks" },
  { key: "Trimester", value: "Third" },
];
const KEY = "calibrate:ticket-info-hidden";

const build = (transcript: unknown[], metadata = facts) =>
  parseTicket({ name: "t", transcript }, metadata)!;
const full = () =>
  build([
    user,
    note("Summarized query", "Original summary", 1),
    note("Summarized query (English)", "English summary", 2),
    note("Profile summary", "Second pregnancy", 3),
  ]);

describe("TicketInfoTabs", () => {
  it("draws three tabs, opens on Case details, and leaves out the area and language that are chips above", () => {
    render(<TicketInfoTabs ticket={full()} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Case details", "Full chat summary", "Profile"]);
    expect(screen.getByRole("tab", { name: "Case details" })).toHaveAttribute("aria-selected", "true");
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveAccessibleName("Case details");
    for (const label of ["State", "Expected due date", "Time until due", "Trimester"]) {
      expect(panel).toHaveTextContent(label);
    }
    expect(panel).toHaveTextContent("Bihar");
    expect(panel).not.toHaveTextContent("Area");
    expect(panel).not.toHaveTextContent("Language");
    // Short, and scrolls inside itself.
    expect(panel).toHaveClass("max-h-[4.5rem]", "overflow-y-auto");
  });

  it("shows the English summary in preference to the original, and the profile in its own tab", async () => {
    const u = setupUser();
    render(<TicketInfoTabs ticket={full()} />);
    await u.click(screen.getByRole("tab", { name: "Full chat summary" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("English summary");
    expect(screen.getByRole("tabpanel")).not.toHaveTextContent("Original summary");
    await u.click(screen.getByRole("tab", { name: "Profile" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Second pregnancy");
  });

  it("falls back to the original summary when there is no English one", () => {
    expect(summaryNotes([{ label: "Summarized query", text: "Orig" }])).toEqual([
      { label: "Summarized query", text: "Orig" },
    ]);
    expect(summaryNotes([])).toEqual([]);
    expect(profileNotes([{ label: "Profile summary", text: "P" }])).toHaveLength(1);
    expect(caseFacts([{ label: "Language", value: "x" }, { label: "State", value: "y" }])).toEqual([
      { label: "State", value: "y" },
    ]);
  });

  it("does not draw a tab with nothing in it, and opens on the first one left", () => {
    const t = build([user, note("Profile summary", "Only profile", 1)], []);
    render(<TicketInfoTabs ticket={t} />);
    expect(screen.getAllByRole("tab")).toHaveLength(1);
    expect(screen.getByRole("tab", { name: "Profile" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Only profile");
  });

  it("draws nothing at all when no tab has anything", () => {
    const { container } = render(<TicketInfoTabs ticket={build([user], [{ key: "Language", value: "hindi" }])} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("uses a generic icon for a fact with no icon of its own", () => {
    const t = build([user], [{ key: "Baby age", value: "2 months" }]);
    render(<TicketInfoTabs ticket={t} />);
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Baby age2 months");
  });

  it("moves between tabs with the arrow keys, Home and End, keeping one tab in the tab order", async () => {
    const u = setupUser();
    render(<TicketInfoTabs ticket={full()} />);
    const [details, summary, profile] = screen.getAllByRole("tab");
    expect(details).toHaveAttribute("tabindex", "0");
    expect(summary).toHaveAttribute("tabindex", "-1");
    details.focus();
    await u.keyboard("{ArrowRight}");
    expect(summary).toHaveFocus();
    expect(summary).toHaveAttribute("aria-selected", "true");
    await u.keyboard("{ArrowRight}");
    expect(profile).toHaveFocus();
    await u.keyboard("{ArrowRight}");
    expect(details).toHaveFocus();
    await u.keyboard("{ArrowLeft}");
    expect(profile).toHaveFocus();
    await u.keyboard("{Home}");
    expect(details).toHaveFocus();
    await u.keyboard("{End}");
    expect(profile).toHaveFocus();
    // Any other key does nothing.
    await u.keyboard("a");
    expect(profile).toHaveFocus();
  });

  it("hides and shows the panel with the arrow, says which, and remembers it", async () => {
    const u = setupUser();
    const { unmount } = render(<TicketInfoTabs ticket={full()} />);
    const toggle = screen.getByTestId("ticket-info-toggle");
    expect(toggle).toHaveAccessibleName("Hide details");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveTextContent("");
    await u.click(toggle);
    expect(screen.queryByRole("tabpanel")).not.toBeInTheDocument();
    expect(toggle).toHaveAccessibleName("Show details");
    expect(window.localStorage.getItem(KEY)).toBe("1");
    // The tabs stay.
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    unmount();
    render(<TicketInfoTabs ticket={full()} />);
    expect(screen.queryByRole("tabpanel")).not.toBeInTheDocument();
    // Choosing a tab opens the panel again.
    await u.click(screen.getByRole("tab", { name: "Profile" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Second pregnancy");
    expect(window.localStorage.getItem(KEY)).toBe("0");
    await u.click(screen.getByTestId("ticket-info-toggle"));
    await u.click(screen.getByTestId("ticket-info-toggle"));
    expect(screen.getByRole("tabpanel")).toBeInTheDocument();
  });

  it("works for this visit when the browser will not keep the choice", async () => {
    const u = setupUser();
    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    try {
      render(<TicketInfoTabs ticket={full()} />);
      expect(screen.getByRole("tabpanel")).toBeInTheDocument();
      await u.click(screen.getByTestId("ticket-info-toggle"));
      expect(screen.queryByRole("tabpanel")).not.toBeInTheDocument();
    } finally {
      get.mockRestore();
      set.mockRestore();
    }
  });
});
