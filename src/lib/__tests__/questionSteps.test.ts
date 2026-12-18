import {
  buildSteps,
  fallbackColour,
  stepOptions,
  inTicketOrder,
  ticketSectionFor,
  type StepEvaluator,
} from "../questionSteps";

const binary: StepEvaluator = {
  uuid: "e1",
  name: " urgency ",
  description: "How fast",
  output_type: "binary",
  output_config: {
    scale: [
      { value: true, name: "Emergency", description: "Act now", color: "#ED2777" },
      { value: false, name: "Routine" },
    ],
  },
};

describe("ticketSectionFor", () => {
  it("finds a heading regardless of case and spaces", () => {
    expect(ticketSectionFor(" URGENCY of the CASE ")).toBe("The user's message");
  });
  it("returns null for an unknown question", () => {
    expect(ticketSectionFor("Something else")).toBeNull();
  });
});

describe("where the escalation and probing questions sit", () => {
  it("asks about escalation with the user's message and probing under each response", () => {
    expect(ticketSectionFor("Medical officer escalation required")).toBe("The user's message");
    expect(ticketSectionFor("Response 1 – Probing needed and done")).toBe("Response 1");
    expect(ticketSectionFor("Response 2 – Probing needed and done")).toBe("Response 2");
    expect(ticketSectionFor("Probing needed and done")).toBeNull();
    expect(ticketSectionFor("How the MSE handled it")).toBeNull();
  });

  it("puts the questions in the table's order, so no heading comes twice", () => {
    const names = [
      "Clinical preference between responses",
      "Response 2 – Probing needed and done",
      "Response 1 – Clinical accuracy",
      "Medical officer escalation required",
      "Symptoms or concerns reported by the user",
    ].map((name) => ({ name }));
    expect(inTicketOrder(names).map((n) => n.name)).toEqual([
      "Symptoms or concerns reported by the user",
      "Medical officer escalation required",
      "Response 1 – Clinical accuracy",
      "Response 2 – Probing needed and done",
      "Clinical preference between responses",
    ]);
  });

  it("leaves a job with any question the table does not know in the order it came", () => {
    const names = [{ name: "Urgency of the case" }, { name: "Something else" }, { name: "Symptoms or concerns reported by the user" }];
    expect(inTicketOrder(names)).toBe(names);
  });
});

describe("stepOptions", () => {
  it("reads binary rows from the rubric", () => {
    const [yes, no] = stepOptions(binary, "binary");
    expect(yes).toMatchObject({ value: true, label: "Emergency", description: "Act now", color: "#ED2777" });
    expect(no).toMatchObject({ value: false, label: "Routine", description: null, color: "#ED2777" });
  });
  it("reads rating rows, falling back to the number when a row has no name", () => {
    const ev: StepEvaluator = {
      ...binary,
      output_type: "rating",
      output_config: { scale: [{ value: 1, name: "Bad" }, { value: 2, name: " " }] },
    };
    expect(stepOptions(ev, "rating").map((o) => o.label)).toEqual(["Bad", "2"]);
  });
  it("counts from the scale bounds when the rubric has no rows", () => {
    const ev: StepEvaluator = { ...binary, output_config: null, scale_min: 2, scale_max: 4 };
    expect(stepOptions(ev, "rating").map((o) => o.value)).toEqual([2, 3, 4]);
  });
  it("defaults to 1 to 5", () => {
    const ev: StepEvaluator = { ...binary, output_config: undefined };
    expect(stepOptions(ev, "rating")).toHaveLength(5);
  });
});

