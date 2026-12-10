/**
 * A support ticket stored as a labelling item.
 *
 * The backend keeps the whole ticket in a `conversation` item, so nothing about
 * it needed a new field: the messages and the staff notes ride in
 * `payload.transcript` as chat turns (turns keep any extra keys they are sent),
 * and the case details and timeline ride in `metadata` as readable pairs.
 *
 * A turn is a ticket turn when it carries `kind: "message" | "note"`. Anything
 * else is an ordinary conversation and is left to the usual pane.
 */

import { conditionName } from "@/lib/conditionAreas";
import { inlineMediaSrc } from "@/lib/ticketMedia";

export type TicketMessage = {
  kind: "message";
  /** Stable within one ticket ("ev-0", "ev-1", ...), set once the events are in time order. A jump lands on it. */
  id: string;
  ts: number;
  atIst: string;
  who: "user" | "mse" | "automated";
  label: string;
  /** What was written, in the language it was written in. */
  text: string;
  /** The English translation, when there is one and it differs. */
  english: string | null;
  placeholder: boolean;
  tags: string[];
  emergencyTag: boolean;
  /** An image, audio clip, video or document sent with the message, when there is one. */
  media: TicketMedia | null;
};

/** What kind of file a message carried, and the file itself when the item holds it (media.data). */
export type TicketMedia = {
  kind: "audio" | "image" | "video" | "document" | "other";
  mime: string;
  /** A data: address to show the file from, built from media.data, or null when there is none or it is not safe to draw. */
  inlineSrc: string | null;
  /** Audio only: the words said, in the language spoken. Null for every other kind of file. */
  transcript: string | null;
  /** Audio only: the English translation, when there is one and it differs from the transcript. */
  transcriptEnglish: string | null;
};

/**
 * How a note is drawn. A staff note keeps its amber box. A note labelled exactly
 * "Response 1" or "Response 2" is drawn as an outgoing message bubble, so two
 * candidate replies can be read side by side. A note carrying the summary or the
 * profile is not part of the conversation at all: it moves to the questions panel.
 */
export type TicketNoteVariant = "note" | "response" | "panel";

export type TicketNote = {
  kind: "note";
  id: string;
  ts: number;
  atIst: string;
  label: string;
  text: string;
  /** The English translation, when there is one and it differs. */
  english: string | null;
  variant: TicketNoteVariant;
  /** The turn is marked as a stand-in for missing text. */
  placeholder: boolean;
};

/** The labels that make a note a candidate response. Exact, case-sensitive. */
export const RESPONSE_NOTE_LABELS: readonly string[] = ["Response 1", "Response 2"];

/** The labels of notes that move out of the transcript into the questions panel. Exact, case-sensitive. */
export const PANEL_NOTE_LABELS: readonly string[] = [
  "Summarized query (English)",
  "Summarized query",
  "Profile summary",
];

export function noteVariant(label: string): TicketNoteVariant {
  const l = label.trim();
  if (RESPONSE_NOTE_LABELS.includes(l)) return "response";
  if (PANEL_NOTE_LABELS.includes(l)) return "panel";
  return "note";
}

/** The tags the pipeline adds to a message start with this. They are drawn with a robot icon. */
export const AI_TAG_PREFIX = "ai-";

/** Whether a message tag is one the pipeline added: "ai-" in front, in any case. */
export function isAiTag(tag: string): boolean {
  return tag.trim().toLowerCase().startsWith(AI_TAG_PREFIX);
}

/** A note shown in the card at the top of the questions panel. */
export type TicketPanelNote = {
  label: string;
  text: string;
  /** The text stands in for a summary or profile that does not exist, so it is drawn in italics. */
  placeholder?: boolean;
};

export type TicketEscalation = {
  kind: "escalation";
  id: string;
  ts: number;
  atIst: string;
  toMedicalOfficer: boolean;
};

export type TicketEvent = TicketMessage | TicketNote | TicketEscalation;

export type TicketFact = { label: string; value: string };

export type TicketStep = {
  key: string;
  label: string;
  at: string;
  /** A short line under the time, such as how many questions were asked. */
  note?: string;
  /** What a click on the step scrolls to: "opened" or "closed" for the two markers, otherwise an event id. */
  targetId?: string;
};

/** What a rater needs to see at a glance, drawn as chips under the title. */
export type TicketFlags = {
  /** Some message on the ticket carries the emergency tag. */
  emergency: boolean;
  /** When and to whom the ticket was escalated, or null when it was not. */
  escalated: { at: string; toMedicalOfficer: boolean } | null;
  /** The nurse asked the user a question while the ticket was open. */
  probed: boolean;
};

