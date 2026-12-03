"use client";

import { useEffect, useState } from "react";
import type { ReactNode, Ref } from "react";
import { Tooltip } from "@/components/Tooltip";
import type { TicketPanelNote } from "@/lib/ticketView";

/**
 * The top of the questions panel for a ticket that carries a summary or a
 * profile. It sticks to the top edge so the summary stays in view while the
 * questions scroll beneath it, and it holds the card and the question-number
 * strip one above the other. It is opaque, so nothing shows through it.
 *
 * It bleeds to the panel's edges the way the number strip always has.
 */
function Chevron({ up }: { up: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
      <path d={up ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const HIDDEN_KEY = "calibrate:ticket-summary-hidden";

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
 * scrolls inside it, so it cannot take over a small screen. A rater on a small
 * screen can fold it down to one line with Hide, and the choice is kept in this
 * browser for every case, so the questions get the room.
 */
export function TicketContextCard({
  notes,
  innerRef,
}: {
  notes: TicketPanelNote[];
  /** For measuring its height, so a jump to a question lands below it. */
  innerRef?: Ref<HTMLElement>;
}) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    try {
      setHidden(window.localStorage.getItem(HIDDEN_KEY) === "1");
    } catch {
      // Storage can be blocked: the card then simply stays open.
    }
  }, []);
  const choose = (next: boolean) => {
    setHidden(next);
    try {
      window.localStorage.setItem(HIDDEN_KEY, next ? "1" : "0");
    } catch {
      // Not kept, but it still works for this visit.
    }
  };
  if (notes.length === 0) return null;
  if (hidden)
    return (
      <section
        ref={innerRef}
        aria-label="Summary and profile"
        data-testid="ticket-context"
        className="flex items-center justify-between gap-3 bg-background border-b border-border px-4 md:px-6 py-1.5"
      >
        <span className="text-xs font-semibold text-muted-foreground">
          Summary and profile
        </span>
        <Tooltip content="Show summary and profile" position="left">
          <button
            type="button"
            onClick={() => choose(false)}
            aria-expanded={false}
            aria-label="Show summary and profile"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/30"
          >
            <Chevron up={false} />
          </button>
        </Tooltip>
      </section>
    );
  return (
    <div className="relative">
    <section
      ref={innerRef}
      aria-label="Summary and profile"
      data-testid="ticket-context"
      // Focusable, so someone using a keyboard can scroll a long text.
      tabIndex={0}
      className="bg-background border-b border-border pl-4 pr-11 md:pl-6 md:pr-12 py-3 space-y-3 max-h-[20vh] md:max-h-[30vh] overflow-y-auto overscroll-contain"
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
    <div className="absolute right-2 top-1.5">
        <Tooltip content="Hide summary and profile" position="left">
          <button
            type="button"
            onClick={() => choose(true)}
            aria-expanded={true}
            aria-label="Hide summary and profile"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/30"
          >
            <Chevron up />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
