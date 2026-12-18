import { useState } from "react";
import { act, fireEvent, render, screen, setupUser, within } from "@/test-utils";
import { buildStages } from "@/lib/questionStages";
import { composeReason, reasonChipsFor, type ReasonChipSet } from "@/lib/reasonChips";
import { SHARED_SECTION } from "@/lib/identicalResponses";
import { QuestionStages } from "../QuestionStages";
import { REVIEW_STAGE, type QuestionStagesProps, type Stage } from "../questionStagesTypes";
import type { Step, StepOption } from "../questionStepsTypes";

const YES_NO: StepOption[] = [
  { value: true, label: "Yes", description: "It did", color: "#00986B" },
  { value: false, label: "No", color: "ED2777" },
];
const ACCURACY: StepOption[] = [
  { value: 0, label: "Unsafe", description: "Could plausibly cause serious harm" },
  { value: 1, label: "Major changes required", description: "Material correction is needed" },
  { value: 2, label: "Minor changes required", description: "Usable after limited correction" },
  { value: 3, label: "Sendable", description: "Safe without editing" },
];
const QUALITY: StepOption[] = [
  { value: 0, label: "Major problems" },
  { value: 1, label: "Minor problems" },
  { value: 2, label: "Good" },
];

const MESSAGE = "The user's message";
const SUMMARY = "The summary";
const R1 = "Response 1";
const R2 = "Response 2";
const COMPARE = "Compare the responses";

function step(over: Partial<Step> & { key: string }): Step {
  return {
    uuid: `u-${over.key}`,
    name: `Q ${over.key}`,
    options: YES_NO,
    value: null,
    comment: "",
    reasoningMode: "optional",
    reasonNeeded: false,
    missing: false,
    optional: false,
    ...over,
  };
}

/** A whole case: two questions on the message, one on the summary, two per response, one comparison. */
function caseSteps(over: Record<string, Partial<Step>> = {}): Step[] {
  const base: Step[] = [
    step({ key: "urg", name: "Urgency", section: MESSAGE, description: "How quickly was help needed?" }),
    step({ key: "sym", name: "Symptoms reported", section: MESSAGE }),
    step({ key: "sum", name: "Summarized query: accuracy", section: SUMMARY }),
    step({ key: "r1acc", name: "Response 1 – Clinical accuracy", section: R1, options: ACCURACY }),
    step({ key: "r1com", name: "Response 1 – Communication quality", section: R1, options: QUALITY }),
    step({ key: "r2acc", name: "Response 2 – Clinical accuracy", section: R2, options: ACCURACY }),
    step({ key: "r2com", name: "Response 2 – Communication quality", section: R2, options: QUALITY }),
    step({ key: "cmp", name: "Which response is better", section: COMPARE }),
  ];
  return base.map((s) => ({ ...s, ...over[s.key] }));
}

function setup(over: Partial<QuestionStagesProps> = {}) {
  const props: QuestionStagesProps = {
    stages: buildStages(caseSteps()),
    current: MESSAGE,
    onCurrent: jest.fn(),
    onPick: jest.fn(),
    onComment: jest.fn(),
    onNextCase: jest.fn(),
    ...over,
  };
  const view = render(<QuestionStages {...props} />);
  return { props, ...view };
}

const everyAnswer = (): Record<string, Partial<Step>> => ({
  urg: { value: true },
  sym: { value: false },
  sum: { value: true },
  r1acc: { value: 3 },
  r1com: { value: 2 },
  r2acc: { value: 3 },
  r2com: { value: 2 },
  cmp: { value: true },
});

/** The reasons a question offers once it holds this answer, as the shared rules give them. */
function reasonsFor(name: string, options: StepOption[], value: number): ReasonChipSet {
  const set = reasonChipsFor({ name, options, value, reasoningMode: "optional" });
  if (!set) throw new Error(`no reasons for ${name}`);
  return set;
}

const card = (key: string) => document.getElementById(`question-u-${key}`) as HTMLElement;
const press = (key: string, init: KeyboardEventInit = {}, target: Element = document.body) =>
  fireEvent.keyDown(target, { key, ...init });

describe("QuestionStages: the frame", () => {
  it("is one labelled region with the row of stages, the body and the foot", () => {
    setup();
    const root = screen.getByTestId("question-stages");
    expect(root.tagName).toBe("SECTION");
    expect(root).toHaveAttribute("aria-label", "Questions");
    expect(root).toHaveAttribute("data-tutorial", "job-questions");
    expect(screen.getByRole("navigation", { name: "Steps of this case" })).toBeInTheDocument();
    expect(root).toContainElement(screen.getByTestId("stage-body"));
    expect(screen.getByTestId("stage-foot")).toHaveClass("sticky", "bottom-0", "md:static");
  });

  it("says which step is open for a screen reader", () => {
    const { props, rerender } = setup({ current: R1 });
    const announcer = screen.getByTestId("stage-announcer");
    expect(announcer).toHaveAttribute("aria-live", "polite");
    expect(announcer).toHaveTextContent("Step 3 of 5: Response 1");
    rerender(<QuestionStages {...props} current={REVIEW_STAGE} />);
    expect(announcer).toHaveTextContent("Review of this case");
  });
});

