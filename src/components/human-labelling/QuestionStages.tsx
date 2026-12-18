"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Tooltip } from "@/components/Tooltip";
import {
  answeredCount,
  leftOver,
  nextOpenStep,
  nextStageId,
  prevStageId,
  shortQuestionTitle,
  stageState,
  stepAnswered,
} from "@/lib/questionStages";
import {
  parseReason,
  reasonChipsFor,
  setReasonDetail,
  toggleReason,
} from "@/lib/reasonChips";
import {
  REVIEW_STAGE,
  type MergeSwitch,
  type QuestionStagesProps,
  type Stage,
  type StageState,
} from "./questionStagesTypes";
import type { Step, StepOption } from "./questionStepsTypes";

const RING = "outline-none focus-visible:ring-2 focus-visible:ring-[#00607F]";
const LINK = `inline-flex min-h-11 cursor-pointer items-center rounded text-left text-[13.5px] font-medium text-[#00607F] underline underline-offset-[3px] hover:text-[#004A63] md:min-h-7 ${RING}`;
const TEXTAREA = `block min-h-[72px] w-full resize-y rounded-[10px] border-0 px-3.5 py-2.5 text-sm text-[#383838] placeholder:text-[#7A736B] placeholder:opacity-100 ${RING}`;
const BOX_LABEL = "text-[13px] text-[#5E5A56]";
const BAD_LINE = "m-0 text-[13px] text-[#9C1F18]";

/** Where a key is a letter being typed, never a shortcut. */
const TYPING_IN =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]';

/** A control that has the focus keeps its own Enter. */
const KEYS_BELONG_TO = [
  "input",
  "textarea",
  "select",
  "button",
  "a",
  '[contenteditable]:not([contenteditable="false"])',
  '[role="switch"]',
  '[role="radio"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="textbox"]',
].join(",");

const BAR: Record<StageState | "current", string> = {
  todo: "bg-[#E6DFD7]",
  partly: "bg-[#FAA820]",
  done: "bg-[#00956E]",
  current: "bg-[#00607F]",
};

const COLUMNS = {
  1: "md:grid-cols-1",
  2: "md:grid-cols-2",
  3: "md:grid-cols-3",
  4: "md:grid-cols-4",
} as const;

/** Short answers sit side by side on a wide screen. On a phone each one takes the full width. */
function answerColumns(options: StepOption[]): keyof typeof COLUMNS {
  const longest = Math.max(0, ...options.map((o) => o.label.length));
  if (longest > 24) return 1;
  if (longest <= 8 && options.length === 3) return 3;
  if (longest <= 8 && options.length === 4) return 4;
  return 2;
}

const ICONS = {
  check: "M5 12.5l4.5 4.5L19 7.5",
  arrow: "M5 12h14M13 6l6 6-6 6",
  right: "M9 6l6 6-6 6",
  info: "M12 11v5.5M12 7.8h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
} as const;

