"use client";

import { useEffect, useRef, useState } from "react";
import type { TicketNote } from "@/lib/ticketView";

/** The one title line of the card. It must not say where either response came from. */
export const RESPONSE_COMPARISON_NOTE = "Two responses to review for this query";

/** Where the rater's choice of layout is remembered (this browser only; the card works without it). */
export const RESPONSES_LAYOUT_KEY = "ticket-responses-layout";

/** At this pane width or wider the two responses sit side by side, unless the rater chose otherwise. */
const SIDE_BY_SIDE_MIN_PX = 720;

type Layout = "side" | "stacked";

const LANG_CODE: Record<string, string> = {
  english: "en",
  hindi: "hi",
  marathi: "mr",
  kannada: "kn",
  telugu: "te",
  odia: "or",
  oriya: "or",
  punjabi: "pa",
  bengali: "bn",
  gujarati: "gu",
  tamil: "ta",
  malayalam: "ml",
  urdu: "ur",
};

function readLayout(): Layout | null {
  try {
    const v = window.localStorage.getItem(RESPONSES_LAYOUT_KEY);
    return v === "side" || v === "stacked" ? v : null;
  } catch {
    return null;
  }
}

function writeLayout(v: Layout) {
  try {
    window.localStorage.setItem(RESPONSES_LAYOUT_KEY, v);
  } catch {
    // Private windows and blocked storage: the choice just lasts until the page is left.
  }
}

/** Which responses a question is about, from its name. The two preference questions are about both. */
export function responsesForQuestion(name: string): number[] {
  const n = name.trim();
  if (/^Response 1\b/i.test(n)) return [1];
  if (/^Response 2\b/i.test(n)) return [2];
  if (/preference between responses/i.test(n)) return [1, 2];
  return [];
}

const QUESTION_GROUP = '[role="group"][aria-labelledby]';

function questionNameAround(target: EventTarget | null): string {
  const group = (target as Element | null)?.closest?.(QUESTION_GROUP);
  const id = group?.getAttribute("aria-labelledby");
  return (id ? document.getElementById(id)?.textContent : "") ?? "";
}

const capitalise = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00607f]";

/** The divider between the two responses: dotted, 2px (a browser draws a 1.5px border at 1px on an ordinary screen), and dark enough to see at a glance. */
const DIVIDER_COLOR = "border-[#5f6b76] dark:border-white/60";

