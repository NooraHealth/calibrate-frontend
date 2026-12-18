import { SHARED_SECTION } from "@/lib/identicalResponses";
import type { Step } from "@/components/human-labelling/questionStepsTypes";
import {
  REVIEW_STAGE,
  type Stage,
  type StageFocus,
  type StageState,
} from "@/components/human-labelling/questionStagesTypes";

/**
 * A case of the ticket review is answered a stage at a time: the questions
 * about the user's message, then the summary, then each response, then the
 * comparison. A stage is every question that sits under one heading (see
 * `TICKET_SECTIONS` in `questionSteps.ts`), so this file never names a question:
 * a rubric with other headings simply gets other stages.
 *
 * Everything here is pure. The page holds which stage is open.
 */

type StageMeta = { label: string; focus: StageFocus };

/** The short name and the part of the ticket each known heading stands for. */
const STAGE_META: Record<string, StageMeta> = {
  "The user's message": { label: "Message", focus: "message" },
  "The summary": { label: "Summary", focus: "summary" },
  "Response 1": { label: "Response 1", focus: "response-1" },
  "Response 2": { label: "Response 2", focus: "response-2" },
  "Compare the responses": { label: "Compare", focus: "compare" },
};

/** The stage of questions that sit under no heading at all. */
export const OTHER_STAGE = "Questions";

/** What the one stage for both responses is called when the two are exactly the same. */
export const SHARED_TITLE_IDENTICAL = "The response";
/** The same when the rater chose to answer once for both. */
export const SHARED_TITLE_SWITCH = "Both responses";

/**
 * Groups the questions of a case into stages, in the order they come. A
 * question with no heading carries on in the stage before it.
 */
export function buildStages(
  steps: Step[],
  opts: { sharedBySwitch?: boolean } = {},
): Stage[] {
  const stages: Stage[] = [];
  const byId = new Map<string, Stage>();
  let last: Stage | null = null;
  for (const step of steps) {
    const section = step.section?.trim() || null;
    let stage: Stage | undefined = section ? byId.get(section) : (last ?? byId.get(OTHER_STAGE));
    if (!stage) {
      const id = section ?? OTHER_STAGE;
      const shared = id === SHARED_SECTION;
      const sharedTitle = opts.sharedBySwitch ? SHARED_TITLE_SWITCH : SHARED_TITLE_IDENTICAL;
      const meta = STAGE_META[id];
      stage = {
        id,
        label: shared ? sharedTitle : (meta?.label ?? id),
        title: shared ? sharedTitle : id,
        focus: shared ? "responses" : (meta?.focus ?? null),
        steps: [],
      };
      byId.set(id, stage);
      stages.push(stage);
    }
    stage.steps.push(step);
    last = stage;
  }
  return stages;
}

/** A question holds an answer. */
export const stepAnswered = (s: Step): boolean => s.value !== null && s.value !== undefined;

/** A question holds an answer and nothing more is owed on it. */
export const stepSettled = (s: Step): boolean => stepAnswered(s) && !s.reasonNeeded;

/** How far a stage is: nothing answered, some of it, or everything it needs. */
export function stageState(stage: Stage): StageState {
  if (!stage.steps.some(stepAnswered)) return "todo";
  const allThere = stage.steps.every((s) => stepSettled(s) || (s.optional && !stepAnswered(s)));
  return allThere ? "done" : "partly";
}

/** How many questions of a stage hold an answer. */
export const answeredCount = (stage: Stage): number => stage.steps.filter(stepAnswered).length;

/** The stage a case opens on: the first one with something left, or the review once nothing is. */
export function firstUnfinishedStage(stages: Stage[]): string {
  return stages.find((st) => stageState(st) !== "done")?.id ?? REVIEW_STAGE;
}

/** The stage the main button moves on to. After the last stage comes the review. */
export function nextStageId(stages: Stage[], current: string): string {
  const i = stages.findIndex((st) => st.id === current);
  if (i < 0 || i === stages.length - 1) return REVIEW_STAGE;
  return stages[i + 1].id;
}

/** The stage Back goes to, or null on the first one. */
export function prevStageId(stages: Stage[], current: string): string | null {
  if (current === REVIEW_STAGE) return stages[stages.length - 1]?.id ?? null;
  const i = stages.findIndex((st) => st.id === current);
  return i > 0 ? stages[i - 1].id : null;
}

/** The part of the ticket the open stage is about. */
export function focusOf(stages: Stage[], current: string): StageFocus {
  return stages.find((st) => st.id === current)?.focus ?? null;
}

/** The first question of a stage still waiting for an answer, which a number key answers. */
export function nextOpenStep(stage: Stage): Step | null {
  return stage.steps.find((s) => !stepAnswered(s)) ?? null;
}

export type LeftOver = {
  stage: Stage;
  step: Step;
  /** An answer is there but the words it needs are not. */
  needsWords: boolean;
};

/** Every question the review still lists: unanswered ones that are not optional, and answers missing their words. */
export function leftOver(stages: Stage[]): LeftOver[] {
  const out: LeftOver[] = [];
  for (const stage of stages)
    for (const step of stage.steps) {
      if (stepSettled(step)) continue;
      if (!stepAnswered(step) && step.optional) continue;
      out.push({ stage, step, needsWords: stepAnswered(step) });
    }
  return out;
}

const PREFIX = /^\s*(?:Response(?:\s*[12])?\s*[–-]|Summarized query\s*:)\s*/i;

/**
 * A question's name without the part its stage already says: "Response 1 –
 * Clinical accuracy" reads "Clinical accuracy" under Response 1.
 */
export function shortQuestionTitle(name: string): string {
  const rest = name.replace(PREFIX, "").trim();
  if (!rest) return name.trim();
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/**
 * The stage to show for what the page asks for. The page asks for nothing when
 * a case has just been opened, which starts it on its first stage with anything
 * left. A stage it names can also be gone, when the two responses were merged
 * into one stage or split back into two: the reader stays on the responses.
 */
export function resolveStage(stages: Stage[], wanted: string | null): string {
  if (wanted === REVIEW_STAGE) return REVIEW_STAGE;
  if (wanted !== null) {
    if (stages.some((st) => st.id === wanted)) return wanted;
    const responses =
      stages.find((st) => st.focus === "responses") ??
      stages.find((st) => st.focus === "response-1");
    if (responses) return responses.id;
  }
  return firstUnfinishedStage(stages);
}
