"use client";

import { useEffect, useRef, useState } from "react";
import type { TicketNote } from "@/lib/ticketView";

/** Said once, above the two candidate responses. It must not say where either response came from. */
export const RESPONSE_COMPARISON_NOTE =
  "There are two responses to review for this query.";

/** Where the rater's choice of layout is remembered (this browser only; the card works without it). */
export const RESPONSES_LAYOUT_KEY = "ticket-responses-layout";

/** At this pane width or wider the two responses sit side by side, unless the rater chose otherwise. */
const SIDE_BY_SIDE_MIN_PX = 720;

type Layout = "side" | "stacked";
type Shown = "english" | "original";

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

function Segment<T extends string>({
  label,
  value,
  options,
  onChange,
  testId,
}: {
  label: string;
  value: T;
  options: { value: T; text: string }[];
  onChange: (v: T) => void;
  testId: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      data-testid={testId}
      className="inline-flex max-w-full flex-wrap rounded-lg border border-[#879099] bg-white p-0.5 dark:border-white/25 dark:bg-white/10"
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`min-h-8 cursor-pointer rounded-md px-3 py-1 text-xs font-medium ${FOCUS_RING} ${
              on
                ? "bg-[#00607f] text-white"
                : "text-[#44403c] hover:bg-black/5 dark:text-white/80 dark:hover:bg-white/10"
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
 * The two candidate responses, for a clinician to compare: ONE card, left-aligned like the nurse-side messages but wider than a
 * bubble, on a pale neutral surface with a clear border. At about 720px of pane width the responses sit in two equal columns
 * with a dotted vertical divider (a container query on the pane); below that they stack with a dotted line between. The rater
 * can override the layout; the choice is remembered in localStorage if there is one.
 *
 * One block-level control switches BOTH responses between English and the original, when both have an original. Otherwise
 * there is no control and a quiet caption says the text is an English translation. Nothing here says which response came
 * from where, and nothing shows a length or a count.
 */
export function ResponsesCard({
  notes,
  language,
  comparison,
  bubbleClass,
}: {
  notes: TicketNote[];
  /** The ticket's language, in words ("hindi"). The responses' originals are in it. */
  language: string;
  comparison: boolean;
  /** The density's padding for a bubble, shared with the chat messages. */
  bubbleClass: string;
}) {
  const hasOriginals = notes.length === 2 && notes.every((n) => n.english !== null);
  const languageName = capitalise(language.trim()) || "the original language";
  const originalCode = LANG_CODE[language.trim().toLowerCase()];
  const isEnglishTicket = language.trim().toLowerCase() === "english";

  const [shown, setShown] = useState<Shown>("english");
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
        ? "pr-3 @min-[480px]:pr-5"
        : override === "stacked"
          ? ""
          : "@min-[720px]:pr-5";
    }
    return override === "side"
      ? "border-l border-dotted border-[#8c949c] pl-3 @min-[480px]:pl-5"
      : override === "stacked"
        ? "mt-4 border-t border-dotted border-[#8c949c] pt-4"
        : "mt-4 border-t border-dotted border-[#8c949c] pt-4 @min-[720px]:mt-0 @min-[720px]:border-t-0 @min-[720px]:border-l @min-[720px]:pt-0 @min-[720px]:pl-5";
  };

  return (
    <div ref={rootRef} data-testid="ticket-responses" data-layout={layout} className="@container w-full md:max-w-[96%] mr-auto">
      <div
        className={`rounded-xl border border-[#879099] bg-[#F8F9FA] dark:border-white/25 dark:bg-white/5 ${bubbleClass}`}
      >
        {/* The label line, as on a chat bubble. The brand pink is only a small accent on it. */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2 font-medium text-foreground">
              <span aria-hidden className="inline-block h-2 w-2 rounded-full bg-[#ED2777]" />
              <span className="border-b-2 border-[#ED2777] pb-px">Responses to review</span>
            </span>
          </p>
          <Segment<Layout>
            label="Layout of the responses"
            testId="ticket-responses-layout"
            value={layout}
            onChange={choose}
            options={[
              { value: "side", text: "Side by side" },
              { value: "stacked", text: "Stacked" },
            ]}
          />
        </div>
        {comparison && (
          <p data-testid="ticket-response-comparison" className="mt-2 text-sm text-foreground">
            {RESPONSE_COMPARISON_NOTE}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {hasOriginals ? (
            <Segment<Shown>
              label="Language of the responses"
              testId="ticket-responses-language"
              value={shown}
              onChange={setShown}
              options={[
                { value: "english", text: "English" },
                { value: "original", text: `Original (${languageName})` },
              ]}
            />
          ) : (
            !isEnglishTicket && (
              <p data-testid="ticket-responses-english-only" className="text-xs text-muted-foreground">
                Shown in English (automatic translation)
              </p>
            )
          )}
        </div>

        <div className={`mt-4 grid items-start ${grid}`}>
          {notes.map((note, i) => {
            const number = i + 1;
            const showOriginal = hasOriginals && shown === "original";
            const text = showOriginal ? note.text : (note.english ?? note.text);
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
                <div className="sticky top-0 z-10 -mx-1 mb-2 bg-[#F8F9FA] px-1 py-1 dark:bg-[#1b1d1f]">
                  <span className="inline-flex max-w-full items-center break-words rounded-full border border-[#B8C0C8] bg-white px-3 py-0.5 text-xs font-medium text-foreground dark:border-white/25 dark:bg-white/10">
                    {note.label}
                  </span>
                </div>
                <p
                  lang={showOriginal ? originalCode : "en"}
                  className="response-text max-w-[68ch] whitespace-pre-wrap break-words text-base leading-[1.6] text-foreground"
                >
                  {text}
                </p>
                {hasOriginals && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {showOriginal ? `Original · ${languageName}` : "Translated to English (automatic)"}
                  </p>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
