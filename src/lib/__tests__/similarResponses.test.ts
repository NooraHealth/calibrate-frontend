import {
  SIMILARITY_THRESHOLD,
  diffTexts,
  responseToShow,
  responsesAreSimilar,
  wordSimilarity,
  wordsOf,
} from "../similarResponses";

const one = "Please continue breastfeeding. Give ORS after every loose stool and watch for signs of dehydration.";
const two = "Please keep breastfeeding. Give ORS after each loose stool and look for signs of dehydration right away.";

describe("similarResponses", () => {
  it("reads words in any script and drops punctuation", () => {
    expect(wordsOf("Hello, World! 2 बच्चे")).toEqual(["hello", "world", "2", "बच्चे"]);
    expect(wordsOf("")).toEqual([]);
  });

  it("scores the same wording 1 and unrelated wording low", () => {
    expect(wordSimilarity(one, one)).toBe(1);
    expect(wordSimilarity("", "")).toBe(1);
    expect(wordSimilarity("a b c", "x y z")).toBe(0);
  });

  it("is symmetric", () => {
    expect(wordSimilarity(one, two)).toBeCloseTo(wordSimilarity(two, one), 10);
  });

  it("offers the question only for close but not identical texts", () => {
    const close = { label: "Response 1", text: "Please give ORS after every loose stool and keep feeding your baby at the breast today" };
    const closer = { label: "Response 2", text: "Please give ORS after every loose stool and keep feeding your baby at the breast now" };
    expect(wordSimilarity(close.text, closer.text)).toBeGreaterThanOrEqual(SIMILARITY_THRESHOLD);
    expect(responsesAreSimilar(close, closer)).toBe(true);
    expect(responsesAreSimilar(close, { ...close })).toBe(false);
    expect(responsesAreSimilar(close, { label: "Response 2", text: "Go to the clinic" })).toBe(false);
  });

  it("marks the words that differ and joins back to the text", () => {
    const d = diffTexts(one, two);
    expect(d.a.map((p) => p.text).join("")).toBe(one);
    expect(d.b.map((p) => p.text).join("")).toBe(two);
    const changedA = d.a.filter((p) => p.changed).map((p) => p.text.trim().toLowerCase());
    expect(changedA).toEqual(expect.arrayContaining(["continue", "every"]));
    expect(d.b.some((p) => p.changed && /right away/.test(p.text))).toBe(true);
  });

  it("shows the response with more words, Response 1 on a tie", () => {
    const a = { label: "Response 1", text: "one two three" };
    const b = { label: "Response 2", text: "one two three four" };
    expect(responseToShow(a, b)).toBe(b);
    expect(responseToShow(b, a)).toBe(b);
    expect(responseToShow(a, { label: "Response 2", text: "uno dos tres" })).toBe(a);
  });
});
