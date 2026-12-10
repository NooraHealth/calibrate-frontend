"use client";

import { useState } from "react";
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
const HIDDEN_KEY = "calibrate:ticket-summary-hidden";

/** Starts open, and stays however the rater last left it in this browser. */
function readHidden(): boolean {
  try {
    return window.localStorage.getItem(HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}

function Chevron({ up }: { up: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={up ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
    </svg>
  );
}

const ARROW_CLASS =
  "flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-on-surface-variant outline-none hover:bg-surface-container hover:text-foreground focus-visible:ring-2 focus-visible:ring-secondary";

/**
 * The summary of what the user asked, and what is known about them, at the top
 * of the questions so a rater has it in view while answering. These notes ride
 * in the ticket's transcript, but they are not part of the conversation, so the
 * ticket pane leaves them out and this card carries them. Nothing is drawn when
 * a ticket has none.
 *
 * It starts open. An arrow folds it to one line (the first line of the summary)
 * and opens it again. When open its height is capped and a long text scrolls
 * inside it. The choice is kept in this browser.
 */
export function TicketContextCard({
  notes,
  innerRef,
}: {
  notes: TicketPanelNote[];
  /** For measuring its height, so a jump to a question lands below it. */
  innerRef?: Ref<HTMLElement>;
}) {
  const [hidden, setHidden] = useState(readHidden);
  if (notes.length === 0) return null;
  const toggle = (next: boolean) => {
    setHidden(next);
    try {
      window.localStorage.setItem(HIDDEN_KEY, next ? "1" : "0");
    } catch {
      // Not remembered; it still works for this visit.
    }
  };
  const preview =
    (notes[0].text ?? "").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  if (hidden) {
    return (
      <section
        ref={innerRef}
        aria-label="Summary and profile"
        data-tutorial="job-summary"
        data-testid="ticket-context"
        className="flex items-center gap-3 border-b border-border bg-surface-low px-4 py-1.5 md:px-6"
      >
        <span className="shrink-0 text-xs font-semibold text-muted-foreground">
          {notes[0].label}
        </span>
        <span className="min-w-0 flex-1 truncate text-xs text-foreground">
          {preview}
        </span>
        <Tooltip content="Show summary and profile" position="left">
          <button
            type="button"
            aria-label="Show summary and profile"
            aria-expanded={false}
            onClick={() => toggle(false)}
            className={ARROW_CLASS}
          >
            <Chevron up={false} />
          </button>
        </Tooltip>
      </section>
    );
  }
  return (
    <div className="relative">
      <section
        ref={innerRef}
        aria-label="Summary and profile"
        data-tutorial="job-summary"
        data-testid="ticket-context"
        // Focusable, so someone using a keyboard can scroll a long text.
        tabIndex={0}
        className="bg-surface-low border-b border-border pl-4 pr-11 md:pl-6 md:pr-12 py-3 space-y-3 max-h-[20vh] md:max-h-[30vh] overflow-y-auto overscroll-contain"
      >
        {notes.map((n, i) => (
          <div key={`${n.label}-${i}`}>
            <h3 className="text-xs font-semibold text-muted-foreground">
              {n.label}
            </h3>
            <p
              className={`mt-1 text-sm text-foreground whitespace-pre-wrap break-words ${n.placeholder ? "italic" : ""}`}
            >
              {n.text}
            </p>
          </div>
        ))}
      </section>
      <div className="absolute right-2 top-1.5">
        <Tooltip content="Hide summary and profile" position="left">
          <button
            type="button"
            aria-label="Hide summary and profile"
            aria-expanded
            onClick={() => toggle(true)}
            className={ARROW_CLASS}
          >
            <Chevron up />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
