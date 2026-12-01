import { istToMs, parseTicket } from "../ticketView";

const at = (s: string) => ({ at_ist: s, ts: istToMs(s) });

const payload = {
  name: "t1",
  transcript: [
    {
      role: "user",
      label: "User",
      kind: "message",
      content: "Before",
      ...at("2026-11-16 09:00:00"),
    },
    {
      role: "user",
      label: "User",
      kind: "message",
      content: "Help",
      ...at("2026-11-16 10:00:00"),
    },
    {
      role: "assistant",
      label: "MSE",
      kind: "message",
      content: "Is there fever?",
      ...at("2026-11-16 10:30:00"),
    },
    {
      role: "assistant",
      label: "MSE",
      kind: "message",
      content: "Go to the clinic.",
      ...at("2026-11-16 11:00:00"),
    },
    {
      role: "user",
      label: "User",
      kind: "message",
      content: "After",
      ...at("2026-11-16 13:00:00"),
    },
  ],
};
const metadata = [
  { key: "Opened", value: "2026-11-16 10:00:00" },
  { key: "Closed", value: "2026-11-16 12:00:00" },
  { key: "Escalated", value: "2026-11-16 10:45:00" },
];

describe("ticket events and steps that can be jumped to", () => {
  it("names every event in time order, once the escalation is in", () => {
    const t = parseTicket(payload, metadata)!;
    const all = [...t.earlier, ...t.during, ...t.later];
    expect(all.map((e) => e.id)).toEqual([
      "ev-0",
      "ev-1",
      "ev-2",
      "ev-3",
      "ev-4",
      "ev-5",
    ]);
    expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
  });

  it("points each step at what it describes", () => {
    const t = parseTicket(payload, metadata)!;
    const target = (key: string) =>
      t.steps.find((s) => s.key === key)?.targetId;
    expect(target("opened")).toBe("opened");
    expect(target("closed")).toBe("closed");
    const byId = (id?: string) =>
      [...t.earlier, ...t.during, ...t.later].find((e) => e.id === id);
    expect(byId(target("first-reply"))).toMatchObject({
      kind: "message",
      text: "Is there fever?",
    });
    expect(byId(target("probed"))).toMatchObject({
      kind: "message",
      text: "Is there fever?",
    });
    expect(byId(target("escalated"))).toMatchObject({ kind: "escalation" });
  });

  it("gives every step a target even when the ticket carries no escalation", () => {
    const t = parseTicket(payload, [
      { key: "Opened", value: "2026-11-16 10:00:00" },
    ])!;
    expect(t.steps.map((s) => s.key)).toEqual([
      "opened",
      "first-reply",
      "probed",
    ]);
    expect(t.steps.every((s) => s.targetId)).toBe(true);
  });
});