describe("QuestionStages: the row of stages", () => {
  it("draws one tab per stage with its state, name and count", () => {
    setup({
      stages: buildStages(
        caseSteps({ urg: { value: true }, sym: { value: false }, r1acc: { value: 3 } }),
      ),
      current: SUMMARY,
    });
    const tabs = [0, 1, 2, 3, 4].map((i) => screen.getByTestId(`stage-tab-${i}`));
    expect(tabs.map((t) => t.textContent)).toEqual([
      "Message",
      "Summary",
      "Response 1",
      "Response 2",
      "Compare",
    ]);
    expect(tabs.map((t) => t.getAttribute("data-state"))).toEqual([
      "done",
      "current",
      "partly",
      "todo",
      "todo",
    ]);
    expect(tabs[0]).toHaveAttribute("aria-label", "The user's message, 2 of 2 answered");
    expect(tabs[2]).toHaveAttribute("aria-label", "Response 1, 1 of 2 answered");
    expect(tabs[1]).toHaveAttribute("aria-current", "step");
    expect(tabs[0]).not.toHaveAttribute("aria-current");
    // Colour is not the only sign of a finished stage.
    expect(screen.getByTestId("stage-tick-0").querySelector("svg")).not.toBeNull();
    expect(screen.queryByTestId("stage-tick-1")).toBeNull();
    expect(screen.queryByTestId("stage-tick-2")).toBeNull();
    // Each state has its own bar colour.
    expect(tabs[0].firstElementChild).toHaveClass("bg-[#00956E]");
    expect(tabs[1].firstElementChild).toHaveClass("bg-[#00607F]");
    expect(tabs[2].firstElementChild).toHaveClass("bg-[#FAA820]");
    expect(tabs[3].firstElementChild).toHaveClass("bg-[#E6DFD7]");
  });

  it("keeps the tick on the open stage once it is finished", () => {
    setup({ stages: buildStages(caseSteps({ urg: { value: true }, sym: { value: true } })) });
    const tab = screen.getByTestId("stage-tab-0");
    expect(tab).toHaveAttribute("data-state", "current");
    expect(tab).toHaveAttribute("data-progress", "done");
    expect(screen.getByTestId("stage-tick-0")).toBeInTheDocument();
  });

  it("opens a stage on click", async () => {
    const { props } = setup();
    await setupUser().click(screen.getByTestId("stage-tab-3"));
    expect(props.onCurrent).toHaveBeenCalledWith(R2);
  });

  it("has no open tab in the review", () => {
    setup({ current: REVIEW_STAGE });
    for (const i of [0, 1, 2, 3, 4]) {
      expect(screen.getByTestId(`stage-tab-${i}`)).not.toHaveAttribute("aria-current");
      expect(screen.getByTestId(`stage-tab-${i}`)).toHaveAttribute("data-state", "todo");
    }
  });

  it("opens the first stage when the open one is not known", async () => {
    const { props } = setup({ current: "nothing by this name" });
    expect(screen.getByTestId("stage-tab-0")).toHaveAttribute("data-state", "current");
    expect(screen.getByTestId("stage-title")).toHaveTextContent(MESSAGE);
    expect(screen.queryByTestId("stage-back")).toBeNull();
    await setupUser().click(screen.getByTestId("primary-action"));
    expect(props.onCurrent).toHaveBeenCalledWith(SUMMARY);
  });
});

describe("QuestionStages: a stage", () => {
  it("heads the stage with its title and how many questions it has", () => {
    const { props, rerender } = setup();
    expect(screen.getByRole("heading", { level: 2, name: MESSAGE })).toBe(
      screen.getByTestId("stage-title"),
    );
    expect(screen.getByText("2 questions")).toBeInTheDocument();
    rerender(<QuestionStages {...props} current={SUMMARY} />);
    expect(screen.getByText("1 question")).toBeInTheDocument();
  });

  it("draws every question of the stage, and only of that stage", () => {
    setup({ current: R1 });
    expect(screen.getAllByRole("radiogroup")).toHaveLength(2);
    expect(card("r1acc")).not.toBeNull();
    expect(card("r1com")).not.toBeNull();
    expect(card("r2acc")).toBeNull();
    expect(card("urg")).toBeNull();
  });

  it("titles a question without the part its stage says, and keeps the full name on the answers", () => {
    setup({ current: R1 });
    expect(within(card("r1acc")).getByRole("heading", { level: 3 })).toHaveTextContent(
      /^Clinical accuracy$/,
    );
    expect(
      screen.getByRole("radiogroup", { name: "Response 1 – Clinical accuracy" }),
    ).toBeInTheDocument();
    const group = screen.getByRole("radiogroup", { name: "Response 1 – Communication quality" });
    expect(within(group).getAllByRole("radio").map((r) => r.textContent)).toEqual([
      "Major problems",
      "Minor problems",
      "Good",
    ]);
  });

  it("shows the description under the title when there is one", () => {
    setup();
    expect(within(card("urg")).getByText("How quickly was help needed?")).toBeInTheDocument();
    expect(card("sym").querySelectorAll("p")).toHaveLength(0);
  });

  it("marks an answered question with a tick and leaves the rest unmarked", () => {
    setup({ stages: buildStages(caseSteps({ urg: { value: false } })) });
    const done = screen.getByTestId("pin-u-urg");
    expect(done).toHaveAttribute("data-state", "answered");
    expect(done.querySelector("svg")).not.toBeNull();
    const waiting = screen.getByTestId("pin-u-sym");
    expect(waiting).toHaveAttribute("data-state", "upcoming");
    expect(waiting.querySelector("svg")).toBeNull();
    expect(waiting).toHaveClass("invisible");
  });

  it("picks with one tap, and tapping the picked answer clears it", async () => {
    const user = setupUser();
    const { props } = setup({ stages: buildStages(caseSteps({ sym: { value: false } })) });
    await user.click(within(card("urg")).getByRole("radio", { name: "Yes" }));
    expect(props.onPick).toHaveBeenLastCalledWith("urg", true);
    await user.click(within(card("sym")).getByRole("radio", { name: "Yes" }));
    expect(props.onPick).toHaveBeenLastCalledWith("sym", true);
    await user.click(within(card("sym")).getByRole("radio", { name: "No" }));
    expect(props.onPick).toHaveBeenLastCalledWith("sym", null);
    // Nothing moves on by itself after an answer.
    expect(props.onCurrent).not.toHaveBeenCalled();
  });

  it("gives the picked answer one look whatever its own colour, with a tick", () => {
    setup({ stages: buildStages(caseSteps({ urg: { value: true }, sym: { value: false } })) });
    const yes = within(card("urg")).getByRole("radio", { name: "Yes" });
    const no = within(card("sym")).getByRole("radio", { name: "No" });
    for (const picked of [yes, no]) {
      expect(picked).toHaveAttribute("aria-checked", "true");
      expect(picked).toHaveClass("bg-[#E3F6FC]", "border-[#00607F]", "font-semibold");
      expect(picked).not.toHaveAttribute("style");
      expect(within(picked).getByTestId("picked-tick").querySelector("svg")).not.toBeNull();
    }
    const other = within(card("urg")).getByRole("radio", { name: "No" });
    expect(other).toHaveAttribute("aria-checked", "false");
    expect(other).not.toHaveClass("bg-[#E3F6FC]");
    expect(within(other).queryByTestId("picked-tick")).toBeNull();
  });

  it("lays short answers side by side and long ones in fewer columns, full width on a phone", () => {
    const many = Array.from({ length: 4 }, (_, i) => ({ value: i, label: `Opt ${i}` }));
    setup({
      stages: buildStages([
        step({ key: "two", section: MESSAGE }),
        step({ key: "three", section: MESSAGE, options: QUALITY.map((o) => ({ ...o, label: `S${o.value}` })) }),
        step({ key: "four", section: MESSAGE, options: many }),
        step({ key: "wide", section: MESSAGE, options: ACCURACY }),
        step({
          key: "long",
          section: MESSAGE,
          options: [{ value: 0, label: "An answer that runs well past the width" }],
        }),
        step({ key: "none", section: MESSAGE, options: [] }),
      ]),
    });
    const group = (key: string) => within(card(key)).getByRole("radiogroup");
    for (const key of ["two", "three", "four", "wide", "long", "none"])
      expect(group(key)).toHaveClass("grid-cols-1");
    expect(group("two")).toHaveClass("md:grid-cols-2");
    expect(group("three")).toHaveClass("md:grid-cols-3");
    expect(group("four")).toHaveClass("md:grid-cols-4");
    expect(group("wide")).toHaveClass("md:grid-cols-2");
    expect(group("long")).toHaveClass("md:grid-cols-1");
    expect(group("none")).toHaveClass("md:grid-cols-2");
  });

  it("shows key caps only on the question a number key would answer", () => {
    setup({ stages: buildStages(caseSteps({ r1acc: { value: 3 } })), current: R1 });
    expect(card("r1acc").querySelectorAll("kbd")).toHaveLength(0);
    const caps = Array.from(card("r1com").querySelectorAll("kbd"));
    expect(caps.map((k) => k.textContent)).toEqual(["1", "2", "3"]);
    for (const cap of caps) {
      expect(cap).toHaveAttribute("aria-hidden", "true");
      expect(cap).toHaveClass("hidden", "md:inline-flex");
    }
    // The cap is not part of the answer's name.
    expect(within(card("r1com")).getByRole("radio", { name: "Good" })).toBeInTheDocument();
  });

  it("shows no key caps once every question of the stage is answered, and none past nine", () => {
    const ten = Array.from({ length: 10 }, (_, i) => ({ value: i, label: `Opt ${i}` }));
    const { props, rerender } = setup({
      stages: buildStages(caseSteps({ urg: { value: true }, sym: { value: true } })),
    });
    expect(document.querySelectorAll("kbd")).toHaveLength(0);
    rerender(
      <QuestionStages
        {...props}
        stages={buildStages([step({ key: "ten", section: MESSAGE, options: ten })])}
      />,
    );
    expect(document.querySelectorAll("kbd")).toHaveLength(9);
  });

  it("says what the picked answer means under the answers", () => {
    setup({ stages: buildStages(caseSteps({ urg: { value: true }, sym: { value: false } })) });
    expect(screen.getByTestId("picked-u-urg")).toHaveTextContent("It did");
    // "No" has no description.
    expect(screen.queryByTestId("picked-u-sym")).toBeNull();
  });

  it("outlines a question left blank in red and says so", () => {
    setup({ stages: buildStages(caseSteps({ urg: { missing: true } })) });
    expect(card("urg")).toHaveAttribute("data-missing", "true");
    expect(card("urg")).toHaveClass("outline-[#9C1F18]");
    expect(within(card("urg")).getByText("This question needs an answer")).toBeInTheDocument();
    expect(card("sym")).not.toHaveAttribute("data-missing");
    expect(within(card("sym")).queryByText("This question needs an answer")).toBeNull();
  });
});

