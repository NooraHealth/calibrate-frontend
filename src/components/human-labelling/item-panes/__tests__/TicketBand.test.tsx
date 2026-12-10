import React from "react";
import { act } from "@testing-library/react";
import { toast } from "sonner";
import { render, screen, setupUser, waitFor, within } from "@/test-utils";
import { reportError } from "@/lib/reportError";
import { istToMs, parseTicket } from "@/lib/ticketView";
import { TicketBand, useBandHeight, type TicketFind } from "../TicketBand";
import { TicketItemPane } from "../TicketItemPane";


jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("../../../../lib/reportError", () => ({ reportError: jest.fn() }));

const at = (s: string) => ({ at_ist: s, ts: istToMs(s) });
const meta = [
  { key: "Condition area", value: "anc_edd" },
  { key: "State", value: "Bihar" },
  { key: "Language", value: "hindi" },
  { key: "Expected due date", value: "2027-01-01" },
  { key: "Time until due", value: "6 weeks" },
  { key: "Trimester", value: "Third" },
  { key: "Baby age", value: "2 months" },
  { key: "Opened", value: "2026-11-16 19:00:00" },
  { key: "Closed", value: "2026-11-16 22:00:00" },
  { key: "Escalated", value: "2026-11-16 19:30:00" },
  { key: "Escalated to", value: "Medical Officer" },
];
const payload = {
  name: "77286594-f7cd-4880-4d30-40705fd6c6e8",
  transcript: [
    {
      role: "user", label: "User", kind: "message", content: "Help me",
      emergency_tag: true, tags: ["ai-Medical", "is-medical"], ...at("2026-11-16 19:05:00"),
    },
    {
      role: "assistant", label: "MSE", kind: "message", content: "How old is the baby?",
      ...at("2026-11-16 19:10:00"),
    },
  ],
};
const ticket = parseTicket(payload, meta)!;

const find = (over: Partial<TicketFind> = {}): TicketFind => ({
  inputRef: React.createRef<HTMLInputElement>(),
  open: false, query: "", count: 0, cursor: 0, searching: false,
  onOpen: jest.fn(), onClose: jest.fn(), onType: jest.fn(), onStep: jest.fn(),
  ...over,
});

