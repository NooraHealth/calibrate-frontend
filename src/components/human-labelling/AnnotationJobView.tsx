"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentProps, CSSProperties } from "react";
import { ResizeHandle } from "@/components/test-results/shared";
import { useSavedColumnWidth } from "@/hooks/useSavedColumnWidth";
import confetti from "canvas-confetti";
import { publicFetch } from "@/lib/publicFetch";
import { evaluatorFitsItem } from "@/lib/labellingItem";
import { EvaluatorVerdictCard } from "@/components/EvaluatorVerdictCard";
import { Tooltip } from "@/components/Tooltip";
import { ConfirmDialog, ErrorNote, type MetadataEntry } from "@/components/ui";
import { hasItemDetails, ItemDetailsBlock } from "./ItemDetailsBlock";
import { JobInfoButton } from "./JobInfoButton";
import { LabellingJobIntro } from "./LabellingJobIntro";
import { isTourActive, runTour, stopTour } from "@/lib/onboarding/engine";
import { hasSeenTour, markTourSeen } from "@/lib/onboarding/state";
import {
  buildLabellingJobTour,
  labellingJobTourId,
  type LabellingJobKind,
} from "@/lib/onboarding/tours/labellingJob";
import { ArrowDownIcon } from "@/components/icons";
import { useDialogNavKeys } from "@/hooks/useDialogNavKeys";
import { useUnsavedChangesPrompt } from "@/hooks/useUnsavedChangesPrompt";
import {
  applyDraft,
  readAnswerDraft,
  unsavedDraft,
  writeAnswerDraft,
} from "@/lib/answerDraft";
import { JobItemColumns } from "./JobItemColumns";
import { ProgressBand } from "./ProgressBand";
import { useMilestoneToasts } from "@/hooks/useMilestoneToasts";
import {
  getBinaryColor,
  getBinaryDescription,
  getBinaryLabel,
  toRatingScale,
} from "@/lib/binaryLabels";
import { LlmItemPane } from "./item-panes/LlmItemPane";
import { LlmGeneralItemPane } from "./item-panes/LlmGeneralItemPane";
import { Section } from "./item-panes/shared";
import { ConversationItemPane } from "./item-panes/ConversationItemPane";
import { TicketItemPane } from "./item-panes/TicketItemPane";
import type { TicketNav } from "./item-panes/TicketBand";
import {
  NO_FLAG,
  flagReady,
  sameFlag,
  type CannotRateValue,
} from "./CannotRateBlock";
import {
  isTicketPayload,
  rubricTaskTitle,
  ticketLandsOnOpened,
  ticketPanelNotes,
  ticketRowSummary,
  parseTicket,
  responsesAreIdentical,
  responseNotes,
  ticketTitle,
} from "@/lib/ticketView";
import type { CaseRow } from "./TicketCaseList";
import { NO_CASE_FILTERS, filterCases, type CaseFilters } from "@/lib/caseFilters";
import { ticketHelpFor } from "@/lib/ticketHelp";
import { QuestionHelp } from "./QuestionHelp";
import { QuestionStages } from "./QuestionStages";
import {
  REVIEW_STAGE,
  type MergeSwitch,
  type Stage,
  type StageFocus,
} from "./questionStagesTypes";
import type { SaveStatus } from "./questionStepsTypes";
import { buildSteps, stepOptions } from "@/lib/questionSteps";
import { buildStages, focusOf, resolveStage } from "@/lib/questionStages";
import { summaryNotes } from "./item-panes/TicketInfoTabs";
import { ReviewTopBar } from "./ReviewTopBar";
import { CaseDrawer } from "./CaseDrawer";
import { CaseExtras } from "./CaseExtras";
import { SummaryCard } from "./SummaryCard";
import {
  SAME_RESPONSE_NOTE,
  planIdentical,
  type IdenticalPlan,
  sameResponseOption,
  sharedDescription,
  sharedQuestionName,
} from "@/lib/identicalResponses";
import {
  planSimilarOff,
  planSimilarOn,
  similarFromAnswers,
} from "./similarAnswers";
import { SIMILAR_RESPONSE_NOTE } from "@/lib/similarResponses";
import { isSymptomsQuestion, reasoningModeFor } from "@/lib/symptomsQuestion";
import { useTicketDensity, type TicketDensity } from "@/hooks/useTicketDensity";
import { NOORA_DISPLAY, NOORA_FILLED, NOORA_TONAL } from "./noora";
import { ToolCallItemPane } from "./item-panes/ToolCallItemPane";
import { SttItemPane } from "./item-panes/SttItemPane";
import { TtsItemPane } from "./item-panes/TtsItemPane";
import {
  ItemValueFilter,
  matchesAllValueFilters,
  usableValueFilters,
  valueFilterEvaluators,
  type ValueFilter,
} from "./ItemValueFilter";
import {
  ITEM_PARAM,
  readUrlParam,
  useUrlValueFilters,
  writeUrlParam,
} from "./valueFilterUrl";
import { scheduleScrollToFirstFieldError } from "./scrollToFieldError";
import type { ReasoningMode } from "./AssignAnnotatorsDialog";
import type { ReviewItem } from "./SendForReviewFlow";
import { buildJobHumanScoreCards, readSavedValue } from "./jobHumanScores";
import type { EvaluatorScoreCard } from "./EvaluatorScoreCards";

function fireConfetti() {
  if (typeof window === "undefined") return;
  const burst = (originX: number) => {
    confetti({
      particleCount: 80,
      spread: 70,
      startVelocity: 45,
      origin: { x: originX, y: 0.7 },
      colors: ["#22c55e", "#3b82f6", "#a855f7", "#f59e0b", "#ef4444"],
    });
  };
  burst(0.2);
  burst(0.5);
  burst(0.8);
  setTimeout(() => burst(0.5), 250);
}

type Job = {
  uuid: string;
  status: "pending" | "in_progress" | "completed";
  created_at: string;
  completed_at: string | null;
  /** Backend marks the read-only viewer link state on completed jobs. */
  is_public?: boolean;
  view_token?: string | null;
  /** Whether the per-item comments box is offered to the annotator.
   * Absent means true, which is how every job created before this behaves. */
  comments_enabled?: boolean;
};

type Annotator = { uuid: string; name: string };

export type Task = {
  uuid: string;
  name: string;
  type: "llm" | "llm-general" | "stt" | "tts" | "conversation";
  description: string | null;
};

type Evaluator = {
  uuid: string;
  name: string;
  description: string | null;
  evaluator_type: string;
  output_type: "binary" | "rating" | string;
  /** When true the annotator may leave this one blank and still submit.
   * Frozen on the job at creation time; absent means required. */
  is_optional?: boolean;
  /** How this label's reasoning box behaves for the annotator. Resolved by the
   * backend: the label's own value, or the job's value on older jobs. */
  reasoning_mode?: ReasoningMode;
  // Rating bounds returned by the backend (null/absent for binary
  // evaluators). Threaded into EvaluatorVerdictCard so the rating
  // buttons render `scale_min..scale_max` instead of the default 1..5.
  scale_min?: number | null;
  scale_max?: number | null;
  // Full version output_config returned by the backend. For binary
  // evaluators the two entries (value: true / value: false) carry the
  // custom labels and per-level rubric descriptions; for rating
  // evaluators the entries carry the per-level rubric. Optional —
  // legacy rows may omit it entirely.
  output_config?: {
    scale?: {
      value: boolean | number | string;
      name?: string | null;
      description?: string | null;
      color?: string | null;
    }[];
  } | null;
};

export type Item = {
  id: number;
  uuid: string;
  task_id: string;
  payload: Record<string, unknown> | unknown;
  created_at: string;
  deleted_at: string | null;
  /** True when this row's answer was a tool call rather than a written
   * reply. Set by the backend; absent on an older response. */
  is_tool_call?: boolean;
  metadata?: MetadataEntry[] | null;
};

type Annotation = {
  uuid: string;
  job_id: string;
  item_id: string;
  evaluator_id: string | null;
  value: { value?: unknown; comment?: unknown } | unknown;
  created_at: string;
  updated_at: string;
};

type JobResponse = {
  job: Job;
  annotator: Annotator;
  task: Task;
  evaluators: Evaluator[];
  items: Item[];
  annotations: Annotation[];
  /** True when fetched via the read-only viewer token; false on the annotator route. */
  read_only?: boolean;
};

type LoadState =
  | { status: "loading" }
  | { status: "ok"; data: JobResponse }
  | { status: "not_found" }
  | { status: "error"; message: string };

/** Where the review page keeps the width of its questions column. */
const REVIEW_COLUMN_KEY = "calibrate:review-questions-width";

type FieldKey = string;
type FieldValue = { value: unknown; comment: string };

function fieldKey(itemId: string, evaluatorId: string): FieldKey {
  return `${itemId}:${evaluatorId}`;
}

/** The evaluators that apply to one row. The cards, the "is this row
 * finished?" checks and the submit guard all ask here, so they cannot disagree. */
function evaluatorsForItem(
  evaluators: Evaluator[],
  item: { is_tool_call?: boolean } | null | undefined,
): Evaluator[] {
  return evaluators.filter((ev) =>
    evaluatorFitsItem(ev.evaluator_type, item?.is_tool_call === true),
  );
}

/** The evaluators an annotator must answer before an item counts as done.
 * Everything that asks "is this item finished?" goes through here. */
function requiredOnly(evaluators: Evaluator[]): Evaluator[] {
  return evaluators.filter((ev) => ev.is_optional !== true);
}

function hasFieldValue(f?: FieldValue): boolean {
  return !!f && f.value !== undefined && f.value !== null && f.value !== "";
}

function GreenBar({
  label,
  done,
  total,
  className,
}: {
  label: string;
  done: number;
  total: number;
  className: string;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      className={`bg-muted ${className}`}
    >
      <div
        className="h-full bg-green-500 noora:bg-success transition-[width] duration-300"
        style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }}
      />
    </div>
  );
}

/** Which intro a job gets. Tool-call items are not a kind of task of their own,
 *  so a job counts as one only when every item is a tool call. */
function introKind(data: JobResponse): LabellingJobKind {
  if (
    data.items.length > 0 &&
    data.items.every((it) => it.is_tool_call === true)
  )
    return "tool-call";
  const type = data.task.type;
  if (type === "conversation" && data.items.some((it) => isTicketPayload(it.payload)))
    return "ticket";
  return type === "conversation" ||
    type === "llm-general" ||
    type === "stt" ||
    type === "tts"
    ? type
    : "llm";
}

function drawableOutputType(ev: Evaluator): "binary" | "rating" | null {
  return ev.output_type === "binary" || ev.output_type === "rating"
    ? ev.output_type
    : null;
}

function readSavedComment(v: unknown): string {
  if (v && typeof v === "object") {
    const obj = v as Record<string, unknown>;
    if ("reasoning" in obj && typeof obj.reasoning === "string") {
      return obj.reasoning as string;
    }
    if ("comment" in obj && typeof obj.comment === "string") {
      return obj.comment as string;
    }
  }
  return "";
}

/** What the row-level entry says about a ticket flagged as wrong or impossible to rate. */
function readSavedFlag(v: unknown): CannotRateValue {
  if (v && typeof v === "object") {
    const obj = v as Record<string, unknown>;
    if (obj.cannot_rate === true) {
      return {
        on: true,
        reason:
          typeof obj.cannot_rate_reason === "string"
            ? obj.cannot_rate_reason
            : "",
      };
    }
  }
  return NO_FLAG;
}

export type AnnotationJobMode = "public" | "admin" | "public-readonly";

export type AnnotationJobMeta = {
  task: { uuid: string; name: string; type: string };
  annotator: { uuid: string; name: string };
  jobStatus: "pending" | "in_progress" | "completed";
  evaluators: { uuid: string; name: string }[];
  /** One card per evaluator the annotator scored, for the read-only pages. */
  humanScores: EvaluatorScoreCard[];
  /** Job UUID + share state, threaded through so the admin wrapper can render
   * the visibility toggle for the read-only viewer link. */
  job: {
    uuid: string;
    is_public: boolean;
    view_token: string | null;
  };
};

/**
 * Shared status-pill styling for annotation jobs. Both the admin job page
 * and the public read-only viewer render the same pill — keep the colour
 * map + label here so they don't drift.
 */
export function jobStatusPillClass(
  status: AnnotationJobMeta["jobStatus"],
): string {
  switch (status) {
    case "completed":
      return "border-green-200 bg-green-100 text-green-700 dark:border-green-500/30 dark:bg-green-500/20 dark:text-green-400";
    case "in_progress":
      return "border-yellow-200 bg-yellow-100 text-yellow-700 dark:border-yellow-500/30 dark:bg-yellow-500/20 dark:text-yellow-400";
    default:
      return "border-gray-200 bg-gray-100 text-gray-700 dark:border-gray-500/30 dark:bg-gray-500/20 dark:text-gray-300";
  }
}