export type Ticket = {
  /** What the user first wrote (in English when there is a translation), which names the ticket. Empty when there is nothing readable. */
  title: string;
  flags: TicketFlags;
  language: string;
  /** The country the ticket came from, from the item's details. Empty when it has none. */
  country: string;
  facts: TicketFact[];
  /** Summary and profile notes, in the order they were sent, kept out of the timeline. */
  panel: TicketPanelNote[];
  /**
   * True for a ticket that carries candidate responses or a summary or profile
   * (a rubric ticket). Such a ticket opens at its "Ticket opened" section, with a
   * fresh fold each time it is switched to. A ticket without them, such as a
   * Safety Review ticket, is left to behave as it always did.
   */
  landsOnOpened: boolean;
  steps: TicketStep[];
  /** Events before the ticket opened, while it was open, and after it closed. */
  earlier: TicketEvent[];
  during: TicketEvent[];
  later: TicketEvent[];
  openedAt: string;
  closedAt: string;
};

/** The label the backend stores a translation under. */
export const ENGLISH_VERSION = "English translation";

/** The case details shown in the strip, in order, by the key they are stored under. */
const FACT_KEYS = [
  "Condition area",
  "State",
  "Language",
  "Expected due date",
  "Time until due",
  "Trimester",
  "Baby age",
] as const;

type Meta = { key: string; value: string }[] | null | undefined;

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

/** Ticket times are written in Indian time with no zone: "2026-11-16 19:01:00". */
export function istToMs(at: string): number {
  const ms = Date.parse(`${at.trim().replace(" ", "T")}+05:30`);
  return Number.isNaN(ms) ? NaN : ms;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "19:01" from "2026-11-16 19:01:00". */
export function hourMinute(at: string): string {
  return at.slice(11, 16);
}

/** "16 Nov" from "2026-11-16 19:01:00". */
export function dayMonth(at: string): string {
  const month = MONTHS[Number(at.slice(5, 7)) - 1] ?? "";
  return `${Number(at.slice(8, 10))} ${month}`;
}

/** "16 Nov, 19:01" from "2026-11-16 19:01:00". */
export function dayAndTime(at: string): string {
  const month = MONTHS[Number(at.slice(5, 7)) - 1] ?? "";
  return `${Number(at.slice(8, 10))} ${month}, ${hourMinute(at)}`;
}

/**
 * How long it took to get from one time to the next, for the line between two
 * timeline steps: "same time" under a minute, "12 min" under an hour,
 * "1h 39m" under a day, then "2d 3h". Whole units are left off ("2h", not
 * "2h 0m"). Empty when either time cannot be read.
 */
export function gapLabel(from: string, to: string): string {
  const ms = istToMs(to) - istToMs(from);
  if (Number.isNaN(ms)) return "";
  const minutes = Math.floor(Math.max(ms, 0) / 60000);
  if (minutes < 1) return "same time";
  if (minutes < 60) return `${minutes} min`;
  const join = (big: number, bigUnit: string, small: number, smallUnit: string) =>
    small === 0 ? `${big}${bigUnit}` : `${big}${bigUnit} ${small}${smallUnit}`;
  if (minutes < 24 * 60) return join(Math.floor(minutes / 60), "h", minutes % 60, "m");
  const hours = Math.floor(minutes / 60);
  return join(Math.floor(hours / 24), "d", hours % 24, "h");
}

/** "Mon, 16 Nov 2026" from "2026-11-16 19:01:00". */
export function dayHeading(at: string): string {
  const y = Number(at.slice(0, 4));
  const m = Number(at.slice(5, 7));
  const d = Number(at.slice(8, 10));
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] ?? "";
  return `${weekday}, ${d} ${MONTHS[m - 1] ?? ""} ${y}`;
}

function metaValue(meta: Meta, key: string): string {
  return meta?.find((e) => e.key === key)?.value?.trim() ?? "";
}

