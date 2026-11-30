"use client";

import { createContext, useContext, useLayoutEffect, useRef, useState, type Ref } from "react";
import { NOORA_CARD } from "../noora";
import type { TicketDensity } from "@/hooks/useTicketDensity";
import { scrollToTopOfParent } from "@/lib/scrollToTopOfParent";
import { ticketMediaSrc } from "@/lib/ticketMedia";
import {
  dayAndTime,
  dayHeading,
  hourMinute,
  parseTicket,
  type Ticket,
  type TicketEvent,
  type TicketMedia,
  type TicketMessage,
  type TicketNote,
} from "@/lib/ticketView";

const PILL_AMBER =
  "border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300 noora:border-transparent noora:bg-warning-container noora:text-on-warning-container";
const PILL_BLUE =
  "border-sky-300 bg-sky-100 text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/20 dark:text-sky-300 noora:border-transparent noora:bg-primary-container noora:text-secondary";
const PILL_GREEN =
  "border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-300 noora:border-transparent noora:bg-tertiary-container noora:text-on-tertiary-container";

/** What a nurse's reply sits on. Shared by the MSE message bubble and the candidate responses, so the two always look alike. */
const MSE_SURFACE =
  "bg-muted/40 noora:border-transparent noora:bg-secondary-container";

/** Said once, above the first candidate response. It must not say where either response came from. */
export const RESPONSE_COMPARISON_NOTE =
  "There are two responses to review for this query.";

const MEDIA_LABEL = {
  audio: "Audio message",
  image: "Image",
  video: "Video",
  document: "Document",
  other: "Attachment",
} as const;

/** The room each part of a ticket takes. Comfortable is the everyday look;
 *  compact fits more of the ticket on the screen. The one place both are written. */
const SPACING = {
  comfortable: {
    root: "space-y-4 pt-4 md:pt-6",
    stack: "space-y-3",
    box: "px-4 py-3",
    bubble: "px-4 py-3",
    fold: "px-3 py-2",
    pill: "px-3 py-1",
    body: "text-sm",
  },
  compact: {
    root: "space-y-2 pt-2 md:pt-3",
    stack: "space-y-1.5",
    box: "px-3 py-2",
    bubble: "px-3 py-1.5",
    fold: "px-3 py-1",
    pill: "px-2.5 py-0.5",
    body: "text-[13px] leading-5",
  },
} as const;
type Spacing = (typeof SPACING)[TicketDensity];

/** How far below the top edge the "Ticket opened" section lands, so it does not touch it. */
const OPENED_TOP_GAP = 8;

/** A support ticket: who it is about, how it went, and the messages and staff notes in order. */
/**
 * Which job link and item this pane is shown for, when pictures and voice notes can be loaded for it.
 * Without it (an admin view, a read-only link) a file is drawn as the note "cannot be played here".
 */
export type TicketMediaBase = { token: string; itemId: string };
const TicketMediaContext = createContext<TicketMediaBase | null>(null);

/**
 * True for a rubric ticket (one that carries candidate responses, a summary or a profile). Its messages are drawn as a chat:
 * the Noora side's (automated and nurse) on the left on a light brand-blue tint, the user's on the right on the neutral surface.
 * Any other ticket, such as a Safety Review one, keeps the layout it always had.
 */
const TicketChatContext = createContext(false);

/** Brand blue (#00B9EA) at low opacity, with a matching border. Not the Response bubbles' surface, which is left as it was. */
const NOORA_SIDE_BUBBLE = "border border-[#00B9EA]/60 bg-[#00B9EA]/20";

