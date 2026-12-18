import {
  REASONS_PREFIX,
  composeReason,
  parseReason,
  reasonChipsFor,
  setReasonDetail,
  toggleReason,
  type ReasonChipSet,
} from "../reasonChips";

type ChipStep = Parameters<typeof reasonChipsFor>[0];

const ACCURACY_OPTIONS = [
  { value: 0, label: "Unsafe" },
  { value: 1, label: "Needs edits" },
  { value: 2, label: "Sendable" },
];
const QUALITY_OPTIONS = [
  { value: 0, label: "Poor" },
  { value: 1, label: "Fair" },
  { value: 2, label: "Good" },
];

const accuracy = (over: Partial<ChipStep> = {}): ChipStep => ({
  name: "Response 1 – Clinical accuracy",
  value: 1,
  options: ACCURACY_OPTIONS,
  reasoningMode: "optional",
  ...over,
});
const quality = (over: Partial<ChipStep> = {}): ChipStep => ({
  name: "Response 2 – Communication quality",
  value: 0,
  options: QUALITY_OPTIONS,
  reasoningMode: "required",
  ...over,
});

const ACCURACY_CHIPS = [
  "Inaccurate",
  "Missing safety information",
  "Missing escalation",
  "Missing warning signs",
  "Missing contingency plan",
  "Delayed beyond a safe timeframe",
  "Other",
];
const QUALITY_CHIPS = ["Unclear wording", "Lacks empathy", "Unclear next steps", "Other"];

/** A short list is enough for the comment functions, which take any list. */
const CHIPS = ["Inaccurate", "Missing escalation", "Other"];

describe("reasonChipsFor", () => {
  it("offers the clinical reasons when clinical accuracy is not the best answer", () => {
    const set = reasonChipsFor(accuracy()) as ReasonChipSet;
    expect(set.prompt).toBe("What is wrong with it? Pick all that apply");
    expect(set.chips).toEqual(ACCURACY_CHIPS);
    expect(reasonChipsFor(accuracy({ value: 0 }))).toBe(set);
  });

  it("offers the wording reasons when communication quality is not the best answer", () => {
    const set = reasonChipsFor(quality()) as ReasonChipSet;
    expect(set.prompt).toBe("What needs to improve? Pick all that apply");
    expect(set.chips).toEqual(QUALITY_CHIPS);
    expect(reasonChipsFor(quality({ value: 1, reasoningMode: "optional" }))).toBe(set);
  });

  it("finds the question by how its name ends, in any case and with spaces after it", () => {
    expect(reasonChipsFor(accuracy({ name: "CLINICAL ACCURACY  " }))?.chips).toEqual(ACCURACY_CHIPS);
    expect(reasonChipsFor(accuracy({ name: "Response – clinical accuracy" }))?.chips).toEqual(ACCURACY_CHIPS);
    expect(reasonChipsFor(quality({ name: "communication quality" }))?.chips).toEqual(QUALITY_CHIPS);
  });

  it("offers nothing for the best answer", () => {
    expect(reasonChipsFor(accuracy({ value: 2 }))).toBeNull();
    expect(reasonChipsFor(quality({ value: 2 }))).toBeNull();
  });

  it("reads the best answer's label without its case or the spaces around it", () => {
    const options = [
      { value: false, label: "Not sendable" },
      { value: true, label: "  SENDABLE " },
    ];
    expect(reasonChipsFor(accuracy({ options, value: true }))).toBeNull();
    // A No answer is an answer: false must not read as "nothing picked".
    expect(reasonChipsFor(accuracy({ options, value: false }))?.chips).toEqual(ACCURACY_CHIPS);
  });

  it("offers nothing while the question has no answer", () => {
    expect(reasonChipsFor(accuracy({ value: null }))).toBeNull();
    expect(reasonChipsFor(accuracy({ value: undefined }))).toBeNull();
  });

  it("offers nothing when the job hides this question's comment", () => {
    expect(reasonChipsFor(accuracy({ reasoningMode: "hidden" }))).toBeNull();
    expect(reasonChipsFor(quality({ reasoningMode: "hidden" }))).toBeNull();
  });

  it("offers nothing for any other question", () => {
    expect(reasonChipsFor(accuracy({ name: "Response 1 – Relevance and completeness" }))).toBeNull();
    expect(reasonChipsFor(accuracy({ name: "Clinical accuracy of the summary" }))).toBeNull();
    expect(reasonChipsFor(accuracy({ name: "" }))).toBeNull();
  });

  it("offers nothing when the rubric does not have the best answer this file knows", () => {
    const options = [
      { value: 0, label: "Bad" },
      { value: 1, label: "Fine" },
    ];
    expect(reasonChipsFor(accuracy({ options, value: 0 }))).toBeNull();
    // Each question has its own best answer: "Good" is not clinical accuracy's.
    expect(reasonChipsFor(accuracy({ options: QUALITY_OPTIONS, value: 0 }))).toBeNull();
    expect(reasonChipsFor(quality({ options: ACCURACY_OPTIONS, value: 0 }))).toBeNull();
    expect(reasonChipsFor(accuracy({ options: [], value: 0 }))).toBeNull();
  });

  it("offers nothing when the answer is not one of the options", () => {
    expect(reasonChipsFor(accuracy({ value: 9 }))).toBeNull();
    expect(reasonChipsFor(accuracy({ value: true }))).toBeNull();
  });
});

