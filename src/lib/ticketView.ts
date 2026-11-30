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

import { inlineMediaSrc, isMediaId } from "@/lib/ticketMedia";

export type TicketMessage = {
  kind: "message";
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
  /** Where this turn sits in the item's transcript. The media route is asked for a file by this number. */
  turn: number;
};

/**
 * What kind of file a message carried. `id` is the file's name at the messaging provider, kept only when it has
 * the exact expected shape; on its own it opens nothing. The page asks this site for the bytes (see ticketMedia.ts).
 */
export type TicketMedia = {
  kind: "audio" | "image" | "video" | "document" | "other";
  mime: string;
  id: string | null;
  /**
   * Where a picture or voice note kept inside the item can be shown from: a data: address built from the file's
   * base64 and an allowed type, or null when there is none or it is not safe to show.
   */
  inlineSrc: string | null;
  /**
   * An automatic reading of the file's text (printed words in a picture, or what a voice note says), in the language it
   * is in, and its English translation when it differs. Drawn under the file, labelled as automatic. Null when absent.
   */
  transcript: string | null;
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
  ts: number;
  atIst: string;
  label: string;
  text: string;
  /** The English translation when the note carries one that differs (a candidate response in its own language). */
  english: string | null;
  variant: TicketNoteVariant;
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

/** The tags the pipeline adds to a message start with this. A rater is not shown them on a rubric ticket. */
export const AI_TAG_PREFIX = "ai-";

/** Whether a message tag is one the pipeline added: "ai-" in front, in any case. */
export function isAiTag(tag: string): boolean {
  return tag.trim().toLowerCase().startsWith(AI_TAG_PREFIX);
}

/** A note shown in the card at the top of the questions panel. */
export type TicketPanelNote = { label: string; text: string };

export type TicketEscalation = {
  kind: "escalation";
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
};

export type Ticket = {
  language: string;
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

/** "16 Nov, 19:01" from "2026-11-16 19:01:00". */
export function dayAndTime(at: string): string {
  const month = MONTHS[Number(at.slice(5, 7)) - 1] ?? "";
  return `${Number(at.slice(8, 10))} ${month}, ${hourMinute(at)}`;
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

function readTurn(turn: unknown, index: number): TicketEvent | null {
  const t = asRecord(turn);
  if (!t) return null;
  const kind = t.kind;
  const ts = typeof t.ts === "number" ? t.ts : istToMs(str(t.at_ist));
  const atIst = str(t.at_ist);
  const text = str(t.content).trim();
  if (kind === "note") {
    const label = str(t.label) || "Note";
    const noteEnglish = str(asRecord(t.versions)?.[ENGLISH_VERSION]).trim();
    return text
      ? {
          kind: "note",
          ts,
          atIst,
          label,
          text,
          english: noteEnglish && noteEnglish !== text ? noteEnglish : null,
          variant: noteVariant(label),
        }
      : null;
  }
  if (kind !== "message") return null;
  const versions = asRecord(t.versions);
  const english = str(versions?.[ENGLISH_VERSION]).trim();
  const label = str(t.label);
  const who =
    t.role === "user"
      ? "user"
      : label.toLowerCase() === "mse"
        ? "mse"
        : "automated";
  return {
    kind: "message",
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
    turn: index,
  };
}

/** Ends with a question mark, ignoring trailing spaces, emoji and WhatsApp's *bold* or _italic_ marks. */
export function endsWithQuestion(text: string): boolean {
  return /[?？][\s\p{Extended_Pictographic}️‍*_~"'”’)\]]*$/u.test(
    text.trim(),
  );
}

const MEDIA_KINDS =["audio", "image", "video", "document"] as const;

/** A transcript is plain text of a sensible length; anything else is not drawn. */
const MAX_TRANSCRIPT_CHARS = 8000;
function readTranscript(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t && t.length <= MAX_TRANSCRIPT_CHARS ? t : null;
}

function readMedia(v: unknown): TicketMedia | null {
  const m = asRecord(v);
  if (!m) return null;
  const type = str(m.type).toLowerCase();
  const kind = (MEDIA_KINDS as readonly string[]).includes(type)
    ? (type as TicketMedia["kind"])
    : "other";
  return {
    kind,
    mime: str(m.mime),
    id: isMediaId(m.id) ? m.id : null,
    inlineSrc: inlineMediaSrc(m.mime, m.data),
    transcript: readTranscript(m.transcript),
    transcriptEnglish: readTranscript(m.transcript_english),
  };
}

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
  for (const [index, turn] of transcript.entries()) {
    const e = readTurn(turn, index);
    if (!e) continue;
    // Summary and profile notes are not part of the conversation: they go to the
    // questions panel and take no place in the timeline, the folds or the counts.
    if (e.kind === "note" && e.variant === "panel") panel.push({ label: e.label, text: e.text });
    else read.push(e);
  }
  const landsOnOpened =
    panel.length > 0 ||
    read.some((e) => e.kind === "note" && e.variant === "response");
  // On a rubric ticket the pipeline's own tags ("ai-...") are not shown to the
  // rater: they would say how a message was classified, which is not theirs to
  // read. Any other tag stays. A ticket without candidate responses, such as a
  // Safety Review ticket, shows every tag as it always did.
  const events: TicketEvent[] = landsOnOpened
    ? read.map((e) =>
        e.kind === "message" && e.tags.some(isAiTag)
          ? { ...e, tags: e.tags.filter((t) => !isAiTag(t)) }
          : e,
      )
    : read;

  const openedAt = metaValue(metadata, "Opened");
  const closedAt = metaValue(metadata, "Closed");
  const escalatedAt = metaValue(metadata, "Escalated");
  if (escalatedAt) {
    events.push({
      kind: "escalation",
      ts: istToMs(escalatedAt),
      atIst: escalatedAt,
      toMedicalOfficer: metaValue(metadata, "Escalated to") === "Medical Officer",
    });
  }
  // Stable, so a note and the escalation it follows keep the order they were sent in.
  events.sort((a, b) => a.ts - b.ts || 0);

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
    (e): e is TicketMessage =>
      e.kind === "message" &&
      e.who === "mse" &&
      !e.placeholder &&
      (endsWithQuestion(e.text) ||
        (e.english !== null && endsWithQuestion(e.english))),
  );

  // In the order they happened, so a probe sits before or after the first
  // reply or the escalation as it really did.
  const timed: { ts: number; step: TicketStep }[] = [];
  const add = (step: TicketStep) => timed.push({ ts: istToMs(step.at), step });
  if (openedAt) add({ key: "opened", label: "Opened", at: openedAt });
  if (escalatedAt) add({ key: "escalated", label: "Escalated", at: escalatedAt });
  if (firstReply)
    add({ key: "first-reply", label: "First reply", at: firstReply.atIst });
  if (probes.length > 0)
    add({
      key: "probed",
      label: "Probed",
      at: probes[0].atIst,
      note: probes.length > 1 ? `${probes.length} questions` : undefined,
    });
  if (closedAt) add({ key: "closed", label: "Closed", at: closedAt });
  // Stable, so steps at the same second keep the order they were added in.
  timed.sort((a, b) => a.ts - b.ts || 0);
  const steps = timed.map((t) => t.step);

  const facts: TicketFact[] = [];
  for (const label of FACT_KEYS) {
    const value = metaValue(metadata, label);
    if (value) facts.push({ label, value });
  }

  return {
    language: metaValue(metadata, "Language"),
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
  /** The user's first message, in English when there is a translation. */
  preview: string;
  /** Everything a search should look through, in lower case. */
  searchText: string;
};

/** About this many characters of a transcript make a short name for a case. */
const SNIPPET_CHARS = 60;
function transcriptSnippet(media: TicketMedia): string {
  const t = (media.transcriptEnglish ?? media.transcript ?? "").replace(/\s+/g, " ").trim();
  return t.length > SNIPPET_CHARS ? `${t.slice(0, SNIPPET_CHARS).trimEnd()}…` : t;
}

const MEDIA_NAME = {
  audio: "Audio message",
  image: "Image",
  video: "Video",
  document: "Document",
  other: "Attachment",
} as const;

/**
 * Reads the line a ticket gets in the list of cases: what the user first wrote,
 * plus the text a search looks through.
 */
export function ticketRowSummary(
  payload: unknown,
  metadata: Meta,
): TicketRowSummary {
  const ticket = parseTicket(payload, metadata);
  const events = ticket ? [...ticket.earlier, ...ticket.during, ...ticket.later] : [];
  const messages = events.filter((e): e is TicketMessage => e.kind === "message");
  const readable = (m: TicketMessage) => (m.english ?? m.text).trim();
  // The first thing the user wrote while the ticket was open; the chat's older
  // history is a fallback, then anything at all.
  const first =
    ticket?.during.find(
      (e): e is TicketMessage =>
        e.kind === "message" && e.who === "user" && (!!readable(e) || !!e.media),
    ) ??
    messages.find((m) => m.who === "user" && (!!readable(m) || !!m.media)) ??
    null;
  // A file with a transcript is named by the start of it (English first) instead of "[audio message]".
  const preview = first
    ? (first.media && first.placeholder ? transcriptSnippet(first.media) : "") ||
      readable(first) ||
      (first.media ? MEDIA_NAME[first.media.kind] : "")
    : "";

  const id = ticketTitle(str(asRecord(payload)?.name));
  return {
    preview,
    searchText: [id, ...messages.flatMap((m) => [m.text, m.english ?? "", m.media?.transcript ?? "", m.media?.transcriptEnglish ?? ""])]
      .join(" ")
      .toLowerCase(),
  };
}
