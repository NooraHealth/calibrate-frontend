"use client";

import type { ReactNode, Ref } from "react";
import type { TicketPanelNote } from "@/lib/ticketView";

/**
 * The top of the questions panel for a ticket that carries a summary or a
 * profile. It sticks to the top edge so the summary stays in view while the
 * questions scroll beneath it, and it holds the card and the question-number
 * strip one above the other. It is opaque, so nothing shows through it.
 *
 * It bleeds to the panel's edges the way the number strip always has.
 */
export function TicketPanelHead({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="ticket-panel-head"
      className="sticky top-0 md:-top-6 z-10 -mt-4 md:-mt-6 -mx-4 md:-mx-6 bg-background"
    >
      {children}
    </div>
  );
}

/**
 * The summary of what the user asked, and what is known about them, at the top
 * of the questions so a rater has it in view while answering. These notes ride
 * in the ticket's transcript, but they are not part of the conversation, so the
 * ticket pane leaves them out and this card carries them. Nothing is drawn when
 * a ticket has none.
 *
 * Flat and square: no rounded corners, no shadow, a thin line along the bottom
 * to set it apart from what is under it. Its height is capped, and a long text
 * scrolls inside it, so it cannot take over a small screen.
 */
export function TicketContextCard({
  notes,
  innerRef,
}: {
  notes: TicketPanelNote[];
  /** For measuring its height, so a jump to a question lands below it. */
  innerRef?: Ref<HTMLElement>;
}) {
  if (notes.length === 0) return null;
  return (
    <section
      ref={innerRef}
      aria-label="Summary and profile"
      data-testid="ticket-context"
      // Focusable, so someone using a keyboard can scroll a long text.
      tabIndex={0}
      className="bg-background border-b border-border px-4 md:px-6 py-3 space-y-3 max-h-[20vh] md:max-h-[30vh] overflow-y-auto overscroll-contain"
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
