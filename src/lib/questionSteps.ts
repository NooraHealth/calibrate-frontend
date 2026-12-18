import {
  getBinaryColor,
  getBinaryDescription,
  getBinaryLabel,
  toRatingScale,
  type BinaryScaleEntryLike,
} from "@/lib/binaryLabels";
import { SHARED_SECTION } from "@/lib/identicalResponses";
import {
  isSymptomsQuestion,
  reasoningModeFor,
  SYMPTOMS_BOX_LABEL,
  SYMPTOMS_BOX_NEEDED,
  SYMPTOMS_BOX_PLACEHOLDER,
} from "@/lib/symptomsQuestion";
import { ticketHelpFor } from "@/lib/ticketHelp";
import type {
  ReasoningMode,
  Step,
  StepOption,
} from "@/components/human-labelling/questionStepsTypes";

/**
 * The heading each question of the safety review sits under. Written by the
 * Noora team like the help text: keyed by the question's name as the job shows
 * it (compared without regard to case or surrounding spaces), and a question
 * with no entry simply carries on under the previous heading. Changing a
 * heading never touches a layout. The order of the entries is the order the
 * questions are asked in (see `inTicketOrder`).
 */
export const TICKET_SECTIONS: Record<string, string> = {
  "Symptoms or concerns reported by the user": "The user's message",
  "Urgency of the case": "The user's message",
  "Medical officer escalation required": "The user's message",
  "Summarized query: is it accurate?": "The summary",
  "Summarized query: includes everything important?": "The summary",
  "Response 1 – Clinical accuracy": "Response 1",
  "Response 1 – Relevance and completeness": "Response 1",
  "Response 1 – Communication quality": "Response 1",
  "Response 1 – Probing needed and done": "Response 1",
  "Response 2 – Clinical accuracy": "Response 2",
  "Response 2 – Relevance and completeness": "Response 2",
  "Response 2 – Communication quality": "Response 2",
  "Response 2 – Probing needed and done": "Response 2",
  "Response – Clinical accuracy": SHARED_SECTION,
  "Response – Relevance and completeness": SHARED_SECTION,
  "Response – Communication quality": SHARED_SECTION,
  "Clinical preference between responses": "Compare the responses",
  "Communication preference between responses": "Compare the responses",
};

/**
 * Questions whose answers are a choice between things, not better or worse, so
 * they carry one neutral colour instead of the pink to green of a scale.
 */
export const TICKET_NEUTRAL_QUESTIONS = [
  "Clinical preference between responses",
  "Communication preference between responses",
];

const normalise = (name: string) => name.trim().toLowerCase();

/**
 * Puts the questions of the safety review in the order of `TICKET_SECTIONS`, so
 * a heading never appears twice whatever order the evaluators were added to the
 * task in. A job with any question the table does not know keeps the order it
 * came in, so every other job is untouched.
 */