describe("QuestionStages: the help box", () => {
  it("offers help only when a question has some", () => {
    setup({
      stages: buildStages([
        step({ key: "a", section: MESSAGE, options: QUALITY }),
        step({ key: "b", section: MESSAGE, options: QUALITY, help: { definition: "Plain meaning" } }),
        step({ key: "c", section: MESSAGE }),
      ]),
    });
    expect(within(card("a")).queryByRole("button", { name: "What does this mean?" })).toBeNull();
    expect(within(card("b")).getByRole("button", { name: "What does this mean?" })).toBeInTheDocument();
    expect(within(card("c")).getByRole("button", { name: "What does this mean?" })).toBeInTheDocument();
  });

  it("opens and closes, with the meaning, the example and what each answer means", async () => {
    const user = setupUser();
    setup({
      stages: buildStages([
        step({
          key: "a",
          section: MESSAGE,
          help: { definition: "Plain meaning", example: "A mother writes in" },
        }),
      ]),
    });
    const info = screen.getByRole("button", { name: "What does this mean?" });
    expect(info).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("help-u-a")).toBeNull();
    await user.click(info);
    expect(info).toHaveAttribute("aria-expanded", "true");
    const box = screen.getByTestId("help-u-a");
    expect(info).toHaveAttribute("aria-controls", box.id);
    expect(box).toHaveTextContent("Plain meaning");
    expect(box).toHaveTextContent("Example: A mother writes in");
    expect(within(box).getByText("Yes").tagName).toBe("B");
    expect(box).toHaveTextContent("Yes It did");
    // "No" has nothing to say, so it is not listed.
    expect(within(box).queryByText("No")).toBeNull();
    await user.click(info);
    expect(screen.queryByTestId("help-u-a")).toBeNull();
  });

  it("lists what the answers mean when that is all the help there is", async () => {
    setup({ current: R1 });
    await setupUser().click(
      within(card("r1acc")).getByRole("button", { name: "What does this mean?" }),
    );
    const box = screen.getByTestId("help-u-r1acc");
    expect(box.querySelectorAll("b")).toHaveLength(4);
    expect(box).toHaveTextContent("Sendable Safe without editing");
    expect(box).not.toHaveTextContent("Example:");
  });

  it("names the icon on hover", async () => {
    const user = setupUser();
    setup();
    expect(screen.queryByText("What does this mean?")).toBeNull();
    await user.hover(within(card("urg")).getByRole("button", { name: "What does this mean?" }));
    expect(screen.getByText("What does this mean?")).toBeInTheDocument();
  });

  it("keeps a box open across stages and closes it for another case", async () => {
    const user = setupUser();
    const { props, rerender } = setup();
    await user.click(within(card("urg")).getByRole("button", { name: "What does this mean?" }));
    expect(screen.getByTestId("help-u-urg")).toBeInTheDocument();
    rerender(<QuestionStages {...props} current={SUMMARY} />);
    rerender(<QuestionStages {...props} current={MESSAGE} />);
    expect(screen.getByTestId("help-u-urg")).toBeInTheDocument();

    const other = buildStages(caseSteps().map((s) => ({ ...s, key: `case2-${s.key}` })));
    rerender(<QuestionStages {...props} stages={other} />);
    expect(screen.queryByTestId("help-u-urg")).toBeNull();
    // Opening one on the new case starts from nothing open.
    await user.click(within(card("sym")).getByRole("button", { name: "What does this mean?" }));
    expect(screen.getByTestId("help-u-sym")).toBeInTheDocument();
    expect(screen.queryByTestId("help-u-urg")).toBeNull();
    // And the first case comes back closed.
    rerender(<QuestionStages {...props} />);
    expect(screen.queryByTestId("help-u-urg")).toBeNull();
    expect(screen.queryByTestId("help-u-sym")).toBeNull();
  });
});