function readTurn(turn: unknown): TicketEvent | null {
  const t = asRecord(turn);
  if (!t) return null;
  const kind = t.kind;
  const ts = typeof t.ts === "number" ? t.ts : istToMs(str(t.at_ist));
  const atIst = str(t.at_ist);
  const text = str(t.content).trim();
  const versions = asRecord(t.versions);
  const english = str(versions?.[ENGLISH_VERSION]).trim();
  if (kind === "note") {
    const label = str(t.label) || "Note";
    return text
      ? {
          kind: "note",
          id: "",
          ts,
          atIst,
          label,
          text,
          english: english && english !== text ? english : null,
          variant: noteVariant(label),
          placeholder: t.placeholder === true,
        }
      : null;
  }
  if (kind !== "message") return null;
  const label = str(t.label);
  const who =
    t.role === "user"
      ? "user"
      : label.toLowerCase() === "mse"
        ? "mse"
        : "automated";
  return {
    kind: "message",
    id: "",
    ts,
    atIst,
    who,
    // The person writing in is always "User", whatever the data calls them.
    label: who === "user" ? "User" : label || "Automated",
    text,
    english: english && english !== text ? english : null,
    placeholder: t.placeholder === true,
    tags: Array.isArray(t.tags)
      ? t.tags.filter((x): x is string => typeof x === "string")
      : [],
    emergencyTag: t.emergency_tag === true,
    media: readMedia(t.media),
  };
}

/** Ends with a question mark, ignoring trailing spaces, emoji and WhatsApp's *bold* or _italic_ marks. */
export function endsWithQuestion(text: string): boolean {
  return /[?？][\s\p{Extended_Pictographic}️‍*_~"'”’)\]]*$/u.test(
    text.trim(),
  );
}

/** A nurse's message that asks the user something: the question mark ends the text or its translation. */
export function isProbeMessage(m: TicketMessage): boolean {
  return (
    m.who === "mse" &&
    !m.placeholder &&
    (endsWithQuestion(m.text) ||
      (m.english !== null && endsWithQuestion(m.english)))
  );
}

/** What a message says, in English when there is a translation. A file's "[Audio message]" stand-in is not words. */
function words(m: TicketMessage): string {
  return m.placeholder ? "" : (m.english ?? m.text).trim();
}

/** The first thing the user wrote while the ticket was open (older history is a fallback), in English when there is a translation. */
function firstUserMessage(
  during: TicketEvent[],
  all: TicketEvent[],
): TicketMessage | null {
  const wrote = (e: TicketEvent): e is TicketMessage =>
    e.kind === "message" &&
    e.who === "user" &&
    (!!words(e) || !!e.media);
  return during.find(wrote) ?? all.find(wrote) ?? null;
}

const MEDIA_KINDS =["audio", "image", "video", "document"] as const;

function readMedia(v: unknown): TicketMedia | null {
  const m = asRecord(v);
  if (!m) return null;
  const type = str(m.type).toLowerCase();
  const kind = (MEDIA_KINDS as readonly string[]).includes(type)
    ? (type as TicketMedia["kind"])
    : "other";
  // Only a voice note carries words. A picture, video or document is shown as it is, with no description.
  const transcript = kind === "audio" ? str(m.transcript).trim() || null : null;
  const english =
    transcript !== null ? str(m.transcript_english).trim() || null : null;
  return {
    kind,
    mime: str(m.mime),
    inlineSrc: inlineMediaSrc(kind, m.mime, m.data),
    transcript,
    transcriptEnglish: english !== null && english !== transcript ? english : null,
  };
}

const MEDIA_NAME = {
  audio: "Audio message",
  image: "Image",
  video: "Video",
  document: "Document",
  other: "Attachment",
} as const;

/** Whether this item holds a ticket, so the usual conversation pane is not used. */
export function isTicketPayload(payload: unknown): boolean {
  const transcript = asRecord(payload)?.transcript;
  return (
    Array.isArray(transcript) &&
    transcript.some((t) => {
      const kind = asRecord(t)?.kind;
      return kind === "message" || kind === "note";
    })
  );
}

