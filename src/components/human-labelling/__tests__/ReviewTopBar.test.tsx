import { fireEvent, render, screen, setupUser, within } from "@/test-utils";
import { ReviewTopBar, type ReviewTopBarProps } from "../ReviewTopBar";

function props(over: Partial<ReviewTopBarProps> = {}): ReviewTopBarProps {
  return {
    title: "Weekly review (week 4)",
    position: 4,
    total: 8,
    done: 3,
    hasPrev: true,
    hasNext: true,
    onPrev: jest.fn(),
    onNext: jest.fn(),
    casesOpen: false,
    onOpenCases: jest.fn(),
    status: "idle",
    reasonNeeded: false,
    onRetry: jest.fn(),
    onShowIntro: jest.fn(),
    density: "comfortable",
    onDensityChange: jest.fn(),
    ...over,
  };
}

function setup(over: Partial<ReviewTopBarProps> = {}) {
  const p = props(over);
  const view = render(<ReviewTopBar {...p} />);
  return { p, ...view };
}

const helpButton = () => screen.getByTestId("help-menu-button");
const settingsButton = () => screen.getByTestId("settings-menu-button");

async function openShortcuts(user: ReturnType<typeof setupUser>) {
  await user.click(helpButton());
  await user.click(screen.getByRole("menuitem", { name: "Keyboard shortcuts" }));
  return screen.getByRole("dialog", { name: "Keyboard shortcuts" });
}

