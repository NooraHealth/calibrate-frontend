import React from "react";
import { act, fireEvent, waitFor } from "@testing-library/react";
import { render, screen, setupUser, within } from "@/test-utils";
import { istToMs } from "@/lib/ticketView";
import { NOORA_VERSION } from "@/lib/noora/version";
import { TicketItemPane } from "../TicketItemPane";

/** Opens the find field in the band, as a reader does with the Find button. */
const openFind = async (user: ReturnType<typeof setupUser>) => {
  await user.click(screen.getByRole("button", { name: "Find in chat" }));
  return screen.getByRole("searchbox", { name: "Find in chat" });
};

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
      within(screen.getByRole("region", { name: "Ticket timeline" })).getByRole("button", { name: /^Jump to probed, 16 Nov, 10:30/ }),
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
    await user.click(within(screen.getByRole("region", { name: "Ticket timeline" })).getByTestId("ticket-step-probed"));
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
    fireEvent.click(within(screen.getByRole("region", { name: "Ticket timeline" })).getByTestId("ticket-step-escalated"));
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
      await user.click(within(screen.getByRole("region", { name: "Ticket timeline" })).getByTestId("ticket-step-probed"));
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
      await user.click(within(screen.getByRole("region", { name: "Ticket timeline" })).getByTestId("ticket-step-probed"));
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
    expect(
      within(screen.getByRole("list", { name: "Flags" })).getByText("Probed"),
    ).toBeInTheDocument();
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

