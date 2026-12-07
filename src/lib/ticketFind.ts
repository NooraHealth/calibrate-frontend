import {
  responseNotes,
  responsesAreIdentical,
  type Ticket,
  type TicketEvent,
  type TicketStep,
} from "./ticketView";

/**
 * Every place on a ticket a reader can be taken to, in the order they happen:
 * the earlier messages, the "Ticket opened" mark, the messages while it was
 * open, the "Ticket closed" mark, then the later messages. `j` and `k` step
 * along this list, and `#t=<id>` in the address names one of its entries.
 */
export function messageOrder(ticket: Ticket): string[] {
  return [
    ...ticket.earlier.map((e) => e.id),
    "opened",
    ...ticket.during.map((e) => e.id),
    "closed",
    ...ticket.later.map((e) => e.id),
  ];
}

/** The fewest letters a search needs before it looks. */
export const MIN_FIND_LENGTH = 2;

/**
 * The pieces of an event's words the page draws, in the order it draws them.
 * The translation always comes first and the original sits underneath.
 * A file with no words of its own draws none.
 */
export function shownTexts(e: TicketEvent): string[] {
  if (e.kind === "note")
    return e.english !== null ? [e.english, e.text] : [e.text];
  if (e.kind !== "message") return [];
  if (e.media && e.placeholder) return [];
  const translated = !e.placeholder && e.english !== null;
  return translated ? [e.english as string, e.text] : [e.text];
}

/** Where each non-overlapping, case-insensitive hit of `needle` starts in `text`. */
export function occurrenceStarts(text: string, needle: string): number[] {
  const hay = text.toLowerCase();
  const out: number[] = [];
  for (
    let at = hay.indexOf(needle);
    at >= 0;
    at = hay.indexOf(needle, at + needle.length)
  ) {
    out.push(at);
  }
  return out;
}

export type FindHit = {
  /** The event the words are in. */
  id: string;
  /** Which hit it is within that event, counting through the pieces in the order they are drawn. */
  nth: number;
};

/**
 * Every place the typed words appear, one entry per appearance, in the order
 * they happen on the ticket. A message holding the word twice gives two hits,
 * so the reader can step through each.
 */
export function findOccurrences(
  ticket: Ticket,
  query: string,
): FindHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < MIN_FIND_LENGTH) return [];
  const hits: FindHit[] = [];
  // Two identical responses are drawn as one, so the second is not a place to go.
  const hidden = responsesAreIdentical(ticket)
    ? responseNotes(ticket)[1].id
    : null;
  for (const e of [...ticket.earlier, ...ticket.during, ...ticket.later]) {
    if (e.id === hidden) continue;
    let nth = 0;
    for (const text of shownTexts(e)) {
      for (let k = occurrenceStarts(text, q).length; k > 0; k--) {
        hits.push({ id: e.id, nth: nth++ });
      }
    }
  }
  return hits;
}

/** The id one step before or after `current` in the order, or null at either end. */
export function neighbour(
  order: string[],
  current: string | null,
  direction: 1 | -1,
): string | null {
  const at = order.indexOf(current ?? "opened");
  const next = at + direction;
  if (at < 0 || next < 0 || next >= order.length) return null;
  return order[next];
}

/**
 * What an address ending in `#ticket-step=<key>` points at, or null when it
 * names no step this ticket has.
 */
export function hashTarget(
  hash: string,
  steps: TicketStep[],
): { id: string; stepKey: string } | null {
  const step = /ticket-step=([a-z-]+)/.exec(hash);
  const found = step ? steps.find((t) => t.key === step[1]) : undefined;
  return found?.targetId ? { id: found.targetId, stepKey: found.key } : null;
}