export function jobStatusLabel(status: AnnotationJobMeta["jobStatus"]): string {
  if (status === "in_progress") return "In progress";
  if (status === "completed") return "Completed";
  return "Pending";
}

/** Stable empty lists so the visible-items memo doesn't rerun while loading. */
const NO_ITEMS: Item[] = [];
const NO_EVALUATORS: Evaluator[] = [];

// How each item in the item list reads, by its state.
type ItemListStatus = "completed" | "in progress";
const ITEM_LIST_STATUS_TEXT: Record<ItemListStatus, string> = {
  completed: "Completed",
  "in progress": "In progress",
};
const ITEM_LIST_STATUS_CLASS: Record<ItemListStatus, string> = {
  completed:
    "border-blue-200 bg-blue-100 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/20 dark:text-blue-400 noora:border-transparent noora:bg-tertiary-container noora:text-on-tertiary-container",
  "in progress":
    "border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-400 noora:border-transparent noora:bg-warning-container noora:text-on-warning-container",
};

/** The ticket's full ID, which is the name its item is stored under. Empty when the item has none. */
function ticketIdOf(payload: unknown): string {
  const name = (payload as { name?: unknown } | null | undefined)?.name;
  return typeof name === "string" ? name : "";
}

export function AnnotationJobView({
  token,
  mode,
  fillViewport = true,
  onLoaded,
  onVisibleItemsChange,
}: {
  token: string;
  mode: AnnotationJobMode;
  /** Use min-h-screen on the outer wrapper. Set false when embedded in AppLayout. */
  fillViewport?: boolean;
  /** Called once the job data is fetched. Useful for the admin wrapper to render task/annotator info above the card. */
  onLoaded?: (meta: AnnotationJobMeta) => void;
  /**
   * Called with the items the filters leave visible, so a signed-in page can
   * offer to send exactly those for review. Only those pages pass it, so the
   * annotator links that anyone can open never act on it.
   */
  onVisibleItemsChange?: (items: ReviewItem[]) => void;
}) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [currentIndex, setCurrentIndex] = useState(0);
  const [fields, setFields] = useState<Record<FieldKey, FieldValue>>({});
  // What the server holds for each label, so an edit or a removal on screen
  // can be told apart from what was saved.
  const [saved, setSaved] = useState<Record<FieldKey, FieldValue>>({});
  // Per-item free-text comments, stored against the `evaluator_id IS NULL`
  // slot for each (job, item). `itemComments` holds the current editor
  // value; `savedComments` snapshots what the server has so we only POST
  // when it actually changed.
  const [itemComments, setItemComments] = useState<Record<string, string>>({});
  const [savedComments, setSavedComments] = useState<Record<string, string>>(
    {},
  );
  // Tickets flagged as wrong or impossible to rate, kept on the row-level
  // entry beside the comment. `itemFlags` is what is on screen; `savedFlags`
  // is what the server holds.
  const [itemFlags, setItemFlags] = useState<Record<string, CannotRateValue>>(
    {},
  );
  const [savedFlags, setSavedFlags] = useState<
    Record<string, CannotRateValue>
  >({});
  const [submitting, setSubmitting] = useState(false);
  const [topError, setTopError] = useState<string | null>(null);
  // Admin-only "show items scored X" filter over the annotator's answers.
  // Kept in the address bar so a reload keeps the same filters on.
  const [valueFilters, setValueFilters] = useUrlValueFilters();
  // The job whose unsaved answers are kept in this browser (a ticket job a
  // labeller answers), or null when nothing is kept. Set once the job is read,
  // so the empty form before that never wipes a draft.
  const [draftJob, setDraftJob] = useState<string | null>(null);

  const isReadOnlyMode = mode === "admin" || mode === "public-readonly";
  // The filter is for whoever owns the task reviewing what came back. It is
  // deliberately NOT keyed off `isReadOnlyMode`, which also covers the
  // shared read-only link — that viewer gets the job as it was labelled,
  // with no controls of their own. It also waits for the first label,
  // since there is nothing to filter by on a job nobody has started.
  const canFilterByValue = mode === "admin" && Object.keys(saved).length > 0;

  const initialise = useCallback(
    (data: JobResponse) => {
      const next: Record<FieldKey, FieldValue> = {};
      const savedNow: Record<FieldKey, FieldValue> = {};
      const comments: Record<string, string> = {};
      const flags: Record<string, CannotRateValue> = {};
      for (const a of data.annotations) {
        if (!a.evaluator_id) {
          const c = readSavedComment(a.value);
          if (c) comments[a.item_id] = c;
          const flag = readSavedFlag(a.value);
          if (flag.on) flags[a.item_id] = flag;
          continue;
        }
        const value = readSavedValue(a.value);
        // A row saved with no value is an old blank answer: not answered.
        if (value === null || value === undefined) continue;
        const k = fieldKey(a.item_id, a.evaluator_id);
        next[k] = { value, comment: readSavedComment(a.value) };
        savedNow[k] = next[k];
      }
      // Answers typed and not saved before the page closed come back on top of
      // what the server holds, for ticket jobs only.
      const keepsDraft =
        mode !== "admin" &&
        mode !== "public-readonly" &&
        data.items.some((it) => isTicketPayload(it.payload));
      const restored = keepsDraft
        ? applyDraft(next, comments, readAnswerDraft(data.job.uuid))
        : { fields: next, comments };
      setFields(restored.fields);
      setSaved(savedNow);
      setItemComments(restored.comments);
      setSavedComments(comments);
      setItemFlags(flags);
      setSavedFlags(flags);
      setDraftJob(keepsDraft ? data.job.uuid : null);

      // A reload or a shared link names the item that was open; honour that
      // over either default below, in every mode.
      const urlItemId = readUrlParam(ITEM_PARAM);
      const fromUrl = urlItemId
        ? data.items.findIndex((it) => it.uuid === urlItemId)
        : -1;
      if (fromUrl >= 0) {
        setCurrentIndex(fromUrl);
        return;
      }

      // Read-only views (admin, public-readonly) always start on the first
      // item — they're reviewing what's been labelled, not picking up where
      // the annotator left off. Write mode jumps to the first item that
      // still has at least one unlabelled evaluator.
      if (isReadOnlyMode) {
        setCurrentIndex(0);
        return;
      }
      const firstIncomplete = data.items.findIndex((it) =>
        requiredOnly(evaluatorsForItem(data.evaluators, it)).some(
          (ev) => !(fieldKey(it.uuid, ev.uuid) in savedNow),
        ),
      );
      setCurrentIndex(firstIncomplete >= 0 ? firstIncomplete : 0);
    },
    [isReadOnlyMode, mode],
  );
  // What is typed and not saved is kept in this browser as it changes.
  useEffect(() => {
    if (!draftJob) return;
    writeAnswerDraft(
      draftJob,
      unsavedDraft(fields, saved, itemComments, savedComments),
    );
  }, [draftJob, fields, saved, itemComments, savedComments]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    // The viewer-token endpoint is mounted under …/jobs/view/{token}; the
    // annotator's own (read+write) endpoint stays at …/jobs/{token}.
    const fetchPath =
      mode === "public-readonly"
        ? `/public/annotation-jobs/view/${encodeURIComponent(token)}`
        : `/public/annotation-jobs/${encodeURIComponent(token)}`;
    const run = async () => {
      const result = await publicFetch<JobResponse>(fetchPath);
      if (cancelled) return;
      if (!result.ok) {
        if (result.status === 404) setState({ status: "not_found" });
        else
          setState({
            status: "error",
            message: `Request failed (${result.status})`,
          });
        return;
      }
      initialise(result.data);
      setState({ status: "ok", data: result.data });
      onLoaded?.({
        task: {
          uuid: result.data.task.uuid,
          name: result.data.task.name,
          type: result.data.task.type,
        },
        annotator: {
          uuid: result.data.annotator.uuid,
          name: result.data.annotator.name,
        },
        jobStatus: result.data.job.status,
        evaluators: result.data.evaluators.map((e) => ({
          uuid: e.uuid,
          name: e.name,
        })),
        humanScores: buildJobHumanScoreCards(
          result.data.evaluators,
          result.data.annotations,
        ),
        job: {
          uuid: result.data.job.uuid,
          is_public: result.data.job.is_public ?? false,
          view_token: result.data.job.view_token ?? null,
        },
      });
    };
    run().catch((err) => {
      if (!cancelled)
        setState({
          status: "error",
          message: err instanceof Error ? err.message : "Network error",
        });
    });
    return () => {
      cancelled = true;
    };
  }, [token, initialise, onLoaded]);

  // A filter change always lands the viewer on the first matching item.
  const handleValueFilterChange = useCallback(
    (next: ValueFilter[]) => {
      setValueFilters(next);
      setCurrentIndex(0);
    },
    [setValueFilters],
  );

  const allItems = state.status === "ok" ? state.data.items : NO_ITEMS;
  const allEvaluators =
    state.status === "ok" ? state.data.evaluators : NO_EVALUATORS;
  // Only the items the annotator scored one of the picked values. An item
  // with no answer for that evaluator never matches.
  const visibleItems = useMemo(() => {
    if (
      !canFilterByValue ||
      usableValueFilters(valueFilters, allEvaluators).length === 0
    ) {
      return allItems;
    }
    const scoresFor = (itemUuid: string, evaluatorId: string) => [
      fields[fieldKey(itemUuid, evaluatorId)]?.value,
    ];
    return allItems.filter((it) =>
      matchesAllValueFilters(it.uuid, valueFilters, allEvaluators, scoresFor),
    );
  }, [allItems, allEvaluators, fields, canFilterByValue, valueFilters]);

  // Report the filtered list up so a signed-in page can offer to send exactly
  // those items for review. The list is rebuilt whenever an answer changes,
  // which would re-render the page around us on every keystroke, so only
  // report when the items themselves actually differ.
  const reportedItemsRef = useRef<string>("");
  useEffect(() => {
    const key = visibleItems.map((it) => it.uuid).join(",");
    if (key === reportedItemsRef.current) return;
    reportedItemsRef.current = key;
    onVisibleItemsChange?.(visibleItems);
  }, [visibleItems, onVisibleItemsChange]);

  const wrapperClass = fillViewport
    ? "h-screen bg-background text-foreground flex flex-col overflow-hidden"
    : "flex flex-col flex-1 min-h-0";

  if (state.status === "loading") {
    return (
      <div className={`${wrapperClass} items-center justify-center p-6`}>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
          Loading
        </div>
      </div>
    );
  }

  if (state.status === "not_found") {
    return (
      <div className={`${wrapperClass} items-center justify-center p-6`}>
        <div className="max-w-md w-full text-center space-y-3">
          <h1 className="text-lg font-semibold">This link does not work</h1>
          <p className="text-sm text-muted-foreground">
            It is either wrong, or it has been removed.
          </p>
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className={`${wrapperClass} items-center justify-center p-6`}>
        <div className="max-w-md w-full text-center space-y-2">
          <h1 className="text-lg font-semibold">Something went wrong</h1>
          <p className="text-sm text-muted-foreground">{state.message}</p>
        </div>
      </div>
    );
  }

  const { data } = state;
  // Inner view treats `isAdmin` as a generic read-only flag — both the admin
  // wrapper and the public read-only viewer should disable writes.
  const isAdmin = isReadOnlyMode;
  const evaluators = data.evaluators;
  const total = visibleItems.length;
  const safeIndex = Math.min(Math.max(currentIndex, 0), Math.max(total - 1, 0));
  const currentItem = visibleItems[safeIndex];

  return (
    <AnnotateView
      data={data}
      items={visibleItems}
      valueFilters={valueFilters}
      canFilterByValue={canFilterByValue}
      onValueFilterChange={handleValueFilterChange}
      isAdmin={isAdmin}
      currentIndex={safeIndex}
      onJumpTo={setCurrentIndex}
      currentItem={currentItem}
      evaluators={evaluators}
      fields={fields}
      setFields={setFields}
      saved={saved}
      setSaved={setSaved}
      itemComments={itemComments}
      setItemComments={setItemComments}
      savedComments={savedComments}
      setSavedComments={setSavedComments}
      itemFlags={itemFlags}
      setItemFlags={setItemFlags}
      savedFlags={savedFlags}
      setSavedFlags={setSavedFlags}
      submitting={submitting}
      setSubmitting={setSubmitting}
      topError={topError}
      setTopError={setTopError}
      token={token}
      fillViewport={fillViewport}
      onJobUpdate={(job) => setState({ status: "ok", data: { ...data, job } })}
    />
  );
}

