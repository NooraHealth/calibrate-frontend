import React from "react";
import { act } from "@testing-library/react";
import { toast } from "sonner";
import { render, screen, setupUser, within } from "@/test-utils";
import { istToMs, parseTicket } from "@/lib/ticketView";
import { TicketBand, useBandHeight, type TicketFind } from "../TicketBand";
import { TicketItemPane } from "../TicketItemPane";

jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));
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

  it("shows the title, the flags with their hover text, every case detail, and keeps the legend out of the band", async () => {
    const user = setupUser();
    render(<TicketBand ticket={ticket} ticketId={payload.name} />);
    expect(screen.getByRole("heading", { name: "Help me" })).toBeInTheDocument();
    for (const id of ["flag-emergency", "flag-escalated", "flag-probed"]) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
    expect(screen.getByTestId("flag-escalated")).toHaveTextContent("Escalated · 19:30");
    await user.hover(screen.getByTestId("flag-probed"));
    expect(await screen.findByText("The MSE asked a question")).toBeInTheDocument();
    const facts = screen.getByRole("region", { name: "Case details" });
    for (const label of ["Area", "State", "Language", "Expected due date", "Time until due", "Trimester", "Baby age"]) {
      expect(within(facts).getByText(label)).toBeInTheDocument();
    }
    // The colours are drawn under the chat, so the band stays short.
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

  it("shows each timeline step as a time, and adds the day only for a step on another day", () => {
    const multiDay = parseTicket(payload, [
      ...meta.filter((m) => m.key !== "Closed"),
      { key: "Closed", value: "2026-11-17 09:10:00" },
    ])!;
    render(<TicketBand ticket={multiDay} ticketId="x" onJump={jest.fn()} />);
    const timeline = screen.getByRole("region", { name: "Ticket timeline" });
    expect(timeline).toHaveTextContent("Opened 19:00");
    expect(timeline).not.toHaveTextContent("16 Nov");
    expect(timeline).toHaveTextContent("Closed 17 Nov, 09:10");
    // The spoken name keeps the full day, whatever is drawn.
    expect(screen.getByRole("button", { name: "Jump to opened, 16 Nov, 19:00" })).toBeInTheDocument();
  });

  it("makes every timeline button at least 28px tall, on a wide screen too", () => {
    render(<TicketBand ticket={ticket} ticketId="x" onJump={jest.fn()} />);
    const buttons = within(screen.getByRole("region", { name: "Ticket timeline" })).getAllByRole("button");
    expect(buttons.length).toBeGreaterThan(0);
    for (const b of buttons) expect(b).toHaveClass("min-h-7", "noora:md:min-h-7");
  });

  it("names its icon-only buttons, so a screen reader and a tooltip still say what they do", () => {
    const nav = { position: 2, total: 5, hasPrev: true, hasNext: false, onPrev: jest.fn(), onNext: jest.fn() };
    render(<TicketBand ticket={ticket} ticketId="x" nav={nav} />);
    expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.getByTestId("ticket-position")).toHaveTextContent("Ticket 2 of 5");
  });

  it("says where an escalation went, and draws no flag row when nothing applies", () => {
    const other = parseTicket(payload, [
      ...meta.filter((m) => m.key !== "Escalated to"),
      { key: "Escalated to", value: "Doctor" },
    ])!;
    const { unmount } = render(<TicketBand ticket={other} ticketId="x" />);
    expect(screen.getByTestId("flag-escalated")).toBeInTheDocument();
    unmount();
    const quiet = parseTicket(
      { transcript: [{ role: "user", label: "User", kind: "message", content: "Hi", ...at("2026-11-16 19:05:00") }] },
      [],
    )!;
    render(<TicketBand ticket={quiet} ticketId="" />);
    expect(screen.queryByRole("list", { name: "Flags" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("ticket-id-chip")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Case details" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Ticket timeline" })).not.toBeInTheDocument();
  });

  it("falls back to the ticket's short id for a title when nobody wrote anything", () => {
    const empty = parseTicket(
      { transcript: [{ role: "assistant", label: "MSE", kind: "message", content: "Hi", ...at("2026-11-16 19:05:00") }] },
      [],
    )!;
    render(<TicketBand ticket={empty} ticketId={payload.name} />);
    expect(screen.getByRole("heading", { name: "Ticket 77286594" })).toBeInTheDocument();
  });

  it("steps between tickets with the buttons, and disables them at either end", async () => {
    const user = setupUser();
    const nav = { position: 1, total: 2, hasPrev: false, hasNext: true, onPrev: jest.fn(), onNext: jest.fn() };
    render(<TicketBand ticket={ticket} ticketId="x" nav={nav} />);
    expect(screen.getByTestId("ticket-position")).toHaveTextContent("Ticket 1 of 2");
    expect(screen.getByRole("button", { name: /Previous/ })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /Next/ }));
    expect(nav.onNext).toHaveBeenCalledTimes(1);
  });

  it("copies the whole ticket id and says so, or says it could not", async () => {
    const user = setupUser();
    render(<TicketBand ticket={ticket} ticketId={payload.name} />);
    const write = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: write }, configurable: true });
    const chip = screen.getByTestId("ticket-id-chip");
    expect(chip).toHaveTextContent("77286594");
    await user.click(chip);
    expect(write).toHaveBeenCalledWith(payload.name);
    expect(toast.success).toHaveBeenCalledWith("Ticket ID copied");

    write.mockRejectedValue(new Error("no"));
    await user.click(chip);
    expect(toast.error).toHaveBeenCalledWith("Could not copy the ticket ID");
  });

  it("opens find from its button, and the field steps, clears and closes", async () => {
    const user = setupUser();
    const closed = find();
    const { rerender } = render(<TicketBand ticket={ticket} ticketId="x" find={closed} />);
    await user.click(screen.getByRole("button", { name: "Find in chat" }));
    expect(closed.onOpen).toHaveBeenCalled();

    const open = find({ open: true, query: "baby", count: 3, cursor: 1, searching: true });
    rerender(<TicketBand ticket={ticket} ticketId="x" find={open} />);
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
    rerender(<TicketBand ticket={ticket} ticketId="x" find={empty} />);
    await user.type(screen.getByRole("searchbox"), "{Escape}");
    expect(empty.onClose).toHaveBeenCalled();
    rerender(<TicketBand ticket={ticket} ticketId="x" find={find({ open: true, query: "zz", searching: true, count: 0 })} />);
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
