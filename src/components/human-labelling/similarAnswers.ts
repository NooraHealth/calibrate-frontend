/**
 * The answers behind the "these two responses are similar" switch. When it is
 * on, the rater answers once: Response 1 answers are copied onto Response 2 and
 * the comparison questions carry a fixed note. These pure helpers work out what
 * the switch means for the answers held on the page.
 */
import { SIMILAR_RESPONSE_NOTE } from "@/lib/similarResponses";
import type { IdenticalPlan } from "@/lib/identicalResponses";

export type Answer = { value: unknown; comment: string };
export type Answers = Record<string, Answer>;

const keyOf = (itemId: string, evId: string) => `${itemId}:${evId}`;

export function hasAnswer(f?: Answer): boolean {
  return !!f && f.value !== undefined && f.value !== null && f.value !== "";
}

/** Whether saved answers show the switch was on: a comparison answer carries the note. */
export function similarFromAnswers(
  answers: Answers,
  itemIds: string[],
  compare: string[],
): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const id of itemIds) {
    if (compare.some((c) => answers[keyOf(id, c)]?.comment === SIMILAR_RESPONSE_NOTE))
      out[id] = true;
  }
  return out;
}

/**
 * Turning the switch on: Response 2 becomes a copy of Response 1, and each
 * comparison question that has a "same response" choice carries it with the
 * note once something is answered. `replaces` says whether an answer the rater
 * already gave would be overwritten by something different.
 */
export function planSimilarOn(
  answers: Answers,
  itemId: string,
  plan: IdenticalPlan,
  sameValueFor: (compareId: string) => unknown | undefined,
): { next: Answers; replaces: boolean } {
  const next: Answers = { ...answers };
  let replaces = false;
  let anyFirst = false;
  const put = (k: string, to: Answer | null) => {
    const was = answers[k];
    if (to === null) {
      if (hasAnswer(was)) {
        replaces = true;
        next[k] = { value: null, comment: "" };
      }
      return;
    }
    if (hasAnswer(was) && (was.value !== to.value || was.comment !== to.comment))
      replaces = true;
    next[k] = to;
  };
  for (const [first, second] of plan.mirrors) {
    const f = answers[keyOf(itemId, first)];
    if (hasAnswer(f)) {
      anyFirst = true;
      put(keyOf(itemId, second), { value: f.value, comment: f.comment ?? "" });
    } else put(keyOf(itemId, second), null);
  }
  for (const c of plan.compare) {
    const value = sameValueFor(c);
    if (value === undefined) continue;
    put(
      keyOf(itemId, c),
      anyFirst ? { value, comment: SIMILAR_RESPONSE_NOTE } : null,
    );
  }
  return { next, replaces };
}

/** Turning the switch off: only the comparison answers that carry the note go. Response 2 is kept. */
export function planSimilarOff(
  answers: Answers,
  itemId: string,
  compare: string[],
): Answers {
  const next: Answers = { ...answers };
  for (const c of compare) {
    const k = keyOf(itemId, c);
    if (answers[k]?.comment === SIMILAR_RESPONSE_NOTE)
      next[k] = { value: null, comment: "" };
  }
  return next;
}
