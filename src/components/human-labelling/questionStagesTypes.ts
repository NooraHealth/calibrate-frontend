import type { ReactNode } from "react";
import type { Step } from "@/components/human-labelling/questionStepsTypes";

/**
 * The part of the ticket a stage of the review is about. The reading pane
 * scrolls to it and marks it while that stage is open. Null when the questions
 * of a stage are not about one part of the ticket.
 */
export type StageFocus =
  | "message"
  | "summary"
  | "response-1"
  | "response-2"
  | "responses"
  | "compare"
  | null;

/** One stage of a case: a few questions about the same part of the ticket, answered together. */
export type Stage = {
  /** Stable for the life of the case: the heading the questions sit under. */
  id: string;
  /** The short name in the row of stages, such as "Message". */
  label: string;
  /** The heading above the questions, such as "The user's message". */
  title: string;
  focus: StageFocus;
  steps: Step[];
};

export type StageState = "todo" | "partly" | "done";

/** The id of the view after the last stage, which lists what is left and moves on. */
export const REVIEW_STAGE = "__review__";

/** The switch that makes one review apply to both responses. */
export type MergeSwitch = {
  on: boolean;
  onChange: (on: boolean) => void;
};

export type QuestionStagesProps = {
  stages: Stage[];
  /** The id of the open stage, or `REVIEW_STAGE`. An id no stage has opens the first stage. */
  current: string;
  onCurrent: (id: string) => void;
  /** A picked value, or null when the picked answer was tapped again to clear it. */
  onPick: (key: string, value: boolean | number | null) => void;
  onComment: (key: string, text: string) => void;
  /** Moves to the next case. Absent on the last case, where a line says so in place of the main button. */
  onNextCase?: () => void;
  /** The summary the Summary stage asks about, drawn above its questions. */
  summaryCard?: ReactNode;
  /** Drawn on the stages about the responses. Null or absent when the choice is not offered. */
  merge?: MergeSwitch | null;
  /** Said on the one stage that stands for both responses, such as why there is only one. */
  sharedNote?: string | null;
  /** The quiet links at the bottom of every stage: a comment on the case, and the flag. */
  extras?: ReactNode;
  /** The ticket is flagged: a line at the top says the questions are optional. */
  flagged?: boolean;
};
