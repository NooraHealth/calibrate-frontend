import React from "react";
import { render, screen, setupUser, within } from "@/test-utils";
import { istToMs } from "@/lib/ticketView";
import { RESPONSE_COMPARISON_NOTE, TicketItemPane } from "../TicketItemPane";
import { TICKET_HELP } from "@/lib/ticketHelp";
import { ItemPane, rightColumnMetadata } from "../../AnnotationJobView";
import type { Item } from "../../AnnotationJobView";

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
    expect(screen.getByText("Case details")).toBeInTheDocument();
    expect(screen.getByText("Area")).toBeInTheDocument();
    expect(screen.getByText("anc edd")).toBeInTheDocument();
    expect(screen.getByText("hindi")).toBeInTheDocument();
    expect(screen.getByText("Ticket timeline")).toBeInTheDocument();
    expect(screen.getByText("Escalated")).toBeInTheDocument();
    expect(screen.getByText("First reply")).toBeInTheDocument();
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

  it("shows the translation first with the original under it, and can switch it off", async () => {
    const user = setupUser();
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(screen.getByText("So is everything normal?")).toBeInTheDocument();
    expect(screen.getByText("Kya phir sab normal hay")).toBeInTheDocument();

    const toggle = screen.getByRole("switch", { name: /English translation/ });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(
      screen.queryByText("So is everything normal?"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Kya phir sab normal hay")).toBeInTheDocument();
  });

  it("shows the escalation, the staff note and the message flags", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(
      screen.getByText("Escalated to a Medical Officer (internal) · 19:46"),
    ).toBeInTheDocument();
    expect(screen.getByText("NOTE: MSE to MO · 19:46")).toBeInTheDocument();
    expect(
      screen.getByText("QUERY-I had my checkup today"),
    ).toBeInTheDocument();
    expect(screen.getByText("ai-Medical")).toBeInTheDocument();
    expect(screen.getByText("Marked as emergency")).toBeInTheDocument();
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

  it("puts the same hide button at both ends of an opened run of messages", async () => {
    const user = setupUser();
    const scroll = jest.fn();
    Element.prototype.scrollIntoView = scroll;
    render(<TicketItemPane payload={payload} metadata={metadata} />);

    await user.click(screen.getByRole("button", { name: "Show 1 earlier message" }));
    const hides = screen.getAllByRole("button", { name: "Hide 1 earlier message" });
    expect(hides).toHaveLength(2);
    // One above the messages and one below them.
    const message = screen.getByText("An earlier question");
    expect(hides[0].compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(hides[1].compareDocumentPosition(message) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();

    // The one at the far end puts the run away and brings the top button back into view.
    await user.click(hides[1]);
    expect(screen.queryByText("An earlier question")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show 1 earlier message" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hide/ })).not.toBeInTheDocument();
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll.mock.contexts[0]).toBe(
      screen.getByRole("button", { name: "Show 1 earlier message" }),
    );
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
    expect(screen.getByText("Hello")).toBeInTheDocument();
    expect(screen.queryByText("Case details")).not.toBeInTheDocument();
    // No opening, closing or reply time to put on a timeline.
    expect(screen.queryByText("Ticket timeline")).not.toBeInTheDocument();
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
    expect(screen.getByText("Escalated (internal) · 19:46")).toBeInTheDocument();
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
    expect(screen.getByText("This is the powder")).toBeInTheDocument();
    expect(screen.getByTestId("ticket-media")).toHaveTextContent(
      "Image · cannot be played here",
    );
  });

  it("puts the first probe on the timeline with how many questions were asked", () => {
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
    expect(timeline).toHaveTextContent("Probed");
    expect(timeline).toHaveTextContent("16 Nov, 19:10");
    expect(timeline).toHaveTextContent("2 questions");
  });

  it("is comfortable by default and tightens its spacing when compact", () => {
    const { rerender } = render(
      <TicketItemPane payload={payload} metadata={metadata} />,
    );
    const pane = screen.getByTestId("ticket-pane");
    expect(pane).toHaveAttribute("data-density", "comfortable");
    expect(pane.className).toContain("space-y-4");
    const spacious = screen.getByText("QUERY-I had my checkup today").parentElement!;
    expect(spacious.className).toContain("px-4 py-3");

    rerender(
      <TicketItemPane payload={payload} metadata={metadata} density="compact" />,
    );
    const compact = screen.getByTestId("ticket-pane");
    expect(compact).toHaveAttribute("data-density", "compact");
    expect(compact.className).toContain("space-y-2");
    expect(compact.className).not.toContain("space-y-4");
    const tight = screen.getByText("QUERY-I had my checkup today").parentElement!;
    expect(tight.className).toContain("px-3 py-1.5");
    // The same words are on screen either way.
    expect(screen.getByText("So is everything normal?")).toBeInTheDocument();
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

  it("draws Response 1 and Response 2 as ONE bubble: two labelled sections with a dotted divider, no time, no amber", () => {
    render(<TicketItemPane payload={responsePayload()} metadata={openMeta} />);
    const block = screen.getByTestId("ticket-responses");
    expect(screen.getAllByTestId("ticket-responses")).toHaveLength(1);
    const sections = within(block).getAllByTestId("ticket-response");
    expect(sections).toHaveLength(2);
    expect(within(sections[0]).getByText("Response 1")).toBeInTheDocument();
    expect(within(sections[0]).getByText("First candidate text")).toBeInTheDocument();
    expect(within(sections[1]).getByText("Response 2")).toBeInTheDocument();
    expect(within(sections[1]).getByText("Second candidate text")).toBeInTheDocument();
    // one surface holds both; the divider is dotted and sits between them, not above the first
    expect(block.querySelectorAll("div.rounded-xl")).toHaveLength(1);
    expect(sections[0].className).not.toContain("border-dotted");
    expect(sections[1].className).toContain("border-t");
    expect(sections[1].className).toContain("border-dotted");
    expect(block.innerHTML).not.toMatch(/amber/);
    expect(sections[0].textContent).not.toMatch(/·|\d\d:\d\d/);
    expect(sections[1].textContent).not.toMatch(/·|\d\d:\d\d/);
  });

  it("is a card as wide as the cards above it, on a pale neutral surface with a clear border, so it is not mistaken for the tinted messages beside it", () => {
    render(<TicketItemPane payload={responsePayload()} metadata={openMeta} />);
    const block = screen.getByTestId("ticket-responses");
    expect(block.className).toContain("w-full");
    expect(block.className).not.toMatch(/max-w-|ml-auto|mr-auto/);
    const surface = block.querySelector("div.rounded-xl") as HTMLElement;
    expect(surface.className).toContain("bg-[#F8F9FA]");
    expect(surface.className).toContain("border-[#879099]");
    expect(surface.className).not.toContain("00B9EA");
    // the nurse's message beside it is on the left on the brand-blue chat tint, the user's on the right
    const mse = screen.getByText("MSE").closest('[data-testid="ticket-message"]') as HTMLElement;
    expect(mse.className).toContain("mr-auto");
    expect((mse.firstElementChild as HTMLElement).className).toContain("bg-[#00B9EA]/20");
    const user = screen.getByText("Is my baby ok").closest('[data-testid="ticket-message"]') as HTMLElement;
    expect(user.className).toContain("ml-auto");
    expect(user.className).not.toContain("mr-auto");
  });

  it("stays where the Response notes sit: after the earlier messages and before the one sent after them", () => {
    render(<TicketItemPane payload={responsePayload()} metadata={openMeta} />);
    const block = screen.getByTestId("ticket-responses");
    const user = screen.getByText("Is my baby ok");
    const mse = screen.getByText("We are checking");
    expect(user.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(block.compareDocumentPosition(mse) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("follows the page's English switch: on is English in both, off is the original in both, with one caption", async () => {
    const user = setupUser();
    const withEnglish = {
      name: "t1",
      transcript: [
        turn("user", "User", "message", "Is my baby ok", QUERY),
        { ...turn("note", "Response 1", "note", "ORIGINAL one", QUERY, 1), versions: { "English translation": "ENGLISH one" } },
        { ...turn("note", "Response 2", "note", "ORIGINAL two", QUERY, 2), versions: { "English translation": "ENGLISH two" } },
      ],
    };
    render(<TicketItemPane payload={withEnglish} metadata={[...openMeta, { key: "Language", value: "hindi" }]} />);
    const block = screen.getByTestId("ticket-responses");
    const sections = () => within(block).getAllByTestId("ticket-response");
    // the card has no control of its own for the language
    expect(within(block).queryByTestId("ticket-responses-language")).toBeNull();
    expect(within(block).queryByRole("button", { name: /^English$|^Original/ })).toBeNull();
    // English with the switch on, and one caption for the whole card
    expect(sections()[0].textContent).toContain("ENGLISH one");
    expect(sections()[1].textContent).toContain("ENGLISH two");
    expect(block.textContent).not.toContain("ORIGINAL");
    expect(within(block).getAllByTestId("ticket-responses-caption")).toHaveLength(1);
    expect(within(block).getByTestId("ticket-responses-caption")).toHaveTextContent("Translated to English (automatic)");
    // the page's switch turns both to the originals
    await user.click(screen.getByRole("switch"));
    expect(sections()[0].textContent).toContain("ORIGINAL one");
    expect(sections()[1].textContent).toContain("ORIGINAL two");
    expect(block.textContent).not.toContain("ENGLISH");
    expect(within(block).getByTestId("ticket-responses-caption")).toHaveTextContent("Original · Hindi");
    await user.click(screen.getByRole("switch"));
    expect(sections()[0].textContent).toContain("ENGLISH one");
    // labels stay
    expect(within(sections()[0]).getByText("Response 1")).toBeInTheDocument();
    expect(within(sections()[1]).getByText("Response 2")).toBeInTheDocument();
  });

  it("says nothing about which side is an AI", () => {
    render(<TicketItemPane payload={responsePayload()} metadata={openMeta} />);
    expect(screen.getByTestId("ticket-responses").textContent).not.toMatch(/\bAI\b|co-?pilot|artificial|\bbot\b|assistant|generated|draft/i);
  });

  it("has one title line, the label with the pink dot, once, above the responses", () => {
    render(<TicketItemPane payload={responsePayload()} metadata={openMeta} />);
    const block = screen.getByTestId("ticket-responses");
    const lines = screen.getAllByTestId("ticket-response-comparison");
    expect(lines).toHaveLength(1);
    expect(block).toContainElement(lines[0]);
    expect(lines[0].textContent).toBe("Two responses to review for this query");
    expect(RESPONSE_COMPARISON_NOTE).toBe(lines[0].textContent);
    expect(block.textContent).not.toMatch(/Responses to review/);
    expect(
      lines[0].compareDocumentPosition(within(block).getByText("Response 1")) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("draws no comparison line, and no bubble, for a ticket with no responses", () => {
    render(<TicketItemPane payload={payload} metadata={metadata} />);
    expect(screen.queryByTestId("ticket-response")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ticket-responses")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ticket-response-comparison")).not.toBeInTheDocument();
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
    expect(screen.getAllByTestId("ticket-response-comparison")).toHaveLength(1);
  });

  it("keeps the summary and profile notes out of the conversation", () => {
    render(<TicketItemPane payload={responsePayload()} metadata={openMeta} />);
    expect(screen.queryByText("Baby has a fever")).not.toBeInTheDocument();
    expect(screen.queryByText("Second pregnancy")).not.toBeInTheDocument();
    expect(screen.queryByText(/Summarized query/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Profile summary/)).not.toBeInTheDocument();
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
    // Still only the two real candidates are bubbles.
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
      screen
        .queryAllByRole("button")
        .filter((b) => b.hasAttribute("aria-expanded")),
    ).toHaveLength(2);
    // Between Opened and Closed the messages and the responses are open.
    expect(screen.getByText("Is my baby ok")).toBeInTheDocument();
    expect(screen.getAllByTestId("ticket-response")).toHaveLength(2);
    // Before and after stay folded until asked for.
    expect(screen.queryByText("Long before")).not.toBeInTheDocument();
    expect(screen.queryByText("Long after")).not.toBeInTheDocument();
    await user.click(folds[0]);
    expect(screen.getByText("Long before")).toBeInTheDocument();
  });

  it("keeps the responses folded with the rest when they fall after Closed, and says the comparison once when opened", async () => {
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
    expect(screen.getAllByTestId("ticket-response-comparison")).toHaveLength(1);
  });

  it("is open on load with no Opened or Closed time at all", () => {
    render(<TicketItemPane payload={responsePayload()} metadata={null} />);
    expect(screen.getByText("Is my baby ok")).toBeInTheDocument();
    expect(screen.getAllByTestId("ticket-response")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /earlier|later/ })).not.toBeInTheDocument();
  });

  it("takes its padding from the density, like every other bubble", () => {
    render(<TicketItemPane payload={responsePayload()} metadata={openMeta} density="compact" />);
    const surface = screen.getByTestId("ticket-responses").querySelector("div.rounded-xl") as HTMLElement;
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
    // The fold button comes before the Ticket opened section in the page.
    expect(
      screen.getByRole("button", { name: "Show 1 earlier message" }).compareDocumentPosition(screen.getByTestId("ticket-opened")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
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

  it("leaves the English-translation switch as the reader set it", async () => {
    const user = setupUser();
    const translated = (name: string) => ({
      name,
      transcript: [
        { ...turn("user", "User", "message", "Mera bachcha", QUERY), versions: { "English translation": `My baby ${name}` } },
        turn("note", "Response 1", "note", "Candidate", QUERY, 1),
      ],
    });
    const { rerender } = render(pane(<TicketItemPane payload={translated("A")} metadata={openMeta} itemKey="a" />));
    await user.click(screen.getByRole("switch"));
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "false");
    rerender(pane(<TicketItemPane payload={translated("B")} metadata={openMeta} itemKey="b" />));
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "false");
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
  // Nothing a rater sees may say where a response, or a tag, came from.
  const GIVES_AWAY = /co-?pilot|\bAI\b|\bai-|generat(?:e|ed|ing)|\bdraft/i;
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

  it("words the line above the responses without saying where either came from", () => {
    expect(RESPONSE_COMPARISON_NOTE).toBe("Two responses to review for this query");
    expect(RESPONSE_COMPARISON_NOTE).not.toMatch(GIVES_AWAY);
    expect(RESPONSE_COMPARISON_NOTE).not.toMatch(/sent|edited|final/i);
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

  it("leaves the pipeline's own tags off a rubric ticket, in any case, and keeps the others", () => {
    render(<TicketItemPane payload={rubric} metadata={openMeta} />);
    expect(screen.queryByText("ai-Medical")).not.toBeInTheDocument();
    expect(screen.queryByText("AI-Date")).not.toBeInTheDocument();
    expect(screen.getByText("Probed")).toBeInTheDocument();
    expect(screen.getByText("is-medical")).toBeInTheDocument();
    expect(screen.getByText("Marked as emergency")).toBeInTheDocument();
  });

  it("draws no empty row of tags when every tag was the pipeline's", () => {
    const only = {
      ...rubric,
      transcript: [{ ...rubric.transcript[0], tags: ["ai-Medical"], emergency_tag: false }, ...rubric.transcript.slice(1)],
    };
    const { container } = render(<TicketItemPane payload={only} metadata={openMeta} />);
    expect(container.querySelector(".gap-1\\.5")).toBeNull();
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
