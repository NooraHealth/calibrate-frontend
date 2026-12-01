import type { Ticket, TicketEvent, TicketStep } from "./ticketView";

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
 * The messages and notes whose text holds what was typed, in the order they
 * happen. The original text and the English translation are both read, so a
 * word is found whichever one is on screen.
 */
export function findMatches(ticket: Ticket, query: string): string[] {
  const q = query.trim().toLowerCase();
  if (q.length < MIN_FIND_LENGTH) return [];
  const hit = (e: TicketEvent) => {
    if (e.kind === "message") {
      return (
        e.text.toLowerCase().includes(q) ||
        (e.english ?? "").toLowerCase().includes(q)
      );
    }
    if (e.kind === "note") return e.text.toLowerCase().includes(q);
    return false;
  };
  return [...ticket.earlier, ...ticket.during, ...ticket.later]
    .filter(hit)
    .map((e) => e.id);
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
 * What an address ending in `#t=<id>` or `#ticket-step=<key>` points at, or
 * null when it names nothing on this ticket.
 */
export function hashTarget(
  hash: string,
  order: string[],
  steps: TicketStep[],
): { id: string; stepKey: string | null } | null {
  const message = /(?:^|[#&])t=([A-Za-z0-9_-]+)/.exec(hash);
  if (message && order.includes(message[1])) {
    return { id: message[1], stepKey: null };
  }
  const step = /ticket-step=([a-z-]+)/.exec(hash);
  const found = step ? steps.find((t) => t.key === step[1]) : undefined;
  return found?.targetId ? { id: found.targetId, stepKey: found.key } : null;
}