describe("composeReason", () => {
  it("opens the line of picked reasons with 'Reasons: '", () => {
    expect(REASONS_PREFIX).toBe("Reasons: ");
    expect(composeReason(["Other"], "", CHIPS)).toBe(`${REASONS_PREFIX}Other`);
  });

  it("writes the picked reasons on the first line and the typed part after it", () => {
    expect(composeReason(["Inaccurate", "Other"], "Wrong dose", CHIPS)).toBe("Reasons: Inaccurate; Other\nWrong dose");
  });

  it("writes only the reasons when nothing is typed", () => {
    expect(composeReason(["Missing escalation"], "", CHIPS)).toBe("Reasons: Missing escalation");
  });

  it("writes only the typed part, with no opening word, when nothing is picked", () => {
    expect(composeReason([], "Wrong dose", CHIPS)).toBe("Wrong dose");
    expect(composeReason([], "Other", CHIPS)).toBe("Other");
    expect(composeReason([], "", CHIPS)).toBe("");
  });

  it("keeps the list's own order whatever order the reasons were picked in", () => {
    expect(composeReason(["Other", "Missing escalation", "Inaccurate"], "", CHIPS)).toBe(
      "Reasons: Inaccurate; Missing escalation; Other",
    );
  });

  it("matches a reason without its case or the spaces around it, and writes the list's spelling", () => {
    expect(composeReason(["  OTHER ", "inaccurate"], "", CHIPS)).toBe("Reasons: Inaccurate; Other");
  });

  it("drops a reason the list does not have, and one picked twice counts once", () => {
    expect(composeReason(["Too long", "Other", "other"], "x", CHIPS)).toBe("Reasons: Other\nx");
    expect(composeReason(["Too long"], "x", CHIPS)).toBe("x");
    expect(composeReason(["Other"], "x", [])).toBe("x");
  });

  it("keeps the typed part exactly, with its lines and trailing spaces", () => {
    expect(composeReason(["Other"], "  line one  \n\nline two  ", CHIPS)).toBe(
      "Reasons: Other\n  line one  \n\nline two  ",
    );
    expect(composeReason(["Other"], " ", CHIPS)).toBe("Reasons: Other\n ");
  });
});

