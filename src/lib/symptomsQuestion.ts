import type { ReasoningMode } from "@/components/human-labelling/AssignAnnotatorsDialog";

/**
 * The ticket review asks whether the user reported any symptoms. Yes is not
 * enough on its own: whoever reads the result needs to know which symptoms, so
 * the comment box of this one question is the place to write them. It is the
 * same box every question has, saved the same way, only worded and required
 * differently, so nothing in the backend changes.
 *
 * The question is found by its name, the way `ticketHelp.ts` finds help text,
 * and compared without regard to case or surrounding spaces. A job whose rubric
 * has no such question is not touched.
 */
export const SYMPTOMS_QUESTION_NAME = "Symptoms or concerns reported by the user";

export const SYMPTOMS_BOX_LABEL = "Which symptoms or concerns were reported?";
export const SYMPTOMS_BOX_PLACEHOLDER = "e.g. fever, bleeding, baby not feeding";
export const SYMPTOMS_BOX_NEEDED = "Write the symptoms before you save";

const normalise = (name: string) => name.trim().toLowerCase();

export function isSymptomsQuestion(name: string): boolean {
  return normalise(name) === normalise(SYMPTOMS_QUESTION_NAME);
}

/**
 * How the comment box of a question behaves for the answer picked now. For the
 * symptoms question it asks for the symptoms on Yes and is not there on No or
 * before an answer; every other question keeps the mode its label was given
 * when the job was created.
 */
export function reasoningModeFor(
  ev: { name: string; reasoning_mode?: ReasoningMode },
  value: unknown,
): ReasoningMode {
  if (isSymptomsQuestion(ev.name)) return value === true ? "required" : "hidden";
  return ev.reasoning_mode ?? "optional";
}
