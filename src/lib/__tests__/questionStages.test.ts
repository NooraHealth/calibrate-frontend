import { SHARED_SECTION } from "@/lib/identicalResponses";
import type { Step } from "@/components/human-labelling/questionStepsTypes";
import { REVIEW_STAGE, type Stage } from "@/components/human-labelling/questionStagesTypes";
import {
  OTHER_STAGE,
  SHARED_TITLE_IDENTICAL,
  SHARED_TITLE_SWITCH,
  answeredCount,
  buildStages,
  firstUnfinishedStage,
  focusOf,
  leftOver,
  nextOpenStep,
  nextStageId,
  prevStageId,
  resolveStage,
  shortQuestionTitle,
  stageState,
  stepAnswered,
  stepSettled,
} from "../questionStages";

const step = (key: string, over: Partial<Step> = {}): Step => ({
  key,
  uuid: `uuid-${key}`,
  name: key,
  options: [],
  comment: "",
  reasoningMode: "optional",
  reasonNeeded: false,
  missing: false,
  optional: false,
  ...over,
});

const stage = (id: string, steps: Step[], over: Partial<Stage> = {}): Stage => ({
  id,
  label: id,
  title: id,
  focus: null,
  steps,
  ...over,
});

const keysOf = (st: Stage) => st.steps.map((s) => s.key);

/** A stage with every question answered, one with some, and one with none. */
const done = () => stage("Done", [step("d1", { value: true }), step("d2", { value: 2 })]);
const partly = () => stage("Partly", [step("p1", { value: false }), step("p2")]);
const todo = () => stage("Todo", [step("t1"), step("t2")]);

describe("buildStages", () => {
  it("makes no stage out of no questions", () => {
    expect(buildStages([])).toEqual([]);
  });

  it("names each known heading and says which part of the ticket it is about", () => {
    const stages = buildStages([
      step("a", { section: "The user's message" }),
      step("b", { section: "The summary" }),
      step("c", { section: "Response 1" }),
      step("d", { section: "Response 2" }),
      step("e", { section: "Compare the responses" }),
    ]);
    expect(stages.map((s) => [s.id, s.label, s.title, s.focus])).toEqual([
      ["The user's message", "Message", "The user's message", "message"],
      ["The summary", "Summary", "The summary", "summary"],
      ["Response 1", "Response 1", "Response 1", "response-1"],
      ["Response 2", "Response 2", "Response 2", "response-2"],
      ["Compare the responses", "Compare", "Compare the responses", "compare"],
    ]);
    expect(stages.map(keysOf)).toEqual([["a"], ["b"], ["c"], ["d"], ["e"]]);
  });

  it("gives a heading it does not know a stage named after the heading, about no part of the ticket", () => {
    const [only] = buildStages([step("a", { section: "Follow-up" }), step("b", { section: "Follow-up" })]);
    expect(only).toMatchObject({ id: "Follow-up", label: "Follow-up", title: "Follow-up", focus: null });
    expect(keysOf(only)).toEqual(["a", "b"]);
  });

  it("puts questions with no heading at the start into a stage of their own", () => {
    const stages = buildStages([
      step("a"),
      step("b", { section: null }),
      step("c", { section: "   " }),
      step("d", { section: "Response 1" }),
    ]);
    expect(stages.map((s) => s.id)).toEqual([OTHER_STAGE, "Response 1"]);
    expect(stages[0]).toMatchObject({ label: "Questions", title: "Questions", focus: null });
    expect(keysOf(stages[0])).toEqual(["a", "b", "c"]);
    expect(keysOf(stages[1])).toEqual(["d"]);
  });

  it("carries a question with no heading on in the stage before it", () => {
    const stages = buildStages([
      step("a", { section: "The summary" }),
      step("b"),
      step("c", { section: "Response 1" }),
      step("d", { section: "" }),
      step("e"),
    ]);
    expect(stages.map((s) => s.id)).toEqual(["The summary", "Response 1"]);
    expect(stages.map(keysOf)).toEqual([["a", "b"], ["c", "d", "e"]]);
  });

  it("joins a heading that comes back later to the stage it already has", () => {
    const stages = buildStages([
      step("a", { section: "Response 1" }),
      step("b", { section: "Response 2" }),
      step("c", { section: "Response 1" }),
      step("d"),
      step("e", { section: "Response 2" }),
    ]);
    expect(stages.map((s) => s.id)).toEqual(["Response 1", "Response 2"]);
    // "d" has no heading, so it follows "c" into Response 1, the stage before it.
    expect(stages.map(keysOf)).toEqual([["a", "c", "d"], ["b", "e"]]);
  });

  it("reads a heading without the spaces around it", () => {
    const stages = buildStages([step("a", { section: "  The summary " }), step("b", { section: "The summary" })]);
    expect(stages).toHaveLength(1);
    expect(stages[0]).toMatchObject({ id: "The summary", label: "Summary", focus: "summary" });
  });

  it("puts a question headed like the no-heading stage in with it", () => {
    const stages = buildStages([step("a"), step("b", { section: "Response 1" }), step("c", { section: OTHER_STAGE })]);
    expect(stages.map((s) => s.id)).toEqual([OTHER_STAGE, "Response 1"]);
    expect(keysOf(stages[0])).toEqual(["a", "c"]);
  });

  it("calls the one stage for two identical responses 'The response'", () => {
    for (const opts of [undefined, {}, { sharedBySwitch: false }]) {
      const [shared] = buildStages([step("a", { section: SHARED_SECTION })], opts);
      expect(shared).toMatchObject({
        id: SHARED_SECTION,
        label: SHARED_TITLE_IDENTICAL,
        title: SHARED_TITLE_IDENTICAL,
        focus: "responses",
      });
    }
    expect(SHARED_TITLE_IDENTICAL).toBe("The response");
  });

  it("calls it 'Both responses' when the rater chose to answer once for both", () => {
    const stages = buildStages(
      [
        step("a", { section: "The user's message" }),
        step("b", { section: SHARED_SECTION }),
        step("c", { section: SHARED_SECTION }),
      ],
      { sharedBySwitch: true },
    );
    expect(stages[1]).toMatchObject({
      id: SHARED_SECTION,
      label: SHARED_TITLE_SWITCH,
      title: SHARED_TITLE_SWITCH,
      focus: "responses",
    });
    expect(keysOf(stages[1])).toEqual(["b", "c"]);
    expect(SHARED_TITLE_SWITCH).toBe("Both responses");
    // The switch renames only the shared stage.
    expect(stages[0]).toMatchObject({ label: "Message", title: "The user's message" });
  });
});

