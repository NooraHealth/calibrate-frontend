"use client";

import { useId, useState } from "react";
import { normaliseHex } from "@/lib/colour";
import type { QuestionStepsProps, Step, StepOption } from "./questionStepsTypes";

const FALLBACK_COLOUR = "#00B9EA";
const LINK =
  "inline-flex min-h-6 cursor-pointer items-center text-sm text-[#00607F] underline underline-offset-3 rounded outline-none focus-visible:ring-2 focus-visible:ring-[#00607F]";

const isAnswered = (s: Step) => s.value !== null && s.value !== undefined;
const pickedOption = (s: Step): StepOption | undefined =>
  isAnswered(s) ? s.options.find((o) => o.value === s.value) : undefined;
const colourOf = (o?: StepOption) => normaliseHex(o?.color) ?? FALLBACK_COLOUR;

function Check({ className }: { className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#383838"
      strokeWidth="3"
      aria-hidden="true"
      className={className}
    >
      <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StatusIcon({ status }: { status: QuestionStepsProps["status"] }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    strokeWidth: 2.5,
    "aria-hidden": true,
    "data-testid": "save-icon",
    "data-status": status,
    className: "inline-block shrink-0 align-[-3px]",
  } as const;
  if (status === "saving")
    return (
      <svg {...common} stroke="#6B655C" className={`${common.className} animate-spin motion-reduce:animate-none`}>
        <path d="M12 3a9 9 0 1 0 9 9" strokeLinecap="round" />
      </svg>
    );
  if (status === "saved")
    return (
      <svg {...common} stroke="#00986B">
        <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (status === "error")
    return (
      <svg {...common} stroke="#9C1F18">
        <path d="M12 8v5m0 3.5v.01M10.3 4.2L2.8 17.5a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  return (
    <svg {...common} stroke="#6B655C">
      <path d="M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 9a4.5 4.5 0 0 1 0 9H7z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StatusText({
  status,
  reasonNeeded,
  onRetry,
}: {
  status: QuestionStepsProps["status"];
  reasonNeeded: boolean;
  onRetry: () => void;
}) {
  const icon = <StatusIcon status={status} />;
  if (status === "error") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[#9C1F18]">
        {icon}
        <span>
          Not saved.{" "}
          <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer text-[#9C1F18] underline underline-offset-3"
          >
            Try again
          </button>
        </span>
      </span>
    );
  }
  if (status === "saving")
    return (
      <span className="inline-flex items-center gap-1.5 text-[#6B655C]">
        {icon}Saving
      </span>
    );
  if (status === "saved") {
    return reasonNeeded ? (
      <span className="inline-flex items-center gap-1.5 text-[#8A5300]">
        {icon}Saved. A reason is needed
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 text-[#6B655C]">
        {icon}Saved
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[#6B655C]">
      {icon}Saves as you go
    </span>
  );
}

type RowProps = {
  step: Step;
  index: number;
  total: number;
  isCurrent: boolean;
  prevKey: string | null;
  nextKey: string | null;
  onOpen: QuestionStepsProps["onOpen"];
  onPick: QuestionStepsProps["onPick"];
  onComment: QuestionStepsProps["onComment"];
};

function StepRow({
  step,
  index,
  isCurrent,
  prevKey,
  nextKey,
  onOpen,
  onPick,
  onComment,
}: RowProps) {
  const [helpOpen, setHelpOpen] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const helpId = useId();
  const answered = isAnswered(step);
  const picked = pickedOption(step);
  const colour = colourOf(picked);

  // The mark at the start of a row: a green tick once answered, a hollow circle
  // before that. The open question carries a blue bar on its block instead.
  const mark = (
    <span
      aria-hidden="true"
      data-testid={`pin-${step.uuid}`}
      data-state={isCurrent ? "current" : answered ? "answered" : "upcoming"}
      className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full ${
        answered ? "bg-[#00956E] text-white" : "border-2 border-[#B9B2A8]"
      }`}
    >
      {answered && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
          <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );

  const showReasonBox =
    answered &&
    step.reasoningMode !== "hidden" &&
    (step.reasoningMode === "required" || reasonOpen || step.comment.length > 0);
  const showReasonLink =
    answered &&
    step.reasoningMode !== "hidden" &&
    step.reasoningMode !== "required" &&
    !showReasonBox;
  const reasonId = `reason-${step.uuid}`;

  return (
    <li
      id={`question-${step.uuid}`}
      data-tutorial={isCurrent ? "job-open-question" : undefined}
      className="scroll-mt-[var(--ticket-card-height,0px)] border-t border-[#E4DED5] first:border-t-0"
    >
      {!isCurrent ? (
        <button
          type="button"
          onClick={() => onOpen(step.key)}
          className={`flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00607F] md:min-h-9 ${
            answered ? "text-[#383838]" : "text-[#6B655C]"
          } ${step.missing ? "text-[#9C1F18]" : ""}`}
        >
          {mark}
          <span className="min-w-0 flex-1">{step.name}</span>
          {picked && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-white px-2.5 py-0.5 text-xs font-medium text-[#383838]" style={{ borderColor: colour }}>
              <i aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: colour }} />
              {picked.label}
            </span>
          )}
        </button>
      ) : (
        <div
          data-testid="open-question"
          className={`border-l-[3px] border-l-[#00B9EA] bg-white px-3.5 py-3 ${
            step.missing ? "outline outline-2 -outline-offset-2 outline-[#9C1F18]" : ""
          }`}
        >
          <p className="m-0 text-xs font-semibold text-[#00607F]">Question {index + 1}</p>
          <h3 className="m-0 mt-0.5 text-sm font-semibold leading-[1.35] text-[#383838]">
            {step.name}
          </h3>
          {step.description && (
            <p className="mt-0.5 text-xs text-[#6B655C]">{step.description}</p>
          )}
          {step.help && (
            <div className="mt-1">
              <button
                type="button"
                aria-expanded={helpOpen}
                aria-controls={helpId}
                onClick={() => setHelpOpen((o) => !o)}
                className={LINK}
              >
                {helpOpen ? "Hide" : "What does this mean?"}
              </button>
            </div>
          )}
          {step.help && helpOpen && (
            <div id={helpId} className="mt-2.5 space-y-2 text-sm text-[#6B655C]">
              <p>{step.help.definition}</p>
              {step.help.example && <p>Example: {step.help.example}</p>}
            </div>
          )}
          <div
            role="radiogroup"
            aria-label={step.name}
            className={`mt-2 flex gap-1.5 ${
              helpOpen ? "flex-col flex-nowrap" : "flex-wrap"
            }`}
          >
            {step.options.map((o) => {
              const on = answered && o.value === step.value;
              const c = colourOf(o);
              return (
                <button
                  key={String(o.value)}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onPick(step.key, on ? null : o.value)}
                  style={
                    on
                      ? { backgroundColor: `color-mix(in srgb, ${c} 16%, white)` }
                      : undefined
                  }
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border border-[#E4DED5] bg-white px-3.5 py-[3px] text-left text-sm text-[#383838] outline-none hover:bg-[#F3EEE6] focus-visible:ring-2 focus-visible:ring-[#00607F] md:min-h-9 ${
                    on ? "font-semibold" : ""
                  } ${helpOpen ? "justify-between" : ""}`}
                >
                  <i aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c }} />
                  <span>
                    <span>{o.label}</span>
                    {helpOpen && o.description && (
                      <span className="block font-normal text-[#6B655C]">
                        {o.description}
                      </span>
                    )}
                  </span>
                  {on && <Check />}
                </button>
              );
            })}
          </div>
          {step.missing && (
            <p className="mt-2 text-sm text-[#9C1F18]">This question needs an answer</p>
          )}
          {showReasonLink && (
            <div className="mt-2">
              <button type="button" onClick={() => setReasonOpen(true)} className={LINK}>
                Add a reason
              </button>
            </div>
          )}
          {showReasonBox && (
            <div className="mt-3 flex flex-col gap-1.5">
              {step.reasoningMode === "required" && (
                <label htmlFor={reasonId} className="text-sm text-[#6B655C]">
                  {step.reasonLabel ?? "Reason (required)"}
                </label>
              )}
              <textarea
                id={reasonId}
                aria-label={step.reasoningMode === "required" ? undefined : "Reason"}
                placeholder={step.reasonPlaceholder ?? "Why did you choose this?"}
                value={step.comment}
                onChange={(e) => onComment(step.key, e.target.value)}
                className={`min-h-[72px] w-full resize-y rounded-[10px] border-0 px-3.5 py-2.5 text-sm text-[#383838] outline-none focus-visible:ring-2 focus-visible:ring-[#00607F] ${
                  step.reasonNeeded ? "bg-[#FDECEA]" : "bg-[#F3EEE6]"
                }`}
              />
              {step.reasonNeeded && (
                <span className="text-sm text-[#9C1F18]">
                  {step.reasonNeededText ?? "A reason is needed"}
                </span>
              )}
            </div>
          )}
          <div className="flex items-center justify-between pt-2.5">
            {prevKey ? (
              <button
                type="button"
                aria-label="Previous question"
                onClick={() => onOpen(prevKey)}
                className={LINK}
              >
                Back
              </button>
            ) : (
              <span />
            )}
            {nextKey && (
              <button
                type="button"
                aria-label="Next question"
                onClick={() => onOpen(nextKey)}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-[#E0D9D1] bg-white px-3 text-sm font-medium text-[#383838] outline-none hover:bg-[#F4EFE9] focus-visible:ring-2 focus-visible:ring-[#00607F] md:min-h-9"
              >
                Next question
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * The questions of a ticket job as one vertical step list. Only the open
 * question is expanded, in place; every other row is a folded line with the
 * picked answer on its right.
 */
export function QuestionSteps({
  steps,
  currentKey,
  status,
  onOpen,
  onPick,
  onComment,
  onRetry,
  onNextCase,
  completedOnOpen = false,
}: QuestionStepsProps) {
  const total = steps.length;
  const unanswered = steps.filter((s) => !isAnswered(s));
  const last = steps[total - 1];
  // The review shows once the last question has been reached, not before. A case
  // that was already complete when opened says it is saved instead.
  const showReview =
    total > 0 && !completedOnOpen && (isAnswered(last) || last.key === currentKey);
  const allAnswered = total > 0 && steps.every(isAnswered);
  const currentIndex = steps.findIndex((s) => s.key === currentKey);
  const firstOpen = steps.findIndex((s) => !isAnswered(s));
  const shown = currentIndex >= 0 ? currentIndex : firstOpen;
  const headLeft = allAnswered
    ? `All ${total} answered`
    : `Question ${shown + 1} of ${total}`;
  const reasonNeeded = steps.some((s) => s.reasonNeeded);

  return (
    <div className="bg-[#FDFAF7] px-5 pb-5 font-[inherit] text-sm text-[#383838]">
      <div className="sticky top-0 z-[3] -mx-5 border-b border-[#E4DED5] bg-[#FDFAF7] px-5 pb-2 pt-2.5">
        {/* Two rows: the count first, then how saving is going. On a wide screen the "Hide questions" button sits at the right of the first row, so it leaves room for it. */}
        <div data-tutorial="job-saved" className="flex flex-col gap-0.5 text-sm md:pr-36">
          <span className="whitespace-nowrap text-[#6B655C]">{headLeft}</span>
          <span aria-live="polite" className="text-xs">
            <StatusText status={status} reasonNeeded={reasonNeeded} onRetry={onRetry} />
          </span>
        </div>
      </div>
      {status === "error" && (
        <div className="mt-3 rounded-[10px] bg-[#FDECEA] px-3.5 py-2.5 text-sm text-[#7A1812]">
          Connection lost. Your answers are kept in this browser and will be saved once you are back online
        </div>
      )}
      <div data-tutorial="job-question" className="mt-1">
        {groupSteps(steps).map((g) => {
          const open = !g.label || g.items.some(({ step }) => step.key === currentKey);
          const done = g.items.filter(({ step }) => isAnswered(step)).length;
          const complete = done === g.items.length;
          const jumpTo = (g.items.find(({ step }) => !isAnswered(step)) ?? g.items[0]).step.key;
          const count = (
            <span className="inline-flex items-center gap-2 text-xs font-medium text-[#6B655C]">
              {done} of {g.items.length}
              {complete && (
                <span
                  aria-hidden="true"
                  className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#00956E] text-white"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              )}
            </span>
          );
          return (
            <section
              key={g.items[0].step.key}
              data-testid="question-section"
              data-open={open ? "true" : "false"}
              className="mt-3 overflow-hidden rounded-xl border border-[#D9D2C8] bg-[#F7F4EF]"
            >
              {g.label &&
                (open ? (
                  <div
                    data-testid="section-label"
                    className="flex items-center justify-between gap-2 border-b border-[#D9D2C8] bg-[#EAE5DC] px-3.5 py-2.5 text-sm font-semibold text-[#383838]"
                  >
                    <h3 className="m-0 text-sm font-semibold">{g.label}</h3>
                    {count}
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="section-label"
                    aria-expanded="false"
                    onClick={() => onOpen(jumpTo)}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm font-semibold text-[#383838] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00607F] md:min-h-10"
                  >
                    <span>{g.label}</span>
                    <span className="inline-flex items-center gap-2">
                      {count}
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6B655C" strokeWidth="2.5" aria-hidden="true">
                        <path d="m9 18 6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                  </button>
                ))}
              {!open && done > 0 && (
                <ol aria-label={`${g.label}, answered`} className="m-0 list-none p-0">
                  {g.items
                    .filter(({ step }) => isAnswered(step))
                    .map(({ step, i }) => (
                      <StepRow
                        key={step.key}
                        step={step}
                        index={i}
                        total={total}
                        isCurrent={false}
                        prevKey={i > 0 ? steps[i - 1].key : null}
                        nextKey={i < total - 1 ? steps[i + 1].key : null}
                        onOpen={onOpen}
                        onPick={onPick}
                        onComment={onComment}
                      />
                    ))}
                </ol>
              )}
              {open && (
                <ol className="m-0 list-none p-0">
                  {g.items.map(({ step, i }) => (
                    <StepRow
                      key={step.key}
                      step={step}
                      index={i}
                      total={total}
                      isCurrent={step.key === currentKey}
                      prevKey={i > 0 ? steps[i - 1].key : null}
                      nextKey={i < total - 1 ? steps[i + 1].key : null}
                      onOpen={onOpen}
                      onPick={onPick}
                      onComment={onComment}
                    />
                  ))}
                </ol>
              )}
            </section>
          );
        })}
      </div>
      {(showReview || (completedOnOpen && total > 0)) && (
      <section
        aria-labelledby="question-review-heading"
        data-testid="question-review"
        data-variant={completedOnOpen ? "saved" : "review"}
        className={`mt-6 rounded-[12px] border px-4 py-3.5 ${
          completedOnOpen
            ? "border-[#BFE3D4] bg-[#EAF6F0]"
            : "border-[#9ED8EE] border-l-4 border-l-[#00B9EA] bg-white"
        }`}
      >
        <h3
          id="question-review-heading"
          className="m-0 flex items-center gap-2 text-[17px] font-semibold"
        >
          {completedOnOpen && (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#00986B" strokeWidth="3" aria-hidden="true">
              <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {completedOnOpen ? "Submitted and saved" : "Review and move on"}
        </h3>
        {unanswered.length > 0 ? (
          <div className="mt-3 rounded-[10px] bg-[#FFF4DD] px-3.5 py-2.5 text-sm text-[#5C3B00]">
            <p className="m-0 font-semibold">
              {unanswered.length === 1
                ? "1 question is not answered"
                : `${unanswered.length} questions are not answered`}
            </p>
            <p className="m-0 mt-0.5">You can still move on. Open one to answer it</p>
            <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
              {unanswered.map((s) => (
                <li key={s.key}>
                  <button
                    type="button"
                    onClick={() => onOpen(s.key)}
                    className="min-h-9 cursor-pointer text-left text-sm font-medium text-[#00607F] underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-[#00607F]"
                  >
                    {s.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="m-0 mt-2 text-sm text-[#6B655C]">
            {completedOnOpen
              ? `All ${total} questions were answered and saved. You can still change any answer, it saves as you go`
              : `All ${total} questions are answered. Open any row above to change an answer`}
          </p>
        )}
        {onNextCase ? (
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={onNextCase}
              className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg border border-[#E0D9D1] bg-white px-3 text-sm font-medium text-[#383838] outline-none hover:bg-[#F4EFE9] focus-visible:ring-2 focus-visible:ring-[#00607F]"
            >
              Next case
            </button>
          </div>
        ) : (
          <p className="m-0 mt-3 text-sm font-medium">This is the last case</p>
        )}
      </section>
      )}
    </div>
  );
}

type StepGroup = { label: string | null; items: { step: Step; i: number }[] };

/**
 * Steps grouped by section, in the order each section first appears. A section
 * whose questions are not next to each other in the list (an old job lists them
 * in Calibrate's own order) is still one group, so its heading is drawn once.
 */
function groupSteps(steps: Step[]): StepGroup[] {
  const groups: StepGroup[] = [];
  steps.forEach((step, i) => {
    const label = step.section ?? null;
    const same = groups.find((g) => g.label === label);
    if (same) same.items.push({ step, i });
    else groups.push({ label, items: [{ step, i }] });
  });
  return groups;
}
