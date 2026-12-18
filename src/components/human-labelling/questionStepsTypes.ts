import type { TicketHelp } from "@/lib/ticketHelp";

/** One answer a rater can pick: its words, an optional rubric line and its own colour. */
export type StepOption = {
  value: boolean | number;
  label: string;
  description?: string | null;
  /** Hex colour authored on the rubric row, if any. */
  color?: string | null;
};

export type ReasoningMode = "optional" | "required" | "hidden";

/** One question of the list, already worked out by the page. */
export type Step = {
  /** The answer's key in the page's fields (item and evaluator together). */
  key: string;
  uuid: string;
  name: string;
  description?: string | null;
  /** Heading shown above this question when it differs from the previous question's. */
  section?: string | null;
  options: StepOption[];
  value?: boolean | number | null;
  comment: string;
  reasoningMode: ReasoningMode;
  /** Wording of the comment box when a question asks for something more specific than a reason. */
  reasonLabel?: string;
  reasonPlaceholder?: string;
  /** The line under an empty required box. */
  reasonNeededText?: string;
  /** An answer is saved but the reason that is required is still empty. */
  reasonNeeded: boolean;
  /** The question was left blank when Next case was pressed: drawn red. */
  missing: boolean;
  optional: boolean;
  help?: TicketHelp | null;
};

export type SaveStatus = "idle" | "saving" | "saved" | "error";

export type QuestionStepsProps = {
  steps: Step[];
  /** The one question open, or null when every row is folded. */
  currentKey: string | null;
  status: SaveStatus;
  onOpen: (key: string) => void;
  /** A picked value, or null when the picked option was tapped again to clear it. */
  onPick: (key: string, value: boolean | number | null) => void;
  onComment: (key: string, text: string) => void;
  onRetry: () => void;
  /** Moves to the next case. Shown once every question is answered. */
  onNextCase?: () => void;
  /** Every question was already answered when the case was opened: the end block says it is saved. */
  completedOnOpen?: boolean;
};
