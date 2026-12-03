import { isProbeMessage, parseTicket, ticketRowSummary } from "../ticketView";
import type { TicketMessage } from "../ticketView";

const at = (s: string) => ({ at_ist: s, ts: Date.parse(`${s.replace(" ", "T")}+05:30`) });

const meta = [
  { key: "Condition area", value: "anc_edd" },
  { key: "State", value: "Bihar" },
  { key: "Language", value: "hindi" },
  { key: "Opened", value: "2026-11-16 19:00:00" },
  { key: "Closed", value: "2026-11-16 22:00:00" },
];

const turn = (
  role: string,
  label: string,
  content: string,
  when: string,
  extra: Record<string, unknown> = {},
) => ({ role, label, kind: "message", content, ...at(when), ...extra });

describe("what a ticket says about itself in the band", () => {
  it("is titled by what the user first wrote while it was open, in English when translated", () => {
    const t = parseTicket(
      {
        transcript: [
          turn("user", "User", "Older history", "2026-11-15 10:00:00"),
          turn("user", "User", "Kya sab normal hai", "2026-11-16 19:05:00", {
            versions: { "English translation": "Is everything normal" },
          }),
        ],
      },
      meta,
    );
    expect(t?.title).toBe("Is everything normal");
  });

  it("falls back to older history, then to nothing", () => {
    const older = parseTicket(
      { transcript: [turn("user", "User", "Older history", "2026-11-15 10:00:00")] },
      meta,
    );
    expect(older?.title).toBe("Older history");
    const none = parseTicket(
      { transcript: [turn("assistant", "MSE", "Hello", "2026-11-16 19:05:00")] },
      meta,
    );
    expect(none?.title).toBe("");
  });

  it("names a file by its kind, never by the placeholder text standing in for it", () => {
    const t = parseTicket(
      {
        transcript: [
          turn("user", "User", "[Audio message]", "2026-11-16 19:05:00", {
            placeholder: true,
            media: { type: "audio", mime: "audio/ogg", uri: "https://x/a.ogg" },
          }),
        ],
      },
      meta,
    );
    expect(t?.title).toBe("Audio message");
    expect(
      ticketRowSummary(
        {
          transcript: [
            turn("user", "User", "[Audio message]", "2026-11-16 19:05:00", {
              placeholder: true,
              media: { type: "audio", mime: "audio/ogg", uri: "https://x/a.ogg" },
            }),
          ],
        },
        meta,
      ).preview,
    ).toBe("Audio message");
  });

  it("reads the State as a case detail, after the area", () => {
    const t = parseTicket(
      { transcript: [turn("user", "User", "Hi", "2026-11-16 19:05:00")] },
      meta,
    );
    expect(t?.facts.map((f) => f.label)).toEqual([
      "Condition area",
      "State",
      "Language",
    ]);
  });

  it("flags an emergency, an escalation with its time, and a probe, and only those that happened", () => {
    const flagged = parseTicket(
      {
        transcript: [
          turn("user", "User", "Help", "2026-11-16 19:05:00", { emergency_tag: true }),
          turn("assistant", "MSE", "How old is the baby?", "2026-11-16 19:10:00"),
        ],
      },
      [
        ...meta,
        { key: "Escalated", value: "2026-11-16 19:30:00" },
        { key: "Escalated to", value: "Medical Officer" },
      ],
    );
    expect(flagged?.flags).toEqual({
      emergency: true,
      escalated: { at: "2026-11-16 19:30:00", toMedicalOfficer: true },
      probed: true,
    });
    const plain = parseTicket(
      { transcript: [turn("user", "User", "Hi", "2026-11-16 19:05:00")] },
      meta,
    );
    expect(plain?.flags).toEqual({
      emergency: false,
      escalated: null,
      probed: false,
    });
    const other = parseTicket(
      { transcript: [turn("user", "User", "Hi", "2026-11-16 19:05:00")] },
      [...meta, { key: "Escalated", value: "2026-11-16 19:30:00" }, { key: "Escalated to", value: "Doctor" }],
    );
    expect(other?.flags.escalated?.toMedicalOfficer).toBe(false);
  });
});

describe("isProbeMessage", () => {
  const base = {
    id: "x",
    ts: 0,
    atIst: "",
    label: "MSE",
    text: "",
    english: null,
    placeholder: false,
    tags: [],
    emergencyTag: false,
    media: null,
  } as unknown as TicketMessage;
  it("is a nurse's message that ends with a question, in either language", () => {
    expect(isProbeMessage({ ...base, who: "mse", text: "How old?" })).toBe(true);
    expect(
      isProbeMessage({ ...base, who: "mse", text: "Kitna?", english: "How old?" }),
    ).toBe(true);
    expect(isProbeMessage({ ...base, who: "mse", text: "Thanks." })).toBe(false);
    expect(isProbeMessage({ ...base, who: "user", text: "How old?" })).toBe(false);
    expect(
      isProbeMessage({ ...base, who: "mse", text: "How old?", placeholder: true }),
    ).toBe(false);
  });
});