export function TicketItemPane({
  payload,
  metadata,
  density = "comfortable",
  itemKey,
  mediaBase,
}: {
  payload: unknown;
  metadata?: { key: string; value: string }[] | null;
  density?: TicketDensity;
  /** Which ticket this is. Moving to another one is what resets the folds and the scroll. Falls back to the ticket's name. */
  itemKey?: string;
  mediaBase?: TicketMediaBase;
}) {
  const ticket = parseTicket(payload, metadata);
  const [showEnglish, setShowEnglish] = useState(true);
  const openedRef = useRef<HTMLDivElement>(null);
  const landing = ticket?.landsOnOpened ?? false;
  const nameOf = (payload as { name?: unknown } | null)?.name;
  const ticketKey = itemKey ?? (typeof nameOf === "string" ? nameOf : "");
  // A ticket with candidate responses always opens with its "Ticket opened"
  // section at the top and the earlier messages folded above it, whatever was
  // scrolled to on the ticket before it or on this one before. Moving to another
  // ticket is the only thing that does it again, never a re-draw of the same one.
  useLayoutEffect(() => {
    if (!landing || !openedRef.current) return;
    scrollToTopOfParent(openedRef.current, OPENED_TOP_GAP);
  }, [landing, ticketKey]);
  if (!ticket) return null;
  const s = SPACING[density];

  const allEvents = [...ticket.earlier, ...ticket.during, ...ticket.later];
  // The English switch is offered when a message, or the transcript of a file, has a translation.
  const hasTranslation = allEvents.some(
    (e) =>
      (e.kind === "note" && e.english !== null) ||
      e.kind === "message" &&
      (e.english !== null ||
        (e.media?.transcriptEnglish != null &&
          e.media.transcript != null &&
          e.media.transcriptEnglish !== e.media.transcript)),
  );
  // The comparison line goes above the first candidate response only, wherever
  // in the ticket it falls.
  const firstResponse =
    allEvents.find(
      (e): e is TicketNote => e.kind === "note" && e.variant === "response",
    ) ?? null;

  return (
    <TicketMediaContext.Provider value={mediaBase ?? null}>
      <TicketChatContext.Provider value={ticket.landsOnOpened}>
      <div
        className={s.root}
        data-testid="ticket-pane"
        data-density={density}
      >
        <TicketFacts ticket={ticket} s={s} />
        <TicketSteps ticket={ticket} s={s} />
        {hasTranslation && (
          <div className="flex justify-end">
            <button
              type="button"
              role="switch"
              aria-checked={showEnglish}
              onClick={() => setShowEnglish((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-full noora:rounded-lg noora:min-h-11 noora:md:min-h-0 border border-border bg-background px-3 py-1.5 text-sm text-foreground hover:bg-muted/50 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 noora:border-outline-variant noora:focus-visible:ring-secondary ${
                showEnglish
                  ? "noora:border-transparent noora:bg-primary-container noora:text-on-primary-container"
                  : "noora:bg-surface-lowest"
              }`}
            >
              English translation
              <span className="font-medium text-muted-foreground noora:text-current">
                {showEnglish ? "On" : "Off"}
              </span>
            </button>
          </div>
        )}
        <div className={s.stack}>
          <FoldedEvents
            key={landing ? `earlier-${ticketKey}` : undefined}
            events={ticket.earlier}
            word="earlier"
            showEnglish={showEnglish}
            firstResponse={firstResponse}
            s={s}
          />
          <Pill
            className={PILL_BLUE}
            s={s}
            innerRef={openedRef}
            testId="ticket-opened"
          >
            Ticket opened
            {ticket.openedAt ? ` · ${dayAndTime(ticket.openedAt)} IST` : ""}
          </Pill>
          <Events
            events={ticket.during}
            showEnglish={showEnglish}
            firstResponse={firstResponse}
            s={s}
          />
          <Pill className={PILL_GREEN} s={s}>
            Ticket closed
            {ticket.closedAt ? ` · ${dayAndTime(ticket.closedAt)} IST` : ""}
          </Pill>
          <FoldedEvents
            key={landing ? `later-${ticketKey}` : undefined}
            events={ticket.later}
            word="later"
            showEnglish={showEnglish}
            firstResponse={firstResponse}
            s={s}
          />
        </div>
      </div>
      </TicketChatContext.Provider>
    </TicketMediaContext.Provider>
  );
}

function TicketFacts({ ticket, s }: { ticket: Ticket; s: Spacing }) {
  if (ticket.facts.length === 0) return null;
  return (
    <section
      aria-label="Case details"
      data-tutorial="item-details"
      className={`rounded-xl border border-border bg-muted/20 ${s.box} ${NOORA_CARD} noora:bg-surface-low`}
    >
      <h3 className={`text-sm font-semibold text-foreground noora:text-[15px]`}>
        Case details
      </h3>
      <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
        {ticket.facts.map((f) => (
          <div key={f.label}>
            <dt className="text-xs text-muted-foreground">
              {f.label === "Condition area" ? "Area" : f.label}
            </dt>
            <dd className="text-sm font-medium text-foreground">
              {f.label === "Condition area"
                ? f.value.replace(/_/g, " ")
                : f.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function TicketSteps({ ticket, s }: { ticket: Ticket; s: Spacing }) {
  if (ticket.steps.length === 0) return null;
  return (
    <section
      aria-label="Ticket timeline"
      className={`rounded-xl border border-border bg-muted/20 ${s.box} ${NOORA_CARD} noora:bg-surface-low`}
    >
      <h3 className={`text-sm font-semibold text-foreground noora:text-[15px]`}>
        Ticket timeline
      </h3>
      <ol className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-3">
        {ticket.steps.map((step, i) => (
          <li key={step.key} className="flex items-center gap-2">
            <span>
              <span className="block text-xs text-muted-foreground">
                {step.label}
              </span>
              <span className="block text-sm font-medium text-foreground">
                {dayAndTime(step.at)}
              </span>
              {step.note && (
                <span className="block text-xs text-muted-foreground">
                  {step.note}
                </span>
              )}
            </span>
            {/* The arrow belongs to the step before it, so a wrapped line never starts with one. */}
            {i < ticket.steps.length - 1 && (
              <span aria-hidden className="text-muted-foreground">
                ›
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Pill({
  className,
  s,
  children,
  innerRef,
  testId,
}: {
  className: string;
  s: Spacing;
  children: React.ReactNode;
  innerRef?: Ref<HTMLDivElement>;
  testId?: string;
}) {
  return (
    <div ref={innerRef} data-testid={testId} className="flex justify-center">
      <span
        className={`inline-flex items-center rounded-full border text-xs font-medium ${s.pill} ${className}`}
      >
        {children}
      </span>
    </div>
  );
}

/** Messages from before the ticket opened or after it closed, kept out of the way until asked for. */
function FoldedEvents({
  events,
  word,
  showEnglish,
  firstResponse,
  s,
}: {
  events: TicketEvent[];
  word: "earlier" | "later";
  showEnglish: boolean;
  firstResponse: TicketNote | null;
  s: Spacing;
}) {
  const [open, setOpen] = useState(false);
  const topButton = useRef<HTMLButtonElement>(null);
  if (events.length === 0) return null;
  const n = events.length;
  const label = `${open ? "Hide" : "Show"} ${n} ${word} message${n === 1 ? "" : "s"}`;
  const buttonClass = `w-full noora:min-h-11 noora:md:min-h-0 rounded-xl border border-dashed border-border text-sm text-muted-foreground hover:bg-muted/50 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 noora:rounded-lg noora:border-outline-variant noora:text-secondary noora:hover:bg-primary-container noora:focus-visible:ring-secondary ${s.fold}`;
  return (
    <div className={s.stack}>
      <button
        ref={topButton}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={buttonClass}
      >
        {label}
      </button>
      {open && (
        <>
          <Events
            events={events}
            showEnglish={showEnglish}
            firstResponse={firstResponse}
            s={s}
          />
          {/* The same button at the far end, so a long run can be put away
              without scrolling back up to its start. */}
          <button
            type="button"
            aria-expanded
            onClick={() => {
              setOpen(false);
              // Bring the top button back into view, so the reader is not left
              // somewhere further down the ticket than where they were.
              topButton.current?.scrollIntoView?.({ block: "nearest" });
            }}
            className={buttonClass}
          >
            {label}
          </button>
        </>
      )}
    </div>
  );
}

function Events({
  events,
  showEnglish,
  firstResponse,
  s,
}: {
  events: TicketEvent[];
  showEnglish: boolean;
  firstResponse: TicketNote | null;
  s: Spacing;
}) {
  // Both candidate responses are drawn together in one block at the place of the first, so the second takes no place of its own
  // (when the first is in another part of the ticket, it is drawn on its own).
  const hasFirst = firstResponse !== null && events.includes(firstResponse);
  const shown = hasFirst
    ? events.filter((e) => !(e.kind === "note" && e.variant === "response" && e !== firstResponse))
    : events;
  // A date heading goes above the first event of each day.
  const startsDay = shown.map((e, i) => {
    const d = e.atIst.slice(0, 10);
    return d !== "" && (i === 0 || d !== shown[i - 1].atIst.slice(0, 10));
  });
  return (
    <div className={s.stack}>
      {shown.map((e, i) => {
        const heading = startsDay[i] ? (
          <p className="text-center text-xs text-muted-foreground">
            {dayHeading(e.atIst)}
          </p>
        ) : null;
        return (
          <div key={`${e.kind}-${e.ts}-${i}`} className={s.stack}>
            {heading}
            {e.kind === "escalation" ? (
              <Pill className={PILL_AMBER} s={s}>
                {e.toMedicalOfficer
                  ? "Escalated to a Medical Officer (internal)"
                  : "Escalated (internal)"}
                {` · ${hourMinute(e.atIst)}`}
              </Pill>
            ) : e.kind === "note" && e.variant === "response" ? (
              <ResponsesBlock
                notes={responseNotes(events, e, firstResponse)}
                showEnglish={showEnglish}
                comparison={e === firstResponse || !events.includes(firstResponse as TicketNote)}
                s={s}
              />
            ) : e.kind === "note" ? (
              <div
                className={`rounded-xl border ${s.bubble} ${PILL_AMBER} bg-amber-50 dark:bg-amber-500/10 noora:rounded-xl`}
              >
                <p className={`${s.body} font-semibold`}>
                  {e.label} · {hourMinute(e.atIst)}
                </p>
                <p className={`mt-1 ${s.body} whitespace-pre-wrap break-words`}>
                  {e.text}
                </p>
              </div>
            ) : (
              <Message m={e} showEnglish={showEnglish} s={s} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The candidate responses to draw in one block: when this is the first, all of them; otherwise just itself. */
function responseNotes(events: TicketEvent[], current: TicketNote, first: TicketNote | null): TicketNote[] {
  if (current !== first) return [current];
  return events.filter((e): e is TicketNote => e.kind === "note" && e.variant === "response");
}

/**
 * The candidate responses, drawn as ONE bubble: Response 1, a dotted divider, Response 2, each section keeping its own
 * label and, when it has a translation, the English first with the original beneath (the same switch as a message).
 * A neutral line above says what the block is. It spans the full width, on a pale surface with no side, so it cannot be
 * mistaken for the tinted messages around it. It says nothing about where either response came from.
 */
function ResponsesBlock({
  notes,
  showEnglish,
  comparison,
  s,
}: {
  notes: TicketNote[];
  showEnglish: boolean;
  comparison: boolean;
  s: Spacing;
}) {
  return (
    <div data-testid="ticket-responses" className="w-full">
      {comparison && (
        <p
          data-testid="ticket-response-comparison"
          className="mb-2 text-xs text-muted-foreground"
        >
          {RESPONSE_COMPARISON_NOTE}
        </p>
      )}
      <div
        className={`rounded-xl border border-border ${s.bubble} ${MSE_SURFACE} noora:rounded-xl noora:border-outline-variant`}
      >
        {notes.map((note, i) => {
          const translated = showEnglish && note.english !== null;
          const main = translated ? note.english : note.text;
          return (
            <section
              key={`${note.label}-${i}`}
              data-testid="ticket-response"
              aria-label={note.label}
              className={i > 0 ? "mt-3 border-t border-dotted border-muted-foreground/60 pt-3" : ""}
            >
              <p className="text-xs">
                <span className="font-medium text-foreground">{note.label}</span>
              </p>
              <p className={`mt-1 ${s.body} whitespace-pre-wrap break-words text-foreground`}>
                {main}
              </p>
              {translated && (
                <p
                  className={`mt-2 border-t border-border pt-2 ${s.body} whitespace-pre-wrap break-words text-muted-foreground`}
                >
                  {note.text}
                </p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

/**
 * What an automatic reading found in the file, under it and labelled as automatic. The English comes first when there is one
 * and the English switch is on, with the original below it, as for a message. Nothing is drawn when there is no transcript.
 */
function MediaTranscript({ media, showEnglish }: { media: TicketMedia; showEnglish: boolean }) {
  const original = media.transcript;
  const english = media.transcriptEnglish;
  if (!original && !english) return null;
  const translated = showEnglish && english !== null && original !== null && english !== original;
  const main = translated ? english : (original ?? english);
  return (
    <div
      data-testid="ticket-media-transcript"
      className="mt-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm noora:rounded-lg noora:border-outline-variant noora:bg-surface-lowest"
    >
      <p className="text-xs font-medium text-muted-foreground">Transcript (automatic)</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-foreground">{main}</p>
      {translated && (
        <p className="mt-2 whitespace-pre-wrap break-words border-t border-border pt-2 text-muted-foreground">{original}</p>
      )}
    </div>
  );
}

/**
 * The picture or voice note on a message. When the job link and the file's name are known it is loaded from this
 * site's media route; if that fails, or it cannot be shown, it is drawn as the same note as before.
 */
function MessageMedia({ m, showEnglish }: { m: TicketMessage; showEnglish: boolean }) {
  const base = useContext(TicketMediaContext);
  const [failed, setFailed] = useState(false);
  const media = m.media;
  if (!media) return null;
  // Only on an annotator's link (`base`). A file kept in the item itself is shown first; otherwise the media route.
  const kindOk = media.kind === "image" || media.kind === "audio";
  const playable =
    base !== null && kindOk && (media.inlineSrc !== null || media.id !== null) && !failed;
  if (!playable) {
    return (
      <>
        <p
          data-testid="ticket-media"
          className="mt-1 inline-block rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"
        >
          {MEDIA_LABEL[media.kind]} · cannot be played here
        </p>
        <MediaTranscript media={media} showEnglish={showEnglish} />
      </>
    );
  }
  const src = media.inlineSrc ?? ticketMediaSrc(base.token, base.itemId, m.turn);
  const file = media.kind === "image" ? (
    // eslint-disable-next-line @next/next/no-img-element -- a private, per-link file: the optimiser must not copy it
    <img
      data-testid="ticket-media-image"
      src={src}
      alt={`${MEDIA_LABEL.image} sent by the ${m.who === "user" ? "user" : "nurse"}`}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="mt-2 max-h-72 w-auto max-w-full rounded-lg border border-border object-contain noora:border-outline-variant"
    />
  ) : (
    <audio
      data-testid="ticket-media-audio"
      src={src}
      controls
      preload="none"
      onError={() => setFailed(true)}
      aria-label={`${MEDIA_LABEL.audio} sent by the ${m.who === "user" ? "user" : "nurse"}`}
      className="mt-2 w-full max-w-xs"
    />
  );
  return (
    <>
      {file}
      <MediaTranscript media={media} showEnglish={showEnglish} />
    </>
  );
}

/** An automated message longer than this folds to a few lines until opened. */
const LONG_AUTOMATED_CHARS = 280;

function Message({
  m,
  showEnglish,
  s,
}: {
  m: TicketMessage;
  showEnglish: boolean;
  s: Spacing;
}) {
  // With the translation on it reads first and the original sits underneath;
  // with it off only the original shows. A placeholder has no translation.
  const translated = showEnglish && !m.placeholder && m.english !== null;
  const main = translated ? m.english : m.text;
  const original = translated ? m.text : null;
  // Broadcasts and other automated messages can run to a whole page. They fold
  // to three lines (with the original language tucked away too) until opened.
  const [open, setOpen] = useState(false);
  const foldable =
    m.who === "automated" && (main ?? "").length > LONG_AUTOMATED_CHARS;
  const folded = foldable && !open;
  const chat = useContext(TicketChatContext);
  const outgoing = m.who !== "user";
  // A rubric ticket is a chat: the Noora side (automated and nurse) on the left, the user on the right, at most about
  // 80% wide and as narrow as the words need. Any other ticket: staff replies to the right and the user to the left,
  // but only where there is room, since on a phone every bubble takes nearly the full width.
  const align = chat
    ? `w-fit max-w-[92%] md:max-w-[80%] ${outgoing ? "mr-auto" : "ml-auto"}`
    : `max-w-full md:max-w-[88%] ${m.who === "mse" ? "md:ml-auto" : "md:mr-auto"}`;
  // Material 3 chat roles: what the user wrote on a clean surface, the nurse's
  // reply on a brand-blue container, and automated messages on a neutral one.
  const surface =
    m.who === "user"
      ? "bg-background noora:bg-surface-lowest"
      : m.who === "mse"
        ? MSE_SURFACE
        : "bg-muted/20 noora:bg-surface-lowest";
  const bubbleLook =
    chat && outgoing
      ? `rounded-xl ${NOORA_SIDE_BUBBLE}`
      : `rounded-xl border border-border ${surface} noora:rounded-xl noora:border-outline-variant`;
  return (
    <div className={align} data-testid="ticket-message" data-who={m.who} data-side={chat ? (outgoing ? "left" : "right") : "left"}>
      <div className={`${bubbleLook} ${s.bubble}`}>
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{m.label}</span>
          {m.atIst ? ` · ${hourMinute(m.atIst)}` : ""}
        </p>
        {/* A file with no words of its own is drawn as the note below, not as "[Audio message]". */}
        {!(m.media && m.placeholder) && (
          <p
            className={`mt-1 ${s.body} whitespace-pre-wrap break-words ${
              m.placeholder ? "italic text-muted-foreground" : "text-foreground"
            } ${folded ? "line-clamp-3" : ""}`}
          >
            {main}
          </p>
        )}
        {m.media && <MessageMedia m={m} showEnglish={showEnglish} />}
        {original && !folded && (
          <p
            className={`mt-2 border-t border-border pt-2 ${s.body} whitespace-pre-wrap break-words text-muted-foreground`}
          >
            {original}
          </p>
        )}
        {foldable && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="mt-1 inline-flex min-h-6 items-center noora:max-md:min-h-11 cursor-pointer text-sm text-secondary underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded"
          >
            {open ? "Show less" : "Read more"}
          </button>
        )}
      </div>
      {(m.tags.length > 0 || m.emergencyTag) && (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {m.tags.map((t) => (
            <span
              key={t}
              className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
            >
              {t}
            </span>
          ))}
          {m.emergencyTag && (
            <span
              className={`rounded-full border px-2 py-0.5 text-xs ${PILL_AMBER} noora:bg-[#FDE8F0] noora:font-medium noora:text-[#B3125A]`}
            >
              Marked as emergency
            </span>
          )}
        </div>
      )}
    </div>
  );
}