describe("answer colours", () => {
  it("colours a position from pink through amber to green", () => {
    expect([0, 1, 2, 3].map((i) => fallbackColour(i, 4))).toEqual(["#ED2777", "#ED2777", "#FAA31B", "#00986B"]);
    expect([0, 1, 2].map((i) => fallbackColour(i, 3))).toEqual(["#ED2777", "#FAA31B", "#00986B"]);
    expect(fallbackColour(0, 1)).toBe("#00986B");
  });
  it("colours a rating with no colours by position and leaves authored colours alone", () => {
    const ev: StepEvaluator = { ...binary, output_config: { scale: [{ value: 1, color: "#123456" }, { value: 2 }, { value: 3 }] } };
    expect(stepOptions(ev, "rating").map((o) => o.color)).toEqual(["#123456", "#FAA31B", "#00986B"]);
  });
  it("colours a yes or no answer by what it says", () => {
    const ev: StepEvaluator = { ...binary, output_config: { scale: [{ value: true, name: "Yes" }, { value: false, name: "No" }] } };
    expect(stepOptions(ev, "binary").map((o) => o.color)).toEqual(["#00986B", "#ED2777"]);
  });
});

describe("buildSteps", () => {
  const run = (over: Partial<Parameters<typeof buildSteps>[0]> = {}) =>
    buildSteps({
      questions: [{ ev: binary, outputType: "binary" }],
      keyFor: (id) => `item:${id}`,
      field: () => ({ value: true, comment: "because" }),
      reasonPending: new Set(),
      missing: new Set(),
      useHelp: true,
      ...over,
    })[0];

  it("carries the answer, reason, heading and help", () => {
    const s = run();
    expect(s).toMatchObject({
      key: "item:e1",
      value: true,
      comment: "because",
      section: null,
      reasoningMode: "optional",
      reasonNeeded: false,
      missing: false,
      optional: false,
    });
    expect(s.help).not.toBeNull();
  });
  it("words the symptoms question's box for symptoms and asks for it on Yes only", () => {
    const symptoms: StepEvaluator = { ...binary, name: "Symptoms or concerns reported by the user" };
    const yes = run({ questions: [{ ev: symptoms, outputType: "binary" }] });
    expect(yes).toMatchObject({
      reasoningMode: "required",
      reasonLabel: "Which symptoms or concerns were reported?",
      reasonPlaceholder: "e.g. fever, bleeding, baby not feeding",
      reasonNeededText: "Write the symptoms before you save",
    });
    const no = run({
      questions: [{ ev: symptoms, outputType: "binary" }],
      field: () => ({ value: false, comment: "" }),
    });
    expect(no.reasoningMode).toBe("hidden");
  });
  it("leaves the wording of every other question's box unset", () => {
    const s = run();
    expect(s.reasonLabel).toBeUndefined();
    expect(s.reasonPlaceholder).toBeUndefined();
    expect(s.reasonNeededText).toBeUndefined();
  });
  it("puts a question under the heading the team gave it", () => {
    const named: StepEvaluator = { ...binary, name: "Response 2 – Communication quality" };
    expect(run({ questions: [{ ev: named, outputType: "binary" }] }).section).toBe("Response 2");
  });
  it("colours a preference question one neutral blue and keeps authored colours", () => {
    const rating: StepEvaluator = {
      ...binary,
      name: "Clinical preference between responses",
      output_type: "rating",
      output_config: { scale: [{ value: 0, name: "Neither" }, { value: 1, name: "Response 1", color: "#123456" }] },
    };
    const s = run({ questions: [{ ev: rating, outputType: "rating" }] });
    expect(s.options.map((o) => o.color)).toEqual(["#00B9EA", "#123456"]);
  });
  it("reads a blank field as unanswered", () => {
    const s = run({ field: () => undefined });
    expect(s.value).toBeNull();
    expect(s.comment).toBe("");
  });
  it("needs a reason only for an answered question that is pending", () => {
    expect(run({ reasonPending: new Set(["item:e1"]) }).reasonNeeded).toBe(true);
    expect(run({ reasonPending: new Set(["item:e1"]), field: () => undefined }).reasonNeeded).toBe(false);
  });
  it("marks a missing question and skips help when asked", () => {
    const s = run({ missing: new Set(["item:e1"]), useHelp: false });
    expect(s.missing).toBe(true);
    expect(s.help).toBeNull();
  });
});
