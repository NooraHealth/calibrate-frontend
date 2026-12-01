import { istToMs, parseTicket } from "../ticketView";
import {
  findOccurrences,
  occurrenceStarts,
  shownTexts,
  hashTarget,
  messageOrder,
  neighbour,
} from "../ticketFind";

const at = (s: string) => ({ at_ist: s, ts: istToMs(s) });
const turn = (role: string, label: string, content: string, when: string) => ({
  role,
  label,
  kind: "message",
  content,
  ...at(when),
});

const ticket = parseTicket(
  {
    name: "f1",
    transcript: [
      turn("user", "User", "Before the ticket", "2026-11-16 09:00:00"),
      turn("user", "User", "My baby has a FEVER", "2026-11-16 10:00:00"),
      {
        ...turn("assistant", "MSE", "Bukhar hai kya?", "2026-11-16 10:30:00"),
        versions: { "English translation": "Does the baby have a fever?" },
      },
      turn("assistant", "MSE", "Go to the clinic.", "2026-11-16 11:30:00"),
      turn("user", "User", "After the ticket", "2026-11-16 13:00:00"),
    ],
  },
  [
    { key: "Opened", value: "2026-11-16 10:00:00" },
    { key: "Closed", value: "2026-11-16 12:00:00" },
  ],
)!;

describe("messageOrder", () => {
  it("lists earlier messages, opened, the messages in between, closed, then later ones", () => {
    const order = messageOrder(ticket);
    expect(order).toEqual([
      "ev-0",
      "opened",
      "ev-1",
      "ev-2",
      "ev-3",
      "closed",
      "ev-4",
    ]);
  });
});

describe("occurrenceStarts", () => {
  it("finds every non-overlapping hit, ignoring case", () => {
    expect(occurrenceStarts("Fever, fever and FEVER", "fever")).toEqual([
      0, 7, 17,
    ]);
    expect(occurrenceStarts("aaaa", "aa")).toEqual([0, 2]);
    expect(occurrenceStarts("nothing", "zz")).toEqual([]);
  });
});

describe("shownTexts", () => {
  const events = [...ticket.earlier, ...ticket.during, ...ticket.later];
  const translated = events.find((e) => e.kind === "message" && e.english)!;
  it("lists the translation first and the original under it, or the original alone with it off", () => {
    expect(shownTexts(translated, true)).toEqual([
      "Does the baby have a fever?",
      "Bukhar hai kya?",
    ]);
    expect(shownTexts(translated, false)).toEqual(["Bukhar hai kya?"]);
  });

  it("lists a note's text and nothing for a file with no words or an escalation", () => {
    expect(
      shownTexts({ kind: "note", text: "Call back" } as never, true),
    ).toEqual(["Call back"]);
    expect(
      shownTexts(
        {
          kind: "message",
          media: { kind: "audio" },
          placeholder: true,
          text: "[audio]",
          english: null,
        } as never,
        true,
      ),
    ).toEqual([]);
    expect(shownTexts({ kind: "escalation" } as never, true)).toEqual([]);
  });
});

describe("findOccurrences", () => {
  it("gives one hit for each appearance, so a message holding the word twice is two stops", () => {
    expect(findOccurrences(ticket, "fever", true)).toEqual([
      { id: "ev-1", nth: 0 },
      { id: "ev-2", nth: 0 },
    ]);
    const twice = parseTicket(
      {
        name: "f2",
        transcript: [
          turn(
            "user",
            "User",
            "Fever today, fever yesterday",
            "2026-11-16 10:00:00",
          ),
        ],
      },
      [{ key: "Opened", value: "2026-11-16 09:00:00" }],
    )!;
    expect(findOccurrences(twice, "fever", true)).toEqual([
      { id: "ev-0", nth: 0 },
      { id: "ev-0", nth: 1 },
    ]);
  });

  it("counts the text that is drawn: the translation and the original, or the original alone", () => {
    expect(findOccurrences(ticket, "bukhar", true)).toEqual([
      { id: "ev-2", nth: 0 },
    ]);
    // The translation has the word too, with it on; with it off only the original is read.
    expect(findOccurrences(ticket, "does the baby", true)).toEqual([
      { id: "ev-2", nth: 0 },
    ]);
    expect(findOccurrences(ticket, "does the baby", false)).toEqual([]);
  });

  it("finds nothing for a search shorter than two letters or an empty one", () => {
    expect(findOccurrences(ticket, "f", true)).toEqual([]);
    expect(findOccurrences(ticket, "   ", true)).toEqual([]);
    expect(findOccurrences(ticket, "zzzz", true)).toEqual([]);
  });
});

describe("neighbour", () => {
  const order = ["ev-0", "opened", "ev-1", "closed"];
  it("steps on from where the reader is, and from the opened mark when nowhere yet", () => {
    expect(neighbour(order, "ev-1", -1)).toBe("opened");
    expect(neighbour(order, "opened", 1)).toBe("ev-1");
    expect(neighbour(order, null, 1)).toBe("ev-1");
    expect(neighbour(order, null, -1)).toBe("ev-0");
  });

  it("stops at either end and for an id it does not know", () => {
    expect(neighbour(order, "closed", 1)).toBeNull();
    expect(neighbour(order, "ev-0", -1)).toBeNull();
    expect(neighbour(order, "ev-99", 1)).toBeNull();
  });
});

describe("hashTarget", () => {
  it("reads a timeline step link", () => {
    const probed = ticket.steps.find((s) => s.key === "probed")!;
    expect(hashTarget("#ticket-step=probed", ticket.steps)).toEqual({
      id: probed.targetId,
      stepKey: "probed",
    });
  });

  it("returns null for a step this ticket does not have, or no step", () => {
    expect(hashTarget("#ticket-step=nonsense", ticket.steps)).toBeNull();
    expect(hashTarget("#t=ev-2", ticket.steps)).toBeNull();
    expect(hashTarget("", ticket.steps)).toBeNull();
  });
});