type ViewProps = {
  data: JobResponse;
  /** The items to show — `data.items` unless the admin filter narrowed them. */
  items: Item[];
  valueFilters: ValueFilter[];
  /** Admin view only — the shared read-only link gets no filter. */
  canFilterByValue: boolean;
  onValueFilterChange: (next: ValueFilter[]) => void;
  isAdmin: boolean;
  fillViewport: boolean;
  currentIndex: number;
  onJumpTo: (i: number) => void;
  currentItem: Item;
  evaluators: Evaluator[];
  fields: Record<FieldKey, FieldValue>;
  setFields: React.Dispatch<React.SetStateAction<Record<FieldKey, FieldValue>>>;
  saved: Record<FieldKey, FieldValue>;
  setSaved: React.Dispatch<React.SetStateAction<Record<FieldKey, FieldValue>>>;
  itemComments: Record<string, string>;
  setItemComments: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  savedComments: Record<string, string>;
  setSavedComments: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  itemFlags: Record<string, CannotRateValue>;
  setItemFlags: React.Dispatch<
    React.SetStateAction<Record<string, CannotRateValue>>
  >;
  savedFlags: Record<string, CannotRateValue>;
  setSavedFlags: React.Dispatch<
    React.SetStateAction<Record<string, CannotRateValue>>
  >;
  submitting: boolean;
  setSubmitting: (b: boolean) => void;
  topError: string | null;
  setTopError: (s: string | null) => void;
  token: string;
  onJobUpdate: (job: Job) => void;
};

