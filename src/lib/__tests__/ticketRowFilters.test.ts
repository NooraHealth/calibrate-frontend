import { isNothingHereNote, istToMs, ticketRowSummary } from "../ticketView";

const T = istToMs;
const meta = (extra: { key: string; value: string }[] = []) => [
  { key: "Opened", value: "2026-11-16 19:00:00" },
  { key: "Closed", value: "2026-11-16 22:30:00" },
  ...extra,
];
const turn = (content: string, at: string, extra = {}) => ({
  role: "user",
  label: "User",
  kind: "message",
  content,
  at_ist: at,
  ts: T(at),
  ...extra,
});
const note = (label: string, content: string) => ({
  role: "assistant",
  label,
  kind: "note",
  content,
  at_ist: "2026-11-16 19:00:00",
  ts: T("2026-11-16 19:00:00"),
});

describe("ticketRowSummary flags and country", () => {
  it("reads the country and says neither flag when there is none", () => {
    const s = ticketRowSummary(
      { name: "a", transcript: [turn("Hi", "2026-11-16 19:01:00")] },
      meta([{ key: "Country", value: "Nepal" }]),
    );
    expect(s.country).toBe("Nepal");
    expect(s.emergency).toBe(false);
    expect(s.escalated).toBe(false);
    expect(s.flagOrder).toBe("");
  });

  it("has an empty country, no flags and no order for something that is not a ticket", () => {
    const s = ticketRowSummary(null, []);
    expect(s.country).toBe("");
    expect(s.emergency).toBe(false);
    expect(s.escalated).toBe(false);
    expect(s.flagOrder).toBe("");
  });

  it("keeps the order empty when only one of the two is there", () => {
    const e = ticketRowSummary(
      { name: "a", transcript: [turn("Help", "2026-11-16 19:05:00", { emergency_tag: true })] },
      meta(),
    );
    expect([e.emergency, e.escalated, e.flagOrder]).toEqual([true, false, ""]);
    const s = ticketRowSummary(
      { name: "a", transcript: [turn("Hi", "2026-11-16 19:05:00")] },
      meta([{ key: "Escalated", value: "2026-11-16 20:00:00" }]),
    );
    expect([s.emergency, s.escalated, s.flagOrder]).toEqual([false, true, ""]);
  });

  it("says which came first when both are there", () => {
    const emergencyFirst = ticketRowSummary(
      { name: "a", transcript: [turn("Help", "2026-11-16 19:05:00", { emergency_tag: true })] },
      meta([{ key: "Escalated", value: "2026-11-16 20:00:00" }]),
    );
    expect(emergencyFirst.flagOrder).toBe("emergency-first");
    const escalatedFirst = ticketRowSummary(
      { name: "a", transcript: [turn("Help", "2026-11-16 21:05:00", { emergency_tag: true })] },
      meta([{ key: "Escalated", value: "2026-11-16 20:00:00" }]),
    );
    expect(escalatedFirst.flagOrder).toBe("escalated-first");
  });
});

describe("a summary that says nothing is not a title", () => {
  it("recognises the placeholder", () => {
    expect(isNothingHereNote("Nothing here: no summary was produced for this chat.")).toBe(true);
    expect(isNothingHereNote("  nothing here")).toBe(true);
    expect(isNothingHereNote("Nothing hereditary was found")).toBe(false);
    expect(isNothingHereNote("Baby has a fever")).toBe(false);
  });

  it("titles the row with the first message when the summary is the placeholder", () => {
    const s = ticketRowSummary(
      {
        name: "a",
        transcript: [
          turn("Baby is not feeding", "2026-11-16 19:01:00"),
          note("Summarized query (English)", "Nothing here: no summary was produced for this chat."),
        ],
      },
      meta(),
    );
    expect(s.preview).toBe("Baby is not feeding");
  });
});