describe("TicketItemPane keys, find and message links", () => {
  const press = (key: string, init: KeyboardEventInit = {}) =>
    fireEvent.keyDown(document.body, { key, ...init });
  const announced = () => screen.getByRole("status").textContent;

  it("moves to the next and previous message with j and k, from the opened mark, leaving the address alone", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    press("j");
    expect(lastScrolled().el).toHaveTextContent("My baby is unwell");
    press("j");
    expect(lastScrolled().el).toHaveTextContent("Does the baby have a fever?");
    expect(announced()).toMatch(/^Message \d+ of \d+$/);
    press("k");
    expect(lastScrolled().el).toHaveTextContent("My baby is unwell");
    expect(window.location.hash).toBe("");
  });

  it("opens a fold when k walks back into the earlier messages", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(screen.queryByText("Before the ticket")).not.toBeInTheDocument();
    press("k");
    expect(screen.getByText("Before the ticket")).toBeInTheDocument();
  });

  it("stays where it is at the end of the ticket", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    fireEvent.click(screen.getByTestId("ticket-step-closed"));
    const before = scrolled.length;
    press("j");
    press("j");
    // One step to the last later message at most, then nothing more.
    expect(scrolled.length).toBeLessThanOrEqual(before + 1);
  });

  it("does not take j, k or f while the reader is typing, or with a modifier held", async () => {
    const user = setupUser();
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    const box = await openFind(user);
    box.focus();
    fireEvent.keyDown(box, { key: "j" });
    expect(scrolled).toHaveLength(0);
    press("j", { metaKey: true });
    press("k", { ctrlKey: true });
    expect(scrolled).toHaveLength(0);
  });

  it("puts the cursor in the find box with f", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    press("f");
    expect(
      screen.getByRole("searchbox", { name: "Find in chat" }),
    ).toHaveFocus();
  });

  it("finds words, counts the matches and steps between them with Enter", async () => {
    const user = setupUser();
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    const box = await openFind(user);
    await user.type(box, "ticket");
    expect(screen.getByText("1 of 2")).toBeInTheDocument();
    // The match is in a folded run, which opens, and the page scrolls to the words themselves.
    await waitFor(() =>
      expect(lastScrolled().el).toHaveTextContent("Before the ticket"),
    );
    expect(lastScrolled().arg.block).toBe("center");
    expect(box).toHaveFocus();
    expect(window.location.hash).toBe("");
    await user.keyboard("{Enter}");
    expect(screen.getByText("2 of 2")).toBeInTheDocument();
    await waitFor(() =>
      expect(lastScrolled().el).toHaveTextContent("After the ticket"),
    );
    await user.keyboard("{Enter}");
    expect(screen.getByText("1 of 2")).toBeInTheDocument();
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(screen.getByText("2 of 2")).toBeInTheDocument();
  });

  it("makes each appearance of a word a stop of its own, even within one message", async () => {
    const user = setupUser();
    const twice = {
      name: "twice",
      transcript: [
        {
          role: "user",
          label: "User",
          kind: "message",
          content: "Fever today, fever again",
          ...at("2026-11-16 10:10:00"),
        },
        {
          role: "assistant",
          label: "MSE",
          kind: "message",
          content: "Any other fever?",
          ...at("2026-11-16 10:30:00"),
        },
      ],
    };
    render(<TicketItemPane payload={twice} metadata={metadata} />);
    await user.type(
      await openFind(user),
      "fever",
    );
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next match" }));
    expect(screen.getByText("2 of 3")).toBeInTheDocument();
    await waitFor(() =>
      expect(lastScrolled().el).toHaveTextContent("Fever today, fever again"),
    );
    await user.click(screen.getByRole("button", { name: "Next match" }));
    expect(screen.getByText("3 of 3")).toBeInTheDocument();
    await waitFor(() =>
      expect(lastScrolled().el).toHaveTextContent("Any other fever?"),
    );
    await user.click(screen.getByRole("button", { name: "Next match" }));
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
  });

  it("keeps the band, with the find button in it, at the top while the chat scrolls", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    const band = screen.getByTestId("ticket-band");
    expect(band).toHaveClass("md:sticky", "md:top-0");
    expect(within(band).getByRole("button", { name: "Find in chat" })).toBeInTheDocument();
  });

  it("opens the find field in place of the empty space, and puts it away with its close button", async () => {
    const user = setupUser();
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    const box = await openFind(user);
    expect(box).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Find in chat" })).not.toBeInTheDocument();
    await user.type(box, "ticket");
    await user.click(screen.getByRole("button", { name: "Close find" }));
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Find in chat" })).toBeInTheDocument();
    // Closing clears the words, so reopening starts fresh.
    expect(await openFind(user)).toHaveValue("");
  });

  it("steps with the arrow buttons and says when nothing matches", async () => {
    const user = setupUser();
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    const box = await openFind(user);
    expect(screen.getByRole("button", { name: "Next match" })).toBeDisabled();
    await user.type(box, "ticket");
    await user.click(screen.getByRole("button", { name: "Next match" }));
    expect(screen.getByText("2 of 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Previous match" }));
    expect(screen.getByText("1 of 2")).toBeInTheDocument();
    await user.clear(box);
    await user.type(box, "zzzz");
    expect(screen.getByText("No matches")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next match" })).toBeDisabled();
  });

  it("clears the search with Escape and says nothing for one letter", async () => {
    const user = setupUser();
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    const box = await openFind(user);
    await user.type(box, "t");
    expect(screen.queryByText(/ of \d/)).not.toBeInTheDocument();
    await user.type(box, "icket");
    expect(screen.getByText("1 of 2")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(box).toHaveValue("");
    expect(screen.queryByText(/ of 2/)).not.toBeInTheDocument();
  });

  it("ignores a message link in the address, which nothing writes any more", () => {
    window.history.replaceState(null, "", "/#t=closed");
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(scrolled).toHaveLength(0);
  });

  it("shows the key hints under the ticket", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(screen.getByTestId("ticket-keys")).toHaveTextContent("j and k");
  });

  it("has no find box and does not take j in the classic view", () => {
    window.history.replaceState(null, "", "/?noora_view=classic");
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(
      screen.queryByRole("searchbox", { name: "Find in chat" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Find in chat" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("ticket-keys")).not.toBeInTheDocument();
    press("j");
    expect(scrolled).toHaveLength(0);
  });

  it("opens a long automated message when the word is past its fold", async () => {
    const user = setupUser();
    const long = `${"Stay connected with the service. ".repeat(12)}Look after the mother and baby.`;
    const withLong = {
      name: "long1",
      transcript: [
        {
          role: "assistant",
          label: "Automated",
          kind: "message",
          content: long,
          ...at("2026-11-16 10:10:00"),
        },
        {
          role: "user",
          label: "User",
          kind: "message",
          content: "Thanks",
          ...at("2026-11-16 10:20:00"),
        },
      ],
    };
    render(<TicketItemPane payload={withLong} metadata={metadata} />);
    const readMore = () => screen.queryByRole("button", { name: "Read more" });
    expect(readMore()).toBeInTheDocument();
    await user.type(
      await openFind(user),
      "mother and baby",
    );
    expect(screen.getByText("1 of 1")).toBeInTheDocument();
    expect(readMore()).not.toBeInTheDocument();
    expect(screen.getByText(/Look after the mother and baby/)).not.toHaveClass(
      "line-clamp-3",
    );
    await user.clear(screen.getByRole("searchbox", { name: "Find in chat" }));
    expect(readMore()).toBeInTheDocument();
  });
});