describe("TicketBand", () => {
  beforeEach(() => jest.clearAllMocks());

  it("draws no ticket id, and names its parts Overview and Timeline", () => {
    render(<TicketBand ticket={ticket} />);
    expect(screen.getByRole("region", { name: "Overview" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Overview" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Timeline" })).toBeInTheDocument();
    expect(screen.queryByTestId("ticket-id-chip")).not.toBeInTheDocument();
    // Nothing to switch with, so no arrows.
    expect(screen.queryByRole("group", { name: "Switch ticket" })).not.toBeInTheDocument();
  });

  it("switches ticket from the Overview line, with Ticket n of N, beside find", async () => {
    const user = setupUser();
    const onPrev = jest.fn();
    const onNext = jest.fn();
    render(
      <TicketBand
        ticket={ticket}
        find={find()}
        nav={{ position: 2, total: 30, hasPrev: true, hasNext: true, onPrev, onNext }}
      />,
    );
    const overview = screen.getByRole("region", { name: "Overview" });
    expect(within(overview).getByText("Ticket 2 of 30")).toBeInTheDocument();
    expect(within(overview).getByRole("button", { name: "Find in chat" })).toBeInTheDocument();
    await user.click(within(overview).getByRole("button", { name: "Previous ticket" }));
    await user.click(within(overview).getByRole("button", { name: "Next ticket" }));
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("greys out the arrow at either end of the job", () => {
    render(
      <TicketBand
        ticket={ticket}
        nav={{ position: 1, total: 1, hasPrev: false, hasNext: false, onPrev: jest.fn(), onNext: jest.fn() }}
      />,
    );
    expect(screen.getByRole("button", { name: "Previous ticket" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next ticket" })).toBeDisabled();
  });

  it("draws area, then language, then escalated and probed, as chips on one line that scrolls sideways", async () => {
    const user = setupUser();
    render(<TicketBand ticket={ticket} />);
    const chips = screen.getByRole("list", { name: "Flags" });
    expect(chips).toHaveClass("flex-nowrap", "overflow-x-auto");
    expect(within(chips).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Antenatal care: due date",
      "hindi",
      "Emergency",
      "Escalated · 19:30",
      "Probed",
    ]);
    expect(screen.getByTestId("chip-area")).toHaveClass("bg-[#E2F3EC]", "text-[#00634A]");
    expect(screen.getByTestId("chip-language")).toHaveClass("bg-[#F1E8FB]");
    expect(screen.queryByTestId("chip-country")).toBeNull();
    await user.hover(screen.getByTestId("flag-probed"));
    expect(await screen.findByText("The MSE asked a question")).toBeInTheDocument();
  });

  it("shows an Emergency chip between the language and escalated chips only when the ticket carries the tag", () => {
    const { unmount } = render(<TicketBand ticket={ticket} />);
    const chip = screen.getByTestId("flag-emergency");
    expect(chip).toHaveTextContent("Emergency");
    expect(chip).toHaveClass("bg-[#FBE3EC]", "text-[#8F1745]");
    expect(chip.querySelector("svg")).not.toBeNull();
    const ids = within(screen.getByRole("list", { name: "Flags" }))
      .getAllByRole("listitem")
      .map((li) => li.firstElementChild?.querySelector("[data-testid]")?.getAttribute("data-testid"));
    expect(ids.indexOf("flag-emergency")).toBe(ids.indexOf("chip-language") + 1);
    expect(ids.indexOf("flag-escalated")).toBe(ids.indexOf("flag-emergency") + 1);
    unmount();
    const calm = parseTicket(
      { transcript: [{ ...payload.transcript[0], emergency_tag: false }, payload.transcript[1]] },
      meta,
    )!;
    render(<TicketBand ticket={calm} />);
    expect(screen.queryByTestId("flag-emergency")).not.toBeInTheDocument();
  });

  it("puts the country first when the item has one, and shows it as the only chip when nothing else applies", () => {
    const withCountry = parseTicket(payload, [...meta, { key: "Country", value: "Nepal" }])!;
    const { unmount } = render(<TicketBand ticket={withCountry} />);
    const items = within(screen.getByRole("list", { name: "Flags" })).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Nepal");
    expect(screen.getByTestId("chip-country")).toHaveClass("bg-[#EAF0F4]");
    unmount();
    const only = parseTicket(
      payload,
      [{ key: "Country", value: "India" }],
    )!;
    render(<TicketBand ticket={only} />);
    expect(screen.getByTestId("chip-country")).toHaveTextContent("India");
  });

  it("says where an escalation went, and draws no chip row when nothing applies", () => {
    const other = parseTicket(payload, [
      ...meta.filter((m) => m.key !== "Escalated to"),
      { key: "Escalated to", value: "Doctor" },
    ])!;
    const { unmount } = render(<TicketBand ticket={other} />);
    expect(screen.getByTestId("flag-escalated")).toBeInTheDocument();
    unmount();
    const quiet = parseTicket(
      { transcript: [{ role: "user", label: "User", kind: "message", content: "Hi", ...at("2026-11-16 19:05:00") }] },
      [],
    )!;
    render(<TicketBand ticket={quiet} />);
    expect(screen.queryByRole("list", { name: "Flags" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Ticket timeline" })).not.toBeInTheDocument();
    expect(screen.getByTestId("ticket-info")).toHaveTextContent("None");
  });

  it("keeps the legend out of the band", () => {
    render(<TicketBand ticket={ticket} />);
    expect(screen.queryByRole("list", { name: "Message colours" })).not.toBeInTheDocument();
  });

  it("draws the legend of message colours in a strip under the chat", () => {
    render(<TicketItemPane payload={payload} metadata={meta} />);
    const strip = screen.getByTestId("ticket-legend");
    expect(strip).toHaveTextContent("UserMSEAutomatedInternal note");
    expect(within(strip).getByRole("list", { name: "Message colours" })).toBeInTheDocument();
    expect(screen.getByTestId("ticket-band")).not.toContainElement(strip);
  });

  it("pins the legend flush with the bottom of the scrolling column, with bubble-shaped swatches", () => {
    render(<TicketItemPane payload={payload} metadata={meta} />);
    const strip = screen.getByTestId("ticket-legend");
    // md:-bottom-6 cancels the column's own md:pb-6, so no message shows beneath the strip.
    expect(strip).toHaveClass("md:sticky", "md:-bottom-6");
    const swatch = strip.querySelector("li i");
    expect(swatch).toHaveClass("w-4", "h-3", "rounded-md");
  });

  it("draws each timeline step as an icon and a time, with its name only in the hover text and the spoken label", async () => {
    const user = setupUser();
    render(<TicketBand ticket={ticket} onJump={jest.fn()} />);
    const timeline = screen.getByRole("region", { name: "Ticket timeline" });
    expect(timeline.querySelector("ol")).toHaveClass("flex-nowrap", "overflow-x-auto");
    const opened = within(timeline).getByRole("button", { name: "Jump to opened, 16 Nov, 19:00" });
    expect(opened).toHaveTextContent("19:00");
    expect(opened.querySelector("svg")).not.toBeNull();
    // Four steps: opened, escalated, probed and closed. The first reply is not drawn.
    expect(within(timeline).getAllByRole("button")).toHaveLength(4);
    expect(within(timeline).getByTestId("ticket-step-probed")).toBeInTheDocument();
    expect(within(timeline).queryByTestId("ticket-step-first-reply")).not.toBeInTheDocument();
    // The name is not drawn, but it is in the hover text.
    await user.hover(opened);
    // The spoken text and the hover text.
    expect(await screen.findAllByText("Opened")).toHaveLength(2);
  });

  it("writes the time taken on the line between two steps", () => {
    render(<TicketBand ticket={ticket} onJump={jest.fn()} />);
    // Opened 19:00, escalated 19:30, first reply 19:10 (so first reply comes before escalated), closed 22:00.
    const gaps = screen.getAllByTestId(/^ticket-gap-/).map((g) => g.textContent);
    expect(gaps).toEqual(["10 min", "20 min", "2h 30m"]);
    expect(screen.queryByTestId("ticket-gap-closed")).not.toBeInTheDocument();
  });

  it("shows the day under every timeline step, even on the same day", () => {
    render(<TicketBand ticket={ticket} onJump={jest.fn()} />);
    const timeline = screen.getByRole("region", { name: "Ticket timeline" });
    const days = within(timeline).getAllByText("16 Nov");
    expect(days).toHaveLength(4);
  });

  it("shows a later day for a step on another day, and the time between steps", () => {
    const multiDay = parseTicket(payload, [
      ...meta.filter((m) => m.key !== "Closed"),
      { key: "Closed", value: "2026-11-17 09:10:00" },
    ])!;
    render(<TicketBand ticket={multiDay} onJump={jest.fn()} />);
    const timeline = screen.getByRole("region", { name: "Ticket timeline" });
    expect(within(timeline).getAllByText("16 Nov")).toHaveLength(3);
    expect(within(timeline).getByText("17 Nov")).toBeInTheDocument();
    expect(timeline).toHaveTextContent("09:10");
    expect(screen.getByTestId("ticket-gap-escalated")).toHaveTextContent("13h 40m");
    expect(screen.getByRole("button", { name: "Jump to opened, 16 Nov, 19:00" })).toBeInTheDocument();
  });

  it("jumps to a step's message, and draws plain steps with no jump", async () => {
    const user = setupUser();
    const onJump = jest.fn();
    const { unmount } = render(<TicketBand ticket={ticket} onJump={onJump} />);
    await user.click(screen.getByTestId("ticket-step-closed"));
    expect(onJump).toHaveBeenCalledWith(expect.objectContaining({ key: "closed" }));
    // The probed chip jumps to the question too.
    await user.click(screen.getByRole("list", { name: "Flags" }).querySelector("[data-testid='ticket-step-probed']") as HTMLElement);
    expect(onJump).toHaveBeenLastCalledWith(expect.objectContaining({ key: "probed" }));
    unmount();
    render(<TicketBand ticket={ticket} />);
    const timeline = screen.getByRole("region", { name: "Ticket timeline" });
    expect(within(timeline).queryByRole("button")).not.toBeInTheDocument();
    expect(timeline).toHaveTextContent("Opened");
  });

  it("makes every timeline button at least 28px tall, on a wide screen too", () => {
    render(<TicketBand ticket={ticket} onJump={jest.fn()} />);
    const buttons = within(screen.getByRole("region", { name: "Ticket timeline" })).getAllByRole("button");
    expect(buttons.length).toBeGreaterThan(0);
    for (const b of buttons) expect(b).toHaveClass("min-h-7", "noora:md:min-h-7");
  });

  it("puts find at the right end of the Overview line, and draws the line for find alone", () => {
    const quiet = parseTicket(
      { transcript: [{ role: "user", label: "User", kind: "message", content: "Hi", ...at("2026-11-16 19:05:00") }] },
      [],
    )!;
    render(<TicketBand ticket={quiet} find={find()} />);
    const overview = screen.getByRole("region", { name: "Overview" });
    expect(within(overview).getByRole("button", { name: "Find in chat" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Flags" })).not.toBeInTheDocument();
  });

  it("keeps the label and chips left, the switcher and find right, on one row, and only the chips scroll", () => {
    render(
      <TicketBand
        ticket={ticket}
        find={find()}
        nav={{ position: 1, total: 30, hasPrev: false, hasNext: true, onPrev: jest.fn(), onNext: jest.fn() }}
      />,
    );
    const overview = screen.getByRole("region", { name: "Overview" });
    expect(overview).toHaveClass("flex-nowrap");
    const kids = Array.from(overview.children);
    // Label first, the chips straight after it, then the switcher and find.
    expect(kids[0]).toHaveTextContent("Overview");
    expect(kids[1]).toBe(within(overview).getByRole("list", { name: "Flags" }));
    expect(kids[1]).toHaveClass("min-w-0", "overflow-x-auto");
    expect(kids[2]).toContainElement(within(overview).getByRole("group", { name: "Switch ticket" }));
    expect(kids[2]).toContainElement(within(overview).getByRole("button", { name: "Find in chat" }));
    expect(kids[2]).toHaveClass("flex-none", "ml-auto");
  });

  it("keeps room for what was typed when there are no matches", () => {
    render(<TicketBand ticket={ticket} find={find({ open: true, query: "zzzz", count: 0, searching: true })} />);
    expect(screen.getByRole("searchbox", { name: "Find in chat" })).toHaveValue("zzzz");
    expect(screen.getByRole("searchbox", { name: "Find in chat" })).toHaveClass("min-w-[6rem]");
    expect(screen.getByText("No matches")).toBeInTheDocument();
  });

  it("opens find from its button, and the field steps, clears and closes", async () => {
    const user = setupUser();
    const closed = find();
    const { rerender } = render(<TicketBand ticket={ticket} find={closed} />);
    await user.click(screen.getByRole("button", { name: "Find in chat" }));
    expect(closed.onOpen).toHaveBeenCalled();

    const open = find({ open: true, query: "baby", count: 3, cursor: 1, searching: true });
    rerender(<TicketBand ticket={ticket} find={open} />);
    const box = screen.getByRole("searchbox", { name: "Find in chat" });
    expect(box).toHaveFocus();
    expect(screen.getByText("2 of 3")).toBeInTheDocument();
    await user.type(box, "{Enter}");
    expect(open.onStep).toHaveBeenLastCalledWith(1);
    await user.type(box, "{Shift>}{Enter}{/Shift}");
    expect(open.onStep).toHaveBeenLastCalledWith(-1);
    await user.click(screen.getByRole("button", { name: "Next match" }));
    await user.click(screen.getByRole("button", { name: "Previous match" }));
    // The first Escape clears the words; with none typed the next puts the field away.
    await user.type(box, "{Escape}");
    expect(open.onType).toHaveBeenCalledWith("");
    expect(open.onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Close find" }));
    expect(open.onClose).toHaveBeenCalledTimes(1);

    const empty = find({ open: true });
    rerender(<TicketBand ticket={ticket} find={empty} />);
    await user.type(screen.getByRole("searchbox"), "{Escape}");
    expect(empty.onClose).toHaveBeenCalled();
    rerender(<TicketBand ticket={ticket} find={find({ open: true, query: "zz", searching: true, count: 0 })} />);
    expect(screen.getByText("No matches")).toBeInTheDocument();
  });
});

describe("the messages", () => {
  it("draws no ! or ? mark on a message, and tags with a robot or a stethoscope", () => {
    render(<TicketItemPane payload={{ ...payload, transcript: payload.transcript.map((t) => ({ ...t })) }} metadata={meta} />);
    const chat = within(screen.getByTestId("ticket-messages"));
    expect(chat.queryByTestId("marker-emergency")).not.toBeInTheDocument();
    expect(chat.queryByTestId("marker-probe")).not.toBeInTheDocument();
    // Chats that are not rubric tickets keep every tag.
    expect(chat.getByText("ai-Medical").querySelector("[data-tag-icon=ai]")).not.toBeNull();
    expect(chat.getByText("is-medical").querySelector("[data-tag-icon=person]")).not.toBeNull();
    expect(chat.queryByText("Marked as emergency")).not.toBeInTheDocument();
  });

  it("puts the nurse and automated messages on the right and the user on the left, all the same width", () => {
    render(
      <TicketItemPane
        payload={{
          transcript: [
            { role: "user", label: "User", kind: "message", content: "Hello there", ...at("2026-11-16 19:05:00") },
            { role: "assistant", label: "MSE", kind: "message", content: "Hi", ...at("2026-11-16 19:06:00") },
            { role: "assistant", label: "Automated", kind: "message", content: "Welcome", ...at("2026-11-16 19:07:00") },
          ],
        }}
        metadata={[]}
      />,
    );
    const chat = within(screen.getByTestId("ticket-messages"));
    const wrap = (t: string) => chat.getByText(t).closest("div.max-w-full") as HTMLElement;
    for (const t of ["Hello there", "Hi", "Welcome"]) expect(wrap(t).className).toContain("md:max-w-[78%]");
    expect(wrap("Hello there").className).toContain("md:mr-auto");
    expect(wrap("Hi").className).toContain("md:ml-auto");
    expect(wrap("Welcome").className).toContain("md:ml-auto");
    expect(wrap("Welcome").querySelector("[data-ticket-bubble]")!.className).toContain("border-dashed");
  });
});

describe("useBandHeight", () => {
  function Host() {
    const ref = React.useRef<HTMLDivElement>(null);
    useBandHeight(ref, "--band-h", true);
    return (
      <div ref={ref} data-testid="host">
        <div data-testid="ticket-band" />
      </div>
    );
  }

  it("keeps the band's height in a variable, and follows it when it changes", () => {
    const observers: { cb: () => void }[] = [];
    const disconnect = jest.fn();
    (global as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
      constructor(cb: () => void) { observers.push({ cb }); }
      observe() {}
      disconnect = disconnect;
    };
    let height = 120;
    jest.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => height);
    const { unmount } = render(<Host />);
    expect(screen.getByTestId("host").style.getPropertyValue("--band-h")).toBe("120px");
    height = 200;
    act(() => observers[0].cb());
    expect(screen.getByTestId("host").style.getPropertyValue("--band-h")).toBe("200px");
    act(() => observers[0].cb());
    unmount();
    expect(disconnect).toHaveBeenCalled();
    delete (global as unknown as { ResizeObserver?: unknown }).ResizeObserver;
    jest.restoreAllMocks();
  });

  it("does nothing where there is no band, or no way to watch one", () => {
    function Bare() {
      const ref = React.useRef<HTMLDivElement>(null);
      useBandHeight(ref, "--band-h", true);
      return <div ref={ref} data-testid="host" />;
    }
    render(<Bare />);
    expect(screen.getByTestId("host").style.getPropertyValue("--band-h")).toBe("");
    render(<Host />);
  });
});

describe("the copy button beside Ticket n of N", () => {
  const withId = (ticketId?: string) => (
    <TicketBand
      ticket={ticket}
      nav={{ position: 2, total: 30, hasPrev: true, hasNext: true, onPrev: jest.fn(), onNext: jest.fn(), ticketId }}
    />
  );

  beforeEach(() => jest.clearAllMocks());

  it("is not drawn when the ticket has no ID", () => {
    render(withId());
    expect(screen.queryByTestId("copy-ticket-id-band")).not.toBeInTheDocument();
  });

  it("sits between the counter and the next arrow", () => {
    render(withId("full-id"));
    const group = screen.getByRole("group", { name: "Switch ticket" });
    const labels = within(group)
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label"));
    expect(labels).toEqual(["Previous ticket", "Copy ticket ID", "Next ticket"]);
  });

  it("copies the full ID and says so", async () => {
    const user = setupUser();
    const writeText = jest.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    render(withId("full-id"));
    await user.click(screen.getByTestId("copy-ticket-id-band"));
    expect(writeText).toHaveBeenCalledWith("full-id");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Ticket ID copied"));
  });

  it("stays quiet on screen when the browser refuses the copy", async () => {
    const user = setupUser();
    const writeText = jest.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    render(withId("full-id"));
    await user.click(screen.getByTestId("copy-ticket-id-band"));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
    expect(reportError).toHaveBeenCalled();
  });
});
