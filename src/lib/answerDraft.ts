/**
 * A browser copy of what a labeller has typed but not yet saved, kept per job,
 * so closing the tab or losing the connection does not lose it. The server is
 * still the only place an answer is recorded: this is only put back on screen
 * when the job opens, and only for what differs from what the server holds.
 */
export type DraftField = { value: unknown; comment: string };
export type AnswerDraft = {
  fields: Record<string, DraftField>;
  comments: Record<string, string>;
};

const keyFor = (jobUuid: string) => `calibrate:labelling-draft:${jobUuid}`;

export const EMPTY_DRAFT: AnswerDraft = { fields: {}, comments: {} };

/** The saved draft, or nothing when there is none, it cannot be read, or this browser blocks site data. */
export function readAnswerDraft(jobUuid: string): AnswerDraft {
  try {
    const raw = window.localStorage.getItem(keyFor(jobUuid));
    if (!raw) return EMPTY_DRAFT;
    const parsed = JSON.parse(raw) as Partial<AnswerDraft> | null;
    return {
      fields:
        parsed && typeof parsed.fields === "object" && parsed.fields
          ? parsed.fields
          : {},
      comments:
        parsed && typeof parsed.comments === "object" && parsed.comments
          ? parsed.comments
          : {},
    };
  } catch {
    return EMPTY_DRAFT;
  }
}

/** Keeps the draft, or forgets it when it is empty. A browser that blocks site data simply keeps nothing. */
export function writeAnswerDraft(jobUuid: string, draft: AnswerDraft) {
  try {
    if (
      Object.keys(draft.fields).length === 0 &&
      Object.keys(draft.comments).length === 0
    ) {
      window.localStorage.removeItem(keyFor(jobUuid));
    } else {
      window.localStorage.setItem(keyFor(jobUuid), JSON.stringify(draft));
    }
  } catch {
    // Site data is blocked; the answers are on screen and nothing is lost until the page closes.
  }
}

const filled = (f?: DraftField) =>
  !!f && f.value !== undefined && f.value !== null && f.value !== "";

/** What is on screen and differs from what is saved: the only part worth keeping. */
export function unsavedDraft(
  fields: Record<string, DraftField>,
  saved: Record<string, DraftField>,
  comments: Record<string, string>,
  savedComments: Record<string, string>,
): AnswerDraft {
  const out: AnswerDraft = { fields: {}, comments: {} };
  for (const [k, f] of Object.entries(fields)) {
    const s = saved[k];
    if (!filled(f)) continue;
    if (!s || f.value !== s.value || (f.comment ?? "") !== (s.comment ?? ""))
      out.fields[k] = f;
  }
  for (const [k, c] of Object.entries(comments)) {
    if (c.trim() && c.trim() !== (savedComments[k] ?? "").trim())
      out.comments[k] = c;
  }
  return out;
}

/** The draft laid over what the server holds, for the keys the draft names. */
export function applyDraft(
  fields: Record<string, DraftField>,
  comments: Record<string, string>,
  draft: AnswerDraft,
): { fields: Record<string, DraftField>; comments: Record<string, string> } {
  return {
    fields: { ...fields, ...draft.fields },
    comments: { ...comments, ...draft.comments },
  };
}