function AnnotateView({
  data,
  items,
  valueFilters,
  canFilterByValue,
  onValueFilterChange,
  isAdmin,
  fillViewport,
  currentIndex,
  onJumpTo,
  currentItem,
  evaluators,
  fields,
  setFields,
  saved,
  setSaved,
  itemComments,
  setItemComments,
  savedComments,
  setSavedComments,
  itemFlags,
  setItemFlags,
  savedFlags,
  setSavedFlags,
  submitting,
  setSubmitting,
  topError,
  setTopError,
  token,
  onJobUpdate,
}: ViewProps) {
  const total = items.length;
  const isCompleted = data.job.status === "completed";
  // How much room a ticket takes. The Settings menu sets it and the ticket reads
  // it, so it is held here, above both. Only jobs of tickets have the choice.
  const [ticketDensity, setTicketDensity] = useTicketDensity();
  const hasTickets = data.items.some((it) => isTicketPayload(it.payload));
  // A job of tickets saves each answer as it is given, with no Submit button.
  const autosave = hasTickets && !isAdmin;
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  // The list of cases is a drawer the top bar opens.
  const [casesOpen, setCasesOpen] = useState(false);
  // How wide the questions column is on the review page, remembered in this browser.
  const reviewColumns = useSavedColumnWidth(REVIEW_COLUMN_KEY, 32, 22, 60);
  // Which stage of the open case the questions panel is on. Null until the
  // panel has worked out where this case starts (its first stage with anything
  // left), and again whenever another case is opened.
  const [stage, setStage] = useState<string | null>(null);
  const [stageCase, setStageCase] = useState<string | null>(
    currentItem?.uuid ?? null,
  );
  if (stageCase !== (currentItem?.uuid ?? null)) {
    setStageCase(currentItem?.uuid ?? null);
    setStage(null);
  }
  // The part of the ticket that stage is about, which the ticket marks and scrolls to.
  const [stageFocus, setStageFocus] = useState<StageFocus>(null);
  // The reviewer tried to go on from a flagged ticket with no reason written.
  const [flagReasonMissing, setFlagReasonMissing] = useState(false);
  // Answers saved while a required reason is still empty: the case stays
  // unfinished until the reason is written.
  const [reasonPending, setReasonPending] = useState<Set<FieldKey>>(new Set());
  // What was on screen when a save last failed, so the same edit is not retried
  // in a loop; the next change, or Try again, saves again.
  const failedSnapshot = useRef<{ fields: unknown; comments: unknown } | null>(
    null,
  );
  // A job of rubric tickets (candidate responses, a summary or a profile). Only
  // those get the plainer header; Safety Review and every other job keep theirs.
  const hasRubricTickets = data.items.some((it) =>
    ticketLandsOnOpened(it.payload, it.metadata),
  );
  // Frozen on the job. Absent keeps the comments box offered.
  const commentsEnabled = data.job.comments_enabled !== false;
  const filterActive =
    canFilterByValue &&
    usableValueFilters(valueFilters, data.evaluators).length > 0;
  const showValueFilter =
    canFilterByValue && valueFilterEvaluators(data.evaluators).length > 0;
  // 1-based position in the unfiltered list, so a filtered strip still shows
  // each item's real number.
  const originalIndexByUuid = useMemo(
    () => new Map(data.items.map((it, i) => [it.uuid, i + 1])),
    [data.items],
  );

  // Keep the address bar pointed at whichever item is open, from every way
  // of getting there (initial load, Previous/Next, the sidebar, a filter
  // change), so reloading or sharing the link lands back on it.
  useEffect(() => {
    writeUrlParam(ITEM_PARAM, currentItem?.uuid ?? null);
  }, [currentItem?.uuid]);

  const prevStatus = useRef(data.job.status);
  useEffect(() => {
    if (
      !isAdmin &&
      prevStatus.current !== "completed" &&
      data.job.status === "completed"
    ) {
      fireConfetti();
    }
    prevStatus.current = data.job.status;
  }, [data.job.status, isAdmin]);

  // Which evaluators apply depends on the row, so these are looked up by
  // item id rather than held as one list.
  const itemById = useMemo(() => {
    const m = new Map<string, Item>();
    for (const it of data.items) m.set(it.uuid, it);
    return m;
  }, [data.items]);
  // A ticket whose two responses are exactly the same is answered once: the
  // answers on Response 1 are saved for Response 2 as well, and the comparison
  // questions carry a fixed note instead of a choice.
  const identicalByItem = useMemo(() => {
    const m = new Map<string, boolean>();
    if (!hasTickets) return m;
    for (const it of data.items) {
      const t = parseTicket(it.payload, it.metadata);
      m.set(it.uuid, t ? responsesAreIdentical(t) : false);
    }
    return m;
  }, [hasTickets, data.items]);
  // A ticket with both responses that are not the same can still be answered
  // once, when the rater switches that on.
  const similarOfferedByItem = useMemo(() => {
    const m = new Map<string, boolean>();
    if (!hasTickets) return m;
    for (const it of data.items) {
      const t = parseTicket(it.payload, it.metadata);
      if (!t || responsesAreIdentical(t)) continue;
      const labels = responseNotes(t).map((n) => n.label.trim());
      m.set(
        it.uuid,
        labels.includes("Response 1") && labels.includes("Response 2"),
      );
    }
    return m;
  }, [hasTickets, data.items]);
  const identicalPlan = useMemo(() => planIdentical(evaluators), [evaluators]);
  const [similarByItem, setSimilarByItem] = useState<Record<string, boolean>>(
    () =>
      similarFromAnswers(
        fields,
        data.items.map((it) => it.uuid),
        identicalPlan.compare,
      ),
  );
  const [pendingSimilar, setPendingSimilar] = useState<{
    itemId: string;
    next: Record<FieldKey, FieldValue>;
  } | null>(null);
  // The note the comparison questions carry when an item is answered once, or
  // undefined when it is answered as usual.
  const sharedNoteFor = (itemId: string): string | undefined =>
    identicalByItem.get(itemId)
      ? SAME_RESPONSE_NOTE
      : !isAdmin &&
          similarOfferedByItem.get(itemId) &&
          similarByItem[itemId]
        ? SIMILAR_RESPONSE_NOTE
        : undefined;
  // The answer saved on a comparison question when the responses are shared. For two
  // similar responses (not identical ones) a rubric with no "same response" choice
  // falls back to its "Equivalent" choice, so the note can still be saved and the
  // item can be finished.
  const sameOptionFor = (ev: Evaluator, similar = false) => {
    const type = drawableOutputType(ev);
    if (!type) return null;
    const options = stepOptions(ev, type);
    return (
      sameResponseOption(options) ??
      (similar ? (options.find((o) => /^\s*equivalent\s*$/i.test(o.label)) ?? null) : null)
    );
  };
  const evaluatorsFor = useCallback(
    (itemId: string) => evaluatorsForItem(evaluators, itemById.get(itemId)),
    [evaluators, itemById],
  );
  // Optional evaluators may be left blank, so every "is this item finished?"
  // question is asked of the required ones only.
  const requiredEvaluatorsFor = useCallback(
    (itemId: string) =>
      requiredOnly(evaluatorsFor(itemId)).filter(
        (ev) =>
          !(
            sharedNoteFor(itemId) &&
            identicalPlan.compare.includes(ev.uuid) &&
            !sameOptionFor(ev, sharedNoteFor(itemId) === SIMILAR_RESPONSE_NOTE)
          ),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [evaluatorsFor, identicalByItem, identicalPlan, similarByItem, similarOfferedByItem, isAdmin],
  );

  // Shared answered / dirty checks, so the submit guard, the navigate guard,
  // and the button label all agree on what counts as answered or edited.
  const evaluatorAnswered = (itemId: string, ev: Evaluator) =>
    hasFieldValue(fields[fieldKey(itemId, ev.uuid)]);

  const isSaved = (itemId: string, ev: Evaluator) =>
    fieldKey(itemId, ev.uuid) in saved;
  // The label on screen differs from what the server holds: a new answer,
  // a changed answer or reasoning, or a saved answer that was removed.
  const fieldDirty = (itemId: string, ev: Evaluator) => {
    const k = fieldKey(itemId, ev.uuid);
    const f = fields[k];
    const s = saved[k];
    if (!s) return hasFieldValue(f);
    if (!hasFieldValue(f)) return true;
    return f.value !== s.value || (f.comment ?? "") !== (s.comment ?? "");
  };
  const commentChangedFor = (itemId: string) =>
    (itemComments[itemId] ?? "").trim() !==
    (savedComments[itemId] ?? "").trim();
  const flagFor = (itemId: string) => itemFlags[itemId] ?? NO_FLAG;
  const flagChangedFor = (itemId: string) =>
    !sameFlag(itemFlags[itemId], savedFlags[itemId]);
  const itemDirty = (itemId: string) =>
    evaluatorsFor(itemId).some((ev) => fieldDirty(itemId, ev)) ||
    commentChangedFor(itemId) ||
    flagChangedFor(itemId);

  // A row counts as finished only when every required evaluator is saved,
  // something was actually saved for it (a task whose evaluators are all
  // optional would otherwise read as finished before anyone touched it),
  // and nothing on screen differs from what was saved, so an edited or
  // removed answer leaves the row unfinished until it is saved.
  const itemCompleted = (itemId: string) => {
    // A flagged ticket is finished once the flag and its reason are saved: its
    // questions are optional, and the other answers are not required.
    if (savedFlags[itemId]?.on) {
      return !flagChangedFor(itemId) && !commentChangedFor(itemId);
    }
    const applicable = evaluatorsFor(itemId);
    const savedFor = (ev: Evaluator) => isSaved(itemId, ev);
    if (!requiredEvaluatorsFor(itemId).every(savedFor)) return false;
    if (!applicable.some(savedFor)) return false;
    if (applicable.some((ev) => reasonPending.has(fieldKey(itemId, ev.uuid))))
      return false;
    return !applicable.some((ev) => fieldDirty(itemId, ev));
  };
  // Something changed, and every required evaluator is either answered or
  // was saved before (blank now because the annotator removed it).
  const canSaveItem = (itemId: string) => {
    if (!itemDirty(itemId)) return false;
    // A flagged ticket needs its reason and nothing else.
    if (flagFor(itemId).on) return flagReady(flagFor(itemId));
    return requiredEvaluatorsFor(itemId).every(
      (ev) => evaluatorAnswered(itemId, ev) || isSaved(itemId, ev),
    );
  };
  // How an item reads in the item list: finished, started (some answer on
  // screen, saved or not), or untouched.
  const itemListStatus = (itemId: string): ItemListStatus | null =>
    itemCompleted(itemId)
      ? "completed"
      : flagFor(itemId).on ||
          evaluatorsFor(itemId).some((ev) => evaluatorAnswered(itemId, ev))
        ? "in progress"
        : null;
  // Worked out once per render: the phone list, the desktop list and the
  // count of unfinished items all read it.
  const statusByItem = new Map(
    items.map((it) => [it.uuid, itemListStatus(it.uuid)]),
  );

  // What each case reads as in the ticket list: worked out from the items once,
  // then joined to the live status so answering a case updates its row.
  const caseSummaries = useMemo(
    () =>
      hasTickets
        ? new Map(
            items.map((it) => [it.uuid, ticketRowSummary(it.payload, it.metadata)]),
          )
        : null,
    [hasTickets, items],
  );
  const caseRows: CaseRow[] = (caseSummaries ? items : []).map((it) => {
    const sum = caseSummaries?.get(it.uuid);
    const payload = (it.payload ?? {}) as Record<string, unknown>;
    return {
      uuid: it.uuid,
      position: originalIndexByUuid.get(it.uuid) ?? 0,
      title: ticketTitle(typeof payload.name === "string" ? payload.name : ""),
      ticketId: typeof payload.name === "string" ? payload.name : "",
      status: statusByItem.get(it.uuid) ?? null,
      flagged: flagFor(it.uuid).on,
      preview: sum?.preview ?? "",
      keyword: sum?.keyword ?? "",
      conditionCode: sum?.conditionCode ?? "",
      country: sum?.country ?? "",
      emergency: sum?.emergency ?? false,
      escalated: sum?.escalated ?? false,
      flagOrder: sum?.flagOrder ?? "",
      searchText: sum?.searchText ?? "",
    };
  });

  const skin = hasTickets && !isAdmin;
  // The cases the list, the arrows and the keys move through (ticket jobs only).
  // The open case stays in the list after answering it under a status tab, until
  // another case is opened, so it does not vanish under the reader.
  const [filters, setFilters] = useState<CaseFilters>(NO_CASE_FILTERS);
  const [pinnedUuid, setPinnedUuid] = useState<string | null>(null);
  const openUuid = items[currentIndex]?.uuid ?? null;
  const caseStatusKey = caseRows.map((r) => `${r.uuid}:${r.status}`).join("|");
  const matchingCases = useMemo(
    () => filterCases(caseRows, filters),
    // caseRows is rebuilt every render; it only changes in substance with status.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [caseStatusKey, filters],
  );
  useEffect(() => {
    if (openUuid && matchingCases.some((r) => r.uuid === openUuid)) {
      setPinnedUuid(openUuid);
    }
  }, [openUuid, matchingCases]);
  const shown = useMemo(
    () =>
      openUuid &&
      pinnedUuid === openUuid &&
      filters.status !== "all" &&
      !matchingCases.some((r) => r.uuid === openUuid)
        ? caseRows.filter(
            (r) =>
              r.uuid === openUuid ||
              matchingCases.some((m) => m.uuid === r.uuid),
          )
        : matchingCases,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [matchingCases, openUuid, pinnedUuid, filters.status],
  );

  const itemsDone = items.filter(
    (it) => statusByItem.get(it.uuid) === "completed",
  ).length;
  useMilestoneToasts({
    jobUuid: data.job.uuid,
    done: itemsDone,
    total: items.length,
    enabled: skin,
  });

  // Labels whose reasoning box is empty, marked red after a save was
  // refused. Emptied as soon as the annotator starts typing in one.
  const [missingReasoningKeys, setMissingReasoningKeys] = useState<
    Set<FieldKey>
  >(new Set());
  const evaluatorsPaneRef = useRef<HTMLDivElement | null>(null);
  // Required questions marked red after Submit was pressed without them.
  // Emptied one by one as they are answered, and when the item changes.
  const [missingAnswerKeys, setMissingAnswerKeys] = useState<Set<FieldKey>>(
    new Set(),
  );

  const setField = (key: FieldKey, partial: Partial<FieldValue>) => {
    // Removing an answer empties its reasoning box too.
    if (partial.value === null) partial = { value: null, comment: "" };
    if (partial.value !== undefined && partial.value !== null) {
      setMissingAnswerKeys((prev) => {
        if (!prev.has(key)) return prev;
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
    if (
      partial.value === null ||
      (typeof partial.comment === "string" && partial.comment.trim())
    ) {
      setMissingReasoningKeys((prev) => {
        if (!prev.has(key)) return prev;
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
    const colon = key.indexOf(":");
    const itemId = key.slice(0, colon);
    const evId = key.slice(colon + 1);
    // Symptoms are written only on Yes: moving to No leaves nothing behind.
    const target = evaluators.find((e) => e.uuid === evId);
    if (
      target &&
      isSymptomsQuestion(target.name) &&
      partial.value !== undefined &&
      partial.value !== true
    )
      partial = { ...partial, comment: "" };
    const sharedNote = sharedNoteFor(itemId);
    const mirrorId = sharedNote
      ? identicalPlan.mirrors.get(evId)
      : undefined;
    setFields((prev) => {
      const apply = (k: FieldKey, p: Partial<FieldValue>) => ({
        value: prev[k]?.value,
        comment: prev[k]?.comment ?? "",
        ...p,
      });
      const next = { ...prev, [key]: apply(key, partial) };
      if (mirrorId) {
        // The same answer, and the same reason, for the second response.
        next[fieldKey(itemId, mirrorId)] = apply(
          fieldKey(itemId, mirrorId),
          partial,
        );
        // The comparison questions say the responses cannot be compared.
        for (const cmpId of identicalPlan.compare) {
          const cmp = evaluators.find((e) => e.uuid === cmpId);
          const opt = cmp
            ? sameOptionFor(cmp, sharedNote === SIMILAR_RESPONSE_NOTE)
            : null;
          const k = fieldKey(itemId, cmpId);
          if (opt && !hasFieldValue(prev[k]))
            next[k] = apply(k, { value: opt.value, comment: sharedNote });
        }
      }
      return next;
    });
  };

  const setSimilar = (itemId: string, on: boolean) => {
    if (!on) {
      setSimilarByItem((p) => ({ ...p, [itemId]: false }));
      setFields((prev) => planSimilarOff(prev, itemId, identicalPlan.compare));
      return;
    }
    const { next, replaces } = planSimilarOn(
      fields,
      itemId,
      identicalPlan,
      (cmpId) => {
        const cmp = evaluators.find((e) => e.uuid === cmpId);
        return (cmp ? sameOptionFor(cmp, true) : null)?.value;
      },
    );
    if (replaces) {
      setPendingSimilar({ itemId, next });
      return;
    }
    setSimilarByItem((p) => ({ ...p, [itemId]: true }));
    setFields(next);
  };

  /** Labels on this item that require reasoning, differ from what is saved,
   * and have none. A label that arrived already answered with no reasoning (a
   * bulk upload of existing labels can carry a score alone) is not asked for
   * it unless the annotator changes it: it is not theirs to explain, and
   * asking would leave them unable to save the item at all. */
  const reasoningMissingFor = (itemId: string): FieldKey[] =>
    // A flagged ticket asks for nothing but the reason for the flag.
    flagFor(itemId).on
      ? []
      : evaluatorsFor(itemId)
      .filter((ev) => {
        const f = fields[fieldKey(itemId, ev.uuid)];
        return (
          reasoningModeFor(ev, f?.value) === "required" &&
          fieldDirty(itemId, ev) &&
          hasFieldValue(f) &&
          !(f?.comment ?? "").trim()
        );
      })
      .map((ev) => fieldKey(itemId, ev.uuid));

  // Only a question the page can draw can be gone to.
  const firstUnansweredRequired = (itemId: string) =>
    requiredEvaluatorsFor(itemId)
      .filter(drawableOutputType)
      .find((ev) => !evaluatorAnswered(itemId, ev));
  const scrollToQuestion = (ev: Evaluator, behavior: ScrollBehavior) =>
    document
      .getElementById(`question-${ev.uuid}`)
      ?.scrollIntoView({ behavior, block: "start" });

  // A new item starts from the top of the right column, so its details can be
  // read first. An item already started opens on the first required question
  // left. On a phone the columns are stacked, so the row holding them is what
  // scrolls.
  // A ticket with candidate responses is the exception on both counts: it
  // always opens at the top of the questions, summary card and question 1 in
  // view, never on a question left unanswered; and on a phone the row is left
  // for the ticket itself to scroll to its "Ticket opened" section.
  useEffect(() => {
    const pane = evaluatorsPaneRef.current;
    if (!pane || !currentItem) return;
    const landsOnOpened = ticketLandsOnOpened(
      currentItem.payload,
      currentItem.metadata,
    );
    pane.scrollTop = 0;
    if (!landsOnOpened && pane.parentElement) pane.parentElement.scrollTop = 0;
    setMissingAnswerKeys(new Set());
    setFlagReasonMissing(false);
    if (isAdmin || landsOnOpened) return;
    const started = evaluatorsFor(currentItem.uuid).some((ev) =>
      evaluatorAnswered(currentItem.uuid, ev),
    );
    const next = firstUnansweredRequired(currentItem.uuid);
    if (started && next) scrollToQuestion(next, "auto");
    // Only moving to another item lands the reader, never answering on this one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentItem?.uuid]);

  // Red borders are painted first, then the first one is scrolled into view,
  // the same as the item dialogs do with their invalid fields.
  useEffect(() => {
    if (missingReasoningKeys.size === 0) return;
    return scheduleScrollToFirstFieldError(evaluatorsPaneRef.current);
  }, [missingReasoningKeys]);

  // `advance` controls the auto-jump to the next item. It's true for the
  // explicit "Submit & Next" button, and false when we save silently because
  // the annotator navigated away: there we jump to wherever they clicked,
  // not to the next incomplete item. Returns whether the save succeeded so
  // the caller can decide whether to leave the item.
  const handleSubmitItem = async ({
    advance = true,
    partial = false,
  }: { advance?: boolean; partial?: boolean } = {}): Promise<boolean> => {
    if (isAdmin) return false;
    if (!currentItem || submitting) return false;
    setTopError(null);

    // A flagged ticket is saved only with its reason. Leaving it without one is
    // refused in navigateTo, which marks the box red; the quiet save as the
    // reviewer types just waits.
    const flag = flagFor(currentItem.uuid);
    if (flag.on && !flagReady(flag)) return false;
    setFlagReasonMissing(false);

    // Nothing is sent until every changed label that requires reasoning has
    // it. The boxes go red and the first one is scrolled to, so the
    // annotator is told where to write rather than only that something is
    // wrong.
    // A partial save (each answer of a ticket, as it is given) records the
    // answer anyway and leaves the reason to be added, so nothing is lost.
    const missing = reasoningMissingFor(currentItem.uuid);
    if (missing.length > 0 && !partial) {
      setMissingReasoningKeys(new Set(missing));
      return false;
    }
    setMissingReasoningKeys(new Set());

    const annotationsBody: {
      evaluator_id: string | null;
      value: Record<string, unknown> | null;
    }[] = [];
    const sent: Record<FieldKey, FieldValue> = {};
    const removed: FieldKey[] = [];
    // The row's own evaluators, not the task's whole list: an AI judge that
    // does not apply to this row has no answer and would refuse the save.
    for (const ev of evaluatorsFor(currentItem.uuid)) {
      const k = fieldKey(currentItem.uuid, ev.uuid);
      const f = fields[k];
      if (!hasFieldValue(f)) {
        // A blank answer that was saved before was removed: a null value
        // deletes it. A blank optional evaluator never saved is not sent; a
        // blank required one never saved means there is nothing to save yet.
        if (k in saved) {
          annotationsBody.push({ evaluator_id: ev.uuid, value: null });
          removed.push(k);
          continue;
        }
        if (ev.is_optional === true || partial || flag.on) continue;
        return false;
      }
      annotationsBody.push({
        evaluator_id: ev.uuid,
        value: {
          value: f.value,
          ...(f.comment ? { reasoning: f.comment } : {}),
        },
      });
      sent[k] = { value: f.value, comment: f.comment ?? "" };
    }

    // Item-level free-text comment lives on the `evaluator_id IS NULL`
    // slot. Only send when it actually changed since the last save — the
    // backend overwrites whatever's there, so an unchanged value is wasted
    // work, and we'd erase a saved comment if we sent an empty string for
    // an item that never had one edited.
    const currentComment = (itemComments[currentItem.uuid] ?? "").trim();
    const commentChanged = commentChangedFor(currentItem.uuid);
    // The flag rides on the same entry, so it is sent whole each time: the
    // backend replaces the entry, and leaving the flag out would clear it.
    const flagChanged = flagChangedFor(currentItem.uuid);
    if (commentChanged || flagChanged) {
      annotationsBody.push({
        evaluator_id: null,
        value: {
          comment: currentComment,
          ...(flag.on
            ? { cannot_rate: true, cannot_rate_reason: flag.reason.trim() }
            : {}),
        },
      });
    }
    // Nothing answered and nothing to remove: Submit & Next just moves on.
    if (annotationsBody.length === 0) {
      if (advance && currentIndex < total - 1) onJumpTo(currentIndex + 1);
      return true;
    }

    // Saving an item for the first time moves on to the next one; updating
    // an item that already had answers saved stays on it.
    const firstSave = !evaluatorsFor(currentItem.uuid).some((ev) =>
      isSaved(currentItem.uuid, ev),
    );

    setSubmitting(true);
    if (partial) setSaveStatus("saving");
    try {
      const result = await publicFetch<{
        saved: string[];
        count: number;
        status: Job["status"];
      }>(`/public/annotation-jobs/${encodeURIComponent(token)}/annotations`, {
        method: "POST",
        body: {
          item_id: currentItem.uuid,
          annotations: annotationsBody,
        },
      });
      if (!result.ok) {
        if (partial) {
          failedSnapshot.current = { fields, comments: itemComments };
          setSaveStatus("error");
        } else {
          setTopError(`Save failed (${result.status})`);
        }
        return false;
      }
      if (partial) {
        failedSnapshot.current = null;
        setSaveStatus("saved");
        setReasonPending((prev) => {
          const next = new Set(prev);
          for (const ev of evaluatorsFor(currentItem.uuid)) {
            const k = fieldKey(currentItem.uuid, ev.uuid);
            if (
              k in sent &&
              reasoningModeFor(ev, sent[k].value) === "required" &&
              !sent[k].comment.trim()
            )
              next.add(k);
            else next.delete(k);
          }
          return next;
        });
      }

      const nextSaved = { ...saved, ...sent };
      for (const k of removed) delete nextSaved[k];
      setSaved(nextSaved);
      if (commentChanged || flagChanged) {
        setSavedComments((prev) => ({
          ...prev,
          [currentItem.uuid]: currentComment,
        }));
        setSavedFlags((prev) => ({
          ...prev,
          [currentItem.uuid]: flag.on
            ? { on: true, reason: flag.reason.trim() }
            : NO_FLAG,
        }));
      }

      if (result.data.status === "completed") {
        onJobUpdate({
          ...data.job,
          status: "completed",
          completed_at: data.job.completed_at ?? new Date().toISOString(),
        });
        return true;
      }
      // Removing an answer can reopen a job that was complete.
      if (isCompleted) {
        onJobUpdate({ ...data.job, status: "in_progress", completed_at: null });
      }

      if (advance && firstSave) {
        // Asked of the row's own evaluators, so a tool-call row already
        // answered is not offered again as the next unfinished one.
        const isItemDone = (itemId: string) =>
          flagFor(itemId).on ||
          requiredEvaluatorsFor(itemId).every(
            (ev) => fieldKey(itemId, ev.uuid) in nextSaved,
          );
        const nextIncomplete = items.findIndex(
          (it, i) => i !== currentIndex && !isItemDone(it.uuid),
        );
        if (nextIncomplete >= 0) onJumpTo(nextIncomplete);
        else if (currentIndex < total - 1) onJumpTo(currentIndex + 1);
      }
      return true;
    } catch {
      // The connection dropped. The answers stay on screen and in this
      // browser's draft, and the next change or Try again saves them.
      failedSnapshot.current = { fields, comments: itemComments };
      if (partial) setSaveStatus("error");
      else setTopError("Save failed. Check your connection and try again");
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  // A ticket saves each answer a moment after it is given. A save that failed
  // is not repeated for the same edit; the next change, or Try again, saves.
  useEffect(() => {
    if (!autosave || !currentItem || submitting) return;
    if (!itemDirty(currentItem.uuid)) return;
    const snap = failedSnapshot.current;
    if (snap && snap.fields === fields && snap.comments === itemComments)
      return;
    const timer = setTimeout(() => {
      void handleSubmitItem({ advance: false, partial: true });
    }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fields, itemComments, itemFlags, currentItem?.uuid, submitting, autosave]);

  // Target index the annotator is trying to reach while the current item has
  // changes that will not be saved on the way out. Non-null shows the
  // confirmation overlay.
  const [pendingNav, setPendingNav] = useState<number | null>(null);
  // Why the item cannot be saved, so the warning says the right thing.
  const [pendingNavReason, setPendingNavReason] = useState<
    "unanswered" | "reasoning" | "discard"
  >("unanswered");

  // Every way of leaving the current item (Previous, Next, the index list)
  // routes through here. Only an item with something unsaved on it stops:
  //   - It already had answers saved: ask whether to discard the changes, so
  //     it is never saved without the annotator pressing Update.
  //   - It can be saved (a new, changed or removed answer, with every
  //     required evaluator answered or saved): save it before moving on,
  //     otherwise the annotator believes it is recorded while the admin sees
  //     nothing. A failed save keeps them on the item so the error is visible.
  //   - It cannot be saved yet (a required evaluator still blank, or
  //     reasoning missing): warn before leaving.
  // Puts an item back to what is saved for it.
  const discardChanges = (itemId: string) => {
    const keys = evaluatorsFor(itemId).map((ev) => fieldKey(itemId, ev.uuid));
    setFields((prev) => {
      const next = { ...prev };
      for (const k of keys) {
        if (saved[k]) next[k] = saved[k];
        else delete next[k];
      }
      return next;
    });
    setItemComments((prev) => ({
      ...prev,
      [itemId]: savedComments[itemId] ?? "",
    }));
    setItemFlags((prev) => ({ ...prev, [itemId]: savedFlags[itemId] ?? NO_FLAG }));
    setFlagReasonMissing(false);
    setMissingReasoningKeys((prev) => {
      const next = new Set(prev);
      keys.forEach((k) => next.delete(k));
      return next;
    });
  };

  const navigateTo = async (target: number) => {
    if (target === currentIndex) return;
    // Ignore navigation while a save is in flight so a rapid second click
    // can't race the auto-save's own jump.
    if (submitting) return;
    if (!isAdmin && currentItem) {
      const uuid = currentItem.uuid;
      // A ticket flagged with no reason is not left: the reason is required, so
      // the box goes red and the reviewer stays to write it or untick the flag.
      if (autosave && flagFor(uuid).on && !flagReady(flagFor(uuid))) {
        setFlagReasonMissing(true);
        return;
      }
      if (autosave && itemDirty(uuid)) {
        // Leaving is never blocked on a ticket: what is on screen is saved on
        // the way out, and kept in this browser if that fails.
        await handleSubmitItem({ advance: false, partial: true });
        onJumpTo(target);
        return;
      }
      if (itemDirty(uuid)) {
        if (evaluatorsFor(uuid).some((ev) => isSaved(uuid, ev))) {
          setPendingNavReason("discard");
          setPendingNav(target);
          return;
        }
        // Reasoning is missing, so this item cannot be saved. Offer the
        // leave-without-saving choice rather than refusing to move, which
        // would strand the annotator on an item they cannot finish and
        // cannot leave.
        if (reasoningMissingFor(uuid).length > 0) {
          setPendingNavReason("reasoning");
          setPendingNav(target);
          return;
        }
        if (canSaveItem(uuid)) {
          const ok = await handleSubmitItem({ advance: false });
          if (!ok) return;
          onJumpTo(target);
          return;
        }
        setPendingNavReason("unanswered");
        setPendingNav(target);
        return;
      }
    }
    onJumpTo(target);
  };

  // A labeller's first visit to each job opens on the intro. It is remembered in
  // the browser for that job once skipped or finished, and How this works in the
  // top row opens it again.
  const [introOpen, setIntroOpen] = useState(
    () =>
      !isAdmin &&
      data.items.length > 0 &&
      data.job.status !== "completed" &&
      !hasSeenTour(labellingJobTourId(data.job.uuid)),
  );
  useEffect(() => stopTour, []);
  // The question the walkthrough is showing as answered, to reveal its reason
  // box. It is only drawn that way: nothing goes into the answers.
  const [previewAnswerUuid, setPreviewAnswerUuid] = useState<string | null>(
    null,
  );
  const skipIntro = () => {
    setIntroOpen(false);
    markTourSeen(labellingJobTourId(data.job.uuid), "skipped");
  };
  // The ticket review explains itself on one card: Begin simply closes it.
  const beginReview = () => {
    setIntroOpen(false);
    markTourSeen(labellingJobTourId(data.job.uuid), "completed");
  };
  const startTutorial = () => {
    setIntroOpen(false);
    // Red marks from an earlier Submit would read as part of the walkthrough.
    setMissingAnswerKeys(new Set());
    if (!currentItem) return;
    void runTour(
      buildLabellingJobTour({
        jobUuid: data.job.uuid,
        onPreviewAnswer: setPreviewAnswerUuid,
        kind: currentItem.is_tool_call === true ? "tool-call" : introKind(data),
        hasItemDetails: hasItemDetails(
          currentItem.payload,
          rightColumnMetadata(currentItem),
        ),
        commentsEnabled,
        autosave,
        hasSummary:
          ticketPanelNotes(currentItem.payload, currentItem.metadata).length > 0,
        questions: evaluatorsFor(currentItem.uuid).flatMap((ev) => {
          const outputType = drawableOutputType(ev);
          return outputType
            ? [
                {
                  uuid: ev.uuid,
                  outputType,
                  reasoningMode: reasoningModeFor(ev, undefined),
                  trueLabel: getBinaryLabel(
                    ev.output_config?.scale ?? null,
                    true,
                  ),
                  falseLabel: getBinaryLabel(
                    ev.output_config?.scale ?? null,
                    false,
                  ),
                  scaleMin: ev.scale_min ?? undefined,
                  scaleMax: ev.scale_max ?? undefined,
                },
              ]
            : [];
        }),
      }),
    );
  };

  // Where the open case sits among the cases the filters leave in. Other jobs
  // step through every item, as they always did.
  const shownPos = skin ? shown.findIndex((r) => r.uuid === openUuid) : currentIndex;
  const hasPrevCase = skin ? shownPos > 0 : currentIndex > 0;
  const hasNextCase = skin
    ? shownPos >= 0
      ? shownPos < shown.length - 1
      : shown.length > 0
    : currentIndex < total - 1;
  // The item index of the neighbouring case; with the open case filtered out,
  // Next goes to the first case in the list.
  const neighbourIndex = (dir: -1 | 1) => {
    if (!skin) return currentIndex + dir;
    const target = shownPos >= 0 ? shown[shownPos + dir] : dir > 0 ? shown[0] : undefined;
    return target ? items.findIndex((it) => it.uuid === target.uuid) : currentIndex;
  };
  const stepCase = (dir: -1 | 1) => navigateTo(neighbourIndex(dir));

  // A filter that hides the open case opens the first case it leaves in.
  const handleFiltersChange = (next: CaseFilters) => {
    setFilters(next);
    setPinnedUuid(null);
    const list = filterCases(caseRows, next);
    if (openUuid && list.length > 0 && !list.some((r) => r.uuid === openUuid)) {
      void navigateTo(items.findIndex((it) => it.uuid === list[0].uuid));
    }
  };

  // The arrows belong to the page only while nothing is on top of it.
  useDialogNavKeys({
    isOpen: pendingNav === null && !introOpen && !casesOpen,
    vertical: true,
    // Ticket jobs only: the other kinds of job keep the arrows they had.
    alsoHorizontal: hasTickets,
    hasPrev: hasPrevCase,
    onPrev: () => {
      if (!isTourActive()) stepCase(-1);
    },
    hasNext: hasNextCase,
    onNext: () => {
      if (!isTourActive()) stepCase(1);
    },
  });

  // A job of support tickets wears the Noora Health look; any other job, and the
  // reviewer's own view inside the app, look as they always did.
  // Closing the tab or clicking a link in the app with answers not yet saved asks first.
  const leavePrompt = useUnsavedChangesPrompt(
    skin && !!currentItem && itemDirty(currentItem.uuid),
  );
  const wrapperClass = `${
    fillViewport
      ? "h-screen bg-background text-foreground flex flex-col overflow-hidden"
      : "flex flex-col flex-1 min-h-0"
  }${skin ? " skin-noora" : ""}`;

  const currentItemName = (() => {
    if (!currentItem) return "";
    const p =
      currentItem.payload && typeof currentItem.payload === "object"
        ? (currentItem.payload as Record<string, unknown>)
        : null;
    const name = p && typeof p.name === "string" ? p.name.trim() : "";
    return isTicketPayload(p) ? ticketTitle(name) : name;
  })();

  // The two halves of the page, the same for every kind of job; only how they
  // are laid out differs.
  const itemPane = currentItem ? (
    <ItemPane
      item={currentItem}
      taskType={data.task.type}
      ticketDensity={ticketDensity}
      review={skin ? { focus: stageFocus } : undefined}
      similar={
        !isAdmin && similarOfferedByItem.get(currentItem.uuid)
          ? {
              on: !!similarByItem[currentItem.uuid],
              onChange: (on) => setSimilar(currentItem.uuid, on),
            }
          : undefined
      }
      ticketNav={{
        position: skin ? shownPos + 1 : currentIndex + 1,
        total: skin ? shown.length : total,
        hasPrev: hasPrevCase,
        hasNext: hasNextCase,
        onPrev: () => {
          if (!isTourActive()) void stepCase(-1);
        },
        onNext: () => {
          if (!isTourActive()) void stepCase(1);
        },
        ticketId: ticketIdOf(currentItem.payload),
      }}
    />
  ) : null;
  const evaluatorsPane = currentItem ? (
    <EvaluatorsPane
      evaluators={evaluators}
      item={currentItem}
      fields={fields}
      setField={setField}
      readOnly={isAdmin}
      commentsEnabled={commentsEnabled}
      missingAnswerKeys={missingAnswerKeys}
      identicalPlan={
        sharedNoteFor(currentItem.uuid) ? identicalPlan : null
      }
      similarShared={
        sharedNoteFor(currentItem.uuid) === SIMILAR_RESPONSE_NOTE
      }
      previewAnswerUuid={previewAnswerUuid}
      reasonsStillNeeded={
        new Set(reasoningMissingFor(currentItem.uuid))
      }
      missingReasoningKeys={
        new Set(
          reasoningMissingFor(currentItem.uuid).filter((k) =>
            missingReasoningKeys.has(k),
          ),
        )
      }
      stepper={
        autosave
          ? {
              reasonPending,
              stage,
              onStage: setStage,
              onFocus: setStageFocus,
              merge: similarOfferedByItem.get(currentItem.uuid)
                ? {
                    on: !!similarByItem[currentItem.uuid],
                    onChange: (on) => setSimilar(currentItem.uuid, on),
                  }
                : null,
              onNextCase: hasNextCase ? () => void stepCase(1) : undefined,
            }
          : null
      }
      cannotRate={
        autosave && !isAdmin
          ? {
              value: flagFor(currentItem.uuid),
              showError: flagReasonMissing,
              onChange: (next) => {
                setFlagReasonMissing(false);
                setItemFlags((prev) => ({
                  ...prev,
                  [currentItem.uuid]: next,
                }));
              },
            }
          : null
      }
      flagNote={isAdmin ? flagFor(currentItem.uuid) : null}
      itemComment={itemComments[currentItem.uuid] ?? ""}
      onItemCommentChange={(s) =>
        setItemComments((prev) => ({
          ...prev,
          [currentItem.uuid]: s,
        }))
      }
    />
  ) : null;

  return (
    <div className={wrapperClass}>
      {skin && (
        <ReviewTopBar
          title={
            hasRubricTickets ? rubricTaskTitle(data.task.name) : data.task.name
          }
          position={shownPos + 1}
          total={shown.length}
          done={shown.filter((r) => r.status === "completed").length}
          hasPrev={hasPrevCase}
          hasNext={hasNextCase}
          onPrev={() => void stepCase(-1)}
          onNext={() => void stepCase(1)}
          casesOpen={casesOpen}
          onOpenCases={() => setCasesOpen(true)}
          status={saveStatus}
          reasonNeeded={
            !!currentItem &&
            [...reasonPending].some((k) => k.startsWith(`${currentItem.uuid}:`))
          }
          onRetry={() =>
            void handleSubmitItem({ advance: false, partial: true })
          }
          onShowIntro={() => setIntroOpen(true)}
          density={ticketDensity}
          onDensityChange={setTicketDensity}
          completed={isCompleted}
          trailing={
            // The top row has no room for it on a phone.
            <div className="hidden md:block">
            <JobInfoButton
              labeller={data.annotator.name}
              itemCount={items.length}
              createdAt={data.job.created_at}
            />
            </div>
          }
        />
      )}
      {!isAdmin && !skin && (
        <header className="px-4 md:px-6 pt-4 md:pt-6 pb-3 shrink-0 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h1
              className={`text-lg md:text-xl font-semibold truncate ${NOORA_DISPLAY}`}
            >
              {data.task.name}
            </h1>
            {isCompleted && (
              <span className="shrink-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border border-green-200 bg-green-100 text-green-700 dark:border-green-500/30 dark:bg-green-500/20 dark:text-green-400">
                <svg
                  className="w-3 h-3"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={3}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M5 13l4 4L19 7"
                  />
                </svg>
                Completed
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIntroOpen(true)}
              className="h-9 px-3 rounded-md text-sm font-medium border border-border bg-background text-foreground hover:bg-muted/50 transition-colors cursor-pointer whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-foreground/30"
            >
              How this works
            </button>
            <JobInfoButton
              labeller={data.annotator.name}
              itemCount={items.length}
              createdAt={data.job.created_at}
            />
          </div>
        </header>
      )}
      {skin && <ProgressBand done={itemsDone} total={items.length} />}
      <main
        className={
          isAdmin
            ? "contents"
            : skin
              ? // The ticket review fills the window under its top row, with no card around it.
                "flex-1 min-h-0 flex flex-col overflow-hidden border-t border-[#E0D9D1]"
              : "flex-1 min-h-0 flex flex-col overflow-hidden border border-border rounded-xl mx-4 md:mx-6 mb-4 md:mb-6"
        }
      >
        {!isAdmin && !skin && (
          <GreenBar
            label="Cases done"
            done={itemsDone}
            total={items.length}
            className="h-1 shrink-0"
          />
        )}
        {/* A ticket job has no row here: moving between cases is by the list of cases, and a case's status is its row there. */}
        {!skin && (
        <header className="border-b border-border px-4 md:px-6 py-3 flex flex-col gap-3 md:grid md:grid-cols-3 md:items-center md:gap-4">
          <div className="min-w-0 flex items-center gap-3">
            {currentItem && (
              <h2 className="text-sm font-semibold truncate noora:text-sm noora:font-semibold noora:text-foreground">
                {currentItemName || "Case"}
              </h2>
            )}
          </div>
          <div className="flex items-center justify-center gap-2 flex-wrap noora:max-md:flex-nowrap noora:max-md:justify-between noora:max-md:gap-1">
            <>
                <button
                  onClick={() => navigateTo(Math.max(0, currentIndex - 1))}
                  disabled={currentIndex === 0}
                  className={`h-9 px-3 rounded-md text-sm font-medium border border-border bg-background hover:bg-muted/50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${NOORA_TONAL}`}
                >
                  Previous
                </button>
                <span className="text-sm text-muted-foreground tabular-nums px-2 noora:max-md:hidden">
                  Case {Math.min(currentIndex + 1, total)} of {total}
                </span>
                {/* A phone has no room for the words, only the numbers. */}
                <span className="hidden text-sm text-muted-foreground tabular-nums noora:max-md:inline">
                  {Math.min(currentIndex + 1, total)} / {total}
                </span>
            </>
            <button
              onClick={() => navigateTo(Math.min(total - 1, currentIndex + 1))}
              disabled={currentIndex >= total - 1}
              className={`h-9 px-3 rounded-md text-sm font-medium border border-border bg-background hover:bg-muted/50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${NOORA_TONAL}`}
            >
              Next
            </button>
          </div>
          {/* On a phone the main button is a bar fixed to the bottom of the screen,
              so it is always in reach however far the ticket is scrolled. */}
          <div
            data-testid="submit-bar"
            className="flex justify-stretch md:justify-end [&>button]:w-full md:[&>button]:w-auto noora:max-md:fixed noora:max-md:inset-x-0 noora:max-md:bottom-0 noora:max-md:z-30 noora:max-md:border-t noora:max-md:border-outline-variant noora:max-md:bg-surface-lowest noora:max-md:px-4 noora:max-md:pt-3 noora:max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            {!isAdmin &&
              (() => {
                const currentItemSaved = currentItem
                  ? itemCompleted(currentItem.uuid)
                  : false;
                const currentHasSaved =
                  !!currentItem &&
                  evaluatorsFor(currentItem.uuid).some((ev) =>
                    isSaved(currentItem.uuid, ev),
                  );
                const canSave = !!currentItem && canSaveItem(currentItem.uuid);
                const unsavedCount = items.reduce(
                  (n, it) =>
                    statusByItem.get(it.uuid) === "completed" ? n : n + 1,
                  0,
                );
                // Finished before this edit: changing an answer on it
                // updates it, it does not finish the job.
                const wasFinished =
                  !!currentItem &&
                  currentHasSaved &&
                  requiredEvaluatorsFor(currentItem.uuid).every((ev) =>
                    isSaved(currentItem.uuid, ev),
                  );
                const isLastUnsaved =
                  !!currentItem &&
                  !currentItemSaved &&
                  !wasFinished &&
                  unsavedCount === 1;
                const allEvaluatorsAnswered =
                  !!currentItem &&
                  evaluatorsFor(currentItem.uuid).length > 0 &&
                  requiredEvaluatorsFor(currentItem.uuid).every((ev) =>
                    evaluatorAnswered(currentItem.uuid, ev),
                  );
                // Answers left to give send the labeller to them. With
                // nothing to answer and nothing to save, pressing it would do
                // nothing, so it says so instead.
                const nothingToDo =
                  !!currentItem &&
                  !allEvaluatorsAnswered &&
                  !canSave &&
                  !firstUnansweredRequired(currentItem.uuid);
                const disabled = submitting || total === 0 || nothingToDo;
                const label = submitting
                  ? "Saving..."
                  : // Saving a removed required answer does not finish the job.
                    isLastUnsaved && (allEvaluatorsAnswered || !currentHasSaved)
                    ? "Mark as complete"
                    : currentHasSaved
                      ? "Update"
                      : "Submit & Next";
                return (
                  <button
                    data-tutorial="job-save"
                    onClick={() => {
                      // Nothing to save yet: take the labeller to what is left.
                      const next =
                        currentItem &&
                        !allEvaluatorsAnswered &&
                        !canSave &&
                        firstUnansweredRequired(currentItem.uuid);
                      if (!next) {
                        handleSubmitItem();
                        return;
                      }
                      setMissingAnswerKeys(
                        new Set(
                          requiredEvaluatorsFor(currentItem.uuid)
                            .filter(
                              (ev) => !evaluatorAnswered(currentItem.uuid, ev),
                            )
                            .map((ev) => fieldKey(currentItem.uuid, ev.uuid)),
                        ),
                      );
                      scrollToQuestion(next, "smooth");
                    }}
                    disabled={disabled}
                    className={`h-9 px-4 rounded-md text-sm font-medium bg-foreground text-background hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${NOORA_FILLED}`}
                  >
                    {label}
                  </button>
                );
              })()}
          </div>
        </header>
        )}

        {showValueFilter && (
          <div className="border-b border-border px-4 md:px-6 py-2.5 flex items-center gap-2 flex-wrap">
            <ItemValueFilter
              evaluators={data.evaluators}
              filters={valueFilters}
              onChange={onValueFilterChange}
            />
          </div>
        )}

        {topError && (
          <ErrorNote className="mx-4 md:mx-6 mt-3">{topError}</ErrorNote>
        )}

        <div className="relative flex-1 flex flex-col md:flex-row min-h-0">
          {skin ? (
            <CaseDrawer
              open={casesOpen}
              onClose={() => setCasesOpen(false)}
              rows={caseRows}
              shown={shown}
              filters={filters}
              onFiltersChange={handleFiltersChange}
              currentUuid={currentItem?.uuid ?? null}
              onSelect={(uuid) =>
                navigateTo(items.findIndex((it) => it.uuid === uuid))
              }
            />
          ) : (
            <>
          {/* Mobile: horizontal scrolling strip */}
          <div
            data-testid="mobile-case-strip"
            className="md:hidden w-full max-h-32 border-b border-border bg-muted/20 overflow-y-auto noora:max-h-none noora:overflow-x-auto noora:overflow-y-hidden"
          >
            <div className="p-2 grid grid-cols-8 gap-2 noora:flex noora:w-max">
              {items.map((it, i) => {
                const status = statusByItem.get(it.uuid) ?? null;
                const isCurrent = i === currentIndex;
                const position = originalIndexByUuid.get(it.uuid);
                return (
                  <Tooltip
                    key={it.uuid}
                    content={status ? ITEM_LIST_STATUS_TEXT[status] : null}
                    contentStyle={status ? undefined : { display: "none" }}
                    position="top"
                  >
                    <button
                      // Keep the case being read in view as the reader steps along
                      // the row. This moves only the row itself, never the page.
                      ref={
                        isCurrent
                          ? (el) => {
                              const strip = el?.closest<HTMLElement>(
                                '[data-testid="mobile-case-strip"]',
                              );
                              if (el && strip && strip.scrollWidth > strip.clientWidth)
                                strip.scrollLeft +=
                                  el.getBoundingClientRect().left -
                                  strip.getBoundingClientRect().left -
                                  strip.clientWidth / 2 +
                                  el.offsetWidth / 2;
                            }
                          : undefined
                      }
                      onClick={() => navigateTo(i)}
                      aria-label={`Case ${position}${status ? ` (${status})` : ""}`}
                      className={`h-10 w-full noora:w-10 noora:shrink-0 rounded-md noora:rounded-lg border text-sm font-medium transition-colors cursor-pointer flex items-center justify-center ${
                        isCurrent
                          ? "border-foreground bg-foreground text-background noora:border-primary noora:bg-primary noora:text-on-primary noora:font-semibold"
                          : status
                            ? ITEM_LIST_STATUS_CLASS[status]
                            : "border-border bg-background text-foreground hover:bg-muted/50 noora:bg-surface-lowest noora:hover:bg-primary/8"
                      }`}
                    >
                      {position}
                    </button>
                  </Tooltip>
                );
              })}
            </div>
          </div>
          {/* Desktop: sidebar whose height is defined by the main pane, not its own content */}
          <div className="hidden md:block relative w-20 flex-shrink-0 border-r border-border bg-muted/20">
            <div className="absolute inset-0 overflow-y-auto">
              <div className="p-3 grid grid-cols-1 gap-2">
                {items.map((it, i) => {
                  const status = statusByItem.get(it.uuid) ?? null;
                  const isCurrent = i === currentIndex;
                  const position = originalIndexByUuid.get(it.uuid);
                  return (
                    <Tooltip
                      key={it.uuid}
                      content={status ? ITEM_LIST_STATUS_TEXT[status] : null}
                      contentStyle={status ? undefined : { display: "none" }}
                      position="right"
                    >
                      <button
                        onClick={() => navigateTo(i)}
                        aria-label={`Case ${position}${status ? ` (${status})` : ""}`}
                        className={`h-10 w-full rounded-md noora:rounded-lg border text-sm font-medium transition-colors cursor-pointer flex items-center justify-center ${
                          isCurrent
                            ? "border-foreground bg-foreground text-background noora:border-primary noora:bg-primary noora:text-on-primary noora:font-semibold"
                            : status
                              ? ITEM_LIST_STATUS_CLASS[status]
                              : "border-border bg-background text-foreground hover:bg-muted/50 noora:bg-surface-lowest noora:hover:bg-primary/8"
                        }`}
                      >
                        {position}
                      </button>
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          </div>
            </>
          )}

          <div className="relative flex-1 flex flex-col md:flex-row min-h-0 overflow-y-auto md:overflow-hidden scroll-pt-28">
            {!currentItem ? (
              <div className="flex items-center justify-center h-full p-8 text-sm text-muted-foreground w-full">
                {filterActive
                  ? "No cases match this filter."
                  : "No cases in this job."}
              </div>
            ) : skin ? (
              <>
                {/* The ticket reads in a calm column; the questions keep a fixed
                    width beside it and bring their own head, scroll and foot. */}
                <div
                  data-testid="review-reading"
                  className="md:flex-1 md:min-w-0 md:min-h-0 md:overflow-y-auto px-4 md:px-6 pb-4 md:pb-6"
                >
                  <div data-tutorial="job-item">
                    {itemPane}
                  </div>
                </div>
                {/* The divider the reader drags to give the ticket or the questions more room. */}
                <ResizeHandle onMouseDown={reviewColumns.startDrag} label="Resize the columns" />
                <div
                  ref={evaluatorsPaneRef}
                  data-testid="review-questions"
                  style={{ "--right-column-width": `${reviewColumns.percent}%` } as CSSProperties}
                  className="flex flex-col border-t border-[#E0D9D1] bg-white md:w-[var(--right-column-width)] md:shrink-0 md:min-h-0 md:border-t-0"
                >
                  {evaluatorsPane}
                </div>
              </>
            ) : (
              <JobItemColumns
                taskType={data.task.type}
                canResize={!isAdmin}
                leftHasOwnPadding={itemPaneHasOwnPadding(data.task.type)}
                rightRef={evaluatorsPaneRef}
                left={itemPane}
                right={evaluatorsPane}
              />
            )}
          </div>
        </div>
      </main>
      {introOpen && (
        <LabellingJobIntro
          kind={introKind(data)}
          review={
            skin
              ? {
                  title: hasRubricTickets
                    ? rubricTaskTitle(data.task.name)
                    : data.task.name,
                  total: items.length,
                  done: itemsDone,
                }
              : undefined
          }
          onSkip={skipIntro}
          onStart={skin ? beginReview : startTutorial}
        />
      )}
      <ConfirmDialog
        isOpen={pendingSimilar !== null}
        onClose={() => setPendingSimilar(null)}
        onConfirm={() => {
          if (pendingSimilar) {
            setSimilarByItem((p) => ({ ...p, [pendingSimilar.itemId]: true }));
            setFields(pendingSimilar.next);
          }
          setPendingSimilar(null);
        }}
        title="Use one set of answers?"
        message="Your answers for Response 2 and the comparison will be replaced by your answers for Response 1"
        confirmText="Replace"
      />
      <ConfirmDialog
        isOpen={leavePrompt.isPrompting}
        onClose={leavePrompt.stay}
        onConfirm={leavePrompt.leave}
        title="Leave this page?"
        message="Your answers on this case are not submitted yet. Only a draft stays in this browser. Going to another case saves them."
        confirmText="Leave"
      />
      {pendingNav !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setPendingNav(null)}
        >
          <div
            className="bg-background border border-border rounded-xl w-full max-w-sm shadow-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-foreground">
              {pendingNavReason === "discard"
                ? "Discard your changes?"
                : "Review incomplete"}
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              {pendingNavReason === "discard"
                ? "You made changes to this case but did not press Update. If you leave, those changes are discarded."
                : pendingNavReason === "reasoning"
                  ? "This case cannot be saved yet because some labels still need reasoning. If you leave, your answers will not be saved."
                  : "This case is not completely reviewed yet and a few questions are still unanswered. If you leave, your answers will not be saved."}
            </p>
            <div className="mt-5 flex items-center justify-end gap-2 md:gap-3">
              <button
                onClick={() => setPendingNav(null)}
                className="h-9 md:h-10 px-4 rounded-md text-sm md:text-base font-medium border border-border bg-background dark:bg-muted hover:bg-muted/50 dark:hover:bg-accent transition-colors cursor-pointer"
              >
                Stay
              </button>
              <button
                onClick={() => {
                  if (pendingNav === null) return;
                  const target = pendingNav;
                  setPendingNav(null);
                  if (pendingNavReason === "discard" && currentItem)
                    discardChanges(currentItem.uuid);
                  onJumpTo(target);
                }}
                className="h-9 md:h-10 px-4 rounded-md text-sm md:text-base font-medium bg-red-600 text-white hover:bg-red-700 transition-colors cursor-pointer"
              >
                {pendingNavReason === "discard"
                  ? "Discard changes"
                  : "Leave without saving"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Whether an item pane draws its own padding. The conversation renderer
 * (`TestDetailView`, behind the llm and conversation panes) already pads
 * itself, so its container adds only the bottom. Every other pane starts
 * flush against its container and needs padding above and below, or its
 * first card sits against the top edge.
 */
/**
 * The metadata the details box on the right shows. A support ticket shows its
 * case details on the left, inside the ticket, so the right keeps only the
 * questions.
 */
export function rightColumnMetadata(item: Item): Item["metadata"] {
  return isTicketPayload(item.payload) ? null : item.metadata;
}

export function itemPaneHasOwnPadding(taskType: Task["type"]): boolean {
  return taskType === "llm" || taskType === "conversation";
}

export function ItemPane({
  item,
  taskType,
  ticketDensity,
  ticketNav,
  similar,
  review,
}: {
  item: Item;
  taskType: Task["type"];
  similar?: { on: boolean; onChange: (on: boolean) => void };
  /** The ticket review's own layout, and the part of the ticket the open stage is about. */
  review?: { focus: StageFocus };
  ticketDensity?: TicketDensity;
  ticketNav?: TicketNav;
}) {
  const payload = (item.payload ?? {}) as Record<string, unknown>;
  // A support ticket draws its own case details and timeline, so the usual
  // conversation pane (and the details box on the right) are not used for it.
  if (taskType === "conversation" && isTicketPayload(payload))
    return (
      <TicketItemPane
        payload={payload}
        metadata={item.metadata}
        density={ticketDensity}
        itemKey={item.uuid}
        nav={ticketNav}
        similar={similar}
        review={review}
      />
    );
  if (taskType === "stt") return <SttItemPane payload={payload} />;
  if (taskType === "tts") return <TtsItemPane payload={payload} />;
  // A basic agent item is input and output, never a conversation,
  // so its own pane draws the tool call too. Only a next-reply item swaps to
  // the tool-call pane, which reads `chat_history` / `agent_response`.
  if (taskType === "llm-general")
    return <LlmGeneralItemPane payload={payload} />;
  if (item.is_tool_call === true)
    return <ToolCallItemPane payload={payload} />;
  if (taskType === "llm") return <LlmItemPane payload={payload} />;
  if (taskType === "conversation")
    return <ConversationItemPane payload={payload} />;
  return (
    <div className="space-y-2">
      <Section title="Item payload">
        <pre className="text-xs font-mono whitespace-pre-wrap break-words text-muted-foreground">
          {JSON.stringify(payload, null, 2)}
        </pre>
      </Section>
    </div>
  );
}

/**
 * Holds the questions panel to the stage the page has open, and tells the page
 * which stage a case starts on and what part of the ticket it is about.
 */
function QuestionStagesHost({
  stages,
  stage,
  onStage,
  onFocus,
  ...rest
}: Omit<ComponentProps<typeof QuestionStages>, "current" | "onCurrent"> & {
  stages: Stage[];
  stage: string | null;
  onStage: (id: string) => void;
  onFocus: (focus: StageFocus) => void;
}) {
  const current = resolveStage(stages, stage);
  const focus = current === REVIEW_STAGE ? null : focusOf(stages, current);
  useEffect(() => {
    if (stage !== current) onStage(current);
  }, [stage, current, onStage]);
  useEffect(() => {
    onFocus(focus);
  }, [focus, onFocus]);
  return (
    <QuestionStages
      stages={stages}
      current={current}
      onCurrent={onStage}
      {...rest}
    />
  );
}

function EvaluatorsPane({
  evaluators,
  item,
  fields,
  setField,
  readOnly,
  commentsEnabled,
  missingReasoningKeys,
  missingAnswerKeys,
  identicalPlan,
  similarShared,
  previewAnswerUuid,
  reasonsStillNeeded,
  stepper,
  cannotRate,
  flagNote,
  itemComment,
  onItemCommentChange,
}: {
  evaluators: Evaluator[];
  /** Set when the ticket's two responses are the same: Response 2 and the comparison are not asked. */
  identicalPlan: IdenticalPlan | null;
  /** With `identicalPlan`: the rater chose to answer once, rather than the responses being the same. */
  similarShared?: boolean;
  item: Item;
  fields: Record<FieldKey, FieldValue>;
  setField: (key: FieldKey, partial: Partial<FieldValue>) => void;
  readOnly: boolean;
  /** Job setting: false hides the comments box from the annotator. */
  commentsEnabled: boolean;
  /** Labels whose empty reasoning box refused the last save, marked red. */
  missingReasoningKeys: Set<FieldKey>;
  /** Required questions marked red after Submit was pressed without them. */
  missingAnswerKeys: Set<FieldKey>;
  /** The walkthrough showing this question as answered, saving nothing. */
  previewAnswerUuid: string | null;
  /** Answers the save would refuse right now for having no reason. */
  reasonsStillNeeded: Set<FieldKey>;
  /** A ticket's questions are answered a stage at a time and save as they go; null draws the cards. */
  stepper: {
    reasonPending: Set<FieldKey>;
    /** The stage the page has open, or null for a case it has only just opened. */
    stage: string | null;
    onStage: (id: string) => void;
    onFocus: (focus: StageFocus) => void;
    /** "Use one review for both", when the ticket offers it. */
    merge: MergeSwitch | null;
    onNextCase?: () => void;
  } | null;
  /** The "can't be rated" flag of a ticket, drawn under its questions; null draws nothing. */
  cannotRate: {
    value: CannotRateValue;
    showError: boolean;
    onChange: (next: CannotRateValue) => void;
  } | null;
  /** What the reviewer's own read-only view says about a flagged ticket; null for every other view. */
  flagNote: CannotRateValue | null;
  /** Current free-text comment for this item — backed by the
   * `evaluator_id IS NULL` annotation slot. */
  itemComment: string;
  onItemCommentChange: (s: string) => void;
}) {
  // Per-item, per-evaluator variable values live on
  // `payload.evaluator_variables[<evaluator_uuid>]`. Surface them on
  // each card so annotators (and admins reviewing) can see the criteria
  // / variable values they're judging against.
  const itemPayload = (item.payload ?? {}) as Record<string, unknown>;

  const trimmedComment = itemComment.trim();
  // Read-only views show a comment only when one was written, so a job with
  // comments switched off has nothing to show there either way.
  const showCommentBlock = readOnly
    ? trimmedComment.length > 0
    : commentsEnabled;
  const commentBlock = showCommentBlock ? (
    <div data-tutorial="job-comments" className="space-y-1.5">
      <h3 className="text-sm font-semibold">
        Comments {readOnly ? "" : "(optional)"}
      </h3>
      {readOnly ? (
        <p className="text-sm text-foreground whitespace-pre-wrap break-words">
          {trimmedComment}
        </p>
      ) : (
        <textarea
          value={itemComment}
          onChange={(e) => onItemCommentChange(e.target.value)}
          placeholder="Add any notes about this case"
          rows={2}
          className="w-full text-sm rounded-md border border-border bg-background px-3 py-2 resize-y focus:outline-none focus:ring-2 focus:ring-foreground/20"
        />
      )}
    </div>
  ) : null;

  if (evaluators.length === 0) {
    return (
      <div className="space-y-3">
        <ItemDetailsBlock
          heading="Case details"
          payload={item.payload}
          metadata={rightColumnMetadata(item)}
        />
        {commentBlock}
        <div className="border border-border rounded-xl p-4 text-sm text-muted-foreground">
          No evaluators are attached to this task.
        </div>
      </div>
    );
  }
  const itemEvaluatorVariables = (() => {
    const raw = itemPayload.evaluator_variables;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: Record<string, Record<string, string>> = {};
    for (const [evUuid, vals] of Object.entries(
      raw as Record<string, unknown>,
    )) {
      if (!vals || typeof vals !== "object" || Array.isArray(vals)) continue;
      const inner: Record<string, string> = {};
      for (const [k, v] of Object.entries(vals as Record<string, unknown>)) {
        if (typeof v === "string") inner[k] = v;
        else if (v != null) inner[k] = String(v);
      }
      out[evUuid] = inner;
    }
    return out;
  })();

  const forItem = evaluatorsForItem(evaluators, item);
  // An evaluator of a type this page cannot draw has nothing to answer, so it
  // gets no number and does not count towards the total.
  const drawable = forItem.filter(drawableOutputType);
  // The same two responses are answered once, under one set of names.
  const questions = identicalPlan
    ? drawable
        .filter((ev) => identicalPlan.asked.includes(ev.uuid))
        .map((ev) => ({
          ...ev,
          name: sharedQuestionName(ev.name),
          description: sharedDescription(ev.description),
        }))
    : drawable;
  if (stepper && !readOnly && questions.length > 0) {
    const steps = buildSteps({
      questions: questions.map((ev) => ({
        ev,
        outputType: drawableOutputType(ev) as "binary" | "rating",
      })),
      keyFor: (evUuid) => fieldKey(item.uuid, evUuid),
      field: (k) => fields[k],
      reasonPending: stepper.reasonPending,
      missing: missingAnswerKeys,
      useHelp: isTicketPayload(item.payload),
    });
    const stages = buildStages(steps, {
      sharedBySwitch: !!identicalPlan && !!similarShared,
    });
    const panel = ticketPanelNotes(item.payload, item.metadata);
    return (
      <QuestionStagesHost
        // A new case starts its questions afresh: at the top, with nothing opened.
        key={item.uuid}
        stages={stages}
        stage={stepper.stage}
        onStage={stepper.onStage}
        onFocus={stepper.onFocus}
        onPick={(k, v) => setField(k, { value: v })}
        onComment={(k, text) => setField(k, { comment: text })}
        onNextCase={stepper.onNextCase}
        summaryCard={
          summaryNotes(panel).length > 0 ? <SummaryCard panel={panel} /> : undefined
        }
        merge={stepper.merge}
        sharedNote={
          identicalPlan && !similarShared
            ? "Both responses are exactly the same, so you answer once"
            : null
        }
        flagged={!!cannotRate?.value.on}
        extras={
          <>
            <ItemDetailsBlock
              heading="Case details"
              payload={item.payload}
              metadata={rightColumnMetadata(item)}
            />
            <CaseExtras
              itemKey={item.uuid}
              comment={itemComment}
              onCommentChange={onItemCommentChange}
              commentsEnabled={commentsEnabled}
              flag={cannotRate}
            />
          </>
        }
      />
    );
  }
  // An answer the save would refuse for having no reason is not finished yet.
  const isUnanswered = (ev: Evaluator) => {
    const k = fieldKey(item.uuid, ev.uuid);
    return !hasFieldValue(fields[k]) || reasonsStillNeeded.has(k);
  };
  // The walkthrough can show one question as answered: drawn, never stored.
  const looksAnswered = (ev: Evaluator) =>
    !isUnanswered(ev) || previewAnswerUuid === ev.uuid;
  const answeredCount = questions.filter(looksAnswered).length;
  const showGuidance = !readOnly && questions.length > 0;
  // The outline on the first question left is what says where to answer.
  const nextQuestion = questions.find((ev) => !looksAnswered(ev));

  const progressStrip = showGuidance ? (
        <div
          data-tutorial="job-progress"
          className="sticky top-0 md:-top-6 z-10 -mt-4 md:-mt-6 -mx-4 md:-mx-6 px-4 md:px-6 py-3 bg-background border-b border-border space-y-2"
        >
          <span className="sr-only">
            {answeredCount} of {questions.length} answered
          </span>
          {answeredCount > 0 && (
            <GreenBar
              label="Questions answered"
              done={answeredCount}
              total={questions.length}
              className="h-2 rounded-full overflow-hidden"
            />
          )}
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
            <div className="flex gap-1.5 min-w-0 overflow-x-auto">
              {questions.length > 1 &&
                questions.map((ev, i) => {
                  const k = fieldKey(item.uuid, ev.uuid);
                  return (
                    <button
                      key={ev.uuid}
                      type="button"
                      aria-label={`Go to question ${i + 1}`}
                      onClick={() =>
                        document
                          .getElementById(`question-${ev.uuid}`)
                          ?.scrollIntoView({
                            behavior: "smooth",
                            block: "start",
                          })
                      }
                      className={`shrink-0 w-7 h-7 noora:max-md:w-11 noora:max-md:h-11 rounded-md noora:rounded-full border text-xs font-medium cursor-pointer transition-colors outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 noora:focus-visible:ring-secondary ${
                        missingAnswerKeys.has(k)
                          ? "border-red-500 text-red-600 dark:text-red-400"
                          : !looksAnswered(ev)
                            ? "border-border bg-background text-foreground hover:bg-muted/50 noora:bg-surface-lowest noora:hover:bg-primary/8"
                            : "border-foreground bg-foreground text-background noora:border-transparent noora:bg-primary-container noora:text-on-primary-container"
                      }`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
            </div>
            {answeredCount === questions.length ? (
              <span className="shrink-0 inline-flex items-center gap-1.5 text-sm font-medium text-green-700 dark:text-green-400 noora:text-on-tertiary-container">
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.5}
                  aria-hidden
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4.5 12.75l6 6 9-13.5"
                  />
                </svg>
                All questions answered
              </span>
            ) : answeredCount === 0 ? (
              <span className="shrink-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold border border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300 noora:border-transparent noora:bg-primary-container noora:text-secondary">
                Answer the questions below
                <ArrowDownIcon className="w-4 h-4 motion-safe:animate-bounce" />
              </span>
            ) : (
              <span
                aria-hidden
                className="shrink-0 text-sm font-medium text-foreground"
              >
                {answeredCount}/{questions.length}
              </span>
            )}
          </div>
        </div>
  ) : null;

  return (
    <div className="space-y-3 pb-4 md:pb-6">
      {progressStrip}
      <ItemDetailsBlock
        heading="Case details"
        payload={item.payload}
        metadata={rightColumnMetadata(item)}
      />
      {readOnly && flagNote?.on && (
        <div
          data-testid="flag-note"
          className="rounded-xl border border-[#DD3E77] bg-[#DD3E77]/5 px-4 py-3 text-sm"
        >
          <p className="font-semibold text-foreground">
            Flagged: this ticket can&apos;t be rated
          </p>
          <p className="mt-1 whitespace-pre-wrap break-words text-foreground">
            {flagNote.reason}
          </p>
        </div>
      )}
      {readOnly && commentBlock}
      {forItem.map((ev) => {
        const k = fieldKey(item.uuid, ev.uuid);
        const f = fields[k];
        const variableValues = itemEvaluatorVariables[ev.uuid];
        // An optional evaluator says "Not answered" only once every required
        // one on this item is answered; before that, nothing is answered yet.
        const notAnswered =
          readOnly &&
          ev.is_optional === true &&
          !hasFieldValue(f) &&
          forItem.every(
            (other) =>
              other.is_optional === true ||
              hasFieldValue(fields[fieldKey(item.uuid, other.uuid)]),
          );
        const outputType = drawableOutputType(ev);
        if (!outputType) {
          return (
            <div
              key={ev.uuid}
              className="border border-border rounded-xl p-4 space-y-2"
            >
              <h3 className="text-sm font-semibold">{ev.name}</h3>
              <p className="text-xs text-muted-foreground">
                Unsupported evaluator type ({ev.output_type})
              </p>
            </div>
          );
        }

        const scaleMin =
          typeof ev.scale_min === "number" ? ev.scale_min : undefined;
        const scaleMax =
          typeof ev.scale_max === "number" ? ev.scale_max : undefined;
        const scale = ev.output_config?.scale ?? null;
        const trueLabel =
          outputType === "binary" ? getBinaryLabel(scale, true) : null;
        const falseLabel =
          outputType === "binary" ? getBinaryLabel(scale, false) : null;
        const trueDescription =
          outputType === "binary" ? getBinaryDescription(scale, true) : null;
        const falseDescription =
          outputType === "binary" ? getBinaryDescription(scale, false) : null;
        const trueColor =
          outputType === "binary" ? getBinaryColor(scale, true) : null;
        const falseColor =
          outputType === "binary" ? getBinaryColor(scale, false) : null;
        const ratingScale =
          outputType === "rating" ? toRatingScale(scale) : null;

        if (readOnly) {
          // Admin / "view submitted" surface — show the verdict the
          // annotator picked (and any reasoning) using the read view.
          return (
            <EvaluatorVerdictCard
              key={ev.uuid}
              mode="read"
              name={ev.name}
              isOptional={ev.is_optional === true}
              notAnswered={notAnswered}
              description={ev.description}
              outputType={outputType}
              evaluatorUuid={ev.uuid}
              scaleMin={scaleMin}
              scaleMax={scaleMax}
              variableValues={variableValues}
              match={
                outputType === "binary" && typeof f?.value === "boolean"
                  ? f.value
                  : null
              }
              score={
                outputType === "rating" && typeof f?.value === "number"
                  ? f.value
                  : null
              }
              reasoning={typeof f?.comment === "string" ? f.comment : null}
              trueLabel={trueLabel}
              falseLabel={falseLabel}
              ratingScale={ratingScale}
            />
          );
        }
        const showPreview = previewAnswerUuid === ev.uuid && !hasFieldValue(f);
        return (
          <div
            key={k}
            id={`question-${ev.uuid}`}
          >
            <EvaluatorVerdictCard
              mode="write"
              name={ev.name}
              isOptional={ev.is_optional === true}
              description={ev.description}
              help={
                isTicketPayload(item.payload) && ticketHelpFor(ev.name) ? (
                  <QuestionHelp
                    help={ticketHelpFor(ev.name)!}
                    questionName={ev.name}
                  />
                ) : undefined
              }
              question={{
                number: questions.indexOf(ev) + 1,
                total: questions.length,
                answered: looksAnswered(ev),
              }}
              answerMissing={missingAnswerKeys.has(k)}
              isNextQuestion={ev === nextQuestion}
              outputType={outputType}
              evaluatorUuid={ev.uuid}
              scaleMin={scaleMin}
              scaleMax={scaleMax}
              variableValues={variableValues}
              value={
                showPreview
                  ? outputType === "binary" || (scaleMin ?? 1)
                  : (f?.value as boolean | number | undefined)
              }
              comment={typeof f?.comment === "string" ? f.comment : ""}
              reasoningMissing={missingReasoningKeys.has(k)}
              reasoningMode={reasoningModeFor(ev, f?.value)}
              onValueChange={(v) => setField(k, { value: v })}
              onCommentChange={(s) => setField(k, { comment: s })}
              trueLabel={trueLabel}
              falseLabel={falseLabel}
              trueDescription={trueDescription}
              falseDescription={falseDescription}
              trueColor={trueColor}
              falseColor={falseColor}
              ratingScale={ratingScale}
            />
          </div>
        );
      })}
      {!readOnly && commentBlock && <div className="pt-1">{commentBlock}</div>}
    </div>
  );
}
