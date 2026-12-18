/**
 * When a ticket's two responses are exactly the same, a rater answers the
 * response questions once. The page then saves that one set of answers for both
 * responses, and saves a fixed note on the two comparison questions, so the
 * saved data stays the same shape as for any other ticket.
 *
 * Everything here is pure: which questions are asked, which are mirrored, and
 * what the comparison questions carry. The page decides when it applies (see
 * `responsesAreIdentical` in `ticketView.ts`).
 */

/** What every comparison question carries when the responses are the same. */
export const SAME_RESPONSE_NOTE = "Exact same response so cant be compared";

const RESPONSE_QUESTION = /^\s*Response\s*([12])\s*[–-]\s*(.+?)\s*$/i;

/** The question names that compare one response with the other. */
const COMPARE_QUESTION = /\bpreference between responses\s*$/i;

type Named = { uuid: string; name: string };

export type ResponseRole =
  | { kind: "first"; topic: string }
  | { kind: "second"; topic: string }
  | { kind: "compare" }
  | { kind: "other" };

/** Which part of the review a question belongs to, read from its name. */
export function responseRoleOf(name: string): ResponseRole {
  const m = RESPONSE_QUESTION.exec(name);
  if (m) {
    const topic = m[2].toLowerCase();
    return m[1] === "1" ? { kind: "first", topic } : { kind: "second", topic };
  }
  if (COMPARE_QUESTION.test(name)) return { kind: "compare" };
  return { kind: "other" };
}

export type IdenticalPlan = {
  /** The questions a rater is asked: everything except Response 2 and the comparison. */
  asked: string[];
  /** Response 1 question id to the Response 2 question that gets the same answer. */
  mirrors: Map<string, string>;
  /** The comparison questions, which carry the fixed note. */
  compare: string[];
};

/** Splits a job's questions into asked, mirrored and noted ones. */
export function planIdentical(questions: Named[]): IdenticalPlan {
  const firstByTopic = new Map<string, string>();
  for (const q of questions) {
    const role = responseRoleOf(q.name);
    if (role.kind === "first") firstByTopic.set(role.topic, q.uuid);
  }
  const asked: string[] = [];
  const mirrors = new Map<string, string>();
  const compare: string[] = [];
  for (const q of questions) {
    const role = responseRoleOf(q.name);
    if (role.kind === "compare") {
      compare.push(q.uuid);
    } else if (role.kind === "second") {
      const first = firstByTopic.get(role.topic);
      if (first) mirrors.set(first, q.uuid);
      else asked.push(q.uuid);
    } else {
      asked.push(q.uuid);
    }
  }
  return { asked, mirrors, compare };
}

/** The name a question is shown under when it covers both responses. */
export function sharedQuestionName(name: string): string {
  const m = RESPONSE_QUESTION.exec(name);
  if (!m || m[1] !== "1") return name;
  return `Response – ${m[2]}`;
}

/**
 * A question's description when one set of answers covers both responses: it
 * was written about "Response 1", and now speaks of the response.
 */
export function sharedDescription<T extends string | null | undefined>(text: T): T {
  if (!text) return text;
  return text.replace(/\bResponse\s*1\b/g, (_m, at: number) =>
    at === 0 || /[.?!]\s+$/.test(text.slice(0, at)) ? "The response" : "the response",
  ) as T;
}

/** The heading the shared response questions sit under. */
export const SHARED_SECTION = "Both responses are the same";

/**
 * The answer on a comparison question that says the responses are the same, when
 * its rubric has one (a row whose name says so). Without one the question can
 * only carry the note.
 */
export function sameResponseOption<T extends { label: string }>(
  options: T[],
): T | null {
  return (
    options.find((o) =>
      /exact(ly)?\s+(the\s+)?same|cannot be compared|can't be compared|cant be compared/i.test(
        o.label,
      ),
    ) ?? null
  );
}