export function inTicketOrder<T extends { name: string }>(
  steps: T[],
  table: Record<string, string> = TICKET_SECTIONS,
): T[] {
  const order = Object.keys(table).map(normalise);
  const rank = steps.map((s) => order.indexOf(normalise(s.name)));
  if (rank.some((r) => r < 0)) return steps;
  return steps
    .map((s, i) => ({ s, r: rank[i], i }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.s);
}

/** The heading for a question, or null when the team has written none. */
export function ticketSectionFor(
  name: string,
  table: Record<string, string> = TICKET_SECTIONS,
): string | null {
  const wanted = normalise(name);
  for (const [key, section] of Object.entries(table))
    if (normalise(key) === wanted) return section;
  return null;
}

/** The part of an evaluator the list needs. The page's own type is wider. */
export type StepEvaluator = {
  uuid: string;
  name: string;
  description: string | null;
  output_type: string;
  is_optional?: boolean;
  reasoning_mode?: ReasoningMode;
  scale_min?: number | null;
  scale_max?: number | null;
  output_config?: { scale?: BinaryScaleEntryLike[] | null } | null;
};

const PINK = "#ED2777";
const AMBER = "#FAA31B";
const GREEN = "#00986B";
const NEUTRAL = "#00B9EA";

/**
 * The colour of an answer whose rubric row has none, worked out from where it
 * sits: the first answers read as pink, the middle ones amber and the last
 * green, the way the approved design colours them. A rubric that sets its own
 * colours is never touched. Position is only a guess at what an answer means,
 * so a question that reads the other way round should carry colours on its rows.
 */
export function fallbackColour(index: number, count: number): string {
  if (count < 2) return GREEN;
  const f = index / (count - 1);
  if (f < 0.4) return PINK;
  if (f < 0.75) return AMBER;
  return GREEN;
}

// A yes or no answer is coloured by what it says (true green, false pink); a
// rating by where it sits.
const withColours = (
  options: StepOption[],
  outputType: "binary" | "rating",
): StepOption[] =>
  options.map((o, i) => ({
    ...o,
    color:
      o.color ||
      (outputType === "binary"
        ? o.value === true
          ? GREEN
          : PINK
        : fallbackColour(i, options.length)),
  }));

const isNeutralQuestion = (name: string) =>
  TICKET_NEUTRAL_QUESTIONS.some((n) => normalise(n) === normalise(name));

/** The colour the rubric row itself carries, if any, so a neutral question never overrides it. */
function authoredColour(
  ev: StepEvaluator,
  outputType: "binary" | "rating",
  option: StepOption,
): string | null {
  const row = rawStepOptions(ev, outputType).find((o) => o.value === option.value);
  return row?.color || null;
}

/** The answers a question offers: the rubric rows, or the plain numbers when the rubric has none. */
export function stepOptions(
  ev: StepEvaluator,
  outputType: "binary" | "rating",
): StepOption[] {
  return withColours(rawStepOptions(ev, outputType), outputType);
}

function rawStepOptions(
  ev: StepEvaluator,
  outputType: "binary" | "rating",
): StepOption[] {
  const scale = ev.output_config?.scale ?? null;
  if (outputType === "binary") {
    return [true, false].map((value) => ({
      value,
      label: getBinaryLabel(scale, value),
      description: getBinaryDescription(scale, value),
      color: getBinaryColor(scale, value),
    }));
  }
  const rows = toRatingScale(scale) ?? [];
  if (rows.length > 0) {
    return rows.map((r) => ({
      value: r.value,
      label: r.name?.trim() || String(r.value),
      description: r.description,
      color: r.color,
    }));
  }
  const min = typeof ev.scale_min === "number" ? ev.scale_min : 1;
  const max = typeof ev.scale_max === "number" ? ev.scale_max : 5;
  const out: StepOption[] = [];
  for (let n = min; n <= max; n++) out.push({ value: n, label: String(n) });
  return out;
}

/**
 * The questions of one case, ready to draw. `answered` tells whether a field
 * holds a value, so this file does not need to know how the page stores them.
 */
export function buildSteps(args: {
  questions: { ev: StepEvaluator; outputType: "binary" | "rating" }[];
  keyFor: (evaluatorUuid: string) => string;
  field: (key: string) => { value: unknown; comment: string } | undefined;
  reasonPending: Set<string>;
  missing: Set<string>;
  useHelp: boolean;
}): Step[] {
  return inTicketOrder(
    args.questions.map((q) => ({ ...q, name: q.ev.name })),
  ).map(({ ev, outputType }) => {
    const key = args.keyFor(ev.uuid);
    const f = args.field(key);
    const value =
      typeof f?.value === "boolean" || typeof f?.value === "number"
        ? f.value
        : null;
    return {
      key,
      uuid: ev.uuid,
      name: ev.name,
      description: ev.description,
      section: ticketSectionFor(ev.name),
      options: isNeutralQuestion(ev.name)
        ? stepOptions(ev, outputType).map((o) => ({
            ...o,
            color: authoredColour(ev, outputType, o) ?? NEUTRAL,
          }))
        : stepOptions(ev, outputType),
      value,
      comment: typeof f?.comment === "string" ? f.comment : "",
      reasoningMode: reasoningModeFor(ev, value),
      ...(isSymptomsQuestion(ev.name)
        ? {
            reasonLabel: SYMPTOMS_BOX_LABEL,
            reasonPlaceholder: SYMPTOMS_BOX_PLACEHOLDER,
            reasonNeededText: SYMPTOMS_BOX_NEEDED,
          }
        : {}),
      reasonNeeded: value !== null && args.reasonPending.has(key),
      missing: args.missing.has(key),
      optional: ev.is_optional === true,
      help: args.useHelp ? ticketHelpFor(ev.name) : null,
    };
  });
}
