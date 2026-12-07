import { EVAL_TARGET_CHIP_CLASS } from "@/components/test-results/evalTargetChip";
import {
  buildLabellingJobTour,
  type LabellingTourQuestion,
} from "../labellingJob";

const binary: LabellingTourQuestion = {
  uuid: "b",
  outputType: "binary",
  reasoningMode: "hidden",
};
const rating: LabellingTourQuestion = {
  uuid: "r",
  outputType: "rating",
  reasoningMode: "hidden",
};
const build = (
  overrides: Partial<Parameters<typeof buildLabellingJobTour>[0]> = {},
) =>
  buildLabellingJobTour({
    jobUuid: "job-1",
    onPreviewAnswer: jest.fn(),
    kind: "llm",
    hasItemDetails: false,
    questions: [binary],
    commentsEnabled: false,
    ...overrides,
  }).steps;
const titles = (steps: ReturnType<typeof build>) => steps.map((s) => s.title);

describe("buildLabellingJobTour", () => {
  it("has its own seen flag for each job", () => {
    const id = (jobUuid: string) =>
      buildLabellingJobTour({
        jobUuid,
        onPreviewAnswer: jest.fn(),
        kind: "llm",
        hasItemDetails: false,
        questions: [],
        commentsEnabled: false,
      }).id;
    expect(id("a")).toBe("labelling-job:a");
    expect(id("a")).not.toBe(id("b"));
  });

  it("asks for each card to show its place and offer Back", () => {
    expect(
      buildLabellingJobTour({
        jobUuid: "a",
        onPreviewAnswer: jest.fn(),
        kind: "llm",
        hasItemDetails: false,
        questions: [],
        commentsEnabled: false,
      }),
    ).toMatchObject({ showStepCount: true, allowBack: true });
  });

  it("has only the steps this job needs", () => {
    expect(titles(build())).toEqual([
      "Read the conversation",
      "Binary questions",
      "Check your progress",
      "Submit your answers",
    ]);
  });

  it("adds Item details and comments only when they are there", () => {
    const steps = titles(
      build({ hasItemDetails: true, commentsEnabled: true }),
    );
    expect(steps).toContain("Case details");
    expect(steps).toContain("Leave a comment");
  });

  it("shows choices and scores separately when a job has both, on the first of each", () => {
    const steps = build({ questions: [binary, rating] });
    expect(titles(steps)).toContain("Binary questions");
    expect(titles(steps)).toContain("Rating questions");
    expect(steps.find((s) => s.title === "Binary questions")?.anchor).toBe(
      "#question-b",
    );
    expect(steps.find((s) => s.title === "Rating questions")?.anchor).toBe(
      "#question-r",
    );
  });

  it("explains ratings alone when a job has only ratings", () => {
    const steps = build({ questions: [rating] });
    expect(titles(steps)).toContain("Rating questions");
    expect(titles(steps)).not.toContain("Binary questions");
    expect(steps[1].description).toContain("rating");
  });

  it.each([
    [
      "optional",
      "Share the reasoning behind your choice to help the team understand your rationale and resolve disagreements, if they arise",
    ],
    [
      "required",
      "Share the reasoning behind your choice to help the team understand your rationale and resolve disagreements, if they arise. You must add it before you can submit.",
    ],
  ] as const)("words the reason step for %s", (reasoningMode, words) => {
    const step = build({ questions: [{ ...binary, reasoningMode }] }).find(
      (s) => s.title === "Add a reason",
    );
    expect(step?.description).toBe(words);
  });

  it("says some need a reason when a job mixes them, and points at one that has a box", () => {
    const step = build({
      questions: [
        binary,
        { ...rating, reasoningMode: "required" },
        { uuid: "o", outputType: "binary", reasoningMode: "optional" },
      ],
    }).find((s) => s.title === "Add a reason");
    expect(step?.description).toContain("Some questions need it");
    expect(step?.anchor).toBe('#question-r [data-tutorial="reason-box"]');
  });

  it("shows the question answered for the reason step only, and undoes it", async () => {
    const onPreviewAnswer = jest.fn();
    const step = build({
      onPreviewAnswer,
      questions: [{ ...binary, reasoningMode: "optional" }],
    }).find((s) => s.title === "Add a reason");
    expect(step?.anchor).toBe('#question-b [data-tutorial="reason-box"]');
    await step?.prepare?.();
    expect(onPreviewAnswer).toHaveBeenLastCalledWith("b");
    step?.leave?.();
    expect(onPreviewAnswer).toHaveBeenLastCalledWith(null);
  });

  it("shows the first question answered for the progress step, so the bar has something in it", async () => {
    const onPreviewAnswer = jest.fn();
    const step = build({ onPreviewAnswer, questions: [binary, rating] }).find(
      (s) => s.title === "Check your progress",
    );
    expect(step?.description).not.toContain("green");
    await step?.prepare?.();
    expect(onPreviewAnswer).toHaveBeenLastCalledWith("b");
    step?.leave?.();
    expect(onPreviewAnswer).toHaveBeenLastCalledWith(null);
  });

  it("leaves reasons out when every question hides them", () => {
    expect(titles(build())).not.toContain("Add a reason");
  });

  it.each([
    ["conversation", "Read the conversation"],
    ["ticket", "Read the ticket"],
    ["llm-general", "Read the input and output"],
    ["stt", "Compare the transcripts"],
    ["tts", "Listen to the audio"],
    ["tool-call", "Compare the two answers"],
  ] as const)("opens a %s job with its own reading step", (kind, title) => {
    expect(build({ kind })[0].title).toBe(title);
  });

  it("says nothing of the Co-pilot or an AI in a ticket's walkthrough", () => {
    const text = build({ kind: "ticket" })
      .map((step) => `${step.title} ${step.description}`)
      .join(" ");
    expect(text.length).toBeGreaterThan(100);
    expect(text).not.toMatch(/co-?pilot|\bAI\b|generat(?:e|ed)|\bdraft/i);
  });

  it("draws what a card names the way the page draws it", () => {
    expect(build()[0].description).toContain(EVAL_TARGET_CHIP_CLASS);
    expect(build()[0].description).toContain(">Evaluation target</span>");
    expect(build({ kind: "stt" })[0].description).toContain(
      "<strong>Reference transcript</strong>",
    );
    expect(build({ kind: "tool-call" })[0].description).toContain(
      "<strong>Expected answer</strong>",
    );
    expect(build().at(-1)?.description).toBe(
      "Press this to submit your answers and go to the next case",
    );
  });

  it("names a binary question's own two answers", () => {
    const text = build({
      questions: [{ ...binary, trueLabel: "Pass", falseLabel: "Fail" }],
    })[1].description;
    expect(text).toContain(">Pass</span>");
    expect(text).toContain(">Fail</span>");
  });

  it("says which end of a rating is which, when the scale is known", () => {
    const rated = (scale: Partial<LabellingTourQuestion>) =>
      build({ questions: [{ ...rating, ...scale }] })[1].description;
    expect(rated({ scaleMin: 1, scaleMax: 5 })).toContain(
      "1 is the lowest and 5 is the highest",
    );
    expect(rated({})).not.toContain("lowest");
  });

  it("does not offer progress on an item with no questions, and ends on saving", () => {
    const steps = build({ questions: [] });
    expect(titles(steps)).not.toContain("Check your progress");
    expect(steps[steps.length - 1].actionLabel).toBe("Start labelling");
  });

  describe("a ticket job that saves as it goes", () => {
    const ticket = (o: Partial<Parameters<typeof buildLabellingJobTour>[0]> = {}) =>
      build({ kind: "ticket", autosave: true, ...o });

    it("follows the page in order and never mentions submitting", () => {
      const steps = ticket({
        hasItemDetails: true,
        hasSummary: true,
        commentsEnabled: true,
        questions: [{ ...binary, reasoningMode: "optional" }],
      });
      expect(titles(steps)).toEqual([
        "Pick a case",
        "Read the ticket",
        "Case details",
        "Summary and profile",
        "Answer the questions",
        "Leave a comment",
        "Your answers save as you go",
        "Move to the next case",
      ]);
      const text = steps.map((s) => `${s.title} ${s.description}`).join(" ");
      expect(text).not.toMatch(/submit your answers|press this to submit/i);
      expect(steps[steps.length - 1].actionLabel).toBe("Start labelling");
    });

    it("points each step at a part of the page that carries its anchor", () => {
      const anchors = ticket({ hasItemDetails: true, hasSummary: true, commentsEnabled: true, questions: [{ ...binary, reasoningMode: "optional" }] }).map((s) => s.anchor);
      expect(anchors).toEqual([
        '[data-tutorial="case-list"]',
        '[data-tutorial="job-item"]',
        '[data-tutorial="item-details"]',
        '[data-tutorial="job-summary"]',
        '[data-tutorial="job-open-question"]',
        '[data-tutorial="job-comments"]',
        '[data-tutorial="job-saved"]',
        '[data-tutorial="case-list"]',
      ]);
    });

    it("leaves out what the ticket does not have", () => {
      const steps = ticket({ questions: [binary] });
      expect(titles(steps)).toEqual(["Pick a case", "Read the ticket", "Answer the questions", "Your answers save as you go", "Move to the next case"]);
    });

    it("names the two answers, and says nothing of a rating's numbers", () => {
      const q = [
        { ...binary, trueLabel: "Accurate", falseLabel: "Not accurate" },
        { ...rating, scaleMin: 0, scaleMax: 3 },
      ];
      const d = ticket({ questions: q }).find((s) => s.title === "Answer the questions")!.description;
      expect(d).toContain(">Accurate</span>");
      expect(d).toContain(">Not accurate</span>");
      expect(d).toContain("each one has a short description");
      expect(d).not.toMatch(/lowest|highest|\b0\b|\b3\b/);
    });

    it("scrolls the questions back to the top before pointing at the save line", async () => {
      const column = document.createElement("div");
      column.style.overflowY = "auto";
      Object.defineProperty(column, "scrollHeight", { value: 500, configurable: true });
      Object.defineProperty(column, "clientHeight", { value: 100, configurable: true });
      column.scrollTop = 80;
      const line = document.createElement("div");
      line.setAttribute("data-tutorial", "job-saved");
      column.appendChild(line);
      document.body.appendChild(column);
      const step = ticket({ questions: [binary] }).find((s) => s.title === "Your answers save as you go")!;
      await step.prepare?.();
      expect(column.scrollTop).toBe(0);
      column.remove();
      // With nothing to scroll it simply carries on.
      await step.prepare?.();
    });

    it("says a required reason is listed in the review, and an optional one is optional, inside the questions step", () => {
      const req = ticket({ questions: [{ ...binary, reasoningMode: "required" }] }).find((s) => s.title === "Answer the questions")!.description;
      expect(req).toContain("lists any left blank");
      const opt = ticket({ questions: [{ ...binary, reasoningMode: "optional" }] }).find((s) => s.title === "Answer the questions")!.description;
      expect(opt).toContain("which is optional");
      const none = ticket({ questions: [binary] }).find((s) => s.title === "Answer the questions")!.description;
      expect(none).not.toContain("reason");
      expect(titles(ticket({ questions: [{ ...binary, reasoningMode: "optional" }] }))).not.toContain("Add a reason");
    });

    it("has no saving step when there are no questions, and keeps the other jobs' tour for a ticket without autosave", () => {
      expect(titles(ticket({ questions: [] }))).not.toContain("Your answers save as you go");
      expect(titles(build({ kind: "ticket" }))).toContain("Submit your answers");
    });
  });
});