function Icon({
  name,
  size,
  stroke = 2,
  className,
}: {
  name: keyof typeof ICONS;
  size: number;
  stroke?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className ?? ""}`}
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

const countOf = (n: number) => (n === 1 ? "1 question" : `${n} questions`);

/** The row of stages across the top: a thin bar over a short name, one per stage. */
function StageTabs({
  stages,
  openIndex,
  onCurrent,
}: {
  stages: Stage[];
  openIndex: number;
  onCurrent: (id: string) => void;
}) {
  return (
    <nav
      aria-label="Steps of this case"
      className="grid auto-cols-[minmax(0,1fr)] grid-flow-col gap-1 md:gap-1.5"
    >
      {stages.map((stage, i) => {
        const progress = stageState(stage);
        const now = i === openIndex;
        const state = now ? "current" : progress;
        return (
          <button
            key={stage.id}
            type="button"
            data-testid={`stage-tab-${i}`}
            data-state={state}
            data-progress={progress}
            aria-current={now ? "step" : undefined}
            aria-label={`${stage.title}, ${answeredCount(stage)} of ${stage.steps.length} answered`}
            onClick={() => onCurrent(stage.id)}
            className={`group flex min-h-11 min-w-0 cursor-pointer flex-col gap-[7px] rounded-md pb-1 pt-1.5 text-left focus-visible:ring-offset-2 ${RING}`}
          >
            <span
              className={`relative block h-1 rounded-sm transition-colors duration-200 motion-reduce:transition-none ${BAR[state]}`}
            >
              {progress === "done" && (
                <span
                  data-testid={`stage-tick-${i}`}
                  className={`absolute right-0 top-1/2 inline-flex h-3.5 w-3.5 -translate-y-1/2 items-center justify-center rounded-full text-white ring-2 ring-white ${BAR[state]}`}
                >
                  <Icon name="check" size={9} stroke={4} />
                </span>
              )}
            </span>
            <span
              className={`truncate text-xs group-hover:text-[#383838] ${
                now ? "font-semibold text-[#383838]" : "text-[#5E5A56]"
              }`}
            >
              {stage.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

/** The switch that makes one review stand for both responses. */
function MergeRow({ merge }: { merge: MergeSwitch }) {
  const subId = useId();
  return (
    <div
      data-testid="merge-row"
      className="mb-1 mt-3 flex items-center gap-3.5 rounded-xl border border-[#E0D9D1] px-3.5 py-3"
    >
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">Use one review for both</div>
        <div id={subId} className="mt-0.5 text-[12.5px] text-[#5E5A56]">
          {merge.on
            ? "One review applies to both. The same answers are saved for both"
            : "Turn this on if the two responses say the same thing"}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={merge.on}
        aria-label="Use one review for both"
        aria-describedby={subId}
        data-testid="merge-switch"
        onClick={() => merge.onChange(!merge.on)}
        className={`inline-flex h-11 w-11 flex-none cursor-pointer items-center rounded-full md:h-[26px] ${RING} focus-visible:ring-offset-2`}
      >
        <span
          aria-hidden="true"
          className={`relative block h-[26px] w-11 rounded-full transition-colors duration-150 motion-reduce:transition-none ${
            merge.on ? "bg-[#00607F]" : "bg-[#B9B5B0]"
          }`}
        >
          <span
            className={`absolute top-[3px] block h-5 w-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.3)] transition-[left] duration-150 motion-reduce:transition-none ${
              merge.on ? "left-[21px]" : "left-[3px]"
            }`}
          />
        </span>
      </button>
    </div>
  );
}

/** What a question asks for once it holds an answer: reasons to tap, a required box, or an optional one. */
function ReasonArea({
  step,
  open,
  onOpen,
  onComment,
}: {
  step: Step;
  open: boolean;
  onOpen: () => void;
  onComment: QuestionStagesProps["onComment"];
}) {
  const id = useId();
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const focusOnOpen = useRef(false);
  useEffect(() => {
    if (!open || !focusOnOpen.current) return;
    focusOnOpen.current = false;
    boxRef.current?.focus();
  }, [open]);

  if (!stepAnswered(step) || step.reasoningMode === "hidden") return null;

  const set = reasonChipsFor(step);
  if (set) {
    const { picked, detail } = parseReason(step.comment, set.chips);
    return (
      <div data-testid={`reason-${step.uuid}`} className="mt-3.5 flex flex-col gap-1.5">
        <span id={`${id}-prompt`} className={BOX_LABEL}>
          {set.prompt}
        </span>
        <div
          role="group"
          aria-labelledby={`${id}-prompt`}
          aria-describedby={step.reasonNeeded ? `${id}-bad` : undefined}
          className="flex flex-wrap gap-1.5"
        >
          {set.chips.map((chip) => {
            const on = picked.includes(chip);
            return (
              <button
                key={chip}
                type="button"
                aria-pressed={on}
                onClick={() => onComment(step.key, toggleReason(step.comment, chip, set.chips))}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-left text-[13px] transition-colors duration-100 motion-reduce:transition-none md:min-h-[34px] ${RING} ${
                  on
                    ? "border-[#00607F] bg-[#E3F6FC] font-medium hover:bg-[#D5F0FA]"
                    : "border-[#E0D9D1] bg-white hover:bg-[#F1ECE6]"
                }`}
              >
                {on && <Icon name="check" size={13} stroke={2.5} className="text-[#00607F]" />}
                {chip}
              </button>
            );
          })}
        </div>
        {step.reasonNeeded && (
          <p id={`${id}-bad`} className={BAD_LINE}>
            Pick a reason or write one
          </p>
        )}
        <textarea
          aria-label="More detail"
          placeholder="Add detail (optional)"
          value={detail}
          onChange={(e) =>
            onComment(step.key, setReasonDetail(step.comment, e.target.value, set.chips))
          }
          className={`${TEXTAREA} min-h-[56px] bg-[#F3EEE6]`}
        />
      </div>
    );
  }

  if (step.reasoningMode === "required") {
    return (
      <div data-testid={`reason-${step.uuid}`} className="mt-3.5 flex flex-col gap-1.5">
        <label htmlFor={`${id}-box`} className={BOX_LABEL}>
          {step.reasonLabel ?? "Reason (required)"}
        </label>
        <textarea
          id={`${id}-box`}
          placeholder={step.reasonPlaceholder ?? "Why did you choose this?"}
          value={step.comment}
          aria-invalid={step.reasonNeeded || undefined}
          aria-describedby={step.reasonNeeded ? `${id}-bad` : undefined}
          onChange={(e) => onComment(step.key, e.target.value)}
          className={`${TEXTAREA} ${step.reasonNeeded ? "bg-[#FDECEA]" : "bg-[#F3EEE6]"}`}
        />
        {step.reasonNeeded && (
          <p id={`${id}-bad`} className={BAD_LINE}>
            {step.reasonNeededText ?? "A reason is needed"}
          </p>
        )}
      </div>
    );
  }

  if (!open) {
    return (
      <div className="mt-2">
        <button
          type="button"
          onClick={() => {
            focusOnOpen.current = true;
            onOpen();
          }}
          className={LINK}
        >
          Add a reason
        </button>
      </div>
    );
  }

  return (
    <div data-testid={`reason-${step.uuid}`} className="mt-3.5 flex flex-col gap-1.5">
      <textarea
        ref={boxRef}
        aria-label="Reason"
        placeholder="Why did you choose this?"
        value={step.comment}
        onChange={(e) => {
          // Typed in, so it stays open even if every word is deleted again.
          onOpen();
          onComment(step.key, e.target.value);
        }}
        className={`${TEXTAREA} bg-[#F3EEE6]`}
      />
    </div>
  );
}

