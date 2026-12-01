import React from "react";
import { act, fireEvent, waitFor } from "@testing-library/react";
import { render, screen, setupUser } from "@/test-utils";
import { istToMs } from "@/lib/ticketView";
import { NOORA_VERSION } from "@/lib/noora/version";
import { TicketItemPane } from "../TicketItemPane";

const at = (s: string) => ({ at_ist: s, ts: istToMs(s) });

const payload = {
  name: "jump1",
  transcript: [
    {
      role: "user",
      label: "User",
      kind: "message",
      content: "Before the ticket",
      ...at("2026-11-16 09:00:00"),
    },
    {
      role: "user",
      label: "User",
      kind: "message",
      content: "My baby is unwell",
      ...at("2026-11-16 10:00:00"),
    },
    {
      role: "assistant",
      label: "MSE",
      kind: "message",
      content: "Does the baby have a fever?",
      ...at("2026-11-16 10:30:00"),
    },
    {
      role: "assistant",
      label: "MSE",
      kind: "message",
      content: "Please go to the clinic.",
      ...at("2026-11-16 11:30:00"),
    },
    {
      role: "user",
      label: "User",
      kind: "message",
      content: "After the ticket",
      ...at("2026-11-16 13:00:00"),
    },
  ],
};
// Escalated before the ticket opened, so its pill is in the folded earlier messages.
const metadata = [
  { key: "Opened", value: "2026-11-16 10:00:00" },
  { key: "Closed", value: "2026-11-16 12:00:00" },
  { key: "Escalated", value: "2026-11-16 08:00:00" },
  { key: "Escalated to", value: "Medical Officer" },
];

let scrolled: { el: Element; arg: ScrollIntoViewOptions }[] = [];

beforeEach(() => {
  scrolled = [];
  Element.prototype.scrollIntoView = function (
    this: Element,
    arg?: boolean | ScrollIntoViewOptions,
  ) {
    scrolled.push({ el: this, arg: arg as ScrollIntoViewOptions });
  };
  window.history.replaceState(null, "", "/");
});
afterEach(() => {
  jest.useRealTimers();
  window.history.replaceState(null, "", "/");
});

const lastScrolled = () => scrolled[scrolled.length - 1];

