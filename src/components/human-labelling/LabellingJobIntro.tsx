"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { useDialogNavKeys } from "@/hooks/useDialogNavKeys";
import type { LabellingJobKind } from "@/lib/onboarding/tours/labellingJob";

const CARD =
  "bg-background text-foreground rounded-2xl p-3.5 shadow-md text-[13px] w-full md:w-auto";
const CAPTION = "text-xs font-semibold mt-2 first:mt-0";

function Asked({ children }: { children: ReactNode }) {
  return (
    <p className="bg-muted rounded-lg px-2.5 py-1.5 mt-1.5 ml-6">{children}</p>
  );
}
function Replied({ children }: { children: ReactNode }) {
  return (
    <p className="border border-border rounded-lg px-2.5 py-1.5 mt-1.5 mr-3">
      {children}
    </p>
  );
}
function ToolCall({ day }: { day: string }) {
  return (
    <div className="bg-muted rounded-lg px-2.5 py-2 mt-1">
      <p className="font-semibold">book_visit</p>
      <p className="bg-background rounded px-2 py-1 mt-1">{day}</p>
    </div>
  );
}
const WAVE = [6, 12, 18, 9, 16, 22, 11, 7, 15, 20, 10, 5, 14, 19, 8, 12, 17, 6];

/** What the labeller is told to do, and a small example of it, per kind of job.
 *  `pickSecond` marks the examples where the second answer is the right one. */
const INTRO: Record<
  LabellingJobKind,
  {
    line: string;
    item: ReactNode;
    question: string;
    answers: [string, string];
    pickSecond?: boolean;
  }
> = {
  llm: {
    line: "Read each conversation and answer the questions about it",
    question: "Is the reply correct?",
    answers: ["Correct", "Wrong"],
    item: (
      <>
        <Asked>What time does the clinic open?</Asked>
        <p className={CAPTION}>Agent</p>
        <Replied>The clinic opens at 9 in the morning.</Replied>
      </>
    ),
  },
  conversation: {
    line: "Read each conversation and answer the questions about it",
    question: "Was the agent polite?",
    answers: ["Yes", "No"],
    item: (
      <>
        <Asked>My baby has a fever</Asked>
        <p className={CAPTION}>Agent</p>
        <Replied>When was the last vaccine?</Replied>
        <Asked>Yesterday</Asked>
      </>
    ),
  },
  ticket: {
    line: "Read each support ticket and answer the questions about how it was handled",
    question: "Did the user report any symptoms or health concerns?",
    answers: ["Yes", "No"],
    // A ticket job draws its own picture of the page (TicketIntroArt), so this is only the fallback.
    item: null,
  },
  "llm-general": {
    line: "Read each input and output and answer the questions about them",
    question: "Is the output correct?",
    answers: ["Correct", "Wrong"],
    item: (
      <>
        <p className={CAPTION}>Input</p>
        <p className="mt-1">Summarise: the clinic opens at 9.</p>
        <p className={CAPTION}>Output</p>
        <p className="mt-1">Opens at 9.</p>
      </>
    ),
  },
  stt: {
    line: "Compare each pair of transcripts and answer the questions about them",
    question: "Do they match?",
    answers: ["Yes", "No"],
    pickSecond: true,
    item: (
      <>
        <p className={CAPTION}>What the speaker said</p>
        <p className="mt-1">
          The clinic opens at{" "}
          <b className="rounded bg-green-100 px-1 dark:bg-green-500/20">nine</b>
        </p>
        <p className={CAPTION}>What the system wrote</p>
        <p className="mt-1">
          The clinic opens at{" "}
          <b className="rounded bg-red-100 px-1 dark:bg-red-500/20">five</b>
        </p>
      </>
    ),
  },
  tts: {
    line: "Listen to each audio clip and answer the questions about it",
    question: "Does the audio match?",
    answers: ["Yes", "No"],
    item: (
      <>
        <div className="flex items-center gap-2 bg-muted rounded-full p-1.5 pr-3">
          <span className="w-7 h-7 rounded-full bg-foreground flex items-center justify-center shrink-0">
            <span className="w-0 h-0 ml-0.5 border-l-[9px] border-l-background border-y-[6px] border-y-transparent" />
          </span>
          <span className="flex items-center gap-0.5 h-6">
            {WAVE.map((height, i) => (
              <span
                key={i}
                className="w-[3px] rounded-sm bg-indigo-500"
                style={{ height }}
              />
            ))}
          </span>
        </div>
        <p className={CAPTION}>It should say</p>
        <p className="mt-1">The clinic opens at 9.</p>
      </>
    ),
  },
  "tool-call": {
    line: "Compare the agent's answer with the expected one, then answer the questions about it",
    question: "Is the answer right?",
    answers: ["Correct", "Wrong"],
    pickSecond: true,
    item: (
      <>
        <p className={CAPTION}>Agent&apos;s answer</p>
        <ToolCall day="Tuesday" />
        <p className={CAPTION}>Expected answer</p>
        <ToolCall day="Monday" />
      </>
    ),
  },
};