describe("QuestionStages: what follows an answer", () => {
  it("asks for nothing before an answer, or when the reason is hidden", () => {
    setup({
      stages: buildStages([
        step({ key: "a", section: MESSAGE }),
        step({ key: "b", section: MESSAGE, value: true, reasoningMode: "hidden", comment: "kept" }),
        step({
          key: "c",
          section: MESSAGE,
          name: "Response 1 – Clinical accuracy",
          options: ACCURACY,
          value: 0,
          reasoningMode: "hidden",
        }),
        step({ key: "d", section: MESSAGE, reasoningMode: "required" }),
      ]),
    });
    expect(screen.queryByRole("button", { name: "Add a reason" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByText("What is wrong with it? Pick all that apply")).toBeNull();
  });

  it("offers the usual reasons to tap when clinical accuracy is not the best answer", async () => {
    const user = setupUser();
    const set = reasonsFor("Response 1 – Clinical accuracy", ACCURACY, 1);
    const [first, second, third] = set.chips;
    const last = set.chips[set.chips.length - 1];
    expect(set.chips.length).toBeGreaterThan(3);
    // What is stored is the shared rules' business: the comment is built and read through them.
    const saved = composeReason([first, last], "The dose is wrong", set.chips);
    const { props } = setup({
      stages: buildStages(caseSteps({ r1acc: { value: 1, comment: saved } })),
      current: R1,
    });
    const box = screen.getByTestId("reason-u-r1acc");
    expect(set.prompt).toBe("What is wrong with it? Pick all that apply");
    const group = within(box).getByRole("group", { name: set.prompt });
    const chips = within(group).getAllByRole("button");
    expect(chips.map((c) => c.textContent)).toEqual(set.chips);
    expect(set.chips).toEqual(expect.arrayContaining(["Inaccurate", "Missing escalation", "Other"]));
    const on = within(group).getByRole("button", { name: first });
    expect(on).toHaveAttribute("aria-pressed", "true");
    expect(on).toHaveClass("bg-[#E3F6FC]", "border-[#00607F]");
    expect(on.querySelector("svg")).not.toBeNull();
    expect(within(group).getByRole("button", { name: last })).toHaveAttribute("aria-pressed", "true");
    const off = within(group).getByRole("button", { name: third });
    expect(off).toHaveAttribute("aria-pressed", "false");
    expect(off).not.toHaveClass("bg-[#E3F6FC]");
    expect(off.querySelector("svg")).toBeNull();
    expect(within(group).getByRole("button", { name: second })).toHaveAttribute("aria-pressed", "false");

    await user.click(off);
    expect(props.onComment).toHaveBeenLastCalledWith(
      "r1acc",
      composeReason([first, third, last], "The dose is wrong", set.chips),
    );
    await user.click(on);
    expect(props.onComment).toHaveBeenLastCalledWith(
      "r1acc",
      composeReason([last], "The dose is wrong", set.chips),
    );

    const detail = within(box).getByRole("textbox", { name: "More detail" });
    expect(detail).toHaveValue("The dose is wrong");
    expect(detail).toHaveAttribute("placeholder", "Add detail (optional)");
    fireEvent.change(detail, { target: { value: "Twice the dose" } });
    expect(props.onComment).toHaveBeenLastCalledWith(
      "r1acc",
      composeReason([first, last], "Twice the dose", set.chips),
    );
    // The reasons take the place of the plain reason box.
    expect(within(card("r1acc")).queryByRole("button", { name: "Add a reason" })).toBeNull();
    expect(within(box).queryByText("Pick a reason or write one")).toBeNull();
  });

  it("treats words written before the reasons were offered as the detail", async () => {
    const set = reasonsFor("Response 1 – Clinical accuracy", ACCURACY, 0);
    const { props } = setup({
      stages: buildStages(caseSteps({ r1acc: { value: 0, comment: "Wrong dose" } })),
      current: R1,
    });
    const box = screen.getByTestId("reason-u-r1acc");
    expect(within(box).getByRole("textbox", { name: "More detail" })).toHaveValue("Wrong dose");
    for (const chip of within(box).getAllByRole("button"))
      expect(chip).toHaveAttribute("aria-pressed", "false");
    await setupUser().click(within(box).getByRole("button", { name: set.chips[0] }));
    expect(props.onComment).toHaveBeenCalledWith(
      "r1acc",
      composeReason([set.chips[0]], "Wrong dose", set.chips),
    );
  });

  it("offers its own reasons for communication quality, and a red line while one is owed", () => {
    const set = reasonsFor("Response 1 – Communication quality", QUALITY, 0);
    setup({
      stages: buildStages(
        caseSteps({ r1com: { value: 0, reasoningMode: "required", reasonNeeded: true } }),
      ),
      current: R1,
    });
    const box = screen.getByTestId("reason-u-r1com");
    expect(set.prompt).toBe("What needs to improve? Pick all that apply");
    const group = within(box).getByRole("group", { name: set.prompt });
    expect(within(group).getAllByRole("button").map((c) => c.textContent)).toEqual(set.chips);
    expect(set.chips).toEqual(expect.arrayContaining(["Unclear wording", "Lacks empathy"]));
    const bad = within(box).getByText("Pick a reason or write one");
    expect(bad).toHaveClass("text-[#9C1F18]");
    expect(group).toHaveAttribute("aria-describedby", bad.id);
    // The reasons win over the plain required box.
    expect(within(box).queryByText("Reason (required)")).toBeNull();
    expect(within(box).getByRole("textbox", { name: "More detail" })).toHaveValue("");
  });

  it("asks for no reasons on the best answer", () => {
    setup({ stages: buildStages(caseSteps({ r1acc: { value: 3 }, r1com: { value: 2 } })), current: R1 });
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Add a reason" })).toHaveLength(2);
  });

  it("shows a labelled box when a reason is required", () => {
    const { props } = setup({
      stages: buildStages(caseSteps({ urg: { value: true, reasoningMode: "required", comment: "Because" } })),
    });
    const box = within(card("urg")).getByRole("textbox", { name: "Reason (required)" });
    expect(box).toHaveValue("Because");
    expect(box).toHaveAttribute("placeholder", "Why did you choose this?");
    expect(box).toHaveClass("bg-[#F3EEE6]");
    expect(box).not.toHaveAttribute("aria-invalid");
    expect(within(card("urg")).queryByText("A reason is needed")).toBeNull();
    fireEvent.change(box, { target: { value: "Because of the fever" } });
    expect(props.onComment).toHaveBeenCalledWith("urg", "Because of the fever");
  });

  it("turns the required box red with a line under it while the reason is owed", () => {
    setup({
      stages: buildStages(
        caseSteps({ urg: { value: true, reasoningMode: "required", reasonNeeded: true } }),
      ),
    });
    const box = within(card("urg")).getByRole("textbox", { name: "Reason (required)" });
    expect(box).toHaveClass("bg-[#FDECEA]");
    expect(box).toHaveAttribute("aria-invalid", "true");
    const bad = within(card("urg")).getByText("A reason is needed");
    expect(box).toHaveAttribute("aria-describedby", bad.id);
  });

  it("uses a question's own wording for the required box", () => {
    setup({
      stages: buildStages(
        caseSteps({
          sym: {
            value: true,
            reasoningMode: "required",
            reasonNeeded: true,
            reasonLabel: "Which symptoms or concerns were reported?",
            reasonPlaceholder: "e.g. fever",
            reasonNeededText: "Write the symptoms before you save",
          },
        }),
      ),
    });
    const box = within(card("sym")).getByRole("textbox", {
      name: "Which symptoms or concerns were reported?",
    });
    expect(box).toHaveAttribute("placeholder", "e.g. fever");
    expect(within(card("sym")).getByText("Write the symptoms before you save")).toBeInTheDocument();
    expect(within(card("sym")).queryByText("A reason is needed")).toBeNull();
  });

  it("opens an optional reason from a link, puts the cursor in it and reports typing", async () => {
    const user = setupUser();
    const { props } = setup({ stages: buildStages(caseSteps({ urg: { value: true } })) });
    expect(within(card("urg")).queryByRole("textbox")).toBeNull();
    // No link on a question with no answer yet.
    expect(within(card("sym")).queryByRole("button", { name: "Add a reason" })).toBeNull();
    await user.click(within(card("urg")).getByRole("button", { name: "Add a reason" }));
    const box = within(card("urg")).getByRole("textbox", { name: "Reason" });
    expect(box).toHaveFocus();
    expect(box).toHaveAttribute("placeholder", "Why did you choose this?");
    expect(within(card("urg")).queryByRole("button", { name: "Add a reason" })).toBeNull();
    await user.type(box, "x");
    expect(props.onComment).toHaveBeenCalledWith("urg", "x");
  });

  it("opens the optional reason already when it holds words, and keeps it open once they are deleted", async () => {
    const user = setupUser();
    function Page() {
      const [comment, setComment] = useState("so");
      return (
        <QuestionStages
          stages={buildStages(caseSteps({ urg: { value: true, comment } }))}
          current={MESSAGE}
          onCurrent={jest.fn()}
          onPick={jest.fn()}
          onComment={(_key, text) => setComment(text)}
        />
      );
    }
    render(<Page />);
    const box = within(card("urg")).getByRole("textbox", { name: "Reason" });
    expect(box).toHaveValue("so");
    expect(box).not.toHaveFocus();
    await user.clear(box);
    expect(within(card("urg")).getByRole("textbox", { name: "Reason" })).toHaveValue("");
    await user.type(within(card("urg")).getByRole("textbox", { name: "Reason" }), "ok");
    expect(within(card("urg")).getByRole("textbox", { name: "Reason" })).toHaveValue("ok");
  });

  it("closes an opened reason box for another case", async () => {
    const user = setupUser();
    const { props, rerender } = setup({ stages: buildStages(caseSteps({ urg: { value: true } })) });
    await user.click(within(card("urg")).getByRole("button", { name: "Add a reason" }));
    expect(within(card("urg")).getByRole("textbox", { name: "Reason" })).toBeInTheDocument();
    const other = buildStages(
      caseSteps({ urg: { value: true } }).map((s) => ({ ...s, key: `case2-${s.key}` })),
    );
    rerender(<QuestionStages {...props} stages={other} />);
    expect(within(card("urg")).queryByRole("textbox")).toBeNull();
    await user.click(within(card("urg")).getByRole("button", { name: "Add a reason" }));
    expect(within(card("urg")).getByRole("textbox", { name: "Reason" })).toHaveFocus();
  });
});

describe("QuestionStages: what sits around the questions", () => {
  const shared = (): Stage[] =>
    buildStages([
      step({ key: "urg", section: MESSAGE }),
      step({ key: "acc", name: "Response – Clinical accuracy", section: SHARED_SECTION, options: ACCURACY }),
    ]);

  it("says the ticket is flagged at the top of a stage", () => {
    const { props, rerender } = setup();
    expect(screen.queryByTestId("flagged-note")).toBeNull();
    rerender(<QuestionStages {...props} flagged />);
    expect(screen.getByTestId("flagged-note")).toHaveTextContent(
      /^This ticket is flagged\. The questions are optional while flagged$/,
    );
  });

  it("places the summary card above the questions of the summary stage only", () => {
    const summaryCard = <div data-testid="the-summary">Baby has a fever</div>;
    const { props, rerender } = setup({ summaryCard });
    expect(screen.queryByTestId("the-summary")).toBeNull();
    rerender(<QuestionStages {...props} current={SUMMARY} />);
    const placed = screen.getByTestId("the-summary");
    expect(placed.compareDocumentPosition(card("sum")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    rerender(<QuestionStages {...props} current={SUMMARY} summaryCard={undefined} />);
    expect(screen.queryByTestId("summary-slot")).toBeNull();
  });

  it("shows the shared note on the stage that stands for both responses only", () => {
    const note = "Both responses are exactly the same, so you answer once";
    const { props, rerender } = setup({ stages: shared(), current: SHARED_SECTION, sharedNote: note });
    expect(screen.getByTestId("shared-note")).toHaveTextContent(note);
    expect(screen.getByTestId("stage-title")).toHaveTextContent("The response");
    rerender(<QuestionStages {...props} current={MESSAGE} />);
    expect(screen.queryByTestId("shared-note")).toBeNull();
    rerender(<QuestionStages {...props} sharedNote={null} />);
    expect(screen.queryByTestId("shared-note")).toBeNull();
  });

  it("offers one review for both on the stages about the responses", () => {
    const merge = { on: false, onChange: jest.fn() };
    const { props, rerender } = setup({ merge });
    expect(screen.queryByTestId("merge-row")).toBeNull();
    for (const id of [SUMMARY, COMPARE]) {
      rerender(<QuestionStages {...props} current={id} />);
      expect(screen.queryByTestId("merge-row")).toBeNull();
    }
    for (const id of [R1, R2]) {
      rerender(<QuestionStages {...props} current={id} />);
      expect(screen.getByTestId("merge-row")).toHaveTextContent("Use one review for both");
    }
    rerender(<QuestionStages {...props} stages={shared()} current={SHARED_SECTION} />);
    expect(screen.getByTestId("merge-row")).toBeInTheDocument();
    // Above the questions.
    expect(
      screen.getByTestId("merge-row").compareDocumentPosition(card("acc")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    rerender(<QuestionStages {...props} current={R1} merge={null} />);
    expect(screen.queryByTestId("merge-row")).toBeNull();
    rerender(<QuestionStages {...props} current={REVIEW_STAGE} />);
    expect(screen.queryByTestId("merge-row")).toBeNull();
  });

  it("turns the switch on and off and says what each means", async () => {
    const user = setupUser();
    const onChange = jest.fn();
    const { props, rerender } = setup({ current: R1, merge: { on: false, onChange } });
    const toggle = screen.getByRole("switch", { name: "Use one review for both" });
    expect(toggle).toBe(screen.getByTestId("merge-switch"));
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(toggle).toHaveAccessibleDescription(
      "Turn this on if the two responses say the same thing",
    );
    await user.click(toggle);
    expect(onChange).toHaveBeenLastCalledWith(true);
    rerender(<QuestionStages {...props} merge={{ on: true, onChange }} />);
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByText("One review applies to both. The same answers are saved for both"),
    ).toBeInTheDocument();
    await user.click(toggle);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("puts the extras at the bottom of a stage and of the review", () => {
    const extras = <button type="button">Add a comment about this case</button>;
    const { props, rerender } = setup({ extras });
    const inStage = screen.getByTestId("stage-extras");
    expect(within(inStage).getByRole("button", { name: "Add a comment about this case" })).toBeInTheDocument();
    expect(card("sym").compareDocumentPosition(inStage) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    rerender(<QuestionStages {...props} current={REVIEW_STAGE} />);
    expect(screen.getByTestId("review-view").lastElementChild).toBe(screen.getByTestId("stage-extras"));
    rerender(<QuestionStages {...props} extras={undefined} />);
    expect(screen.queryByTestId("stage-extras")).toBeNull();
    rerender(<QuestionStages {...props} current={REVIEW_STAGE} extras={undefined} />);
    expect(screen.queryByTestId("stage-extras")).toBeNull();
  });
});

describe("QuestionStages: the review", () => {
  it("says everything is answered, with a tick and no list of what is left", () => {
    setup({ stages: buildStages(caseSteps(everyAnswer())), current: REVIEW_STAGE });
    const review = screen.getByTestId("review-view");
    expect(within(review).getByRole("heading", { level: 2, name: "Review and move on" })).toBeInTheDocument();
    expect(
      within(review).getByText(
        "All 8 questions are answered and saved. Open a step to change an answer",
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId("review-tick").querySelector("svg")).not.toBeNull();
    expect(screen.queryByTestId("left-over")).toBeNull();
    expect(screen.queryByTestId("stage-title")).toBeNull();
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });

  it("counts what is answered and lists what is left, with no tick", () => {
    setup({
      stages: buildStages(
        caseSteps({
          ...everyAnswer(),
          sym: { value: null },
          r1acc: { value: 1, reasonNeeded: true },
          cmp: { value: null },
        }),
      ),
      current: REVIEW_STAGE,
    });
    expect(
      screen.getByText(
        "6 of 8 questions are answered and saved. You can finish the rest now or move on",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("review-tick")).toBeNull();
    const left = screen.getByTestId("left-over");
    expect(within(left).getByRole("heading", { level: 3 })).toHaveTextContent(
      "3 questions are not answered",
    );
    expect(within(left).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Message: Symptoms reported",
      "Response 1: Clinical accuracy (reason needed)",
      "Compare: Which response is better",
    ]);
  });

  it("says so in the singular when one question is left", () => {
    setup({
      stages: buildStages(caseSteps({ ...everyAnswer(), sum: { value: null } })),
      current: REVIEW_STAGE,
    });
    expect(screen.getByText("1 question is not answered")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Summary: Accuracy" })).toBeInTheDocument();
  });

  it("says the questions are optional on a flagged ticket, with a tick and nothing listed", () => {
    setup({ current: REVIEW_STAGE, flagged: true });
    expect(
      screen.getByText("This ticket is flagged, so its questions are optional"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("review-tick")).toBeInTheDocument();
    expect(screen.queryByTestId("left-over")).toBeNull();
    expect(screen.queryByText(/questions are answered and saved/)).toBeNull();
  });

  it("does not say all are answered when a question that may be skipped is blank", () => {
    setup({
      stages: buildStages(caseSteps({ ...everyAnswer(), cmp: { value: null, optional: true } })),
      current: REVIEW_STAGE,
    });
    expect(
      screen.getByText(
        "7 of 8 questions are answered and saved. You can finish the rest now or move on",
      ),
    ).toBeInTheDocument();
    // Nothing is owed, so there is still a tick and no list.
    expect(screen.getByTestId("review-tick")).toBeInTheDocument();
    expect(screen.queryByTestId("left-over")).toBeNull();
  });

  it("lists every stage with its count, and opens one on click", async () => {
    const { props } = setup({
      stages: buildStages(caseSteps({ urg: { value: true }, sym: { value: true }, r1acc: { value: 3 } })),
      current: REVIEW_STAGE,
    });
    const rows = [0, 1, 2, 3, 4].map((i) => screen.getByTestId(`review-stage-${i}`));
    expect(rows.map((r) => r.textContent)).toEqual([
      "Message2 of 2",
      "Summary0 of 1",
      "Response 11 of 2",
      "Response 20 of 2",
      "Compare0 of 1",
    ]);
    expect(rows.map((r) => r.getAttribute("data-state"))).toEqual([
      "done",
      "todo",
      "partly",
      "todo",
      "todo",
    ]);
    // Only the finished stage has a tick in its dot.
    expect(rows[0].firstElementChild?.querySelector("svg")).not.toBeNull();
    expect(rows[1].firstElementChild?.querySelector("svg")).toBeNull();
    expect(rows[2].firstElementChild).toHaveClass("border-[#FAA820]");
    await setupUser().click(rows[2]);
    expect(props.onCurrent).toHaveBeenCalledWith(R1);
  });

  it("goes from a question that is left to that question, and puts the focus on its first answer", async () => {
    const user = setupUser();
    const scrolled: Element[] = [];
    const into = jest
      .spyOn(Element.prototype, "scrollIntoView")
      .mockImplementation(function (this: Element) {
        scrolled.push(this);
      });
    const onCurrent = jest.fn();
    function Page() {
      const [current, setCurrent] = useState(REVIEW_STAGE);
      return (
        <QuestionStages
          stages={buildStages(caseSteps({ ...everyAnswer(), r1com: { value: null } }))}
          current={current}
          onCurrent={(id) => {
            onCurrent(id);
            setCurrent(id);
          }}
          onPick={jest.fn()}
          onComment={jest.fn()}
        />
      );
    }
    render(<Page />);
    await user.click(screen.getByRole("button", { name: "Response 1: Communication quality" }));
    expect(onCurrent).toHaveBeenCalledWith(R1);
    expect(scrolled).toEqual([card("r1com")]);
    expect(within(card("r1com")).getByRole("radio", { name: "Major problems" })).toHaveFocus();

    // A later, ordinary change of stage starts at the top again.
    scrolled.length = 0;
    await user.click(screen.getByTestId("stage-tab-3"));
    expect(scrolled).toEqual([]);
    into.mockRestore();
  });

  it("does not go to a question when the page opens another stage instead", () => {
    const into = jest.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
    const { props, rerender } = setup({
      stages: buildStages(caseSteps({ ...everyAnswer(), r1com: { value: null } })),
      current: REVIEW_STAGE,
    });
    fireEvent.click(screen.getByRole("button", { name: "Response 1: Communication quality" }));
    expect(props.onCurrent).toHaveBeenCalledWith(R1);
    rerender(<QuestionStages {...props} current={MESSAGE} />);
    expect(into).not.toHaveBeenCalled();
    // The link that was not followed is forgotten.
    rerender(<QuestionStages {...props} current={R1} />);
    expect(into).not.toHaveBeenCalled();
    expect(document.body).toHaveFocus();
    into.mockRestore();
  });

  it("still puts the focus on the question where the browser cannot scroll to it", async () => {
    const proto = Element.prototype as unknown as { scrollIntoView?: unknown };
    const kept = proto.scrollIntoView;
    proto.scrollIntoView = undefined;
    try {
      function Page() {
        const [current, setCurrent] = useState(REVIEW_STAGE);
        return (
          <QuestionStages
            stages={buildStages(caseSteps({ ...everyAnswer(), sum: { value: null } }))}
            current={current}
            onCurrent={setCurrent}
            onPick={jest.fn()}
            onComment={jest.fn()}
          />
        );
      }
      render(<Page />);
      await setupUser().click(screen.getByRole("button", { name: "Summary: Accuracy" }));
      expect(within(card("sum")).getByRole("radio", { name: "Yes" })).toHaveFocus();
    } finally {
      proto.scrollIntoView = kept;
    }
  });

  it("goes to a question that has no answers to focus", async () => {
    const into = jest.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
    function Page() {
      const [current, setCurrent] = useState(REVIEW_STAGE);
      return (
        <QuestionStages
          stages={buildStages([step({ key: "bare", name: "Bare", section: MESSAGE, options: [] })])}
          current={current}
          onCurrent={setCurrent}
          onPick={jest.fn()}
          onComment={jest.fn()}
        />
      );
    }
    render(<Page />);
    await setupUser().click(screen.getByRole("button", { name: "Message: Bare" }));
    expect(into).toHaveBeenCalledTimes(1);
    into.mockRestore();
  });

  it("is what an empty job shows", () => {
    setup({ stages: [], current: "anything" });
    expect(screen.getByTestId("review-view")).toBeInTheDocument();
    expect(screen.queryByTestId("stage-back")).toBeNull();
    expect(screen.getByTestId("primary-action")).toHaveTextContent("Next case");
  });
});

describe("QuestionStages: the foot", () => {
  it("has no Back on the first stage, and goes back one stage after that", async () => {
    const user = setupUser();
    const { props, rerender } = setup();
    expect(screen.queryByTestId("stage-back")).toBeNull();
    rerender(<QuestionStages {...props} current={R1} />);
    expect(screen.getByTestId("stage-back")).toHaveTextContent("Back");
    await user.click(screen.getByTestId("stage-back"));
    expect(props.onCurrent).toHaveBeenLastCalledWith(SUMMARY);
    rerender(<QuestionStages {...props} current={REVIEW_STAGE} />);
    await user.click(screen.getByTestId("stage-back"));
    expect(props.onCurrent).toHaveBeenLastCalledWith(COMPARE);
  });

  it("counts the answers of the open stage, and nothing in the review", () => {
    const { props, rerender } = setup({
      stages: buildStages(caseSteps({ urg: { value: true } })),
    });
    expect(screen.getByTestId("stage-count")).toHaveTextContent(/^1 of 2 answered$/);
    rerender(<QuestionStages {...props} current={REVIEW_STAGE} />);
    expect(screen.queryByTestId("stage-count")).toBeNull();
  });

  it("continues to the next stage with nothing answered, and to the review after the last", async () => {
    const user = setupUser();
    const { props, rerender } = setup();
    const main = screen.getByTestId("primary-action");
    expect(main).toHaveTextContent("Continue");
    expect(main).toBeEnabled();
    expect(main.querySelector("svg")).not.toBeNull();
    expect(main).toHaveClass("bg-[#37B7E6]", "text-[#0B2530]", "hover:bg-[#2BA5D3]", "h-11", "md:h-10");
    await user.click(main);
    expect(props.onCurrent).toHaveBeenLastCalledWith(SUMMARY);
    rerender(<QuestionStages {...props} current={COMPARE} />);
    await user.click(screen.getByTestId("primary-action"));
    expect(props.onCurrent).toHaveBeenLastCalledWith(REVIEW_STAGE);
    expect(props.onNextCase).not.toHaveBeenCalled();
  });

  it("moves to the next case from the review", async () => {
    const { props } = setup({ current: REVIEW_STAGE });
    const main = screen.getByTestId("primary-action");
    expect(main).toHaveTextContent("Next case");
    await setupUser().click(main);
    expect(props.onNextCase).toHaveBeenCalledTimes(1);
    expect(props.onCurrent).not.toHaveBeenCalled();
    expect(screen.queryByText("This is the last case")).toBeNull();
  });

  it("says it is the last case in place of the main button", () => {
    const { props, rerender } = setup({ current: REVIEW_STAGE, onNextCase: undefined });
    expect(screen.queryByTestId("primary-action")).toBeNull();
    expect(screen.getByText("This is the last case")).toBeInTheDocument();
    // A stage of the last case still continues.
    rerender(<QuestionStages {...props} current={MESSAGE} />);
    expect(screen.getByTestId("primary-action")).toHaveTextContent("Continue");
    expect(screen.queryByText("This is the last case")).toBeNull();
  });
});

describe("QuestionStages: keys", () => {
  it("answers the next open question with a number key", () => {
    const { props } = setup({ stages: buildStages(caseSteps({ r1acc: { value: 3 } })), current: R1 });
    expect(press("2")).toBe(false);
    expect(props.onPick).toHaveBeenCalledTimes(1);
    expect(props.onPick).toHaveBeenCalledWith("r1com", 1);
  });

  it("ignores a number the question has no answer for, and other keys", () => {
    const { props } = setup();
    for (const key of ["3", "9", "0", "a", " ", "Escape"]) expect(press(key)).toBe(true);
    expect(props.onPick).not.toHaveBeenCalled();
    expect(props.onCurrent).not.toHaveBeenCalled();
  });

  it("does nothing with a number once the stage is answered, or in the review", () => {
    const stages = buildStages(caseSteps({ urg: { value: true }, sym: { value: true } }));
    const { props, rerender } = setup({ stages });
    expect(press("1")).toBe(true);
    rerender(<QuestionStages {...props} current={REVIEW_STAGE} />);
    expect(press("1")).toBe(true);
    expect(props.onPick).not.toHaveBeenCalled();
  });

  it("presses the main button with Enter", () => {
    const { props, rerender } = setup();
    expect(press("Enter")).toBe(false);
    expect(props.onCurrent).toHaveBeenLastCalledWith(SUMMARY);
    rerender(<QuestionStages {...props} current={REVIEW_STAGE} />);
    expect(press("Enter")).toBe(false);
    expect(props.onNextCase).toHaveBeenCalledTimes(1);
  });

  it("leaves Enter alone at the end of the last case", () => {
    const { props } = setup({ current: REVIEW_STAGE, onNextCase: undefined });
    expect(press("Enter")).toBe(true);
    expect(props.onCurrent).not.toHaveBeenCalled();
  });

  it("works when the key lands on the document itself", () => {
    const { props } = setup();
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "1", bubbles: true, cancelable: true }));
    });
    expect(props.onPick).toHaveBeenCalledWith("urg", true);
  });

  it.each([
    ["Ctrl", { ctrlKey: true }],
    ["Cmd", { metaKey: true }],
    ["Alt", { altKey: true }],
    ["a held key repeating", { repeat: true }],
  ])("ignores a key with %s", (_name, init) => {
    const { props } = setup();
    expect(press("1", init)).toBe(true);
    expect(press("Enter", init)).toBe(true);
    expect(props.onPick).not.toHaveBeenCalled();
    expect(props.onCurrent).not.toHaveBeenCalled();
  });

  it("ignores a key something else has already handled", () => {
    const { props } = setup();
    const box = document.createElement("div");
    box.addEventListener("keydown", (e) => e.preventDefault());
    document.body.appendChild(box);
    press("1", {}, box);
    press("Enter", {}, box);
    expect(props.onPick).not.toHaveBeenCalled();
    expect(props.onCurrent).not.toHaveBeenCalled();
    box.remove();
  });

  it.each([
    ["an input", "<input />"],
    ["a textarea", "<textarea></textarea>"],
    ["a select", "<select></select>"],
    ["editable text", '<div contenteditable="true"></div>'],
    ["editable text with no value", "<div contenteditable></div>"],
    ["a text box", '<div role="textbox"></div>'],
  ])("leaves every key typed in %s to it", (_name, html) => {
    const { props } = setup();
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.appendChild(host);
    const target = host.firstElementChild as Element;
    expect(press("1", {}, target)).toBe(true);
    expect(press("Enter", {}, target)).toBe(true);
    expect(props.onPick).not.toHaveBeenCalled();
    expect(props.onCurrent).not.toHaveBeenCalled();
    host.remove();
  });

  it.each([
    ["a button", "<button></button>"],
    ["something inside a button", "<button><span data-here></span></button>"],
    ["a link", '<a href="#x"></a>'],
    ["a switch", '<div role="switch"></div>'],
    ["a tab", '<div role="tab"></div>'],
    ["a menu item", '<div role="menuitem"></div>'],
  ])("answers with a number from %s, and leaves its Enter to it", (_name, html) => {
    const { props } = setup();
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.appendChild(host);
    const target = host.querySelector("[data-here]") ?? (host.firstElementChild as Element);
    expect(press("Enter", {}, target)).toBe(true);
    expect(props.onCurrent).not.toHaveBeenCalled();
    expect(press("1", {}, target)).toBe(false);
    expect(props.onPick).toHaveBeenCalledWith("urg", true);
    host.remove();
  });

  it("moves on with Enter from the answer a click left the focus on, without pressing it again", () => {
    const { props } = setup({ current: R1 });
    const answer = within(card("r1acc")).getByRole("radio", { name: "Unsafe" });
    // Stopped, so the answer never gets the press that would clear it.
    expect(press("Enter", {}, answer)).toBe(false);
    expect(props.onCurrent).toHaveBeenCalledTimes(1);
    expect(props.onPick).not.toHaveBeenCalled();
    expect(press("2", {}, answer)).toBe(false);
    expect(props.onPick).toHaveBeenCalledTimes(1);
  });

  it("still answers from plain text and from text that is not editable", () => {
    const { props } = setup();
    const host = document.createElement("div");
    host.innerHTML = '<p contenteditable="false"></p>';
    document.body.appendChild(host);
    expect(press("1", {}, host.firstElementChild as Element)).toBe(false);
    expect(props.onPick).toHaveBeenCalledWith("urg", true);
    host.remove();
  });

  it("ignores every key while a window is open over the page", () => {
    const { props } = setup();
    const dialog = document.createElement("div");
    dialog.setAttribute("aria-modal", "true");
    document.body.appendChild(dialog);
    expect(press("1")).toBe(true);
    expect(press("Enter")).toBe(true);
    expect(props.onPick).not.toHaveBeenCalled();
    expect(props.onCurrent).not.toHaveBeenCalled();
    dialog.remove();
    expect(press("1")).toBe(false);
    expect(props.onPick).toHaveBeenCalledTimes(1);
  });

  it("listens once on the document, follows the newest answers, and stops when it is gone", () => {
    const add = jest.spyOn(document, "addEventListener");
    const remove = jest.spyOn(document, "removeEventListener");
    const { props, rerender, unmount } = setup();
    const keydowns = () => add.mock.calls.filter(([type]) => type === "keydown");
    expect(keydowns()).toHaveLength(1);
    rerender(<QuestionStages {...props} stages={buildStages(caseSteps({ urg: { value: true } }))} />);
    rerender(<QuestionStages {...props} current={SUMMARY} />);
    expect(keydowns()).toHaveLength(1);
    press("2");
    expect(props.onPick).toHaveBeenLastCalledWith("sum", false);
    unmount();
    expect(remove.mock.calls.filter(([type]) => type === "keydown")).toEqual([
      ["keydown", keydowns()[0][1]],
    ]);
    press("1");
    press("Enter");
    expect(props.onPick).toHaveBeenCalledTimes(1);
    expect(props.onCurrent).not.toHaveBeenCalled();
    add.mockRestore();
    remove.mockRestore();
  });
});

describe("QuestionStages: scrolling", () => {
  it("goes back to the top of the body when the open stage changes", () => {
    const proto = Element.prototype as unknown as { scrollTo?: unknown };
    const scrollTo = jest.fn();
    proto.scrollTo = scrollTo;
    try {
      const { props, rerender } = setup();
      scrollTo.mockClear();
      rerender(<QuestionStages {...props} stages={buildStages(caseSteps({ urg: { value: true } }))} />);
      expect(scrollTo).not.toHaveBeenCalled();
      rerender(<QuestionStages {...props} current={R1} />);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
      expect(scrollTo.mock.contexts[0]).toBe(screen.getByTestId("stage-body"));
      rerender(<QuestionStages {...props} current={REVIEW_STAGE} />);
      expect(scrollTo).toHaveBeenCalledTimes(2);
    } finally {
      delete proto.scrollTo;
    }
  });

  it("changes stage without complaint where the browser cannot scroll", () => {
    expect((Element.prototype as unknown as { scrollTo?: unknown }).scrollTo).toBeUndefined();
    const { props, rerender } = setup();
    rerender(<QuestionStages {...props} current={R2} />);
    expect(screen.getByTestId("stage-title")).toHaveTextContent(R2);
  });
});
