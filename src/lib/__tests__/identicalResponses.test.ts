import {
  planIdentical,
  responseRoleOf,
  sameResponseOption,
  sharedDescription,
  sharedQuestionName,
} from "../identicalResponses";

const qs = [
  { uuid: "a", name: "Urgency of the case" },
  { uuid: "r1c", name: "Response 1 – Clinical accuracy" },
  { uuid: "r1q", name: "Response 1 – Communication quality" },
  { uuid: "r2c", name: "Response 2 – Clinical accuracy" },
  { uuid: "r2q", name: "Response 2 – Communication quality" },
  { uuid: "r2x", name: "Response 2 – Something new" },
  { uuid: "p1", name: "Clinical preference between responses" },
  { uuid: "p2", name: "Communication preference between responses" },
];

describe("responseRoleOf", () => {
  it("reads the part of the review from the name", () => {
    expect(responseRoleOf("Response 1 – Clinical accuracy")).toEqual({
      kind: "first",
      topic: "clinical accuracy",
    });
    expect(responseRoleOf("response 2 - Clinical accuracy")).toEqual({
      kind: "second",
      topic: "clinical accuracy",
    });
    expect(responseRoleOf("Clinical preference between responses")).toEqual({
      kind: "compare",
    });
    expect(responseRoleOf("Urgency of the case")).toEqual({ kind: "other" });
  });
});

describe("planIdentical", () => {
  const plan = planIdentical(qs);
  it("asks everything except Response 2 and the comparison", () => {
    expect(plan.asked).toEqual(["a", "r1c", "r1q", "r2x"]);
  });
  it("mirrors Response 1 onto the matching Response 2 question", () => {
    expect([...plan.mirrors]).toEqual([
      ["r1c", "r2c"],
      ["r1q", "r2q"],
    ]);
  });
  it("lists the comparison questions", () => {
    expect(plan.compare).toEqual(["p1", "p2"]);
  });
});

describe("sharedQuestionName", () => {
  it("drops the number from a Response 1 question only", () => {
    expect(sharedQuestionName("Response 1 – Clinical accuracy")).toBe(
      "Response – Clinical accuracy",
    );
    expect(sharedQuestionName("Response 2 – Clinical accuracy")).toBe(
      "Response 2 – Clinical accuracy",
    );
    expect(sharedQuestionName("Urgency of the case")).toBe(
      "Urgency of the case",
    );
  });
});

describe("sharedDescription", () => {
  it("speaks of the response where the text named Response 1", () => {
    expect(sharedDescription("How accurate is Response 1?")).toBe(
      "How accurate is the response?",
    );
    expect(sharedDescription("Rate Response  1 and say why Response1 reads well")).toBe(
      "Rate the response and say why the response reads well",
    );
  });

  it("starts the text, or a sentence, with a capital", () => {
    expect(sharedDescription("Response 1 should be safe to send")).toBe(
      "The response should be safe to send",
    );
    expect(
      sharedDescription("Read it first. Response 1 may be long! Response 1 may be short? Response 1 is one of them"),
    ).toBe(
      "Read it first. The response may be long! The response may be short? The response is one of them",
    );
  });

  it("leaves Response 2, longer numbers and text with no response alone", () => {
    expect(sharedDescription("Compare with Response 2")).toBe("Compare with Response 2");
    expect(sharedDescription("Response 10 is not one")).toBe("Response 10 is not one");
    expect(sharedDescription("How urgent is the case?")).toBe("How urgent is the case?");
  });

  it("hands back nothing when there is nothing", () => {
    expect(sharedDescription("")).toBe("");
    expect(sharedDescription(null)).toBeNull();
    expect(sharedDescription(undefined)).toBeUndefined();
  });
});

describe("sameResponseOption", () => {
  it("finds the row that says the responses are the same", () => {
    const rows = [{ label: "Response 1" }, { label: "Exact same response" }];
    expect(sameResponseOption(rows)).toBe(rows[1]);
    expect(sameResponseOption([{ label: "Response 1" }])).toBeNull();
  });
});
