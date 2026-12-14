/**
 * Two responses that are not exactly the same but say almost the same thing.
 * When their wording overlaps enough, the rater is asked whether they see the two
 * as similar. Answering yes means the rater answers once, and the page saves the
 * same answers for both responses (the same way it does for identical responses).
 *
 * Everything here is pure: how alike two texts are, which words differ, and which
 * response is shown when the rater says yes.
 */

/** The share of shared words (0 to 1) from which the question is offered. */
export const SIMILARITY_THRESHOLD = 0.85;

/** What the comparison questions carry when the rater said the two responses are similar. */
export const SIMILAR_RESPONSE_NOTE = "Very similar responses, rated once";

/** The words of a text, lower-cased, with punctuation dropped. Works for any script. */
export function wordsOf(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

/** Marks, for each word of `a` and of `b`, whether the other text lacks it at that place (longest common run of words). */
function changedWords(a: string[], b: string[]): { a: boolean[]; b: boolean[]; common: number } {
  const n = a.length;
  const m = b.length;
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const changedA = new Array<boolean>(n).fill(true);
  const changedB = new Array<boolean>(m).fill(true);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      changedA[i] = false;
      changedB[j] = false;
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  return { a: changedA, b: changedB, common: table[0][0] };
}

/** How alike two texts are: twice the words they share in order, over all their words. 1 is the same wording, 0 shares none. */
export function wordSimilarity(a: string, b: string): number {
  const wa = wordsOf(a);
  const wb = wordsOf(b);
  if (wa.length + wb.length === 0) return 1;
  return (2 * changedWords(wa, wb).common) / (wa.length + wb.length);
}

export type TextPiece = { text: string; changed: boolean };

/** A text cut into pieces, the words the other text lacks marked as changed. The pieces join back into the text exactly. */
function pieces(text: string, changed: boolean[]): TextPiece[] {
  const parts = text.match(/[\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+/gu) ?? [];
  const isWord = parts.map((part) => /^[\p{L}\p{M}\p{N}]+$/u.test(part));
  let word = 0;
  const flags = parts.map((_, i) => (isWord[i] ? changed[word++] : false));
  // Spaces and punctuation between two changed words belong to the change, so it reads as one run.
  for (let i = 1; i < parts.length - 1; i++) {
    if (!isWord[i] && flags[i - 1] && flags[i + 1]) flags[i] = true;
  }
  const out: TextPiece[] = [];
  parts.forEach((part, i) => {
    const last = out[out.length - 1];
    if (last && last.changed === flags[i]) last.text += part;
    else out.push({ text: part, changed: flags[i] });
  });
  return out;
}

/** Both texts as pieces, with the words that differ marked on each. */
export function diffTexts(a: string, b: string): { a: TextPiece[]; b: TextPiece[] } {
  const marks = changedWords(wordsOf(a), wordsOf(b));
  return { a: pieces(a, marks.a), b: pieces(b, marks.b) };
}

export type ResponseText = { label: string; text: string };

/**
 * Whether to ask the rater if the two responses are similar: both are there, they
 * are not exactly the same, and they overlap by at least the threshold. Each
 * response is read as the rater sees it first (the English when there is one).
 */
export function responsesAreSimilar(one: ResponseText, two: ResponseText): boolean {
  if (one.text.trim() === two.text.trim()) return false;
  return wordSimilarity(one.text, two.text) >= SIMILARITY_THRESHOLD;
}

/** The response shown when the rater says the two are similar: the one with more words, Response 1 on a tie. */
export function responseToShow(one: ResponseText, two: ResponseText): ResponseText {
  return wordsOf(two.text).length > wordsOf(one.text).length ? two : one;
}
