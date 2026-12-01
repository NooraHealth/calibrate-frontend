import { istToMs, parseTicket } from "../ticketView";
import {
  findMatches,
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

describe("findMatches", () => {
  it("finds words in the original and in the English translation, ignoring case", () => {
    expect(findMatches(ticket, "fever")).toEqual(["ev-1", "ev-2"]);
    expect(findMatches(ticket, "bukhar")).toEqual(["ev-2"]);
  });

  it("finds nothing for a search shorter than two letters or an empty one", () => {
    expect(findMatches(ticket, "f")).toEqual([]);
    expect(findMatches(ticket, "   ")).toEqual([]);
    expect(findMatches(ticket, "zzzz")).toEqual([]);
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
  const order = messageOrder(ticket);
  it("reads a message link", () => {
    expect(hashTarget("#t=ev-2", order, ticket.steps)).toEqual({
      id: "ev-2",
      stepKey: null,
    });
  });

  it("reads a timeline step link", () => {
    const probed = ticket.steps.find((s) => s.key === "probed")!;
    expect(hashTarget("#ticket-step=probed", order, ticket.steps)).toEqual({
      id: probed.targetId,
      stepKey: "probed",
    });
  });

  it("returns null for a message or step this ticket does not have", () => {
    expect(hashTarget("#t=ev-99", order, ticket.steps)).toBeNull();
    expect(hashTarget("#ticket-step=nonsense", order, ticket.steps)).toBeNull();
    expect(hashTarget("", order, ticket.steps)).toBeNull();
  });
});