describe("stepAnswered and stepSettled", () => {
  it("counts any picked value as an answer, No and zero included", () => {
    expect(stepAnswered(step("a", { value: true }))).toBe(true);
    expect(stepAnswered(step("a", { value: false }))).toBe(true);
    expect(stepAnswered(step("a", { value: 0 }))).toBe(true);
    expect(stepAnswered(step("a", { value: 3 }))).toBe(true);
  });

  it("counts a question with no value as not answered", () => {
    expect(stepAnswered(step("a"))).toBe(false);
    expect(stepAnswered(step("a", { value: null }))).toBe(false);
    expect(stepAnswered(step("a", { value: undefined }))).toBe(false);
  });

  it("settles a question only once its answer owes no words", () => {
    expect(stepSettled(step("a", { value: 1 }))).toBe(true);
    expect(stepSettled(step("a", { value: 1, reasonNeeded: true }))).toBe(false);
    expect(stepSettled(step("a"))).toBe(false);
    expect(stepSettled(step("a", { reasonNeeded: true }))).toBe(false);
  });
});

describe("stageState", () => {
  it("is todo while nothing is answered", () => {
    expect(stageState(todo())).toBe("todo");
    expect(stageState(stage("Empty", []))).toBe("todo");
  });

  it("is partly once some questions are answered and others are not", () => {
    expect(stageState(partly())).toBe("partly");
  });

  it("is done when every question is answered", () => {
    expect(stageState(done())).toBe("done");
    expect(stageState(stage("No", [step("a", { value: false }), step("b", { value: 0 })]))).toBe("done");
  });

  it("is partly while an answer still needs its words", () => {
    const st = stage("S", [step("a", { value: true }), step("b", { value: 1, reasonNeeded: true })]);
    expect(stageState(st)).toBe("partly");
  });

  it("does not wait for an optional question left blank", () => {
    const st = stage("S", [step("a", { value: true }), step("b", { optional: true })]);
    expect(stageState(st)).toBe("done");
  });

  it("waits for the words of an optional question that was answered", () => {
    const st = stage("S", [step("a", { value: true }), step("b", { optional: true, value: 2, reasonNeeded: true })]);
    expect(stageState(st)).toBe("partly");
  });

  it("is done when an optional question is answered in full", () => {
    const st = stage("S", [step("a", { value: true }), step("b", { optional: true, value: 2 })]);
    expect(stageState(st)).toBe("done");
  });

  it("is todo, not done, when every question is optional and none is touched", () => {
    const st = stage("S", [step("a", { optional: true }), step("b", { optional: true })]);
    expect(stageState(st)).toBe("todo");
  });

  it("is done when only the optional question of a stage is answered and the rest are optional", () => {
    const st = stage("S", [step("a", { optional: true, value: 1 }), step("b", { optional: true })]);
    expect(stageState(st)).toBe("done");
  });
});

