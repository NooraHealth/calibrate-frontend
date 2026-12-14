import {
  planSimilarOff,
  planSimilarOn,
  similarFromAnswers,
  type Answers,
} from "../similarAnswers";
import { SIMILAR_RESPONSE_NOTE } from "@/lib/similarResponses";

const plan = {
  asked: ["a"],
  mirrors: new Map([["r1", "r2"]]),
  compare: ["cmp"],
};
const same = () => true;
const a = (value: unknown, comment = "") => ({ value, comment });

describe("similarFromAnswers", () => {
  it("is on for an item whose comparison carries the note", () => {
    const answers: Answers = {
      "i1:cmp": a(true, SIMILAR_RESPONSE_NOTE),
      "i2:cmp": a(true, "Exact same response so cant be compared"),
      "i3:cmp": a(false, ""),
    };
    expect(similarFromAnswers(answers, ["i1", "i2", "i3", "i4"], ["cmp"])).toEqual({
      i1: true,
    });
  });
});

describe("planSimilarOn", () => {
  it("copies Response 1 onto Response 2, with its reason, and notes the comparison", () => {
    const { next, replaces } = planSimilarOn(
      { "i:r1": a(true, "why") },
      "i",
      plan,
      same,
    );
    expect(next["i:r2"]).toEqual(a(true, "why"));
    expect(next["i:cmp"]).toEqual(a(true, SIMILAR_RESPONSE_NOTE));
    expect(replaces).toBe(false);
  });

  it("asks nothing and writes nothing on the comparison when nothing is answered", () => {
    const { next, replaces } = planSimilarOn({}, "i", plan, same);
    expect(next["i:cmp"]).toBeUndefined();
    expect(replaces).toBe(false);
  });

  it("needs confirmation when Response 2 holds a different answer", () => {
    const { next, replaces } = planSimilarOn(
      { "i:r1": a(true), "i:r2": a(false) },
      "i",
      plan,
      same,
    );
    expect(replaces).toBe(true);
    expect(next["i:r2"].value).toBe(true);
  });

  it("needs confirmation when the comparison holds another answer", () => {
    expect(
      planSimilarOn({ "i:r1": a(true), "i:cmp": a(false) }, "i", plan, same).replaces,
    ).toBe(true);
  });

  it("does not need confirmation when the answers already match", () => {
    expect(
      planSimilarOn(
        { "i:r1": a(true), "i:r2": a(true), "i:cmp": a(true, SIMILAR_RESPONSE_NOTE) },
        "i",
        plan,
        same,
      ).replaces,
    ).toBe(false);
  });

  it("clears a Response 2 answer when Response 1 has none, and says it replaces it", () => {
    const { next, replaces } = planSimilarOn({ "i:r2": a(false) }, "i", plan, same);
    expect(replaces).toBe(true);
    expect(next["i:r2"]).toEqual({ value: null, comment: "" });
  });

  it("clears a stray comparison answer when nothing is answered on Response 1", () => {
    const { next, replaces } = planSimilarOn({ "i:cmp": a(false) }, "i", plan, same);
    expect(replaces).toBe(true);
    expect(next["i:cmp"]).toEqual({ value: null, comment: "" });
  });

  it("leaves a comparison with no same-response choice alone", () => {
    const { next } = planSimilarOn(
      { "i:r1": a(true), "i:cmp": a(false) },
      "i",
      plan,
      () => undefined,
    );
    expect(next["i:cmp"]).toEqual(a(false));
  });
});

describe("planSimilarOff", () => {
  it("removes only the comparison answers carrying the note and keeps Response 2", () => {
    const answers: Answers = {
      "i:r2": a(true),
      "i:cmp": a(true, SIMILAR_RESPONSE_NOTE),
    };
    const next = planSimilarOff(answers, "i", ["cmp"]);
    expect(next["i:cmp"]).toEqual({ value: null, comment: "" });
    expect(next["i:r2"]).toEqual(a(true));
  });

  it("keeps a comparison answer the rater gave", () => {
    const answers: Answers = { "i:cmp": a(false, "mine") };
    expect(planSimilarOff(answers, "i", ["cmp"])["i:cmp"]).toEqual(a(false, "mine"));
  });
});