/** Reads a ticket out of an item, or null when the item is not one. */
export function parseTicket(payload: unknown, metadata: Meta): Ticket | null {
  if (!isTicketPayload(payload)) return null;
  const transcript = asRecord(payload)?.transcript as unknown[];
  const read: TicketEvent[] = [];
  const panel: TicketPanelNote[] = [];
  for (const turn of transcript) {
    const e = readTurn(turn);
    if (!e) continue;
    // Summary and profile notes are not part of the conversation: they go to the
    // questions panel and take no place in the timeline, the folds or the counts.
    if (e.kind === "note" && e.variant === "panel") panel.push({ label: e.label, text: e.text, placeholder: e.placeholder || isNothingHereNote(e.text) });
    else read.push(e);
  }
  const landsOnOpened =
    panel.length > 0 ||
    read.some((e) => e.kind === "note" && e.variant === "response");
  // Every tag is shown, the pipeline's own ("ai-...") included. Choosing which
  // tags a rater sees is planned as an option when a job is created.
  const events: TicketEvent[] = read;

  const openedAt = metaValue(metadata, "Opened");
  const closedAt = metaValue(metadata, "Closed");
  const escalatedAt = metaValue(metadata, "Escalated");
  if (escalatedAt) {
    events.push({
      kind: "escalation",
      id: "",
      ts: istToMs(escalatedAt),
      atIst: escalatedAt,
      toMedicalOfficer: metaValue(metadata, "Escalated to") === "Medical Officer",
    });
  }
  // Stable, so a note and the escalation it follows keep the order they were sent in.
  events.sort((a, b) => a.ts - b.ts || 0);
  // Named after the sort, so an id says where an event sits in the ticket and does not change with what is folded.
  events.forEach((e, i) => {
    e.id = `ev-${i}`;
  });

  // An event with no readable time is never "before" or "after", so it stays
  // in the ticket rather than disappearing.
  // The opening and closing times are written to the second but a message's
  // time is to the millisecond, so a reply sent the instant the ticket closed
  // would read as "after". Compare whole seconds.
  const sec = (ms: number) => Math.floor(ms / 1000);
  const lo = openedAt ? sec(istToMs(openedAt)) : -Infinity;
  const hi = closedAt ? sec(istToMs(closedAt)) : Infinity;
  const earlier = events.filter((e) => sec(e.ts) < lo);
  const later = events.filter((e) => sec(e.ts) > hi);
  const during = events.filter((e) => !(sec(e.ts) < lo) && !(sec(e.ts) > hi));

  // The first reply is the first MSE message while the ticket was open. The
  // chat's older history is full of automated broadcasts, which are not replies.
  const firstReply = during.find(
    (e): e is TicketMessage => e.kind === "message" && e.who === "mse",
  );
  // A probe is an MSE message, while the ticket was open, that ends with a
  // question mark: the nurse asking the user for more. The user's own questions
  // and automated messages do not count.
  const probes = during.filter(
    (e): e is TicketMessage => e.kind === "message" && isProbeMessage(e),
  );

  // In the order they happened, so a probe sits before or after the first
  // reply or the escalation as it really did.
  const timed: { ts: number; step: TicketStep }[] = [];
  const add = (step: TicketStep) => timed.push({ ts: istToMs(step.at), step });
  if (openedAt) add({ key: "opened", label: "Opened", at: openedAt, targetId: "opened" });
  const escalation = events.find((e) => e.kind === "escalation");
  if (escalatedAt) add({ key: "escalated", label: "Escalated", at: escalatedAt, targetId: escalation?.id });
  if (firstReply)
    add({ key: "first-reply", label: "First reply", at: firstReply.atIst, targetId: firstReply.id });
  if (probes.length > 0)
    add({
      key: "probed",
      label: "Probed",
      at: probes[0].atIst,
      note: probes.length > 1 ? `${probes.length} questions` : undefined,
      targetId: probes[0].id,
    });
  if (closedAt) add({ key: "closed", label: "Closed", at: closedAt, targetId: "closed" });
  // Stable, so steps at the same second keep the order they were added in.
  timed.sort((a, b) => a.ts - b.ts || 0);
  const steps = timed.map((t) => t.step);

  const facts: TicketFact[] = [];
  for (const label of FACT_KEYS) {
    const value = metaValue(metadata, label);
    if (value) facts.push({ label, value });
  }

  const first = firstUserMessage(during, events);
  const title = first
    ? words(first) || (first.media ? MEDIA_NAME[first.media.kind] : "")
    : "";

  return {
    title,
    flags: {
      // Only while the ticket was open: earlier messages carry their own tags from older chats.
      emergency: during.some((e) => e.kind === "message" && e.emergencyTag),
      escalated: escalatedAt
        ? {
            at: escalatedAt,
            toMedicalOfficer:
              metaValue(metadata, "Escalated to") === "Medical Officer",
          }
        : null,
      probed: probes.length > 0,
    },
    language: metaValue(metadata, "Language"),
    country: metaValue(metadata, "Country"),
    facts,
    panel,
    landsOnOpened,
    steps,
    earlier,
    during,
    later,
    openedAt,
    closedAt,
  };
}

/** Whether a ticket opens at its "Ticket opened" section on every switch. False for anything that is not such a ticket. */
export function ticketLandsOnOpened(payload: unknown, metadata?: Meta): boolean {
  return parseTicket(payload, metadata)?.landsOnOpened ?? false;
}

/**
 * The name of the job as its header shows it for a rubric ticket: without a
 * trailing "(ticket view ...)", which only says how the task was set up. The
 * task itself is not renamed and any other name is returned as it is.
 */
export function rubricTaskTitle(name: string): string {
  const shown = name.replace(/\s*\(\s*ticket view[^)]*\)\s*$/i, "").trim();
  return shown || name;
}