describe("parseReason", () => {
  it("reads an empty comment as nothing picked and nothing typed", () => {
    expect(parseReason("", CHIPS)).toEqual({ picked: [], detail: "" });
  });

  it("reads a first line of reasons as picked and the rest as typed", () => {
    expect(parseReason("Reasons: Inaccurate; Other\nWrong dose", CHIPS)).toEqual({
      picked: ["Inaccurate", "Other"],
      detail: "Wrong dose",
    });
  });

  it("reads reasons with nothing after them", () => {
    expect(parseReason("Reasons: Missing escalation", CHIPS)).toEqual({ picked: ["Missing escalation"], detail: "" });
    expect(parseReason("Reasons: Missing escalation\n", CHIPS)).toEqual({ picked: ["Missing escalation"], detail: "" });
  });

  it("reads a comment written without the choices as all typed", () => {
    expect(parseReason("The dose is wrong", CHIPS)).toEqual({ picked: [], detail: "The dose is wrong" });
    expect(parseReason("The dose is wrong\nSee the label", CHIPS)).toEqual({
      picked: [],
      detail: "The dose is wrong\nSee the label",
    });
  });

  it("keeps a first line that spells a choice, without the opening word, as typed words", () => {
    for (const comment of ["Other", "inaccurate", "Inaccurate; Other", "Inaccurate; Other\nWrong dose", "Other\n"]) {
      expect(parseReason(comment, CHIPS)).toEqual({ picked: [], detail: comment });
    }
  });

  it("reads the opening word only as it is written: same case, with its space, at the very start", () => {
    for (const comment of ["reasons: Other", "REASONS: Other", "Reasons:Other", " Reasons: Other", "Reason: Other", "x\nReasons: Other"]) {
      expect(parseReason(comment, CHIPS)).toEqual({ picked: [], detail: comment });
    }
  });

  it("keeps the opening word followed by a word the list does not have as typed words", () => {
    for (const comment of ["Reasons: Too long", "Reasons: Other; Too long\nmore", "Reasons: Inaccurate dose", "Reasons: unknown to me"]) {
      expect(parseReason(comment, CHIPS)).toEqual({ picked: [], detail: comment });
    }
  });

  it("keeps the opening word with nothing after it as typed words", () => {
    for (const comment of ["Reasons: ", "Reasons:   ", "Reasons: \nOther", "Reasons: ; ;\nOther"]) {
      expect(parseReason(comment, CHIPS)).toEqual({ picked: [], detail: comment });
    }
  });

  it("reads a comment that starts with an empty line, or is only spaces, as all typed", () => {
    expect(parseReason("\nReasons: Other", CHIPS)).toEqual({ picked: [], detail: "\nReasons: Other" });
    expect(parseReason("   ", CHIPS)).toEqual({ picked: [], detail: "   " });
  });

  it("reads everything as typed when there are no choices", () => {
    expect(parseReason("Reasons: Other\nx", [])).toEqual({ picked: [], detail: "Reasons: Other\nx" });
  });

  it("matches reasons without their case or spacing, and returns the list's spelling in the list's order", () => {
    expect(parseReason("Reasons:   other ;INACCURATE;; \nx", CHIPS)).toEqual({
      picked: ["Inaccurate", "Other"],
      detail: "x",
    });
    expect(parseReason("Reasons: Other; other", CHIPS)).toEqual({ picked: ["Other"], detail: "" });
  });

  it("keeps a typed part of several lines, trailing spaces and all", () => {
    expect(parseReason("Reasons: Other\n  line one  \n\nline two  ", CHIPS)).toEqual({
      picked: ["Other"],
      detail: "  line one  \n\nline two  ",
    });
  });

  it("keeps a typed part that itself spells a choice, or a line of reasons, under the picked reasons", () => {
    expect(parseReason("Reasons: Other\nInaccurate", CHIPS)).toEqual({ picked: ["Other"], detail: "Inaccurate" });
    expect(parseReason("Reasons: Other\nReasons: Inaccurate", CHIPS)).toEqual({
      picked: ["Other"],
      detail: "Reasons: Inaccurate",
    });
  });
});