describe("answeredCount", () => {
  it("counts the questions that hold an answer, with or without their words", () => {
    expect(answeredCount(todo())).toBe(0);
    expect(answeredCount(partly())).toBe(1);
    expect(answeredCount(done())).toBe(2);
    expect(answeredCount(stage("S", [step("a", { value: 0, reasonNeeded: true }), step("b")]))).toBe(1);
    expect(answeredCount(stage("Empty", []))).toBe(0);
  });
});

describe("firstUnfinishedStage", () => {
  it("opens on the first stage with something left", () => {
    expect(firstUnfinishedStage([done(), partly(), todo()])).toBe("Partly");
    expect(firstUnfinishedStage([done(), todo(), partly()])).toBe("Todo");
    expect(firstUnfinishedStage([todo()])).toBe("Todo");
  });

  it("opens on the review once nothing is left", () => {
    expect(firstUnfinishedStage([done(), done()])).toBe(REVIEW_STAGE);
  });

  it("opens on the review when there are no stages", () => {
    expect(firstUnfinishedStage([])).toBe(REVIEW_STAGE);
  });

  it("stops on a stage whose answer still needs its words", () => {
    const owes = stage("Owes", [step("a", { value: 1, reasonNeeded: true })]);
    expect(firstUnfinishedStage([done(), owes, todo()])).toBe("Owes");
  });
});

describe("nextStageId", () => {
  const stages = [stage("A", []), stage("B", []), stage("C", [])];

  it("moves to the stage after the open one", () => {
    expect(nextStageId(stages, "A")).toBe("B");
    expect(nextStageId(stages, "B")).toBe("C");
  });

  it("moves to the review after the last stage", () => {
    expect(nextStageId(stages, "C")).toBe(REVIEW_STAGE);
    expect(nextStageId([stage("Only", [])], "Only")).toBe(REVIEW_STAGE);
  });

  it("moves to the review from an id no stage has", () => {
    expect(nextStageId(stages, "Nowhere")).toBe(REVIEW_STAGE);
    expect(nextStageId(stages, REVIEW_STAGE)).toBe(REVIEW_STAGE);
    expect(nextStageId([], "A")).toBe(REVIEW_STAGE);
  });
});

describe("prevStageId", () => {
  const stages = [stage("A", []), stage("B", []), stage("C", [])];

  it("goes back one stage", () => {
    expect(prevStageId(stages, "C")).toBe("B");
    expect(prevStageId(stages, "B")).toBe("A");
  });

  it("has nowhere to go back to from the first stage", () => {
    expect(prevStageId(stages, "A")).toBeNull();
  });

  it("goes back from the review to the last stage", () => {
    expect(prevStageId(stages, REVIEW_STAGE)).toBe("C");
  });

  it("has nowhere to go back to from the review of a case with no stages", () => {
    expect(prevStageId([], REVIEW_STAGE)).toBeNull();
  });

  it("has nowhere to go back to from an id no stage has", () => {
    expect(prevStageId(stages, "Nowhere")).toBeNull();
    expect(prevStageId([], "A")).toBeNull();
  });
});