function QuestionCard({
  step,
  keyCaps,
  helpOpen,
  onToggleHelp,
  reasonOpen,
  onOpenReason,
  onPick,
  onComment,
}: {
  step: Step;
  /** A number key answers this question right now, so its answers show which key. */
  keyCaps: boolean;
  helpOpen: boolean;
  onToggleHelp: () => void;
  reasonOpen: boolean;
  onOpenReason: () => void;
  onPick: QuestionStagesProps["onPick"];
  onComment: QuestionStagesProps["onComment"];
}) {
  const helpId = useId();
  const answered = stepAnswered(step);
  const picked = answered ? step.options.find((o) => o.value === step.value) : undefined;
  const described = step.options.filter((o) => o.description);
  const hasHelp = !!step.help || described.length > 0;

  return (
    <div
      id={`question-${step.uuid}`}
      data-testid={`question-card-${step.uuid}`}
      data-missing={step.missing ? "true" : undefined}
      className={`scroll-mt-4 border-t bg-white pb-5 pt-[18px] first:border-t-0 ${
        step.missing
          ? "-mx-3 rounded-xl border-transparent px-3 outline outline-2 -outline-offset-2 outline-[#9C1F18]"
          : "border-[#E0D9D1]"
      }`}
    >
      <div className="flex items-start gap-2">
        <h3 className="m-0 min-w-0 flex-1 text-[15px] font-semibold leading-[1.4]">
          {shortQuestionTitle(step.name)}
        </h3>
        <span
          aria-hidden="true"
          data-testid={`pin-${step.uuid}`}
          data-state={answered ? "answered" : "upcoming"}
          className={`mt-px inline-flex h-5 w-5 flex-none items-center justify-center rounded-full text-white ${
            answered ? "bg-[#00956E]" : "invisible"
          }`}
        >
          {answered && <Icon name="check" size={12} stroke={3} />}
        </span>
        {hasHelp && (
          <Tooltip content="What does this mean?" position="top" className="-mr-3 -mt-3 flex-none md:-mr-1 md:-mt-1">
            <button
              type="button"
              aria-label="What does this mean?"
              aria-expanded={helpOpen}
              aria-controls={helpOpen ? helpId : undefined}
              onClick={onToggleHelp}
              className={`inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-md hover:bg-[#F1ECE6] hover:text-[#383838] md:h-7 md:w-7 ${RING} ${
                helpOpen ? "bg-[#F1ECE6] text-[#383838]" : "text-[#5E5A56]"
              }`}
            >
              <Icon name="info" size={18} />
            </button>
          </Tooltip>
        )}
      </div>
      {step.description && (
        <p className="m-0 mt-0.5 text-[13.5px] text-[#5E5A56]">{step.description}</p>
      )}
      {hasHelp && helpOpen && (
        <div
          id={helpId}
          data-testid={`help-${step.uuid}`}
          className="mt-3 grid gap-1.5 rounded-[10px] border border-[#E0D9D1] bg-[#FDFAF7] px-3.5 py-2.5 text-[13px]"
        >
          {step.help && <p className="m-0">{step.help.definition}</p>}
          {step.help?.example && (
            <p className="m-0 text-[#5E5A56]">Example: {step.help.example}</p>
          )}
          {described.map((o) => (
            <div key={String(o.value)}>
              <b className="font-semibold">{o.label}</b>{" "}
              <span className="text-[#5E5A56]">{o.description}</span>
            </div>
          ))}
        </div>
      )}
      <div
        role="radiogroup"
        aria-label={step.name}
        className={`mt-3 grid grid-cols-1 gap-2 ${COLUMNS[answerColumns(step.options)]}`}
      >
        {step.options.map((o, i) => {
          const on = answered && o.value === step.value;
          return (
            <button
              key={String(o.value)}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onPick(step.key, on ? null : o.value)}
              className={`flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-[10px] border px-3 py-2 text-left text-sm leading-[1.3] transition-colors duration-100 motion-reduce:transition-none ${RING} ${
                on
                  ? "border-[#00607F] bg-[#E3F6FC] font-semibold shadow-[inset_0_0_0_1px_#00607F] hover:bg-[#D5F0FA]"
                  : "border-[#E0D9D1] bg-white hover:bg-[#F1ECE6]"
              }`}
            >
              {keyCaps && i < 9 && (
                <kbd
                  aria-hidden="true"
                  className="hidden h-[18px] w-[18px] flex-none items-center justify-center rounded border border-[#E0D9D1] bg-[#FDFAF7] font-[inherit] text-[11px] font-medium text-[#5E5A56] md:inline-flex"
                >
                  {i + 1}
                </kbd>
              )}
              <span className="min-w-0 break-words">{o.label}</span>
              {on && (
                <span aria-hidden="true" data-testid="picked-tick" className="ml-auto inline-flex flex-none text-[#00607F]">
                  <Icon name="check" size={16} stroke={2.5} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {picked?.description && (
        <p data-testid={`picked-${step.uuid}`} className="m-0 mt-2.5 text-[13px] text-[#5E5A56]">
          {picked.description}
        </p>
      )}
      {step.missing && (
        <p className={`${BAD_LINE} mt-2`}>This question needs an answer</p>
      )}
      <ReasonArea step={step} open={reasonOpen} onOpen={onOpenReason} onComment={onComment} />
    </div>
  );
}

/** The view after the last stage: what is left, a row per stage, and the way on. */
function ReviewView({
  stages,
  flagged,
  onCurrent,
  onJump,
  extras,
}: {
  stages: Stage[];
  flagged: boolean;
  onCurrent: (id: string) => void;
  onJump: (stage: Stage, step: Step) => void;
  extras: ReactNode;
}) {
  const left = flagged ? [] : leftOver(stages);
  const all = stages.reduce((n, st) => n + st.steps.length, 0);
  const answered = stages.reduce((n, st) => n + answeredCount(st), 0);
  // Nothing is owed, though a question that may be skipped can still be blank: only say "all" when it is true.
  const line = flagged
    ? "This ticket is flagged, so its questions are optional"
    : left.length > 0 || answered < all
      ? `${answered} of ${all} questions are answered and saved. You can finish the rest now or move on`
      : `All ${all} questions are answered and saved. Open a step to change an answer`;

  return (
    <div data-testid="review-view" className="flex flex-col gap-3.5">
      {left.length === 0 && (
        <div
          aria-hidden="true"
          data-testid="review-tick"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E3F5EE] text-[#00704F]"
        >
          <Icon name="check" size={20} stroke={2.5} />
        </div>
      )}
      <h2 className="m-0 text-[19px] font-semibold leading-[1.3]">Review and move on</h2>
      <p className="m-0 text-sm text-[#5E5A56]">{line}</p>
      {left.length > 0 && (
        <div data-testid="left-over" className="flex flex-col gap-0.5 rounded-xl bg-[#FFF6DD] px-4 py-3">
          <h3 className="m-0 mb-1 text-sm font-semibold text-[#6B4000]">
            {left.length === 1 ? "1 question is not answered" : `${left.length} questions are not answered`}
          </h3>
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {left.map(({ stage, step, needsWords }) => (
              <li key={step.key}>
                <button type="button" onClick={() => onJump(stage, step)} className={LINK}>
                  {stage.label}: {shortQuestionTitle(step.name)}
                  {needsWords ? " (reason needed)" : ""}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-[#E0D9D1]">
        {stages.map((stage, i) => {
          const state = stageState(stage);
          return (
            <button
              key={stage.id}
              type="button"
              data-testid={`review-stage-${i}`}
              data-state={state}
              onClick={() => onCurrent(stage.id)}
              className={`flex min-h-12 w-full cursor-pointer items-center gap-2.5 border-t border-[#E0D9D1] bg-white px-3.5 text-left text-sm first:border-t-0 hover:bg-[#F1ECE6] focus-visible:ring-inset ${RING}`}
            >
              <span
                aria-hidden="true"
                className={`inline-flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full border-2 text-white ${
                  state === "done"
                    ? "border-[#00956E] bg-[#00956E]"
                    : state === "partly"
                      ? "border-[#FAA820]"
                      : "border-[#B9B2A8]"
                }`}
              >
                {state === "done" && <Icon name="check" size={11} stroke={3.5} />}
              </span>
              <span className="min-w-0">{stage.label}</span>
              <span className="ml-auto whitespace-nowrap text-[13px] tabular-nums text-[#5E5A56]">
                {answeredCount(stage)} of {stage.steps.length}
              </span>
              <Icon name="right" size={16} className="text-[#5E5A56]" />
            </button>
          );
        })}
      </div>
      {extras ? <Extras>{extras}</Extras> : null}
    </div>
  );
}

function Extras({ children }: { children: ReactNode }) {
  return (
    <div data-testid="stage-extras" className="flex flex-col gap-1.5 border-t border-[#E0D9D1] pt-3.5">
      {children}
    </div>
  );
}

/** Which help boxes and reason boxes are open, for the questions of one case. */
type Opened = { of: string; help: Record<string, boolean>; reason: Record<string, boolean> };

/**
 * The questions of a ticket case, a stage at a time: the row of stages on top,
 * every question of the open stage in the middle, and one main button at the
 * bottom. After the last stage comes a review of what is left.
 *
 * It holds nothing about the answers: the page passes the stages and which one
 * is open, and hears about every pick, comment and move.
 */
export function QuestionStages({
  stages,
  current,
  onCurrent,
  onPick,
  onComment,
  onNextCase,
  summaryCard,
  merge,
  sharedNote,
  extras,
  flagged = false,
}: QuestionStagesProps) {
  const review = current === REVIEW_STAGE || stages.length === 0;
  const openIndex = review ? -1 : Math.max(0, stages.findIndex((st) => st.id === current));
  const stage = review ? null : stages[openIndex];
  const shownId = stage ? stage.id : REVIEW_STAGE;
  const backTo = prevStageId(stages, shownId);
  const numbered = stage ? nextOpenStep(stage) : null;

  // The open help and reason boxes belong to the questions on screen. Another case
  // brings other questions, and starts with every box closed.
  const caseOf = stages.map((st) => st.steps.map((s) => s.key).join("\n")).join("\n\n");
  const [opened, setOpened] = useState<Opened>({ of: caseOf, help: {}, reason: {} });
  const live = opened.of === caseOf ? opened : null;
  const forThisCase = (prev: Opened): Opened =>
    prev.of === caseOf ? prev : { of: caseOf, help: {}, reason: {} };
  const toggleHelp = (key: string) =>
    setOpened((prev) => {
      const base = forThisCase(prev);
      return { ...base, help: { ...base.help, [key]: !base.help[key] } };
    });
  const openReason = (key: string) =>
    setOpened((prev) => {
      const base = forThisCase(prev);
      return base.reason[key] ? base : { ...base, reason: { ...base.reason, [key]: true } };
    });

  const primary = stage ? () => onCurrent(nextStageId(stages, stage.id)) : onNextCase;

  // A change of stage starts at the top, except from a link of the review, which goes to its question.
  const bodyRef = useRef<HTMLDivElement>(null);
  const jump = useRef<{ stageId: string; uuid: string } | null>(null);
  useEffect(() => {
    const body = bodyRef.current;
    const wanted = jump.current;
    jump.current = null;
    const card =
      wanted && wanted.stageId === current
        ? document.getElementById(`question-${wanted.uuid}`)
        : null;
    if (card && body?.contains(card)) {
      card.scrollIntoView?.({ block: "start" });
      card.querySelector<HTMLElement>('[role="radio"]')?.focus({ preventScroll: true });
      return;
    }
    body?.scrollTo?.({ top: 0 });
  }, [current]);

  const onKey = (e: KeyboardEvent) => {
    // A held key repeats: it must not answer question after question or run on to the next case.
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target instanceof Element ? e.target : null;
    // A box being typed in keeps every key.
    if (target?.closest(TYPING_IN)) return;
    if (document.querySelector('[aria-modal="true"]')) return;
    // A click leaves the focus on the answer just picked. A number still answers
    // from there, and Enter moves on instead of pressing that answer a second
    // time, which would clear it. Any other control keeps its own Enter.
    const onAnswer = !!target?.closest('[role="radio"]');
    if (e.key === "Enter") {
      if (!onAnswer && target?.closest(KEYS_BELONG_TO)) return;
      if (!primary) return;
      e.preventDefault();
      primary();
      return;
    }
    if (!numbered || !/^[1-9]$/.test(e.key)) return;
    const option = numbered.options[Number(e.key) - 1];
    if (!option) return;
    e.preventDefault();
    onPick(numbered.key, option.value);
  };
  // One listener for the life of the panel, always calling the newest handler.
  const onKeyRef = useRef(onKey);
  useEffect(() => {
    onKeyRef.current = onKey;
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKeyRef.current(e);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  const focus = stage ? stage.focus : null;
  const mergeHere =
    focus === "response-1" || focus === "response-2" || focus === "responses" ? merge : null;

  return (
    <section
      aria-label="Questions"
      data-testid="question-stages"
      data-tutorial="job-questions"
      className="flex h-full min-h-0 flex-col bg-white text-sm leading-normal text-[#383838]"
    >
      <div className="flex-none px-4 pt-3 md:px-6 md:pt-3.5">
        <StageTabs stages={stages} openIndex={openIndex} onCurrent={onCurrent} />
      </div>

      <p aria-live="polite" data-testid="stage-announcer" className="sr-only">
        {stage ? `Step ${openIndex + 1} of ${stages.length}: ${stage.title}` : "Review of this case"}
      </p>

      <div
        ref={bodyRef}
        data-testid="stage-body"
        className="p-4 md:min-h-0 md:flex-1 md:overflow-y-auto md:overflow-x-hidden md:px-6 md:pb-6 md:pt-[18px]"
      >
        {stage ? (
          <>
            <div className="mb-1.5 flex items-baseline gap-2.5">
              <h2 data-testid="stage-title" className="m-0 text-[19px] font-semibold leading-[1.3]">
                {stage.title}
              </h2>
              <span className="whitespace-nowrap text-[13px] text-[#5E5A56]">
                {countOf(stage.steps.length)}
              </span>
            </div>
            {flagged && (
              <p
                data-testid="flagged-note"
                className="m-0 mb-1 mt-2.5 rounded-[10px] bg-[#FFF6DD] px-3.5 py-2.5 text-[13px] text-[#6B4000]"
              >
                This ticket is flagged. The questions are optional while flagged
              </p>
            )}
            {sharedNote && stage.focus === "responses" && (
              <p
                data-testid="shared-note"
                className="m-0 mb-1 mt-2.5 rounded-[10px] bg-[#E3F6FC] px-3.5 py-2.5 text-[13px] text-[#0B2530]"
              >
                {sharedNote}
              </p>
            )}
            {summaryCard && stage.focus === "summary" ? (
              <div data-testid="summary-slot" className="mb-1 mt-3">
                {summaryCard}
              </div>
            ) : null}
            {mergeHere && <MergeRow merge={mergeHere} />}
            <div>
              {stage.steps.map((step) => (
                <QuestionCard
                  key={step.key}
                  step={step}
                  keyCaps={step.key === numbered?.key}
                  helpOpen={!!live?.help[step.key]}
                  onToggleHelp={() => toggleHelp(step.key)}
                  reasonOpen={!!live?.reason[step.key] || step.comment.length > 0}
                  onOpenReason={() => openReason(step.key)}
                  onPick={onPick}
                  onComment={onComment}
                />
              ))}
            </div>
            {extras ? <Extras>{extras}</Extras> : null}
          </>
        ) : (
          <ReviewView
            stages={stages}
            flagged={flagged}
            onCurrent={onCurrent}
            onJump={(st, step) => {
              jump.current = { stageId: st.id, uuid: step.uuid };
              onCurrent(st.id);
            }}
            extras={extras}
          />
        )}
      </div>

      <div
        data-testid="stage-foot"
        className="sticky bottom-0 flex flex-none items-center gap-3 border-t border-[#E0D9D1] bg-white px-4 py-3 md:static md:px-6 md:py-3.5"
      >
        {backTo !== null && (
          <button
            type="button"
            data-testid="stage-back"
            onClick={() => onCurrent(backTo)}
            className={`inline-flex h-11 cursor-pointer items-center justify-center rounded-lg px-3 text-sm font-medium text-[#00607F] transition-colors duration-150 hover:bg-[#F1ECE6] motion-reduce:transition-none md:h-10 ${RING}`}
          >
            Back
          </button>
        )}
        {stage && (
          <span data-testid="stage-count" className="whitespace-nowrap text-[13px] text-[#5E5A56]">
            {answeredCount(stage)} of {stage.steps.length} answered
          </span>
        )}
        <span className="flex-1" />
        {primary ? (
          <button
            type="button"
            data-testid="primary-action"
            onClick={primary}
            className={`inline-flex h-11 min-w-[132px] cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#37B7E6] px-5 text-sm font-semibold text-[#0B2530] transition-colors duration-150 hover:bg-[#2BA5D3] motion-reduce:transition-none md:h-10 focus-visible:ring-offset-2 ${RING}`}
          >
            <span>{stage ? "Continue" : "Next case"}</span>
            <Icon name="arrow" size={18} />
          </button>
        ) : (
          <p className="m-0 text-sm font-medium">This is the last case</p>
        )}
      </div>
    </section>
  );
}