describe("TicketItemPane timeline jumps", () => {
  it("draws each step as a button that says where it goes", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(
      screen.getByRole("button", { name: /^Jump to probed, 16 Nov, 10:30/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Jump to opened/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Jump to closed/ }),
    ).toBeInTheDocument();
  });

  it("scrolls to the message a step names, lights it and announces it", async () => {
    const user = setupUser();
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    await user.click(screen.getByTestId("ticket-step-probed"));
    const target = lastScrolled().el as HTMLElement;
    expect(target).toHaveTextContent("Does the baby have a fever?");
    expect(lastScrolled().arg).toMatchObject({
      block: "start",
      behavior: "smooth",
    });
    expect(target.dataset.ticketFlash).toBe("on");
    expect(target).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Jumped to probed, 16 Nov, 10:30",
    );
    expect(window.location.hash).toBe("#ticket-step=probed");
  });

  it("lands the closed marker at the end and the opened marker at the start", async () => {
    const user = setupUser();
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    await user.click(screen.getByTestId("ticket-step-closed"));
    expect(lastScrolled().el).toHaveTextContent("Ticket closed");
    expect(lastScrolled().arg.block).toBe("end");
    await user.click(screen.getByTestId("ticket-step-opened"));
    expect(lastScrolled().el).toHaveTextContent("Ticket opened");
    expect(lastScrolled().arg.block).toBe("start");
  });

  it("stops lighting the message after a moment", () => {
    jest.useFakeTimers();
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    fireEvent.click(screen.getByTestId("ticket-step-first-reply"));
    const target = lastScrolled().el as HTMLElement;
    expect(target.dataset.ticketFlash).toBe("on");
    act(() => {
      jest.advanceTimersByTime(1300);
    });
    expect(target.dataset.ticketFlash).toBeUndefined();
  });

  it("opens the fold that holds the message, and does so again after it was closed", async () => {
    const user = setupUser();
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(
      screen.queryByText(/Escalated to a Medical Officer/),
    ).not.toBeInTheDocument();
    await user.click(screen.getByTestId("ticket-step-escalated"));
    expect(
      screen.getByText(/Escalated to a Medical Officer/),
    ).toBeInTheDocument();
    expect(lastScrolled().el).toHaveTextContent(
      "Escalated to a Medical Officer",
    );
    // Put the fold away, then ask for the same step again.
    await user.click(
      screen.getAllByRole("button", { name: /Hide 2 earlier messages/ })[0],
    );
    expect(
      screen.queryByText(/Escalated to a Medical Officer/),
    ).not.toBeInTheDocument();
    await user.click(screen.getByTestId("ticket-step-escalated"));
    expect(
      screen.getByText(/Escalated to a Medical Officer/),
    ).toBeInTheDocument();
  });

  it("jumps by itself to the step named in the address when the page first draws", async () => {
    window.history.replaceState(null, "", "/#ticket-step=probed");
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    await waitFor(() => expect(scrolled.length).toBeGreaterThan(0));
    expect(lastScrolled().el).toHaveTextContent("Does the baby have a fever?");
  });

  it("ignores a step in the address that this ticket does not have", () => {
    window.history.replaceState(null, "", "/#ticket-step=nonsense");
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(scrolled).toHaveLength(0);
  });

  it("scrolls without animation for a reader who asks for less motion", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({
      matches: q.includes("reduce"),
      media: q,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
    try {
      const user = setupUser();
      render(<TicketItemPane payload={payload} metadata={metadata} />);
      await user.click(screen.getByTestId("ticket-step-probed"));
      expect(lastScrolled().arg.behavior).toBe("auto");
    } finally {
      window.matchMedia = original;
    }
  });

  it("still works when the page cannot change its own address", async () => {
    const spy = jest
      .spyOn(window.history, "replaceState")
      .mockImplementation(() => {
        throw new Error("sandboxed");
      });
    try {
      const user = setupUser();
      render(<TicketItemPane payload={payload} metadata={metadata} />);
      await user.click(screen.getByTestId("ticket-step-probed"));
      expect(lastScrolled().el).toHaveTextContent(
        "Does the baby have a fever?",
      );
    } finally {
      spy.mockRestore();
    }
  });
});

describe("TicketItemPane version and switches", () => {
  it("shows the version of the ticket view", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(screen.getByTestId("ticket-version")).toHaveTextContent(
      `Ticket view v${NOORA_VERSION}`,
    );
  });

  it("draws the steps as plain text in the classic view", () => {
    window.history.replaceState(null, "", "/?noora_view=classic");
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(screen.getByText("Probed")).toBeInTheDocument();
    expect(screen.queryByTestId("ticket-step-probed")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Jump to/ }),
    ).not.toBeInTheDocument();
  });

  it("shows what each step points at with debug=1, and nothing without it", () => {
    const { unmount } = render(
      <TicketItemPane payload={payload} metadata={metadata} />,
    );
    expect(screen.queryByTestId("ticket-debug")).not.toBeInTheDocument();
    unmount();
    window.history.replaceState(null, "", "/?debug=1");
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    const debug = screen.getByTestId("ticket-debug");
    expect(debug).toHaveTextContent("jump1");
    expect(debug).toHaveTextContent("opened → opened");
    expect(debug).toHaveTextContent(/probed → ev-\d/);
    expect(debug).toHaveTextContent("View: interactive");
  });

  it("says in the debug panel when the view is classic", () => {
    window.history.replaceState(null, "", "/?debug=1&noora_view=classic");
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(screen.getByTestId("ticket-debug")).toHaveTextContent(
      "classic (steps do not jump)",
    );
  });
});