describe("focusOf", () => {
  const stages = buildStages([
    step("a", { section: "The user's message" }),
    step("b", { section: "Follow-up" }),
    step("c", { section: SHARED_SECTION }),
  ]);

  it("names the part of the ticket the open stage is about", () => {
    expect(focusOf(stages, "The user's message")).toBe("message");
    expect(focusOf(stages, SHARED_SECTION)).toBe("responses");
  });

  it("is null for a stage about no one part, the review and an unknown id", () => {
    expect(focusOf(stages, "Follow-up")).toBeNull();
    expect(focusOf(stages, REVIEW_STAGE)).toBeNull();
    expect(focusOf(stages, "Nowhere")).toBeNull();
    expect(focusOf([], "The user's message")).toBeNull();
  });
});

describe("nextOpenStep", () => {
  it("finds the first question still waiting for an answer", () => {
    const st = stage("S", [step("a", { value: false }), step("b"), step("c")]);
    expect(nextOpenStep(st)?.key).toBe("b");
  });

  it("passes over an answer that only needs its words", () => {
    const st = stage("S", [step("a", { value: 1, reasonNeeded: true }), step("b", { optional: true })]);
    expect(nextOpenStep(st)?.key).toBe("b");
  });

  it("is null when every question holds an answer or the stage has none", () => {
    expect(nextOpenStep(done())).toBeNull();
    expect(nextOpenStep(stage("Empty", []))).toBeNull();
  });
});

describe("leftOver", () => {
  it("lists nothing when there are no stages or every question is settled", () => {
    expect(leftOver([])).toEqual([]);
    expect(leftOver([done(), stage("Empty", [])])).toEqual([]);
  });

  it("lists the unanswered questions that are not optional, in order, with their stage", () => {
    const a = partly();
    const b = todo();
    const left = leftOver([done(), a, b]);
    expect(left.map((l) => [l.stage.id, l.step.key, l.needsWords])).toEqual([
      ["Partly", "p2", false],
      ["Todo", "t1", false],
      ["Todo", "t2", false],
    ]);
    expect(left[0].stage).toBe(a);
    expect(left[0].step).toBe(a.steps[1]);
  });

  it("leaves out an optional question that was left blank", () => {
    const st = stage("S", [step("a", { optional: true }), step("b", { optional: true, value: null })]);
    expect(leftOver([st])).toEqual([]);
  });

  it("lists an answer that still needs its words, optional or not", () => {
    const st = stage("S", [
      step("a", { value: 1, reasonNeeded: true }),
      step("b", { value: false, reasonNeeded: true, optional: true }),
      step("c", { value: 2 }),
      step("d", { optional: true }),
      step("e"),
    ]);
    expect(leftOver([st]).map((l) => [l.step.key, l.needsWords])).toEqual([
      ["a", true],
      ["b", true],
      ["e", false],
    ]);
  });
});

describe("shortQuestionTitle", () => {
  it("drops the response a question names, since its stage already says it", () => {
    expect(shortQuestionTitle("Response 1 – Clinical accuracy")).toBe("Clinical accuracy");
    expect(shortQuestionTitle("Response 2 - Communication quality")).toBe("Communication quality");
    expect(shortQuestionTitle("Response1–Probing needed and done")).toBe("Probing needed and done");
    expect(shortQuestionTitle("  response 2 –  relevance  ")).toBe("Relevance");
  });

  it("drops 'Response' with no number, the way the shared stage names its questions", () => {
    expect(shortQuestionTitle("Response – Clinical accuracy")).toBe("Clinical accuracy");
    expect(shortQuestionTitle("Response - clinical accuracy")).toBe("Clinical accuracy");
  });

  it("drops 'Summarized query:' in any case", () => {
    expect(shortQuestionTitle("Summarized query: accuracy")).toBe("Accuracy");
    expect(shortQuestionTitle("SUMMARIZED QUERY :Completeness")).toBe("Completeness");
  });

  it("keeps a name with no such start, trimmed and starting with a capital", () => {
    expect(shortQuestionTitle("Urgency of the case")).toBe("Urgency of the case");
    expect(shortQuestionTitle("  urgency of the case ")).toBe("Urgency of the case");
    expect(shortQuestionTitle("Preference between responses")).toBe("Preference between responses");
  });

  it("leaves alone a name that only looks like a response question", () => {
    expect(shortQuestionTitle("Response 3 – Tone")).toBe("Response 3 – Tone");
    expect(shortQuestionTitle("Response time is fine")).toBe("Response time is fine");
    expect(shortQuestionTitle("Responses – compared")).toBe("Responses – compared");
    expect(shortQuestionTitle("About Response 1 – Tone")).toBe("About Response 1 – Tone");
  });

  it("keeps the whole name when nothing follows the part it would drop", () => {
    expect(shortQuestionTitle("Response 1 –")).toBe("Response 1 –");
    expect(shortQuestionTitle("  Summarized query:  ")).toBe("Summarized query:");
  });

  it("returns an empty name as it is", () => {
    expect(shortQuestionTitle("")).toBe("");
    expect(shortQuestionTitle("   ")).toBe("");
  });
});

