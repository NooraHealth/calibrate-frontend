import { render, screen, setupUser } from "@/test-utils";
import { istToMs, parseTicket } from "@/lib/ticketView";
import { allFacts,
  TicketInfoTabs,
  allFacts,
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
    expect(panel).toHaveClass("max-h-20", "overflow-y-auto");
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

  it("always draws all three tabs, and says None in one with nothing in it", async () => {
    const u = setupUser();
    const t = build([user, note("Profile summary", "Only profile", 1)], []);
    render(<TicketInfoTabs ticket={t} />);
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    // Opens on Case details even when it is empty.
    expect(screen.getByRole("tab", { name: "Case details" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("ticket-tab-none")).toHaveTextContent("None");
    await u.click(screen.getByRole("tab", { name: "Full chat summary" }));
    expect(screen.getByTestId("ticket-tab-none")).toHaveTextContent("None");
    await u.click(screen.getByRole("tab", { name: "Profile" }));
    expect(screen.queryByTestId("ticket-tab-none")).not.toBeInTheDocument();
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Only profile");
  });

  it("says None in every tab when nothing is known, with no way to hide the panel", () => {
    render(<TicketInfoTabs ticket={build([user], [{ key: "Language", value: "hindi" }])} />);
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(screen.getByRole("tabpanel")).toHaveTextContent("None");
    expect(screen.queryByTestId("ticket-info-toggle")).not.toBeInTheDocument();
  });

  it("draws a thin line between every two neighbouring tabs", async () => {
    const u = setupUser();
    render(<TicketInfoTabs ticket={full()} />);
    expect(screen.getAllByTestId("ticket-tab-divider")).toHaveLength(2);
    await u.click(screen.getByRole("tab", { name: "Full chat summary" }));
    expect(screen.getAllByTestId("ticket-tab-divider")).toHaveLength(2);
  });

  it("draws the open tab flat on the band's own ground, with an underline and no box around it", () => {
    render(<TicketInfoTabs ticket={full()} />);
    const open = screen.getByRole("tab", { name: "Case details" });
    expect(open).toHaveClass("border-b-2", "border-[#00607F]");
    expect(open.className).not.toMatch(/rounded|shadow/);
    expect(open.className).not.toMatch(/bg-/);
    expect(screen.getByTestId("ticket-info")).toHaveClass("bg-background");
    // What the tab shows fades from the band colour, and stops short of the chat colour.
    expect(screen.getByRole("tabpanel")).toHaveClass("bg-linear-to-b", "to-[#F3F1ED]");
  });

  it("keeps inside the case details card when it is in one, without reaching for the band's edges", () => {
    const { rerender } = render(<TicketInfoTabs ticket={full()} inCard />);
    const info = screen.getByTestId("ticket-info");
    expect(info).toHaveClass("mt-4");
    expect(info.className).not.toMatch(/-mx-|bg-background/);
    // The mockup's tabs: plain words on one hairline, no icons and no lines between them.
    expect(screen.getByRole("tablist")).toHaveClass("border-b");
    expect(screen.queryAllByTestId("ticket-tab-divider")).toHaveLength(0);
    expect(screen.getByRole("tab", { name: "Case details" }).querySelector("svg")).toBeNull();
    rerender(<TicketInfoTabs ticket={full()} />);
    expect(info).toHaveClass("mt-1.5", "-mx-4", "md:-mx-6");
  });

  it("lists every fact in the card as a label and its value, with the condition in plain words and when the ticket opened and closed", () => {
    const t = build([user], [
      { key: "Country", value: "India" },
      { key: "Condition area", value: "anc_nutrition" },
      { key: "Language", value: "Hindi" },
      { key: "Trimester", value: "Third" },
      { key: "Opened", value: "2026-12-12 20:51:00" },
      { key: "Closed", value: "2026-12-12 21:34:00" },
    ]);
    render(<TicketInfoTabs ticket={t} inCard />);
    const grid = screen.getByTestId("ticket-facts-grid");
    const rows = Array.from(grid.querySelectorAll("dt")).map(
      (dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`,
    );
    expect(rows).toEqual([
      "Country: India",
      "Condition area: Anc nutrition",
      "Language: Hindi",
      "Trimester: Third",
      "Opened: 12 Dec 2026, 20:51 IST",
      "Closed: 12 Dec 2026, 21:34 IST",
    ]);
    expect(allFacts(t).map((f) => f.label)).toEqual(rows.map((r) => r.split(":")[0]));
  });

  it("leaves the country and the times out of the card's list when the ticket has none", () => {
    const t = build([user], [{ key: "Language", value: "Hindi" }]);
    render(<TicketInfoTabs ticket={t} inCard />);
    expect(allFacts(t)).toEqual([{ label: "Language", value: "Hindi" }]);
    expect(screen.getByTestId("ticket-facts-grid")).toHaveTextContent("LanguageHindi");
  });

  it("sets the summary in the page's own ink inside the card", async () => {
    const u = setupUser();
    render(<TicketInfoTabs ticket={full()} inCard />);
    await u.click(screen.getByRole("tab", { name: "Full chat summary" }));
    const p = screen.getByRole("tabpanel").querySelector("p");
    expect(p).toHaveClass("text-[#383838]");
    expect(p).not.toHaveClass("text-[#1F4E63]");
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
});

describe("a placeholder note", () => {
  it("is drawn in italics, and a real summary is not", async () => {
    const u = setupUser();
    const t = parseTicket(
      {
        name: "x",
        transcript: [
          user,
          { ...note("Summarized query (English)", "The summariser ran for this chat but its summary was not saved in the DB. Engg team is fixing", 1), placeholder: true },
          note("Profile summary", "Second pregnancy", 2),
        ],
      },
      [{ key: "Opened", value: "2026-11-16 19:00:00" }],
    )!;
    render(<TicketInfoTabs ticket={t} />);
    await u.click(screen.getByRole("tab", { name: "Full chat summary" }));
    expect(screen.getByText(/The summariser ran/)).toHaveClass("italic");
    await u.click(screen.getByRole("tab", { name: "Profile" }));
    expect(screen.getByText("Second pregnancy")).not.toHaveClass("italic");
  });
});
