import {
  isSymptomsQuestion,
  reasoningModeFor,
  SYMPTOMS_QUESTION_NAME,
} from "../symptomsQuestion";

describe("isSymptomsQuestion", () => {
  it("finds the question by its name, ignoring case and spaces", () => {
    expect(isSymptomsQuestion(SYMPTOMS_QUESTION_NAME)).toBe(true);
    expect(isSymptomsQuestion("  symptoms or concerns REPORTED by the user ")).toBe(true);
  });
  it("leaves every other question alone", () => {
    expect(isSymptomsQuestion("Urgency")).toBe(false);
    expect(isSymptomsQuestion("Symptoms")).toBe(false);
  });
});

describe("reasoningModeFor", () => {
  const symptoms = { name: SYMPTOMS_QUESTION_NAME, reasoning_mode: "optional" as const };
  it("asks for the symptoms on Yes", () => {
    expect(reasoningModeFor(symptoms, true)).toBe("required");
  });
  it("has no box on No or before an answer", () => {
    expect(reasoningModeFor(symptoms, false)).toBe("hidden");
    expect(reasoningModeFor(symptoms, undefined)).toBe("hidden");
    expect(reasoningModeFor(symptoms, null)).toBe("hidden");
  });
  it("keeps the mode the label was given on every other question", () => {
    expect(reasoningModeFor({ name: "Urgency", reasoning_mode: "required" }, true)).toBe("required");
    expect(reasoningModeFor({ name: "Urgency", reasoning_mode: "hidden" }, false)).toBe("hidden");
    expect(reasoningModeFor({ name: "Urgency" }, true)).toBe("optional");
  });
});