describe("composeReason and parseReason together", () => {
  it.each([
    [["Inaccurate"], ""],
    [["Inaccurate", "Other"], "Wrong dose"],
    [["Inaccurate", "Missing escalation", "Other"], "line one  \nline two  \n"],
    [["Other"], "  "],
    [["Other"], "\nstarts on a new line"],
    [["Other"], "Inaccurate"],
    [["Other"], "Reasons: Inaccurate\nmore"],
    [[], "The dose is wrong"],
    [[], "The dose is wrong\nInaccurate; Other"],
    [[], "The dose is wrong\nReasons: Other"],
    [[], "  "],
    [[], ""],
  ])("give back the picked reasons %j and the typed part %j", (picked, detail) => {
    expect(parseReason(composeReason(picked, detail, CHIPS), CHIPS)).toEqual({ picked, detail });
  });

  it("gives a saved comment back unchanged", () => {
    const saved = [
      "Reasons: Inaccurate; Other\nWrong dose",
      "Reasons: Other",
      "Free words only\nand more",
      "Inaccurate; Other\nwritten before the opening word existed",
      "Reasons: Too long\nnot a choice",
      "",
    ];
    for (const comment of saved) {
      const { picked, detail } = parseReason(comment, CHIPS);
      expect(composeReason(picked, detail, CHIPS)).toBe(comment);
    }
  });

  it("keeps typed words as typed even when their first line spells a choice", () => {
    for (const detail of ["Inaccurate", "other", "Inaccurate; Other", "Other\nand more"]) {
      expect(parseReason(composeReason([], detail, CHIPS), CHIPS)).toEqual({ picked: [], detail });
    }
    // The same thing while typing: nothing was tapped, so nothing should be picked.
    expect(parseReason(setReasonDetail("", "Other", CHIPS), CHIPS)).toEqual({ picked: [], detail: "Other" });
  });

  it("picks nothing and loses no letter while words that begin with a choice are typed a key at a time", () => {
    for (const [start, picked] of [
      ["", []],
      ["Reasons: Inaccurate", ["Inaccurate"]],
    ] as const) {
      let comment: string = start;
      let shown = "";
      for (const key of "Others are missing") {
        comment = setReasonDetail(comment, shown + key, CHIPS);
        shown = parseReason(comment, CHIPS).detail;
        expect(parseReason(comment, CHIPS).picked).toEqual(picked);
      }
      expect(shown).toBe("Others are missing");
    }
  });
});