/** A small, quiet choice of layout for the card header. */
function LayoutToggle({ value, onChange }: { value: Layout; onChange: (v: Layout) => void }) {
  const options: { value: Layout; text: string }[] = [
    { value: "side", text: "Side by side" },
    { value: "stacked", text: "Stacked" },
  ];
  return (
    <div
      role="group"
      aria-label="Layout of the responses"
      data-testid="ticket-responses-layout"
      className="inline-flex items-center gap-0.5 text-[11px]"
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`min-h-6 cursor-pointer rounded-md px-2 py-0.5 ${FOCUS_RING} ${
              on
                ? "bg-[#E3E8EC] font-medium text-[#2b2f33] dark:bg-white/15 dark:text-white"
                : "text-[#5e5a56] hover:bg-black/5 dark:text-white/70 dark:hover:bg-white/10"
            }`}
          >
            {o.text}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The two candidate responses, for a clinician to compare: ONE card, as wide as the cards above it, on a pale neutral surface with
 * a clear border. At about 720px of pane width the responses sit in two equal columns with a dotted vertical divider (a container
 * query on the pane); below that they stack with a dotted line between. A small control in the header lets the rater override the
 * layout; the choice is remembered in localStorage if there is one.
 *
 * Each response shows its English first. When BOTH responses have an original, the original sits under the English behind a dotted line, in
 * both responses (when only one has an original, English stays alone in both, because one original beside one English would tell the rater
 * which is which). One caption at the bottom says what is shown. There is no language switch. Nothing here says which response came from
 * where, and nothing shows a length or a count.
 */
export function ResponsesCard({
  notes,
  language,
  bubbleClass,
}: {
  notes: TicketNote[];
  /** The ticket's language, in words ("hindi"). The responses' originals are in it. */
  language: string;
  /** The density's padding for a bubble, shared with the chat messages. */
  bubbleClass: string;
}) {
  const hasOriginals = notes.length === 2 && notes.every((n) => n.english !== null);
  const languageName = capitalise(language.trim()) || "the original language";
  const originalCode = LANG_CODE[language.trim().toLowerCase()];
  const isEnglishTicket = language.trim().toLowerCase() === "english";

  // The remembered choice. The card is drawn only after the job has loaded in the browser, so reading storage here is safe.
  const [override, setOverride] = useState<Layout | null>(() => (typeof window === "undefined" ? null : readLayout()));
  const [width, setWidth] = useState(0);
  const [focused, setFocused] = useState<number[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);

  // The pane width, to say which layout the container query is giving when the rater has not chosen one.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    // The observer reports the width as soon as it starts watching, and again whenever the pane is resized.
    const ro = new ResizeObserver((entries) => {
      const w = entries?.[0]?.contentRect?.width;
      if (typeof w === "number") setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A question about one response softly outlines it; the two preference questions outline both.
  useEffect(() => {
    const onIn = (e: FocusEvent) => setFocused(responsesForQuestion(questionNameAround(e.target)));
    const onOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Element | null;
      if (!next?.closest?.(QUESTION_GROUP)) setFocused([]);
    };
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);

  const autoLayout: Layout = width >= SIDE_BY_SIDE_MIN_PX ? "side" : "stacked";
  const layout: Layout = override ?? autoLayout;
  const choose = (v: Layout) => {
    setOverride(v);
    writeLayout(v);
  };

  const grid =
    override === "side"
      ? "grid-cols-2"
      : override === "stacked"
        ? "grid-cols-1"
        : "grid-cols-1 @min-[720px]:grid-cols-2";
  const sectionLayout = (i: number) => {
    if (i === 0) {
      return override === "side"
        ? "pr-4 @min-[480px]:pr-8"
        : override === "stacked"
          ? ""
          : "@min-[720px]:pr-8";
    }
    return override === "side"
      ? `border-l-2 border-dotted ${DIVIDER_COLOR} pl-4 @min-[480px]:pl-8`
      : override === "stacked"
        ? `mt-7 border-t-2 border-dotted ${DIVIDER_COLOR} pt-7`
        : `mt-7 border-t-2 border-dotted ${DIVIDER_COLOR} pt-7 @min-[720px]:mt-0 @min-[720px]:border-t-0 @min-[720px]:border-l-2 @min-[720px]:pt-0 @min-[720px]:pl-8`;
  };

  const caption = hasOriginals
    ? `Translated to English (automatic), with the original in ${languageName} under it`
    : isEnglishTicket
      ? null
      : "Shown in English (automatic translation)";

  return (
    <div ref={rootRef} data-testid="ticket-responses" data-layout={layout} className="@container w-full">
      <div
        className={`rounded-xl border border-[#879099] bg-[#F8F9FA] dark:border-white/25 dark:bg-white/5 ${bubbleClass}`}
      >
        {/* The one title line: the label line of a chat bubble, with the brand pink as a small dot. */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p data-testid="ticket-response-comparison" className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
            <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#ED2777]" />
            <span>{RESPONSE_COMPARISON_NOTE}</span>
          </p>
          <LayoutToggle value={layout} onChange={choose} />
        </div>

        <div className={`mt-5 grid items-start ${grid}`}>
          {notes.map((note, i) => {
            const number = i + 1;
            const english = note.english ?? note.text;
            const original = hasOriginals && note.text !== english ? note.text : null;
            const on = focused.includes(number);
            return (
              <section
                key={`${note.label}-${i}`}
                data-testid="ticket-response"
                data-response={number}
                aria-label={note.label}
                className={`min-w-0 rounded-md motion-safe:transition-colors motion-safe:duration-200 ${
                  on ? "outline outline-2 outline-offset-4 outline-[#00B9EA]/70" : "outline outline-2 outline-offset-4 outline-transparent"
                } ${sectionLayout(i)}`}
              >
                <div className="sticky top-0 z-10 -mx-1 mb-3 bg-[#F8F9FA] px-1 py-1 dark:bg-[#1b1d1f]">
                  <span className="inline-flex max-w-full items-center break-words rounded-full border border-[#B8C0C8] bg-white px-3 py-0.5 text-xs font-medium text-foreground dark:border-white/25 dark:bg-white/10">
                    {note.label}
                  </span>
                </div>
                <p
                  lang="en"
                  className="response-text max-w-[68ch] whitespace-pre-wrap break-words text-base leading-[1.6] text-foreground"
                >
                  {english}
                </p>
                {original !== null && (
                  <div data-testid="ticket-response-original" className={`mt-4 border-t-2 border-dotted ${DIVIDER_COLOR} pt-4`}>
                    <p
                      lang={originalCode}
                      className="response-text max-w-[68ch] whitespace-pre-wrap break-words text-base leading-[1.6] text-foreground"
                    >
                      {original}
                    </p>
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {caption && (
          <p data-testid="ticket-responses-caption" className="mt-5 text-xs text-muted-foreground">
            {caption}
          </p>
        )}
      </div>
    </div>
  );
}
