import React from "react";
import { render, screen, setupUser, within } from "@/test-utils";
import { istToMs } from "@/lib/ticketView";
import {
  RESPONSES_FOOTER,
  RESPONSES_TITLE_ONE,
  RESPONSES_TITLE_SAME,
  RESPONSES_TITLE_TWO,
  TicketItemPane,
} from "../TicketItemPane";
import { TICKET_HELP } from "@/lib/ticketHelp";
import { ItemPane, rightColumnMetadata } from "../../AnnotationJobView";
import type { Item } from "../../AnnotationJobView";

/** The chat only: the band above it repeats the first thing the user wrote as the ticket's title. */
const chat = () => within(screen.getByTestId("ticket-messages"));

const at = (s: string) => ({ at_ist: s, ts: istToMs(s) });

const payload = {
  name: "a7c6f5f2",
  transcript: [
    {
      role: "user",
      label: "User",
      kind: "message",
      content: "Kya phir sab normal hay",
      versions: { "English translation": "So is everything normal?" },
      tags: ["ai-Medical"],
      emergency_tag: true,
      ...at("2026-11-16 19:01:00"),
    },
    {
      role: "note",
      label: "NOTE: MSE to MO",
      kind: "note",
      content: "QUERY-I had my checkup today",
      ...at("2026-11-16 19:46:00"),
    },
    {
      role: "assistant",
      label: "MSE",
      kind: "message",
      content: "[Audio message]",
      placeholder: true,
      ...at("2026-11-16 22:56:00"),
    },
    {
      role: "user",
      label: "User",
      kind: "message",
      content: "An earlier question",
      ...at("2026-11-15 10:00:00"),
    },
    {
      role: "user",
      label: "User",
      kind: "message",
      content: "A later thanks",
      ...at("2026-11-17 09:00:00"),
    },
  ],
};

const metadata = [
  { key: "Condition area", value: "anc_edd" },
  { key: "Language", value: "hindi" },
  { key: "Opened", value: "2026-11-16 19:01:00" },
  { key: "Closed", value: "2026-11-16 22:56:00" },
  { key: "Escalated", value: "2026-11-16 19:46:00" },
  { key: "Escalated to", value: "Medical Officer" },
];