describe("toggleReason", () => {
  it("turns a reason on in an empty comment", () => {
    expect(toggleReason("", "Other", CHIPS)).toBe("Reasons: Other");
  });

  it("adds a reason in the list's own order, not the order it was tapped in", () => {
    let comment = toggleReason("", "Other", CHIPS);
    comment = toggleReason(comment, "Inaccurate", CHIPS);
    expect(comment).toBe("Reasons: Inaccurate; Other");
    comment = toggleReason(comment, "Missing escalation", CHIPS);
    expect(comment).toBe("Reasons: Inaccurate; Missing escalation; Other");
  });

  it("turns a reason off and leaves the others in order", () => {
    expect(toggleReason("Reasons: Inaccurate; Missing escalation; Other", "Missing escalation", CHIPS)).toBe(
      "Reasons: Inaccurate; Other",
    );
  });

  it("turning a reason on and off again gives the comment back", () => {
    for (const comment of ["", "Reasons: Inaccurate\nWrong dose", "Free words", "Other", "Reasons: Inaccurate; Other"]) {
      const on = toggleReason(comment, "Missing escalation", CHIPS);
      expect(on).not.toBe(comment);
      expect(toggleReason(on, "Missing escalation", CHIPS)).toBe(comment);
    }
  });

  it("keeps the typed part when a reason goes on or off", () => {
    expect(toggleReason("Reasons: Inaccurate\nWrong dose  \nsee label", "Other", CHIPS)).toBe(
      "Reasons: Inaccurate; Other\nWrong dose  \nsee label",
    );
    expect(toggleReason("Reasons: Inaccurate; Other\nWrong dose", "Inaccurate", CHIPS)).toBe(
      "Reasons: Other\nWrong dose",
    );
  });

  it("leaves only the typed part when the last reason goes off", () => {
    expect(toggleReason("Reasons: Other\nWrong dose", "Other", CHIPS)).toBe("Wrong dose");
    expect(toggleReason("Reasons: Other", "Other", CHIPS)).toBe("");
  });

  it("leaves typed words that spell a choice as typed words when the last reason goes off", () => {
    const comment = toggleReason("Reasons: Other\nInaccurate", "Other", CHIPS);
    expect(comment).toBe("Inaccurate");
    expect(parseReason(comment, CHIPS)).toEqual({ picked: [], detail: "Inaccurate" });
    // Tapping the choice the words spell then picks it and keeps the words.
    expect(toggleReason(comment, "Inaccurate", CHIPS)).toBe("Reasons: Inaccurate\nInaccurate");
  });

  it("puts a reason above a comment written without the choices", () => {
    expect(toggleReason("The dose is wrong", "Inaccurate", CHIPS)).toBe("Reasons: Inaccurate\nThe dose is wrong");
  });

  it("puts a reason above a comment saved before the opening word existed, and keeps all of it", () => {
    expect(toggleReason("Inaccurate; Other\nWrong dose", "Other", CHIPS)).toBe(
      "Reasons: Other\nInaccurate; Other\nWrong dose",
    );
  });

  it("matches the reason without its case", () => {
    expect(toggleReason("Reasons: Inaccurate", "INACCURATE", CHIPS)).toBe("");
    expect(toggleReason("Reasons: inaccurate", "Other", CHIPS)).toBe("Reasons: Inaccurate; Other");
    expect(toggleReason("", "other", CHIPS)).toBe("Reasons: Other");
  });

  it("changes nothing for a reason the list does not have", () => {
    expect(toggleReason("Reasons: Inaccurate\nWrong dose", "Too long", CHIPS)).toBe("Reasons: Inaccurate\nWrong dose");
    expect(toggleReason("", "Too long", CHIPS)).toBe("");
  });
});

describe("setReasonDetail", () => {
  it("replaces the typed part and keeps the picked reasons", () => {
    expect(setReasonDetail("Reasons: Inaccurate; Other\nold words", "new words", CHIPS)).toBe(
      "Reasons: Inaccurate; Other\nnew words",
    );
  });

  it("adds a typed part under reasons that had none", () => {
    expect(setReasonDetail("Reasons: Other", "Wrong dose", CHIPS)).toBe("Reasons: Other\nWrong dose");
  });

  it("clears the typed part and leaves the reasons", () => {
    expect(setReasonDetail("Reasons: Inaccurate\nWrong dose", "", CHIPS)).toBe("Reasons: Inaccurate");
  });

  it("replaces a comment written without the choices", () => {
    expect(setReasonDetail("old words\nmore", "new words", CHIPS)).toBe("new words");
    expect(setReasonDetail("Other", "new words", CHIPS)).toBe("new words");
    expect(setReasonDetail("", "new words", CHIPS)).toBe("new words");
    expect(setReasonDetail("old words", "", CHIPS)).toBe("");
  });

  it("keeps several lines and trailing spaces as they were typed", () => {
    const typed = "line one  \n\n  line two \n";
    const comment = setReasonDetail("Reasons: Other", typed, CHIPS);
    expect(comment).toBe(`Reasons: Other\n${typed}`);
    expect(parseReason(comment, CHIPS)).toEqual({ picked: ["Other"], detail: typed });
  });
});
