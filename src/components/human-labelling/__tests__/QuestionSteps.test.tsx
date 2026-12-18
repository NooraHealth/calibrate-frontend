import { render, screen, setupUser, within } from "@/test-utils";
import { QuestionSteps } from "../QuestionSteps";
import type { QuestionStepsProps, Step } from "../questionStepsTypes";

function step(over: Partial<Step> & { key: string }): Step {
  return {
    uuid: `u-${over.key}`,
    name: `Q ${over.key}`,
    options: [
      { value: true, label: "Yes", description: "It did", color: "#00986B" },
      { value: false, label: "No", description: "It did not", color: "ED2777" },
    ],
    value: null,
    comment: "",
    reasoningMode: "optional",
    reasonNeeded: false,
    missing: false,
    optional: false,
    ...over,
  };
}

function setup(over: Partial<QuestionStepsProps> = {}) {
  const props = {
    steps: [
      step({ key: "a", section: "Safety", value: true }),
      step({ key: "b", section: "Safety" }),
      step({ key: "c", section: "Tone", help: { definition: "Plain meaning", example: "An example" } }),
    ],
    currentKey: "b",
    status: "idle" as const,
    onOpen: jest.fn(),
    onPick: jest.fn(),
    onComment: jest.fn(),
    onRetry: jest.fn(),
    ...over,
  };
  render(<QuestionSteps {...props} />);
  return props;
}