describe("TicketItemPane", () => {
  it("draws the case details and the timeline", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    // Area and language are chips; with nothing else to say there is no strip of tabs.
    expect(screen.getByTestId("chip-area")).toHaveTextContent("Antenatal care: due date");
    expect(screen.getByTestId("chip-language")).toHaveTextContent("hindi");
    expect(screen.getByTestId("ticket-info")).toHaveTextContent("None");
    const timeline = screen.getByRole("region", { name: "Ticket timeline" });
    expect(within(timeline).getByRole("button", { name: /^Jump to escalated/ })).toBeInTheDocument();
    // The first reply is no longer a step on the line.
    expect(within(timeline).queryByRole("button", { name: /first reply/i })).not.toBeInTheDocument();
  });

  it("marks when the ticket opened and closed", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(
      screen.getByText("Ticket opened · 16 Nov, 19:01 IST"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Ticket closed · 16 Nov, 22:56 IST"),
    ).toBeInTheDocument();
  });

  it("says a ticket with no closing time is still open, never closed", () => {
    const open = metadata.filter((m) => m.key !== "Closed");
    render(<TicketItemPane payload={payload} metadata={open} />);
    expect(screen.getByText("Ticket still open")).toBeInTheDocument();
    expect(screen.queryByText(/Ticket closed/)).not.toBeInTheDocument();
  });

  it("always shows the translation first with the original under it, with no switch", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(chat().getByText("So is everything normal?")).toBeInTheDocument();
    expect(screen.getByText("Kya phir sab normal hay")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.queryByText(/English translation/)).not.toBeInTheDocument();
  });

  it("accepts the old nav prop and draws nothing for it", () => {
    render(
      <TicketItemPane
        payload={payload}
        metadata={metadata}
        nav={{ position: 1, total: 2, hasPrev: false, hasNext: true, onPrev: jest.fn(), onNext: jest.fn() }}
      />,
    );
    expect(screen.queryByTestId("ticket-position")).not.toBeInTheDocument();
  });

  it("shows the escalation, the staff note and the message flags", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(
      screen.getByText("Escalated to a Medical Officer · 19:46"),
    ).toBeInTheDocument();
    expect(screen.getByText("NOTE: MSE to MO · 19:46")).toBeInTheDocument();
    expect(
      screen.getByText("QUERY-I had my checkup today"),
    ).toBeInTheDocument();
    expect(screen.getByText("ai-Medical")).toBeInTheDocument();
    // The emergency is not shown in the band, and never as a mark on the message.
    expect(screen.queryByTestId("flag-emergency")).not.toBeInTheDocument();
    expect(screen.queryByTestId("marker-emergency")).not.toBeInTheDocument();
    expect(screen.getByText("[Audio message]")).toBeInTheDocument();
  });

  it("keeps messages from before and after the ticket folded until asked for", async () => {
    const user = setupUser();
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(screen.queryByText("An earlier question")).not.toBeInTheDocument();
    expect(screen.queryByText("A later thanks")).not.toBeInTheDocument();

    const earlier = screen.getByRole("button", {
      name: "Show 1 earlier message",
    });
    await user.click(earlier);
    expect(screen.getByText("An earlier question")).toBeInTheDocument();
    expect(earlier).toHaveTextContent("Hide 1 earlier message");
    await user.click(earlier);
    expect(screen.queryByText("An earlier question")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /later message/ }));
    expect(screen.getByText("A later thanks")).toBeInTheDocument();
  });

  it("opens and closes the groups from the Ticket opened and Ticket closed marks", async () => {
    const user = setupUser();
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    const opened = screen.getByTestId("ticket-opened");
    expect(opened).toContainElement(
      screen.getByRole("button", { name: "Show 1 earlier message" }),
    );
    const closed = screen.getByText(/Ticket closed/).closest("[data-jump-id]")!;
    expect(closed).toContainElement(
      screen.getByRole("button", { name: "Show 1 later message" }),
    );
    await user.click(screen.getByRole("button", { name: "Show 1 later message" }));
    const hides = screen.getAllByRole("button", { name: "Hide 1 later message" });
    expect(hides.some((h) => closed.contains(h))).toBe(true);
  });

  it("puts one more hide button at the far end of an opened run, away from its mark", async () => {
    const user = setupUser();
    const scroll = jest.fn();
    Element.prototype.scrollIntoView = scroll;
    render(<TicketItemPane payload={payload} metadata={metadata} />);

    // Earlier messages sit above their mark, so the far end is the top.
    await user.click(screen.getByRole("button", { name: "Show 1 earlier message" }));
    const hides = screen.getAllByRole("button", { name: "Hide 1 earlier message" });
    expect(hides).toHaveLength(2);
    const message = screen.getByText("An earlier question");
    expect(hides[0].compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(hides[1].compareDocumentPosition(message) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(screen.getByTestId("ticket-opened")).toContainElement(hides[1]);

    // The far one puts the run away and brings the mark's button back into view.
    await user.click(hides[0]);
    expect(screen.queryByText("An earlier question")).not.toBeInTheDocument();
    const show = screen.getByRole("button", { name: "Show 1 earlier message" });
    expect(screen.queryByRole("button", { name: /Hide/ })).not.toBeInTheDocument();
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll.mock.contexts[0]).toBe(show);
  });

  it("puts the later messages below their mark, with the far hide button underneath", async () => {
    const user = setupUser();
    const scroll = jest.fn();
    Element.prototype.scrollIntoView = scroll;
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    await user.click(screen.getByRole("button", { name: "Show 1 later message" }));
    const hides = screen.getAllByRole("button", { name: "Hide 1 later message" });
    expect(hides).toHaveLength(2);
    const message = screen.getByText("A later thanks");
    expect(hides[0].compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(hides[1].compareDocumentPosition(message) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    await user.click(hides[1]);
    expect(screen.queryByText("A later thanks")).not.toBeInTheDocument();
    expect(scroll.mock.contexts[0]).toBe(
      screen.getByRole("button", { name: "Show 1 later message" }),
    );
  });

  it("draws no button on a mark with nothing folded behind it", () => {
    const bare = {
      name: "bare1",
      transcript: [
        {
          role: "user",
          label: "User",
          kind: "message",
          content: "Only message",
          at_ist: "2026-11-16 10:00:00",
          ts: istToMs("2026-11-16 10:00:00"),
        },
      ],
    };
    render(
      <TicketItemPane
        payload={bare}
        metadata={[
          { key: "Opened", value: "2026-11-16 09:00:00" },
          { key: "Closed", value: "2026-11-16 12:00:00" },
        ]}
      />,
    );
    expect(screen.queryByRole("button", { name: /earlier message|later message/ })).not.toBeInTheDocument();
  });

  it("puts a date heading above each new day", async () => {
    const user = setupUser();
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(screen.getByText("Mon, 16 Nov 2026")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Show 1 earlier message" }),
    );
    expect(screen.getByText("Sun, 15 Nov 2026")).toBeInTheDocument();
  });

  it("offers no translation switch when nothing has a translation", () => {
    render(
      <TicketItemPane
        payload={{
          transcript: [
            {
              role: "user",
              kind: "message",
              content: "Hello",
              ...at("2026-11-16 19:01:00"),
            },
          ],
        }}
        metadata={[]}
      />,
    );
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(chat().getByText("Hello")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Case details" })).not.toBeInTheDocument();
    // No opening, closing or reply time to put on a timeline.
    expect(screen.queryByRole("region", { name: "Ticket timeline" })).not.toBeInTheDocument();
  });

  it("says plainly when the escalation is not to a Medical Officer", () => {
    render(
      <TicketItemPane
        payload={payload}
        metadata={[
          ...metadata.filter((m) => m.key !== "Escalated to"),
          { key: "Escalated to", value: "Doctor" },
        ]}
      />,
    );
    expect(chat().getByText("Escalated · 19:46")).toBeInTheDocument();
  });

  it("marks a file with no words as one that cannot be played, in place of its placeholder", () => {
    render(
      <TicketItemPane
        payload={{
          transcript: [
            {
              role: "user",
              kind: "message",
              content: "[Audio message]",
              placeholder: true,
              media: { type: "audio", mime: "audio/ogg", uri: "https://x/a.ogg" },
              ...at("2026-11-16 19:01:00"),
            },
          ],
        }}
        metadata={[]}
      />,
    );
    expect(screen.getByTestId("ticket-media")).toHaveTextContent(
      "Audio message · cannot be played here",
    );
    expect(screen.queryByText("[Audio message]")).not.toBeInTheDocument();
  });

  it("keeps the words of a picture that has a caption, and marks the picture", () => {
    render(
      <TicketItemPane
        payload={{
          transcript: [
            {
              role: "user",
              kind: "message",
              content: "This is the powder",
              media: { type: "image", mime: "image/jpeg", uri: "https://x/i.jpg" },
              ...at("2026-11-16 19:01:00"),
            },
          ],
        }}
        metadata={[]}
      />,
    );
    expect(chat().getByText("This is the powder")).toBeInTheDocument();
    expect(screen.getByTestId("ticket-media")).toHaveTextContent(
      "Image · cannot be played here",
    );
  });

  it("shows a probe as a chip, and its step still jumps", () => {
    render(
      <TicketItemPane
        payload={{
          transcript: [
            {
              role: "assistant",
              label: "MSE",
              kind: "message",
              content: "How old is your baby?",
              ...at("2026-11-16 19:10:00"),
            },
            {
              role: "assistant",
              label: "MSE",
              kind: "message",
              content: "Is the baby feeding well?",
              ...at("2026-11-16 19:12:00"),
            },
          ],
        }}
        metadata={metadata}
      />,
    );
    const timeline = screen.getByRole("region", { name: "Ticket timeline" });
    expect(within(timeline).getByRole("button", { name: /^Jump to probed, 16 Nov, 19:10/ })).toBeInTheDocument();
    expect(timeline).toHaveTextContent("19:01");
  });

  it("is comfortable by default and tightens its spacing when compact", () => {
    const { rerender } = render(
      <TicketItemPane payload={payload} metadata={metadata} />,
    );
    const pane = screen.getByTestId("ticket-pane");
    expect(pane).toHaveAttribute("data-density", "comfortable");
    expect(screen.getByTestId("ticket-messages").className).toContain(
      "space-y-4",
    );
    const spacious = screen.getByText("QUERY-I had my checkup today").parentElement!;
    expect(spacious.className).toContain("px-4 py-3");

    rerender(
      <TicketItemPane payload={payload} metadata={metadata} density="compact" />,
    );
    const compact = screen.getByTestId("ticket-pane");
    expect(compact).toHaveAttribute("data-density", "compact");
    const messages = screen.getByTestId("ticket-messages");
    expect(messages.className).toContain("space-y-2");
    expect(messages.className).not.toContain("space-y-4");
    const tight = screen.getByText("QUERY-I had my checkup today").parentElement!;
    expect(tight.className).toContain("px-3 py-1.5");
    // The same words are on screen either way.
    expect(chat().getByText("So is everything normal?")).toBeInTheDocument();
  });

  it("draws nothing for an item that is not a ticket", () => {
    const { container } = render(
      <TicketItemPane payload={{ transcript: [] }} metadata={null} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("ticket items in the job view", () => {
  const ticketItem = {
    uuid: "i1",
    payload,
    metadata,
  } as unknown as Item;

  it("is drawn by the ticket pane for a conversation task", () => {
    render(<ItemPane item={ticketItem} taskType="conversation" />);
    expect(screen.getByTestId("ticket-pane")).toBeInTheDocument();
  });

  it("hides the case details on the right for a ticket, and only for a ticket", () => {
    expect(rightColumnMetadata(ticketItem)).toBeNull();
    const plain = {
      uuid: "i2",
      payload: { transcript: [{ role: "user", content: "hi" }] },
      metadata: [{ key: "Language", value: "hindi" }],
    } as unknown as Item;
    expect(rightColumnMetadata(plain)).toEqual([
      { key: "Language", value: "hindi" },
    ]);
  });

  describe("long automated messages", () => {
    const long = "Stay healthy and keep your appointments. ".repeat(10);
    const withAutomated = (content: string, who = "Automated") => ({
      transcript: [
        {
          role: "assistant",
          label: who,
          kind: "message",
          content,
          versions: { "English translation": content + " (english)" },
          ...at("2026-11-16 19:01:00"),
        },
      ],
    });

    it("folds to a few lines with the original tucked away, and opens on Read more", async () => {
      const user = setupUser();
      render(<TicketItemPane payload={withAutomated(long)} metadata={[]} />);
      const button = screen.getByRole("button", { name: "Read more" });
      expect(button).toHaveAttribute("aria-expanded", "false");
      expect(screen.getByText(/\(english\)$/).className).toContain("line-clamp-3");
      // Only the folded English shows; the original is hidden until opened.
      expect(screen.getAllByText(/Stay healthy/)).toHaveLength(1);

      await user.click(button);
      expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
      expect(screen.getAllByText(/Stay healthy/)).toHaveLength(2);
      expect(screen.getAllByText(/Stay healthy/)[0].className).not.toContain("line-clamp-3");

      await user.click(screen.getByRole("button", { name: "Show less" }));
      expect(screen.getAllByText(/Stay healthy/)).toHaveLength(1);
    });

    it("leaves a short automated message and any nurse's reply as they are", () => {
      render(
        <TicketItemPane
          payload={{
            transcript: [
              ...withAutomated("Thanks, goodbye").transcript,
              {
                role: "assistant",
                label: "MSE",
                kind: "message",
                content: long,
                ...at("2026-11-16 19:05:00"),
              },
            ],
          }}
          metadata={[]}
        />,
      );
      expect(screen.queryByRole("button", { name: "Read more" })).not.toBeInTheDocument();
    });
  });
});

describe("candidate responses and panel notes in the pane", () => {
  const turn = (
    role: string,
    label: string,
    kind: "message" | "note",
    content: string,
    when: string,
    offset = 0,
  ) => ({
    role,
    label,
    kind,
    content,
    at_ist: when,
    ts: istToMs(when) + offset,
  });
  const QUERY = "2026-11-16 19:01:00";
  const responsePayload = (extra: ReturnType<typeof turn>[] = []) => ({
    name: "t1",
    transcript: [
      turn("user", "User", "message", "Is my baby ok", QUERY),
      turn("assistant", "MSE", "message", "We are checking", "2026-11-16 19:02:00"),
      turn("note", "Summarized query (English)", "note", "Baby has a fever", QUERY, 1),
      turn("note", "Response 1", "note", "First candidate text", QUERY, 2),
      turn("note", "Response 2", "note", "Second candidate text", QUERY, 3),
      turn("note", "Profile summary", "note", "Second pregnancy", QUERY, 4),
      ...extra,
    ],
  });
  const openMeta = [
    { key: "Opened", value: "2026-11-16 18:00:00" },
    { key: "Closed", value: "2026-11-16 20:00:00" },
  ];

  it("draws both responses in one box with a title, a pink dot and a pill for each", () => {
    render(<TicketItemPane payload={responsePayload()} metadata={openMeta} />);
    const box = screen.getByTestId("ticket-responses");
    expect(within(box).getByTestId("ticket-responses-title")).toHaveTextContent("Two responses to review for this query");
    expect(box.querySelector("i.bg-\\[\\#DD3E77\\]")).not.toBeNull();
    const responses = within(box).getAllByTestId("ticket-response");
    expect(responses).toHaveLength(2);
    expect(within(responses[0]).getByText("Response 1")).toBeInTheDocument();
    expect(within(responses[0]).getByText("First candidate text")).toBeInTheDocument();
    expect(within(responses[1]).getByText("Response 2")).toBeInTheDocument();
    expect(within(responses[1]).getByText("Second candidate text")).toBeInTheDocument();
    for (const r of responses) {
      expect(r.innerHTML).not.toMatch(/amber/);
      expect(r.textContent).not.toMatch(/·|\d\d:\d\d/);
    }
    // No translation, so no footer.
    expect(screen.queryByTestId("ticket-responses-footer")).not.toBeInTheDocument();
  });

  it("stacks the responses by default, with a dotted divider between them", () => {
    render(<TicketItemPane payload={responsePayload()} metadata={openMeta} />);
    const box = screen.getByTestId("ticket-responses");
    expect(box).toHaveAttribute("data-layout", "stacked");
    const [first, second] = within(box).getAllByTestId("ticket-response");
    expect(first.className).not.toMatch(/border-t/);
    expect(second.className).toContain("border-dotted");
    expect(second.className).not.toContain("md:border-l");
    expect(screen.getByRole("button", { name: "Stacked" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Side by side" })).toHaveAttribute("aria-pressed", "false");
  });

  it("switches to side by side from the medium breakpoint, remembers it, and hides the switch on a phone", async () => {
    const user = setupUser();
    const { unmount } = render(<TicketItemPane payload={responsePayload()} metadata={openMeta} />);
    await user.click(screen.getByRole("button", { name: "Side by side" }));
    const box = screen.getByTestId("ticket-responses");
    expect(box).toHaveAttribute("data-layout", "side");
    expect(within(box).getAllByTestId("ticket-response")[1].className).toContain("md:border-l");
    expect(within(box).getByRole("group", { name: "Layout of the responses" }).className).toMatch(/(^|\s)hidden(\s|$)/);
    expect(window.localStorage.getItem("calibrate:ticket-responses-layout")).toBe("side");
    unmount();
    // A new ticket opens in the layout the rater last chose.
    render(<TicketItemPane payload={responsePayload()} metadata={openMeta} />);
    expect(screen.getByTestId("ticket-responses")).toHaveAttribute("data-layout", "side");
    await user.click(screen.getByRole("button", { name: "Stacked" }));
    expect(screen.getByTestId("ticket-responses")).toHaveAttribute("data-layout", "stacked");
    expect(window.localStorage.getItem("calibrate:ticket-responses-layout")).toBe("stacked");
  });

  it("still works when the browser will not keep the choice", async () => {
    const user = setupUser();
    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    try {
      render(<TicketItemPane payload={responsePayload()} metadata={openMeta} />);
      expect(screen.getByTestId("ticket-responses")).toHaveAttribute("data-layout", "stacked");
      await user.click(screen.getByRole("button", { name: "Side by side" }));
      expect(screen.getByTestId("ticket-responses")).toHaveAttribute("data-layout", "side");
    } finally {
      get.mockRestore();
      set.mockRestore();
    }
  });

  it("sits in the nurse's colour, like an MSE message", () => {
    render(<TicketItemPane payload={responsePayload()} metadata={openMeta} />);
    for (const b of screen.getAllByTestId("ticket-response")) {
      const surface = b.querySelector("div[data-ticket-bubble]") as HTMLElement;
      expect(surface.className).toContain("bg-[#E3F4FB]");
    }
  });

  it("shows each response's translation first with the original under it, and says it was translated automatically", () => {
    render(
      <TicketItemPane
        payload={{
          name: "t1",
          transcript: [
            turn("user", "User", "message", "Is my baby ok", QUERY),
            { ...turn("note", "Response 1", "note", "Pani piyen", QUERY, 1), versions: { "English translation": "Drink water" } },
            turn("note", "Response 2", "note", "See a doctor", QUERY, 2),
          ],
        }}
        metadata={openMeta}
      />,
    );
    const [first, second] = screen.getAllByTestId("ticket-response");
    expect(within(first).getByText("Drink water")).toBeInTheDocument();
    expect(within(first).getByText("Pani piyen")).toBeInTheDocument();
    expect(within(second).getAllByText(/./).filter((e) => e.textContent === "See a doctor")).toHaveLength(1);
    expect(screen.getByTestId("ticket-responses-footer")).toHaveTextContent("Translated to English (automatic)");
  });

  it("draws one response when both say exactly the same, with no switch", () => {
    render(
      <TicketItemPane
        payload={{
          name: "t1",
          transcript: [
            turn("user", "User", "message", "Is my baby ok", QUERY),
            turn("note", "Response 1", "note", "Same words ", QUERY, 1),
            turn("note", "Response 2", "note", "Same words", QUERY, 2),
          ],
        }}
        metadata={openMeta}
      />,
    );
    expect(screen.getAllByTestId("ticket-response")).toHaveLength(1);
    expect(screen.getByTestId("ticket-responses-title")).toHaveTextContent(
      "One response to review: both responses are exactly the same",
    );
    expect(screen.getByText("Response 1 and Response 2")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Stacked" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Same words")).toHaveLength(1);
  });

  it("draws one response with a plain title when only one is there", () => {
    render(
      <TicketItemPane
        payload={{
          name: "t1",
          transcript: [
            turn("user", "User", "message", "Is my baby ok", QUERY),
            turn("note", "Response 2", "note", "Only candidate", QUERY, 1),
          ],
        }}
        metadata={openMeta}
      />,
    );
    expect(screen.getAllByTestId("ticket-response")).toHaveLength(1);
    expect(screen.getByTestId("ticket-responses-title")).toHaveTextContent("One response to review");
    expect(screen.queryByRole("button", { name: "Side by side" })).not.toBeInTheDocument();
  });

  it("draws no box for a ticket with no responses", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(screen.queryByTestId("ticket-response")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ticket-responses")).not.toBeInTheDocument();
  });

  it("draws one response with its comparison line when only one is there", () => {
    render(
      <TicketItemPane
        payload={{
          name: "t1",
          transcript: [
            turn("user", "User", "message", "Is my baby ok", QUERY),
            turn("note", "Response 2", "note", "Only candidate", QUERY, 1),
          ],
        }}
        metadata={openMeta}
      />,
    );
    expect(screen.getAllByTestId("ticket-response")).toHaveLength(1);
    expect(screen.getAllByTestId("ticket-responses")).toHaveLength(1);
  });

  it("keeps the summary and profile notes out of the conversation", () => {
    render(<TicketItemPane payload={responsePayload()} metadata={openMeta} />);
    expect(chat().queryByText("Baby has a fever")).not.toBeInTheDocument();
    expect(chat().queryByText("Second pregnancy")).not.toBeInTheDocument();
    expect(chat().queryByText(/Summarized query/)).not.toBeInTheDocument();
    expect(chat().queryByText(/Profile summary/)).not.toBeInTheDocument();
    // They are in the tabs above the chat instead.
    expect(screen.getByTestId("ticket-info")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Full chat summary" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Profile" })).toBeInTheDocument();
  });

  it("leaves any other note as the amber staff note, with its time", () => {
    render(
      <TicketItemPane
        payload={responsePayload([
          turn("note", "NOTE: MSE to MO", "note", "Please look at this", "2026-11-16 19:30:00"),
          turn("note", "response 1", "note", "Wrong case label", "2026-11-16 19:31:00"),
          turn("note", "Response 3", "note", "Not a candidate", "2026-11-16 19:32:00"),
        ])}
        metadata={openMeta}
      />,
    );
    const heading = screen.getByText(/NOTE: MSE to MO · 19:30/);
    expect(heading.parentElement!.className).toMatch(/amber/);
    for (const text of ["Wrong case label", "Not a candidate"]) {
      expect(screen.getByText(text).parentElement!.className).toMatch(/amber/);
    }
    // Still only the two real candidates are in the box.
    expect(screen.getAllByTestId("ticket-response")).toHaveLength(2);
  });

  it("keeps the same two folds and adds none: before Opened and after Closed", async () => {
    const user = setupUser();
    render(
      <TicketItemPane
        payload={responsePayload([
          turn("user", "User", "message", "Long before", "2026-11-15 10:00:00"),
          turn("user", "User", "message", "Long after", "2026-11-17 09:00:00"),
        ])}
        metadata={openMeta}
      />,
    );
    const folds = screen.getAllByRole("button", { name: /earlier|later/ });
    expect(folds.map((b) => b.textContent)).toEqual([
      "Show 1 earlier message",
      "Show 1 later message",
    ]);
    // Everything else is a switch or text: no other fold button.
    expect(
      chat()
        .queryAllByRole("button")
        .filter((b) => b.hasAttribute("aria-expanded")),
    ).toHaveLength(2);
    // Between Opened and Closed the messages and the responses are open.
    expect(chat().getByText("Is my baby ok")).toBeInTheDocument();
    expect(screen.getAllByTestId("ticket-response")).toHaveLength(2);
    // Before and after stay folded until asked for.
    expect(screen.queryByText("Long before")).not.toBeInTheDocument();
    expect(screen.queryByText("Long after")).not.toBeInTheDocument();
    await user.click(folds[0]);
    expect(screen.getByText("Long before")).toBeInTheDocument();
  });

  it("keeps the responses folded with the rest when they fall after Closed, and draws one box when opened", async () => {
    const user = setupUser();
    render(
      <TicketItemPane
        payload={responsePayload()}
        metadata={[
          { key: "Opened", value: "2026-11-16 18:00:00" },
          { key: "Closed", value: "2026-11-16 18:30:00" },
        ]}
      />,
    );
    expect(screen.queryByTestId("ticket-response")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /later/ }));
    expect(screen.getAllByTestId("ticket-response")).toHaveLength(2);
    expect(screen.getAllByTestId("ticket-responses")).toHaveLength(1);
  });

  it("is open on load with no Opened or Closed time at all", () => {
    render(<TicketItemPane payload={responsePayload()} metadata={null} />);
    expect(chat().getByText("Is my baby ok")).toBeInTheDocument();
    expect(screen.getAllByTestId("ticket-response")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /earlier|later/ })).not.toBeInTheDocument();
  });

  it("takes its padding from the density, like every other bubble", () => {
    render(
      <TicketItemPane
        payload={responsePayload()}
        metadata={openMeta}
        density="compact"
      />,
    );
    const surface = screen
      .getAllByTestId("ticket-response")[0]
      .querySelector("div[data-ticket-bubble]") as HTMLElement;
    expect(surface.className).toContain("px-3");
    expect(surface.className).toContain("py-1.5");
  });
});

describe("landing on Ticket opened", () => {
  const rect = (top: number) =>
    ({ top, bottom: top, left: 0, right: 0, width: 0, height: 0, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
  const turn = (role: string, label: string, kind: "message" | "note", content: string, when: string, offset = 0) => ({
    role,
    label,
    kind,
    content,
    at_ist: when,
    ts: istToMs(when) + offset,
  });
  const QUERY = "2026-11-16 19:01:00";
  // A rubric ticket: one message before Opened (folded), the query, then the candidates.
  const rubricTicket = (name: string, earlier: string) => ({
    name,
    transcript: [
      turn("assistant", "Automated", "message", earlier, "2026-11-15 10:00:00"),
      turn("user", "User", "message", `Question of ${name}`, QUERY),
      turn("note", "Summarized query (English)", "note", `Summary of ${name}`, QUERY, 1),
      turn("note", "Response 1", "note", `Candidate one of ${name}`, QUERY, 2),
      turn("note", "Response 2", "note", `Candidate two of ${name}`, QUERY, 3),
    ],
  });
  const openMeta = [{ key: "Opened", value: "2026-11-16 19:00:00" }];

  // The "Ticket opened" section sits 900px down a scroller whose top edge is at 100px.
  let scroller: HTMLElement;
  function pane(ui: React.ReactElement) {
    return (
      <div data-testid="scroller" style={{ overflowY: "auto" }}>
        {ui}
      </div>
    );
  }
  beforeEach(() => {
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this.getAttribute("data-testid") === "scroller") return rect(100);
      if (this.getAttribute("data-testid") === "ticket-opened")
        return rect(900 - (document.querySelector('[data-testid="scroller"]') as HTMLElement).scrollTop);
      return rect(0);
    });
  });
  afterEach(() => jest.restoreAllMocks());
  const lands = 900 - 100 - 8;

  it("opens with the Ticket opened section at the top of the scroller, a small gap below its edge", () => {
    render(pane(<TicketItemPane payload={rubricTicket("A", "Earlier A")} metadata={openMeta} itemKey="a" />));
    scroller = screen.getByTestId("scroller");
    expect(screen.getByTestId("ticket-opened")).toHaveTextContent("Ticket opened");
    expect(scroller.scrollTop).toBe(lands);
  });

  it("keeps the earlier messages folded above it", () => {
    render(pane(<TicketItemPane payload={rubricTicket("A", "Earlier A")} metadata={openMeta} itemKey="a" />));
    expect(screen.getByRole("button", { name: "Show 1 earlier message" })).toBeInTheDocument();
    expect(screen.queryByText("Earlier A")).not.toBeInTheDocument();
    // The button is on the Ticket opened mark itself, which opens the section.
    expect(screen.getByTestId("ticket-opened")).toContainElement(
      screen.getByRole("button", { name: "Show 1 earlier message" }),
    );
  });

  it("lands there again on moving to another ticket, whatever the scroller was left at", () => {
    const { rerender } = render(
      pane(<TicketItemPane payload={rubricTicket("A", "Earlier A")} metadata={openMeta} itemKey="a" />),
    );
    scroller = screen.getByTestId("scroller");
    for (const left of [0, 1234, 40]) {
      scroller.scrollTop = left;
      rerender(pane(<TicketItemPane payload={rubricTicket("B", "Earlier B")} metadata={openMeta} itemKey={`b${left}`} />));
      expect(scroller.scrollTop).toBe(lands);
    }
  });

  it("lands there again on coming back to a ticket seen before: no earlier position is restored", () => {
    const { rerender } = render(
      pane(<TicketItemPane payload={rubricTicket("A", "Earlier A")} metadata={openMeta} itemKey="a" />),
    );
    scroller = screen.getByTestId("scroller");
    scroller.scrollTop = 3000; // read on down the ticket
    rerender(pane(<TicketItemPane payload={rubricTicket("B", "Earlier B")} metadata={openMeta} itemKey="b" />));
    scroller.scrollTop = 2500;
    rerender(pane(<TicketItemPane payload={rubricTicket("A", "Earlier A")} metadata={openMeta} itemKey="a2" />));
    expect(scroller.scrollTop).toBe(lands);
  });

  it("does not scroll again when the same ticket is simply drawn again", () => {
    const { rerender } = render(
      pane(<TicketItemPane payload={rubricTicket("A", "Earlier A")} metadata={openMeta} itemKey="a" density="comfortable" />),
    );
    scroller = screen.getByTestId("scroller");
    scroller.scrollTop = 321; // the reader scrolled on
    rerender(pane(<TicketItemPane payload={rubricTicket("A", "Earlier A")} metadata={openMeta} itemKey="a" density="compact" />));
    expect(scroller.scrollTop).toBe(321);
  });

  it("puts the earlier-messages fold back to collapsed on moving to another ticket", async () => {
    const user = setupUser();
    const { rerender } = render(
      pane(<TicketItemPane payload={rubricTicket("A", "Earlier A")} metadata={openMeta} itemKey="a" />),
    );
    await user.click(screen.getByRole("button", { name: "Show 1 earlier message" }));
    expect(screen.getByText("Earlier A")).toBeInTheDocument();
    rerender(pane(<TicketItemPane payload={rubricTicket("B", "Earlier B")} metadata={openMeta} itemKey="b" />));
    expect(screen.getByRole("button", { name: "Show 1 earlier message" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Earlier B")).not.toBeInTheDocument();
    expect(screen.queryByText("Earlier A")).not.toBeInTheDocument();
  });

  it("keeps the fold as the reader left it when the same ticket is drawn again", async () => {
    const user = setupUser();
    const { rerender } = render(
      pane(<TicketItemPane payload={rubricTicket("A", "Earlier A")} metadata={openMeta} itemKey="a" />),
    );
    await user.click(screen.getByRole("button", { name: "Show 1 earlier message" }));
    rerender(pane(<TicketItemPane payload={rubricTicket("A", "Earlier A")} metadata={openMeta} itemKey="a" density="compact" />));
    expect(screen.getByText("Earlier A")).toBeInTheDocument();
  });

  it("resets the later-messages fold too", async () => {
    const user = setupUser();
    const withLater = (name: string) => {
      const t = rubricTicket(name, `Earlier ${name}`);
      t.transcript.push(turn("assistant", "Automated", "message", `Later ${name}`, "2026-11-17 09:00:00"));
      return t;
    };
    const meta = [...openMeta, { key: "Closed", value: "2026-11-16 20:00:00" }];
    const { rerender } = render(pane(<TicketItemPane payload={withLater("A")} metadata={meta} itemKey="a" />));
    await user.click(screen.getByRole("button", { name: "Show 1 later message" }));
    expect(screen.getByText("Later A")).toBeInTheDocument();
    rerender(pane(<TicketItemPane payload={withLater("B")} metadata={meta} itemKey="b" />));
    expect(screen.getByRole("button", { name: "Show 1 later message" })).toHaveAttribute("aria-expanded", "false");
  });

  it("falls back to the ticket's name when no key is given", () => {
    const { rerender } = render(pane(<TicketItemPane payload={rubricTicket("A", "Earlier A")} metadata={openMeta} />));
    scroller = screen.getByTestId("scroller");
    scroller.scrollTop = 10;
    rerender(pane(<TicketItemPane payload={rubricTicket("B", "Earlier B")} metadata={openMeta} />));
    expect(scroller.scrollTop).toBe(lands);
  });

  it("changes nothing for a ticket without candidate responses: no scroll, and folds keep their state", async () => {
    const user = setupUser();
    const plain = (name: string, earlier: string) => ({
      name,
      transcript: [
        turn("assistant", "Automated", "message", earlier, "2026-11-15 10:00:00"),
        turn("user", "User", "message", "A question", QUERY),
        turn("note", "NOTE: MSE to MO", "note", "Please look", "2026-11-16 19:30:00"),
      ],
    });
    const { rerender } = render(pane(<TicketItemPane payload={plain("A", "Earlier A")} metadata={openMeta} itemKey="a" />));
    scroller = screen.getByTestId("scroller");
    expect(scroller.scrollTop).toBe(0); // nothing moved it
    scroller.scrollTop = 555;
    await user.click(screen.getByRole("button", { name: "Show 1 earlier message" }));
    rerender(pane(<TicketItemPane payload={plain("B", "Earlier B")} metadata={openMeta} itemKey="b" />));
    expect(scroller.scrollTop).toBe(555);
    // The fold was not reset either: it stays open on the next ticket, as it always did.
    expect(screen.getByText("Earlier B")).toBeInTheDocument();
  });

  it("does nothing, and does not fail, when nothing around it scrolls", () => {
    render(<TicketItemPane payload={rubricTicket("A", "Earlier A")} metadata={openMeta} itemKey="a" />);
    expect(screen.getByTestId("ticket-opened")).toBeInTheDocument();
  });
});

describe("what a rater is not told about the responses", () => {
  // Nothing a rater sees may say where a response came from. Tags are shown as the data carries them.
  const GIVES_AWAY = /co-?pilot|\bAI\b|generat(?:e|ed|ing)|\bdraft/i;
  const at = (s: string) => ({ at_ist: s, ts: istToMs(s) });
  const QUERY = "2026-11-16 19:01:00";
  const rubric = {
    name: "t1",
    transcript: [
      {
        role: "user", label: "User", kind: "message", content: "Is my baby ok",
        tags: ["ai-Medical", "Probed", "AI-Date", "is-medical"], emergency_tag: true, ...at(QUERY),
      },
      { role: "note", label: "Summarized query (English)", kind: "note", content: "Asks about the baby", ...at(QUERY), ts: istToMs(QUERY) + 1 },
      { role: "note", label: "Response 1", kind: "note", content: "First candidate", ...at(QUERY), ts: istToMs(QUERY) + 2 },
      { role: "note", label: "Response 2", kind: "note", content: "Second candidate", ...at(QUERY), ts: istToMs(QUERY) + 3 },
    ],
  };
  const openMeta = [{ key: "Opened", value: "2026-11-16 19:00:00" }];

  it("words the titles of the responses box without saying where either response came from", () => {
    expect(RESPONSES_TITLE_TWO).toBe("Two responses to review for this query");
    for (const w of [RESPONSES_TITLE_TWO, RESPONSES_TITLE_ONE, RESPONSES_TITLE_SAME, RESPONSES_FOOTER]) {
      expect(w).not.toMatch(GIVES_AWAY);
      expect(w).not.toMatch(/sent|edited|final/i);
    }
  });

  it("draws no word of it anywhere in a rubric ticket", () => {
    const { container } = render(<TicketItemPane payload={rubric} metadata={openMeta} />);
    expect(container.textContent).not.toMatch(GIVES_AWAY);
  });

  it("keeps the help text for the questions free of it too", () => {
    const words = Object.entries(TICKET_HELP).flatMap(([name, h]) => [
      name,
      h.definition,
      h.example ?? "",
      ...(h.counts ?? []),
      ...(h.notCounts ?? []),
    ]);
    expect(words.length).toBeGreaterThan(4);
    for (const w of words) expect(w).not.toMatch(GIVES_AWAY);
  });

  it("shows every tag on a rubric ticket, the pipeline's own included", () => {
    render(<TicketItemPane payload={rubric} metadata={openMeta} />);
    for (const tag of ["ai-Medical", "AI-Date", "Probed", "is-medical"]) expect(screen.getByText(tag)).toBeInTheDocument();
  });

  it("still shows every tag on a ticket without candidate responses, as a Safety Review ticket does", () => {
    const plainTicket = {
      name: "t2",
      transcript: [
        { role: "user", label: "User", kind: "message", content: "Is my baby ok", tags: ["ai-Medical", "Probed"], ...at(QUERY) },
        { role: "note", label: "NOTE: MSE to MO", kind: "note", content: "Please look", ...at("2026-11-16 19:30:00") },
      ],
    };
    render(<TicketItemPane payload={plainTicket} metadata={openMeta} />);
    expect(screen.getByText("ai-Medical")).toBeInTheDocument();
    expect(screen.getByText("Probed")).toBeInTheDocument();
  });
});
