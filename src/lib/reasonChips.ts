/**
 * Two questions of the ticket review ask the rater to say what is wrong when
 * the answer is not the best one: clinical accuracy that is not "Sendable", and
 * communication quality that is not "Good". The rubric lists the usual reasons,
 * so the page offers them as choices to tap, with a box for anything more.
 *
 * Nothing new is saved: the picked reasons are written as the first line of the
 * question's ordinary comment, as "Reasons: " and the reasons joined by "; ",
 * and anything typed follows on the lines after. So the backend, the exports
 * and the reviewer's view all read it as the comment it is. The opening word is
 * what tells picked reasons from typed words that happen to spell one.
 *
 * The questions are found by how their name ends, and the best answer by its
 * label, the way `ticketHelp.ts` finds help text. A rubric with neither is not
 * touched. The wording is the Noora team's.
 */

export type ReasonChipSet = {
  /** The line above the choices. */
  prompt: string;
  chips: string[];
};

type Rule = { question: RegExp; fine: string; set: ReasonChipSet };

const RULES: Rule[] = [
  {
    question: /clinical accuracy\s*$/i,
    fine: "sendable",
    set: {
      prompt: "What is wrong with it? Pick all that apply",
      chips: [
        "Inaccurate",
        "Missing safety information",
        "Missing escalation",
        "Missing warning signs",
        "Missing contingency plan",
        "Delayed beyond a safe timeframe",
        "Other",
      ],
    },
  },
  {
    question: /communication quality\s*$/i,
    fine: "good",
    set: {
      prompt: "What needs to improve? Pick all that apply",
      chips: ["Unclear wording", "Lacks empathy", "Unclear next steps", "Other"],
    },
  },
];

const normalise = (s: string) => s.trim().toLowerCase();

/** What the line of picked reasons opens with. */
export const REASONS_PREFIX = "Reasons: ";

/**
 * The choices to offer for a question as it is answered now, or null when it
 * has none: another question, no answer yet, the best answer, a job that hides
 * this question's comment, or a rubric whose answers this file does not know.
 */
export function reasonChipsFor(step: {
  name: string;
  value?: boolean | number | null;
  options: { value: boolean | number; label: string }[];
  reasoningMode: "optional" | "required" | "hidden";
}): ReasonChipSet | null {
  if (step.reasoningMode === "hidden") return null;
  if (step.value === null || step.value === undefined) return null;
  const rule = RULES.find((r) => r.question.test(step.name));
  if (!rule) return null;
  // Without the best answer among the options there is no telling which answers need a reason.
  if (!step.options.some((o) => normalise(o.label) === rule.fine)) return null;
  const picked = step.options.find((o) => o.value === step.value);
  if (!picked || normalise(picked.label) === rule.fine) return null;
  return rule.set;
}

/** The comment that holds the picked reasons and anything typed after them. */
export function composeReason(picked: string[], detail: string, chips: string[]): string {
  const wanted = new Set(picked.map(normalise));
  const line = chips.filter((c) => wanted.has(normalise(c))).join("; ");
  if (!line) return detail;
  return detail.length > 0
    ? `${REASONS_PREFIX}${line}\n${detail}`
    : `${REASONS_PREFIX}${line}`;
}

/** Reads a comment back into picked reasons and the typed part. A comment written without them is all typed part. */
export function parseReason(
  comment: string,
  chips: string[],
): { picked: string[]; detail: string } {
  const breakAt = comment.indexOf("\n");
  const first = breakAt < 0 ? comment : comment.slice(0, breakAt);
  if (!first.startsWith(REASONS_PREFIX)) return { picked: [], detail: comment };
  const parts = first
    .slice(REASONS_PREFIX.length)
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean);
  const known = new Set(chips.map(normalise));
  if (parts.length === 0 || !parts.every((p) => known.has(normalise(p))))
    return { picked: [], detail: comment };
  const picked = chips.filter((c) => parts.some((p) => normalise(p) === normalise(c)));
  return { picked, detail: breakAt < 0 ? "" : comment.slice(breakAt + 1) };
}

/** Turns one reason on or off and returns the comment to save. */
export function toggleReason(comment: string, chip: string, chips: string[]): string {
  const { picked, detail } = parseReason(comment, chips);
  const on = picked.some((p) => normalise(p) === normalise(chip));
  const next = on ? picked.filter((p) => normalise(p) !== normalise(chip)) : [...picked, chip];
  return composeReason(next, detail, chips);
}

/** Replaces the typed part and keeps the picked reasons. */
export function setReasonDetail(comment: string, detail: string, chips: string[]): string {
  return composeReason(parseReason(comment, chips).picked, detail, chips);
}