describe("ReviewTopBar: the brand and the job", () => {
  it("draws the logo, the job's name and nothing after Settings by default", () => {
    setup();
    const bar = screen.getByTestId("review-topbar");
    expect(bar.tagName).toBe("HEADER");
    expect(within(bar).getByAltText("Noora Health")).toBeInTheDocument();
    expect(
      within(bar).getByRole("heading", { level: 1, name: "Weekly review (week 4)" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("job-completed")).not.toBeInTheDocument();
    // Settings is the last control on the right when the page adds nothing.
    const right = settingsButton().parentElement!.parentElement!.parentElement!;
    expect(right.lastElementChild).toContainElement(settingsButton());
  });

  it("shows a Completed tag once the whole job is completed", () => {
    setup({ completed: true });
    expect(screen.getByTestId("job-completed")).toHaveTextContent("Completed");
  });

  it("draws what the page hands it after the Settings button", () => {
    setup({ trailing: <button type="button">Job info</button> });
    const extra = screen.getByRole("button", { name: "Job info" });
    const right = extra.parentElement!;
    expect(right.lastElementChild).toBe(extra);
    expect(
      settingsButton().compareDocumentPosition(extra) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("ReviewTopBar: moving between cases", () => {
  it("says where the reader is and how many cases are done", () => {
    setup();
    const button = screen.getByTestId("case-switcher");
    expect(button).toHaveAttribute(
      "aria-label",
      "Case 4 of 8, 3 done. Open the list of cases",
    );
    expect(button).toHaveAttribute("aria-haspopup", "dialog");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button.className).toContain("tabular-nums");
    expect(screen.getByTestId("case-switcher-long")).toHaveTextContent("Case 4 of 8 · 3 done");
    expect(screen.getByTestId("case-switcher-short")).toHaveTextContent("4 / 8");
  });

  it("opens the list of cases and says when it is open", async () => {
    const user = setupUser();
    const { p, rerender } = setup();
    await user.click(screen.getByTestId("case-switcher"));
    expect(p.onOpenCases).toHaveBeenCalledTimes(1);
    rerender(<ReviewTopBar {...p} casesOpen />);
    expect(screen.getByTestId("case-switcher")).toHaveAttribute("aria-expanded", "true");
  });

  it("goes to the case before and the case after", async () => {
    const user = setupUser();
    const { p } = setup();
    await user.click(screen.getByRole("button", { name: "Previous case" }));
    expect(p.onPrev).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Next case" }));
    expect(p.onNext).toHaveBeenCalledTimes(1);
  });

  it("switches Previous off on the first case and Next off on the last", async () => {
    const user = setupUser();
    const { p } = setup({ hasPrev: false, hasNext: false });
    expect(screen.getByTestId("case-prev")).toBeDisabled();
    expect(screen.getByTestId("case-next")).toBeDisabled();
    await user.click(screen.getByTestId("case-prev"));
    await user.click(screen.getByTestId("case-next"));
    expect(p.onPrev).not.toHaveBeenCalled();
    expect(p.onNext).not.toHaveBeenCalled();
  });
});

describe("ReviewTopBar: whether the answers are saved", () => {
  it("announces changes politely and keeps the walkthrough's anchor", () => {
    setup();
    const line = screen.getByTestId("save-status");
    expect(line).toHaveAttribute("aria-live", "polite");
    expect(line).toHaveAttribute("data-tutorial", "job-saved");
  });

  it.each([
    ["idle", false, "idle", "Saves as you go"],
    ["saving", false, "saving", "Saving"],
    ["saved", false, "saved", "Saved"],
    ["saved", true, "reason", "Saved. A reason is needed"],
    // A reason only matters once the answer itself is saved.
    ["saving", true, "saving", "Saving"],
    ["idle", true, "idle", "Saves as you go"],
  ] as const)("says %s (reason needed: %s) in words with an icon", (status, reasonNeeded, state, words) => {
    setup({ status, reasonNeeded });
    const line = screen.getByTestId("save-status");
    expect(line).toHaveAttribute("data-status", state);
    expect(line).toHaveTextContent(words);
    expect(line.textContent).toBe(words);
    expect(line.querySelector("svg")).not.toBeNull();
    // On a phone only the icon shows; the words stay for a screen reader.
    expect(within(line).getByText(words).className).toContain("sr-only");
    expect(within(line).queryByRole("button")).not.toBeInTheDocument();
  });

  it("offers Try again when a save failed", async () => {
    const user = setupUser();
    const { p } = setup({ status: "error", reasonNeeded: true });
    const line = screen.getByTestId("save-status");
    expect(line).toHaveAttribute("data-status", "error");
    expect(line).toHaveTextContent("Not saved.Try again");
    expect(line.querySelector("svg")).not.toBeNull();
    await user.click(within(line).getByRole("button", { name: "Try again" }));
    expect(p.onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("ReviewTopBar: the Help menu", () => {
  it("is closed until Help is pressed, and closes when it is pressed again", async () => {
    const user = setupUser();
    setup();
    expect(helpButton()).toHaveAttribute("aria-label", "Help");
    expect(helpButton()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await user.click(helpButton());
    expect(helpButton()).toHaveAttribute("aria-expanded", "true");
    const menu = screen.getByRole("menu", { name: "Help" });
    expect(within(menu).getAllByRole("menuitem").map((i) => i.textContent)).toEqual([
      "How this works",
      "Keyboard shortcuts",
    ]);
    // The first choice is ready for the keyboard.
    expect(screen.getByRole("menuitem", { name: "How this works" })).toHaveFocus();

    await user.click(helpButton());
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("opens the welcome again and closes the menu", async () => {
    const user = setupUser();
    const { p } = setup();
    await user.click(helpButton());
    await user.click(screen.getByRole("menuitem", { name: "How this works" }));
    expect(p.onShowIntro).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("moves between its choices with the arrow, Home and End keys", async () => {
    const user = setupUser();
    setup();
    await user.click(helpButton());
    const first = screen.getByRole("menuitem", { name: "How this works" });
    const last = screen.getByRole("menuitem", { name: "Keyboard shortcuts" });

    await user.keyboard("{ArrowDown}");
    expect(last).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(first).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(last).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(first).toHaveFocus();
    await user.keyboard("{End}");
    expect(last).toHaveFocus();
    await user.keyboard("{Home}");
    expect(first).toHaveFocus();
    // Any other key is left alone.
    await user.keyboard("a");
    expect(first).toHaveFocus();
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("closes on Escape and hands the keyboard back to the Help button", async () => {
    const user = setupUser();
    setup();
    await user.click(helpButton());
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(helpButton()).toHaveFocus();
  });

  it("closes when the reader tabs out of it", async () => {
    const user = setupUser();
    setup();
    await user.click(helpButton());
    await user.tab();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("closes on a click outside, and stays open on a click inside", async () => {
    const user = setupUser();
    setup();
    await user.click(helpButton());
    fireEvent.mouseDown(screen.getByRole("menu"));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.click(screen.getByRole("heading", { level: 1 }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});

describe("ReviewTopBar: the keyboard shortcuts", () => {
  it("lists every shortcut as its keys and what they do", async () => {
    const user = setupUser();
    setup();
    const dialog = await openShortcuts(user);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(
      within(dialog).getByRole("heading", { level: 2, name: "Keyboard shortcuts" }),
    ).toBeInTheDocument();

    const row = (id: string) => screen.getByTestId(`shortcut-${id}`);
    const keys = (id: string) =>
      Array.from(row(id).querySelectorAll("kbd")).map((k) => k.textContent);
    const words = (id: string) => row(id).querySelector("dd")?.textContent;

    expect(keys("answer")).toEqual(["1", "5"]);
    expect(row("answer").querySelector("dt")).toHaveTextContent("1 to 5");
    expect(words("answer")).toBe("Pick an answer for the next open question");
    expect(keys("continue")).toEqual(["Enter"]);
    expect(words("continue")).toBe("Continue to the next step");
    expect(keys("cases")).toEqual(["/"]);
    expect(words("cases")).toBe("Open the list of cases");
    expect(keys("close")).toEqual(["Esc"]);
    expect(words("close")).toBe("Close a panel");
    expect(keys("messages")).toEqual(["j", "k"]);
    expect(row("messages").querySelector("dt")).toHaveTextContent("j and k");
    expect(words("messages")).toBe("Move between messages");
    expect(keys("find")).toEqual(["f"]);
    expect(words("find")).toBe("Find in the chat");
    expect(keys("case")).toEqual(["←Left arrow", "→Right arrow"]);
    expect(words("case")).toBe("Change the case");
    expect(within(dialog).getAllByRole("definition")).toHaveLength(7);
  });

  it("closes from its own button and hands the keyboard back to Help", async () => {
    const user = setupUser();
    setup();
    const dialog = await openShortcuts(user);
    const close = within(dialog).getByRole("button", { name: "Got it" });
    expect(close).toHaveFocus();
    await user.click(close);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(helpButton()).toHaveFocus();
  });

  it("closes on Escape", async () => {
    const user = setupUser();
    setup();
    await openShortcuts(user);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(helpButton()).toHaveFocus();
  });

  it("closes on a click outside it, and not on a click inside", async () => {
    const user = setupUser();
    setup();
    const dialog = await openShortcuts(user);
    await user.click(within(dialog).getByText("Close a panel"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByTestId("shortcuts-overlay"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the keyboard inside while it is open", async () => {
    const user = setupUser();
    setup();
    const dialog = await openShortcuts(user);
    const close = within(dialog).getByRole("button", { name: "Got it" });
    await user.tab();
    expect(close).toHaveFocus();
    await user.tab({ shift: true });
    expect(close).toHaveFocus();
    // A key that is not Tab is left alone.
    await user.keyboard("a");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("lifts the top row above the page only while the shortcuts are open", async () => {
    const user = setupUser();
    setup();
    const bar = screen.getByTestId("review-topbar");
    expect(bar.className).toContain("z-20");
    await openShortcuts(user);
    expect(bar.className).toContain("z-50");
    expect(bar.className).not.toContain("z-20");
  });
});

describe("ReviewTopBar: the Settings menu", () => {
  it("holds one choice, Density, and shows which is on", async () => {
    const user = setupUser();
    setup({ density: "compact" });
    expect(settingsButton()).toHaveAttribute("aria-label", "Settings");
    expect(settingsButton()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("group", { name: "Settings" })).not.toBeInTheDocument();

    await user.click(settingsButton());
    expect(settingsButton()).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByRole("group", { name: "Settings" });
    const density = within(panel).getByRole("group", { name: "Density" });
    expect(within(density).getAllByRole("button")).toHaveLength(2);
    expect(within(density).getByRole("button", { name: "Compact" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(density).getByRole("button", { name: "Comfortable" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("reports the density that was picked and stays open", async () => {
    const user = setupUser();
    const { p } = setup();
    await user.click(settingsButton());
    expect(screen.getByRole("button", { name: "Comfortable" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Compact" }));
    expect(p.onDensityChange).toHaveBeenCalledWith("compact");
    await user.click(screen.getByRole("button", { name: "Comfortable" }));
    expect(p.onDensityChange).toHaveBeenLastCalledWith("comfortable");
    expect(screen.getByRole("group", { name: "Settings" })).toBeInTheDocument();
  });

  it("closes when Settings is pressed again, on Escape and on a click outside", async () => {
    const user = setupUser();
    setup();
    await user.click(settingsButton());
    await user.click(settingsButton());
    expect(screen.queryByRole("group", { name: "Settings" })).not.toBeInTheDocument();

    await user.click(settingsButton());
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Settings" })).not.toBeInTheDocument();
    expect(settingsButton()).toHaveFocus();

    await user.click(settingsButton());
    await user.click(screen.getByTestId("save-status"));
    expect(screen.queryByRole("group", { name: "Settings" })).not.toBeInTheDocument();
  });

  it("leaves the keyboard where it is when it was not in the menu", async () => {
    const user = setupUser();
    setup();
    await user.click(settingsButton());
    const switcher = screen.getByTestId("case-switcher");
    switcher.focus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Settings" })).not.toBeInTheDocument();
    expect(switcher).toHaveFocus();
  });
});

describe("ReviewTopBar: one menu at a time", () => {
  it("closes Help when Settings opens, and Settings when Help opens", async () => {
    const user = setupUser();
    setup();
    await user.click(helpButton());
    await user.click(settingsButton());
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Settings" })).toBeInTheDocument();
    expect(helpButton()).toHaveAttribute("aria-expanded", "false");

    await user.click(helpButton());
    expect(screen.getByRole("menu", { name: "Help" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Settings" })).not.toBeInTheDocument();
    expect(settingsButton()).toHaveAttribute("aria-expanded", "false");

    // Escape still finds the menu that is open now, not the one opened first.
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(helpButton()).toHaveFocus();
  });
});