/** What the ticket review's own welcome needs to know about the job. */
export type LabellingJobReview = {
  /** The job's name, shown as the heading. */
  title: string;
  /** How many cases the job holds. */
  total: number;
  /** How many of them are already finished: above none, the button reads "Continue reviewing". */
  done: number;
};

/** The first thing a labeller sees on a job: what they are here to do. Skipping
 *  ends here; Begin goes on to the walkthrough of the real page. */
export function LabellingJobIntro({
  kind,
  onSkip,
  onStart,
  review,
}: {
  kind: LabellingJobKind;
  onSkip: () => void;
  onStart: () => void;
  /** The ticket review's own welcome: three points and one button. Set only by the new ticket layout. */
  review?: LabellingJobReview;
}) {
  useDialogNavKeys({ isOpen: true, onClose: onSkip });
  if (review) return <ReviewWelcome review={review} onStart={onStart} />;
  const { line, item, question, answers, pickSecond } = INTRO[kind];
  const art = kind === "ticket";
  const answer = (text: string, picked: boolean) => (
    <span
      className={`flex-1 rounded-lg py-2 text-center ${
        !picked
          ? "border border-border"
          : pickSecond
            ? "bg-red-600 text-white font-medium"
            : "bg-green-600 text-white font-medium"
      }`}
    >
      {text}
    </span>
  );
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center md:justify-center bg-black/50 md:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="labelling-intro-title"
        className="bg-background w-full md:max-w-[560px] rounded-t-2xl md:rounded-2xl shadow-2xl overflow-hidden max-h-full overflow-y-auto"
      >
        {art ? (
          <TicketIntroArt question={question} answers={answers} />
        ) : (
        <div
          aria-hidden
          className="flex flex-col md:flex-row items-center justify-center gap-3 p-5 md:p-6 bg-gradient-to-br from-blue-50 to-emerald-50 dark:from-blue-500/10 dark:to-emerald-500/10"
        >
          <div className={`${CARD} md:w-60 md:shrink-0`}>{item}</div>
          <svg
            className="w-6 h-6 shrink-0 rotate-90 md:rotate-0 text-foreground"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M5 12h14m-6-6l6 6-6 6"
            />
          </svg>
          <div className={`${CARD} md:w-48 md:shrink-0`}>
            <p className="font-semibold mb-2.5">{question}</p>
            <div className="flex gap-1.5">
              {answer(answers[0], !pickSecond)}
              {answer(answers[1], !!pickSecond)}
            </div>
          </div>
        </div>
        )}
        <div className="p-5">
          <h2
            id="labelling-intro-title"
            className="text-lg font-semibold text-foreground"
          >
            Welcome to your labelling task
          </h2>
          <p className="text-sm text-foreground mt-1.5">{line}</p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={onSkip}
              className="h-9 px-3 rounded-md text-sm font-medium border border-border bg-background text-foreground hover:bg-muted/50 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-foreground/30"
            >
              Skip
            </button>
            <button
              type="button"
              autoFocus
              onClick={onStart}
              className="h-9 px-4 rounded-md text-sm font-medium bg-foreground text-background hover:opacity-90 transition-opacity cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-foreground/30"
            >
              Begin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The small line icons of the ticket review's welcome, drawn the way the rest of that page draws its icons. */
function LineIcon({
  size,
  strokeWidth = 1.75,
  children,
}: {
  size: number;
  strokeWidth?: number;
  children: ReactNode;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      {children}
    </svg>
  );
}

function ReviewPoint({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-[14.5px]">
      <span
        aria-hidden="true"
        className="inline-flex h-7 w-7 flex-none items-center justify-center rounded-lg bg-[#E3F6FC] text-[#00607F]"
      >
        {icon}
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/**
 * The ticket review's welcome: the job's name, what the work is, three things
 * worth knowing before starting, and one button. It fills the page rather than
 * dimming it, so the first thing a rater reads is this card and nothing else.
 */
function ReviewWelcome({
  review,
  onStart,
}: {
  review: LabellingJobReview;
  onStart: () => void;
}) {
  const cases =
    review.total === 1
      ? "1 case, in a few short steps"
      : `${review.total} cases, one at a time, each in a few short steps`;
  return (
    <div className="fixed inset-0 z-50 flex overflow-y-auto bg-[#FDFAF7] p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="labelling-intro-title"
        className="relative m-auto w-[560px] max-w-full rounded-2xl border border-[#E0D9D1] bg-white p-6 text-sm leading-normal text-[#383838] md:p-10"
      >
        <Image
          src="/brand/noora-health-logo.png"
          alt="Noora Health"
          width={716}
          height={203}
          priority
          className="h-[34px] w-auto max-w-none"
        />
        <h2
          id="labelling-intro-title"
          className="mt-5 mb-2 text-2xl font-semibold leading-[1.3] break-words"
        >
          {review.title}
        </h2>
        <p className="mb-6 text-[15px] text-[#5E5A56]">{INTRO.ticket.line}</p>
        <ul className="mb-8 flex list-none flex-col gap-3.5 p-0">
          <ReviewPoint
            icon={
              <LineIcon size={16}>
                <path d="M9 6h11M9 12h11M9 18h11" />
                <path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
              </LineIcon>
            }
          >
            {cases}
          </ReviewPoint>
          <ReviewPoint
            icon={
              <LineIcon size={16}>
                <path d="M7 18a4 4 0 0 1-.6-7.96A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.5 8.5H7z" />
                <path d="M9.5 13.6l1.9 1.9 3.4-3.6" />
              </LineIcon>
            }
          >
            Your answers save as you go, so you can stop and come back
          </ReviewPoint>
          <ReviewPoint
            icon={
              <LineIcon size={16}>
                <path d="M9 6l6 6-6 6" />
              </LineIcon>
            }
          >
            You can skip a question and return to it before you move on
          </ReviewPoint>
        </ul>
        <button
          type="button"
          autoFocus
          onClick={onStart}
          className="inline-flex h-11 min-w-[132px] items-center justify-center gap-2 rounded-lg bg-[#37B7E6] px-5 text-sm font-semibold text-[#0B2530] transition-colors duration-150 hover:bg-[#2BA5D3] motion-reduce:transition-none cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#00607F] focus-visible:ring-offset-2"
        >
          <span>{review.done > 0 ? "Continue reviewing" : "Begin"}</span>
          <LineIcon size={18} strokeWidth={2}>
            <path d="M5 12h14M13 6l6 6-6 6" />
          </LineIcon>
        </button>
      </div>
    </div>
  );
}

// The brand colours, written out because this window sits outside the page's own skin.
const INK = "#383838";
const MUTED = "#6B655C";
const LINE = "#E0D9D1";
const PAGE = "#FDFAF7";
const TAN = "#F4EFE9";
const BLUE_TINT = "#E3F4FB";
const BLUE_DEEP = "#00607F";
const GREEN = "#00956E";
const AMBER = "#FAA820";

function MiniRow({
  n,
  title,
  note,
  bar,
  current,
}: {
  n: number;
  title: string;
  note: string;
  bar: string;
  current?: boolean;
}) {
  return (
    <div
      className="flex items-stretch gap-2 px-2 py-1.5"
      style={{ backgroundColor: current ? BLUE_TINT : undefined, borderBottom: `1px solid ${LINE}` }}
    >
      <span className="w-0.5 rounded-full" style={{ backgroundColor: bar }} />
      <span className="w-3 text-right font-semibold" style={{ color: MUTED }}>{n}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium" style={{ color: INK }}>{title}</span>
        <span className="block truncate" style={{ color: MUTED }}>{note}</span>
      </span>
    </div>
  );
}

/**
 * A small picture of the ticket page in Noora's colours: the list of cases, a
 * ticket with its chat, and the questions beside it. It is decoration, so it is
 * hidden from screen readers; the heading and line below it say the same thing.
 */
function TicketIntroArt({ question, answers }: { question: string; answers: [string, string] }) {
  return (
    <div aria-hidden className="p-4 md:p-5" style={{ backgroundColor: TAN }}>
      <div
        className="overflow-hidden rounded-xl text-[11px] leading-snug shadow-md"
        style={{ backgroundColor: PAGE, border: `1px solid ${LINE}`, color: INK }}
      >
        <div className="flex h-1">
          {["#ED2777", "#00B9EA", "#00986B", "#FAA31B"].map((c) => (
            <span key={c} className="flex-1" style={{ backgroundColor: c }} />
          ))}
        </div>
        <div className="flex flex-col md:flex-row">
          <div className="hidden md:block md:w-[27%]" style={{ borderRight: `1px solid ${LINE}`, backgroundColor: "#fff" }}>
            <div className="m-2 rounded-md px-2 py-1.5" style={{ backgroundColor: TAN, color: MUTED }}>Search or type a number</div>
            <MiniRow n={1} title="I feel dizzy." note="Hypertension" bar={GREEN} />
            <MiniRow n={2} title="The baby has a fever" note="Postnatal care" bar={AMBER} current />
            <MiniRow n={3} title="I am unable to pass stool." note="High-risk pregnancy" bar={LINE} />
          </div>
          <div className="min-w-0 flex-1 p-3" style={{ backgroundColor: "#fff" }}>
            <p className="font-semibold" style={{ color: MUTED }}>Ticket 2 of 30</p>
            <p className="mt-0.5 text-[13px] font-semibold">The baby has a fever</p>
            <p className="mt-0.5" style={{ color: MUTED }}>Postnatal care · Hindi</p>
            <p className="mt-2 w-fit max-w-[85%] rounded-lg px-2 py-1.5" style={{ backgroundColor: TAN }}>
              My baby has a fever
            </p>
            <p className="mt-1.5 ml-auto w-fit max-w-[85%] rounded-lg px-2 py-1.5" style={{ backgroundColor: BLUE_TINT }}>
              How many days has the fever lasted?
            </p>
            <p className="mt-1.5 w-fit max-w-[85%] rounded-lg px-2 py-1.5" style={{ backgroundColor: TAN }}>
              Two days
            </p>
          </div>
          <div className="p-3 md:w-[38%]" style={{ borderLeft: `1px solid ${LINE}` }}>
            <p className="flex justify-between" style={{ color: MUTED }}>
              <span>Question 1 of 14</span>
              <span>Saves as you go</span>
            </p>
            <p className="mt-2 font-semibold">{question}</p>
            <div className="mt-2 flex gap-1.5">
              <span className="rounded-md px-3 py-1.5 font-medium text-white" style={{ backgroundColor: GREEN }}>
                ✓ {answers[0]}
              </span>
              <span className="rounded-md px-3 py-1.5" style={{ border: `1px solid ${LINE}` }}>{answers[1]}</span>
            </div>
            <p className="mt-2.5 flex items-center gap-1.5" style={{ color: MUTED }}>
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ border: `1.5px solid ${LINE}` }} />
              Urgency of the case
            </p>
            <p className="mt-1.5 inline-block rounded-md px-2 py-1 font-medium text-white" style={{ backgroundColor: BLUE_DEEP }}>
              Next case
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