describe("resolveStage", () => {
  const message = () => stage("The user's message", [step("m", { value: true })], { focus: "message" });
  const first = (over: Partial<Step> = {}) => stage("Response 1", [step("r1", over)], { focus: "response-1" });
  const second = (over: Partial<Step> = {}) => stage("Response 2", [step("r2", over)], { focus: "response-2" });
  const shared = (over: Partial<Step> = {}) => stage(SHARED_SECTION, [step("rs", over)], { focus: "responses" });
  const compare = (over: Partial<Step> = {}) => stage("Compare the responses", [step("c", over)], { focus: "compare" });

  it("shows the review when the page asks for it, whatever is left", () => {
    expect(resolveStage([message(), first(), second(), compare()], REVIEW_STAGE)).toBe(REVIEW_STAGE);
    expect(resolveStage([], REVIEW_STAGE)).toBe(REVIEW_STAGE);
  });

  it("shows the stage the page names when the case has it, finished or not", () => {
    const stages = [message(), first(), second(), compare()];
    expect(resolveStage(stages, "The user's message")).toBe("The user's message");
    expect(resolveStage(stages, "Compare the responses")).toBe("Compare the responses");
    expect(resolveStage(stages, "Response 2")).toBe("Response 2");
  });

  it("starts a case just opened on its first stage with anything left", () => {
    expect(resolveStage([message(), first({ value: 1 }), second(), compare()], null)).toBe("Response 2");
    expect(resolveStage([todo(), done()], null)).toBe("Todo");
  });

  it("starts a case just opened on the review when everything is done or there are no stages", () => {
    expect(resolveStage([message(), first({ value: 1 }), second({ value: 0 })], null)).toBe(REVIEW_STAGE);
    expect(resolveStage([], null)).toBe(REVIEW_STAGE);
  });

  it("moves to the one stage for both responses when the named stage is gone after a merge", () => {
    const merged = [message(), shared({ value: 2 }), compare()];
    expect(resolveStage(merged, "Response 1")).toBe(SHARED_SECTION);
    expect(resolveStage(merged, "Response 2")).toBe(SHARED_SECTION);
  });

  it("prefers the stage for both responses over Response 1 when a case somehow has both", () => {
    expect(resolveStage([first(), shared()], "Gone")).toBe(SHARED_SECTION);
    expect(resolveStage([shared(), first()], "Gone")).toBe(SHARED_SECTION);
  });

  it("moves to Response 1 when the named stage is gone after a split", () => {
    const split = [message(), first({ value: 1 }), second(), compare()];
    expect(resolveStage(split, SHARED_SECTION)).toBe("Response 1");
    // Only Response 1 stands for the responses: Response 2 alone is not where the reader is sent.
    expect(resolveStage([message(), first()], "Gone")).toBe("Response 1");
  });

  it("falls back to the first stage with anything left when no stage is about the responses", () => {
    expect(resolveStage([message(), compare()], "Response 1")).toBe("Compare the responses");
    expect(resolveStage([message(), second(), compare()], "Gone")).toBe("Response 2");
  });

  it("falls back to the review when the named stage is gone and nothing is left", () => {
    expect(resolveStage([message(), compare({ value: 1 })], "Gone")).toBe(REVIEW_STAGE);
    expect(resolveStage([], "Gone")).toBe(REVIEW_STAGE);
  });
});