/** The summary and profile notes of a ticket item, for the card at the top of the questions panel. Empty for anything that is not a ticket. */
export function ticketPanelNotes(payload: unknown, metadata?: Meta): TicketPanelNote[] {
  return parseTicket(payload, metadata)?.panel ?? [];
}

/**
 * What a ticket is called in the page's top row. Tickets are stored under their
 * long id, which means nothing to a rater, so an id shows as "Ticket" and its
 * first eight characters, as the standalone safety viewer does. Any other name
 * is kept as it is.
 */
export function ticketTitle(name: string): string {
  const id = name.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id) ? `Ticket ${id.slice(0, 8)}` : id;
}

/** What a ticket looks like as one row of the list of cases. */
export type TicketRowSummary = {
  /** The first line of the English summary of the query, else the user's first message (in English when there is a translation). */
  preview: string;
  /** The condition area in plain words (see `conditionName`); empty when none is stored. */
  keyword: string;
  /** The stored condition code, which the list's Condition filter groups by; empty when none is stored. */
  conditionCode: string;
  /** The country the ticket came from; empty when none is stored. */
  country: string;
  /** Some message carries the emergency tag. */
  emergency: boolean;
  /** The ticket was escalated. */
  escalated: boolean;
  /** Which came first on a ticket that has both; empty otherwise. */
  flagOrder: "emergency-first" | "escalated-first" | "";
  /** Everything a search should look through, in lower case. */
  searchText: string;
};

/**
 * The placeholder a chat summary or profile note carries when none was written
 * ("Nothing here: no summary was produced for this chat."). It belongs in the
 * note, where a reader sees why it is empty, and never in a case's title.
 */
export function isNothingHereNote(text: string): boolean {
  return /^\s*nothing here\b/i.test(text);
}

/**
 * Reads the line a ticket gets in the list of cases: the first line of its
 * summary (else what the user first wrote), its condition in plain words, plus
 * the text a search looks through.
 */
export function ticketRowSummary(
  payload: unknown,
  metadata: Meta,
): TicketRowSummary {
  const ticket = parseTicket(payload, metadata);
  const events = ticket ? [...ticket.earlier, ...ticket.during, ...ticket.later] : [];
  const messages = events.filter((e): e is TicketMessage => e.kind === "message");
  const summary = (ticket?.panel ?? []).find((n) => n.label === "Summarized query (English)" || n.label === "Summarized query");
  const summaryText = summary && !summary.placeholder ? summary.text : "";
  const summaryLine = summaryText.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  const preview = summaryLine || (ticket?.title ?? "");
  const emergencyAt = ticket?.during.find((e) => e.kind === "message" && e.emergencyTag)?.ts;
  const escalatedAt = ticket?.flags.escalated ? istToMs(ticket.flags.escalated.at) : undefined;
  const flagOrder =
    emergencyAt !== undefined && escalatedAt !== undefined
      ? emergencyAt <= escalatedAt
        ? "emergency-first"
        : "escalated-first"
      : "";
  const conditionCode = metaValue(metadata, "Condition area");
  const keyword = conditionName(conditionCode);

  const id = ticketTitle(str(asRecord(payload)?.name));
  return {
    preview,
    keyword,
    conditionCode,
    country: ticket?.country ?? "",
    emergency: ticket?.flags.emergency ?? false,
    escalated: !!ticket?.flags.escalated,
    flagOrder,
    searchText: [id, keyword, summary?.text ?? "", ...messages.flatMap((m) => [m.text, m.english ?? ""])]
      .filter(Boolean)
      .join(" ")
      .toLowerCase(),
  };
}

/** The candidate responses of a ticket, in the order they were sent, wherever they sit in the chat. */
export function responseNotes(ticket: Ticket): TicketNote[] {
  return [...ticket.earlier, ...ticket.during, ...ticket.later].filter(
    (e): e is TicketNote => e.kind === "note" && e.variant === "response",
  );
}

/**
 * True only when Response 1 and Response 2 are both there and say exactly the
 * same thing: the same text, trimmed, and the same English translation. Such a
 * pair is drawn, and asked about, as one response.
 */
export function responsesAreIdentical(ticket: Ticket): boolean {
  const notes = responseNotes(ticket);
  const one = notes.find((n) => n.label.trim() === "Response 1");
  const two = notes.find((n) => n.label.trim() === "Response 2");
  if (!one || !two) return false;
  return (
    one.text.trim() === two.text.trim() &&
    (one.english ?? "").trim() === (two.english ?? "").trim()
  );
}
