"use client";

import { NOORA_CARD } from "./noora";
import type { TicketPanelNote } from "@/lib/ticketView";

/**
 * The summary of what the user asked, and what is known about them, kept at the
 * top of the questions so a rater has it in view while answering. These notes
 * ride in the ticket's transcript, but they are not part of the conversation,
 * so the ticket pane leaves them out and this card carries them. Nothing is
 * drawn when a ticket has none.
 */
export function TicketContextCard({ notes }: { notes: TicketPanelNote[] }) {
  if (notes.length === 0) return null;
  return (
    <section
      aria-label="Summary and profile"
      data-testid="ticket-context"
      className={`rounded-xl border border-border bg-muted/20 px-4 py-3 space-y-3 ${NOORA_CARD} noora:bg-surface-low`}
    >
      {notes.map((n, i) => (
        <div key={`${n.label}-${i}`}>
          <h3 className="text-xs font-semibold text-muted-foreground">
            {n.label}
          </h3>
          <p className="mt-1 text-sm text-foreground whitespace-pre-wrap break-words">
            {n.text}
          </p>
        </div>
      ))}
    </section>
  );
}