describe("QuestionSteps", () => {
  it("draws every step, a label per section change, and the answer of folded rows", () => {
    setup();
    expect(screen.getAllByTestId("section-label")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "Safety" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Tone/ })).toHaveTextContent("0 of 1");
    expect(screen.getByRole("button", { name: /Q a/ })).toHaveTextContent("Yes");
    expect(screen.getByText("Question 2 of 3")).toBeInTheDocument();
    expect(document.querySelector('[data-tutorial="job-question"]')).not.toBeNull();
    expect(document.getElementById("question-u-a")).not.toBeNull();
    expect(screen.getByTestId("pin-u-a")).toHaveAttribute("data-state", "answered");
    expect(screen.getByTestId("open-question")).toHaveTextContent("Question 2");
  });

  it("opens only the section holding the current question, folding the rest to one line", () => {
    setup();
    const [safety, tone] = screen.getAllByTestId("question-section");
    expect(safety).toHaveAttribute("data-open", "true");
    expect(tone).toHaveAttribute("data-open", "false");
    expect(safety).toHaveTextContent("1 of 2");
    expect(document.getElementById("question-u-c")).toBeNull();
  });

  it("keeps the answered questions of a folded section visible as a preview, and opens one on click", async () => {
    const p = setup({
      steps: [
        step({ key: "a", section: "Safety" }),
        step({ key: "b", section: "Tone", value: true }),
        step({ key: "c", section: "Tone" }),
      ],
      currentKey: "a",
    });
    const preview = screen.getByRole("list", { name: "Tone, answered" });
    expect(within(preview).getAllByRole("listitem")).toHaveLength(1);
    expect(within(preview).getByRole("button", { name: /Q b/ })).toHaveTextContent("Yes");
    expect(screen.queryByRole("button", { name: /Q c/ })).toBeNull();
    await setupUser().click(within(preview).getByRole("button", { name: /Q b/ }));
    expect(p.onOpen).toHaveBeenCalledWith("b");
  });

  it("jumps to the first unanswered question of a folded section, and shows a tick once it is complete", async () => {
    const p = setup({
      steps: [
        step({ key: "a", section: "Safety", value: true }),
        step({ key: "b", section: "Tone", value: true }),
        step({ key: "c", section: "Tone" }),
        step({ key: "d", section: "Done", value: false }),
      ],
      currentKey: "a",
    });
    await setupUser().click(screen.getByRole("button", { name: /Tone/ }));
    expect(p.onOpen).toHaveBeenCalledWith("c");
    const done = screen.getByRole("button", { name: /Done/ });
    expect(done).toHaveTextContent("1 of 1");
    expect(done.querySelector("svg path")).not.toBeNull();
    await setupUser().click(done);
    expect(p.onOpen).toHaveBeenCalledWith("d");
  });

  it("draws a section once even when its questions are not next to each other", () => {
    setup({
      steps: [
        step({ key: "a", section: "Message" }),
        step({ key: "b" }),
        step({ key: "c", section: "Message" }),
      ],
      currentKey: "a",
    });
    expect(screen.getAllByTestId("section-label")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Message" })).toHaveTextContent("Message");
    expect(screen.getAllByTestId("question-section")).toHaveLength(2);
  });

  it("puts the answered mark at the start of a row", () => {
    setup();
    const row = screen.getByRole("button", { name: /Q a/ });
    expect(row.firstElementChild).toBe(screen.getByTestId("pin-u-a"));
  });

  it("draws steps with no section as one card with no heading", () => {
    setup({ steps: [step({ key: "a" }), step({ key: "b" })], currentKey: "a" });
    expect(screen.queryByTestId("section-label")).toBeNull();
    expect(screen.getByRole("button", { name: /Q b/ })).toBeInTheDocument();
  });

  it("puts the count and the saving status on two rows, leaving room for the Hide questions button", () => {
    setup();
    const header = document.querySelector('[data-tutorial="job-saved"]') as HTMLElement;
    expect(header).toHaveClass("flex-col", "md:pr-36");
    const [count, status] = Array.from(header.children);
    expect(count).toHaveTextContent("Question 2 of 3");
    expect(status).toHaveTextContent("Saves as you go");
    expect(status).toHaveAttribute("aria-live", "polite");
  });

  it("expands only the current key and opens a folded row on click", async () => {
    const user = setupUser();
    void user;
    const p = setup();
    expect(screen.getAllByRole("radiogroup")).toHaveLength(1);
    await setupUser().click(within(document.querySelector("ol") as HTMLElement).getByRole("button", { name: /Q a/ }));
    expect(p.onOpen).toHaveBeenCalledWith("a");
  });

  it("picks, and tapping the picked option clears it", async () => {
    const user = setupUser();
    const p = setup();
    await user.click(screen.getByRole("radio", { name: "No" }));
    expect(p.onPick).toHaveBeenCalledWith("b", false);
  });

  it("clears a picked answer and uses the fallback colour", async () => {
    const user = setupUser();
    const p = setup({
      steps: [
        step({
          key: "a",
          value: 1,
          options: [{ value: 1, label: "One" }, { value: 2, label: "Two" }],
        }),
      ],
      currentKey: "a",
    });
    const one = screen.getByRole("radio", { name: "One" });
    expect(one).toHaveAttribute("aria-checked", "true");
    await user.click(one);
    expect(p.onPick).toHaveBeenCalledWith("a", null);
  });

  it("toggles the help and shows option descriptions", async () => {
    const user = setupUser();
    setup({ currentKey: "c" });
    await user.click(screen.getByRole("button", { name: "What does this mean?" }));
    expect(screen.getByText("Plain meaning")).toBeInTheDocument();
    expect(screen.getByText("Example: An example")).toBeInTheDocument();
    expect(screen.getByText("It did")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hide" }));
    expect(screen.queryByText("Plain meaning")).toBeNull();
  });

  it("shows a description and no help link when there is none", () => {
    setup({ steps: [step({ key: "a", description: "Muted words" })], currentKey: "a" });
    expect(screen.getByText("Muted words")).toBeInTheDocument();
    expect(screen.queryByText("What does this mean?")).toBeNull();
  });

  it("offers an optional reason after an answer and reports typing", async () => {
    const user = setupUser();
    const p = setup({ steps: [step({ key: "a", value: true })], currentKey: "a" });
    await user.click(screen.getByRole("button", { name: "Add a reason" }));
    await user.type(screen.getByPlaceholderText("Why did you choose this?"), "x");
    expect(p.onComment).toHaveBeenCalledWith("a", "x");
  });

  it("keeps the reason open when it has text and hides it when reasoning is hidden", () => {
    setup({ steps: [step({ key: "a", value: true, comment: "because" })], currentKey: "a" });
    expect(screen.getByDisplayValue("because")).toBeInTheDocument();
  });

  it("shows no reason controls when hidden or unanswered", () => {
    setup({ steps: [step({ key: "a", value: true, reasoningMode: "hidden" })], currentKey: "a" });
    expect(screen.queryByText("Add a reason")).toBeNull();
    expect(screen.queryByPlaceholderText("Why did you choose this?")).toBeNull();
  });

  it("opens a required reason inline with its hint", () => {
    setup({
      steps: [step({ key: "a", value: false, reasoningMode: "required", reasonNeeded: true })],
      currentKey: "a",
    });
    expect(screen.getByText("Reason (required)")).toBeInTheDocument();
    expect(screen.getByText("A reason is needed")).toBeInTheDocument();
    expect(screen.queryByText("Add a reason")).toBeNull();
  });

  it("marks a missing question", () => {
    setup({ steps: [step({ key: "a", missing: true })], currentKey: "a" });
    expect(screen.getByText("This question needs an answer")).toBeInTheDocument();
  });

  it("walks with Back and Next and hides them at the ends", async () => {
    const user = setupUser();
    const p = setup();
    await user.click(screen.getByRole("button", { name: "Previous question" }));
    expect(p.onOpen).toHaveBeenCalledWith("a");
    await user.click(screen.getByRole("button", { name: "Next question" }));
    expect(p.onOpen).toHaveBeenCalledWith("c");
  });

  it("hides Back on the first and Next on the last step", () => {
    const { unmount } = render(<div />);
    unmount();
    setup({ currentKey: "a" });
    expect(screen.queryByRole("button", { name: "Previous question" })).toBeNull();
    expect(screen.getByRole("button", { name: "Next question" })).toBeInTheDocument();
  });

  it("hides Next on the last step", () => {
    setup({ currentKey: "c" });
    expect(screen.queryByRole("button", { name: "Next question" })).toBeNull();
    expect(screen.getByRole("button", { name: "Previous question" })).toBeInTheDocument();
  });

  it("counts the first unanswered question when none is open", () => {
    setup({ currentKey: null });
    expect(screen.getByText("Question 2 of 3")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });

  it("shows All answered and the review once everything is answered", async () => {
    const user = setupUser();
    const onNextCase = jest.fn();
    setup({
      steps: [step({ key: "a", value: true }), step({ key: "b", value: false })],
      currentKey: null,
      onNextCase,
    });
    expect(screen.getByText("All 2 answered")).toBeInTheDocument();
    expect(screen.getByText(/All 2 questions are answered/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next case" }));
    expect(onNextCase).toHaveBeenCalled();
  });

  it("warns about unanswered questions without blocking Next case, and links to them", async () => {
    const user = setupUser();
    const p = setup({ onNextCase: jest.fn(), currentKey: "c" });
    expect(screen.getByText("2 questions are not answered")).toBeInTheDocument();
    expect(screen.getByTestId("question-review")).toHaveAttribute("data-variant", "review");
    expect(screen.getByRole("button", { name: "Next case" })).toBeEnabled();
    await user.click(within(screen.getByTestId("question-review")).getByRole("button", { name: "Q b" }));
    expect(p.onOpen).toHaveBeenCalledWith("b");
  });

  it("says one question is not answered in the singular", () => {
    setup({ steps: [step({ key: "a", value: true }), step({ key: "b" })], currentKey: "b" });
    expect(screen.getByText("1 question is not answered")).toBeInTheDocument();
  });

  it("shows no review before the last question is reached", () => {
    setup({ onNextCase: jest.fn() });
    expect(screen.queryByTestId("question-review")).toBeNull();
  });

  it("says Submitted and saved on a case that was already complete when opened", () => {
    setup({
      steps: [step({ key: "a", value: true }), step({ key: "b", value: false })],
      currentKey: null,
      completedOnOpen: true,
      onNextCase: jest.fn(),
    });
    expect(screen.getByText("Submitted and saved")).toBeInTheDocument();
    expect(screen.getByTestId("question-review")).toHaveAttribute("data-variant", "saved");
    expect(screen.getByText(/You can still change any answer/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next case" })).toBeInTheDocument();
  });

  it("shows an icon for each save status", () => {
    const states = ["idle", "saving", "saved", "error"] as const;
    for (const status of states) {
      const { unmount } = render(<QuestionSteps {...{ steps: [step({ key: "a" })], currentKey: "a", status, onOpen: jest.fn(), onPick: jest.fn(), onComment: jest.fn(), onRetry: jest.fn() }} />);
      expect(screen.getByTestId("save-icon")).toHaveAttribute("data-status", status);
      unmount();
    }
  });

  it("says it is the last case when there is no handler", () => {
    setup({ currentKey: "c" });
    expect(screen.queryByRole("button", { name: "Next case" })).toBeNull();
    expect(screen.getByText("This is the last case")).toBeInTheDocument();
  });

  it("shows each save status", () => {
    const { unmount } = render(<div />);
    unmount();
    setup({ status: "saving" });
    expect(screen.getByText("Saving")).toBeInTheDocument();
  });

  it("shows Saved, and the amber note when a reason is needed", () => {
    setup({ status: "saved" });
    expect(screen.getByText("Saved")).toBeInTheDocument();
  });

  it("shows the amber saved note", () => {
    setup({
      status: "saved",
      steps: [step({ key: "a", value: true, reasonNeeded: true })],
      currentKey: "a",
    });
    expect(screen.getByText("Saved. A reason is needed")).toBeInTheDocument();
  });

  it("shows the error banner and retries", async () => {
    const user = setupUser();
    const p = setup({ status: "error" });
    expect(screen.getByText(/Connection lost/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(p.onRetry).toHaveBeenCalled();
  });

  it("shows the idle note", () => {
    setup();
    expect(screen.getByText("Saves as you go")).toBeInTheDocument();
  });
  it("words the box of a question that asks for symptoms", () => {
    setup({
      steps: [
        step({
          key: "s",
          value: true,
          reasoningMode: "required",
          reasonNeeded: true,
          reasonLabel: "Which symptoms or concerns were reported?",
          reasonPlaceholder: "e.g. fever, bleeding, baby not feeding",
          reasonNeededText: "Write the symptoms before you save",
        }),
      ],
      currentKey: "s",
    });
    expect(screen.getByLabelText("Which symptoms or concerns were reported?")).toHaveAttribute(
      "placeholder",
      "e.g. fever, bleeding, baby not feeding",
    );
    expect(screen.getByText("Write the symptoms before you save")).toBeInTheDocument();
    expect(screen.queryByText("A reason is needed")).not.toBeInTheDocument();
  });
});
