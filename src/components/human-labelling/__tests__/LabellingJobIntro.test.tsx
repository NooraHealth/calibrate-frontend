import { render, screen, setupUser } from "@/test-utils";
import { LabellingJobIntro } from "../LabellingJobIntro";

describe("LabellingJobIntro", () => {
  it.each([
    ["llm", "Read each conversation and answer the questions about it", "Is the reply correct?"],
    ["conversation", "Read each conversation and answer the questions about it", "Was the agent polite?"],
    ["ticket", "Read each support ticket and answer the questions about how it was handled", "Did the user report any symptoms or health concerns?"],
    ["llm-general", "Read each input and output and answer the questions about them", "Is the output correct?"],
    ["stt", "Compare each pair of transcripts and answer the questions about them", "Do they match?"],
    ["tts", "Listen to each audio clip and answer the questions about it", "Does the audio match?"],
    ["tool-call", "Compare the agent's answer with the expected one, then answer the questions about it", "Is the answer right?"],
  ] as const)("welcomes a %s labeller with its own line and example", (kind, line, question) => {
    render(<LabellingJobIntro kind={kind} onSkip={jest.fn()} onStart={jest.fn()} />);
    expect(screen.getByRole("dialog", { name: "Welcome to your labelling task" })).toBeInTheDocument();
    expect(screen.getByText(line)).toBeInTheDocument();
    expect(screen.getByText(question)).toBeInTheDocument();
  });

  it("picks the right answer in the example, red where the right answer is no", () => {
    const { unmount } = render(<LabellingJobIntro kind="stt" onSkip={jest.fn()} onStart={jest.fn()} />);
    expect(screen.getByText("No")).toHaveClass("bg-red-600");
    unmount();
    render(<LabellingJobIntro kind="llm" onSkip={jest.fn()} onStart={jest.fn()} />);
    expect(screen.getByText("Correct")).toHaveClass("bg-green-600");
  });

  it("reports Skip, Escape and Begin", async () => {
    const user = setupUser();
    const onSkip = jest.fn();
    const onStart = jest.fn();
    render(<LabellingJobIntro kind="llm" onSkip={onSkip} onStart={onStart} />);
    await user.click(screen.getByRole("button", { name: "Skip" }));
    expect(onSkip).toHaveBeenCalledTimes(1);
    await user.keyboard("{Escape}");
    expect(onSkip).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole("button", { name: "Begin" }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("draws a ticket job's picture of the page, with the case list, the chat and the questions", () => {
    const { container } = render(<LabellingJobIntro kind="ticket" onSkip={jest.fn()} onStart={jest.fn()} />);
    const art = container.querySelector("[aria-hidden]") as HTMLElement;
    for (const text of ["Search or type a number", "Ticket 2 of 30", "Question 1 of 14", "Saves as you go", "Urgency of the case"]) {
      expect(art).toHaveTextContent(text);
    }
  });

  it("says nothing of the Co-pilot or an AI in a ticket's welcome", () => {
    const { container } = render(<LabellingJobIntro kind="ticket" onSkip={jest.fn()} onStart={jest.fn()} />);
    expect(container.textContent).not.toMatch(/co-?pilot|\bAI\b|generat(?:e|ed)|\bdraft/i);
  });
});

describe("LabellingJobIntro for the ticket review", () => {
  const review = { title: "Weekly review (week 4)", total: 20, done: 0 };
  const show = (over: Partial<typeof review> = {}, onSkip = jest.fn(), onStart = jest.fn()) => {
    const view = render(
      <LabellingJobIntro kind="ticket" review={{ ...review, ...over }} onSkip={onSkip} onStart={onStart} />,
    );
    return { ...view, onSkip, onStart };
  };

  it("names the dialog after the job, under the Noora Health logo", () => {
    show();
    const dialog = screen.getByRole("dialog", { name: "Weekly review (week 4)" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    const heading = screen.getByRole("heading", { level: 2, name: "Weekly review (week 4)" });
    expect(dialog).toHaveAttribute("aria-labelledby", heading.id);
    expect(dialog).toContainElement(heading);
    expect(dialog).toContainElement(screen.getByRole("img", { name: "Noora Health" }));
    expect(screen.getByRole("img", { name: "Noora Health" }).getAttribute("src")).toContain(
      "noora-health-logo.png",
    );
  });

  it("says what the work is and the three things to know, in order", () => {
    show();
    expect(
      screen.getByText("Read each support ticket and answer the questions about how it was handled"),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "20 cases, one at a time, each in a few short steps",
      "Your answers save as you go, so you can stop and come back",
      "You can skip a question and return to it before you move on",
    ]);
  });

  it("words a job of one case in the singular", () => {
    show({ total: 1 });
    expect(screen.getByText("1 case, in a few short steps")).toBeInTheDocument();
    expect(screen.queryByText(/1 cases/)).not.toBeInTheDocument();
  });

  it("replaces the example picture, the general heading and the Skip and Begin pair", () => {
    show();
    expect(screen.queryByText("Welcome to your labelling task")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Skip" })).not.toBeInTheDocument();
    expect(screen.queryByText("Ticket 2 of 30")).not.toBeInTheDocument();
    expect(screen.queryByText("Did the user report any symptoms or health concerns?")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("has one blue button reading Begin on a job nobody has started, already in focus", () => {
    show();
    const begin = screen.getByRole("button", { name: "Begin" });
    expect(begin).toHaveFocus();
    expect(begin).toHaveClass("bg-[#37B7E6]", "text-[#0B2530]", "hover:bg-[#2BA5D3]", "h-11", "rounded-lg", "cursor-pointer");
    expect(begin.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("button", { name: "Continue reviewing" })).not.toBeInTheDocument();
  });

  it("reads Continue reviewing once a case is finished", () => {
    show({ done: 3 });
    expect(screen.getByRole("button", { name: "Continue reviewing" })).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Begin" })).not.toBeInTheDocument();
  });

  it("starts from the button and closes on Escape", async () => {
    const user = setupUser();
    const { onSkip, onStart } = show();
    await user.keyboard("{Escape}");
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onStart).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Begin" }));
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it("starts from the keyboard, since the button holds the focus", async () => {
    const user = setupUser();
    const { onStart } = show({ done: 20 });
    await user.keyboard("{Enter}");
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("hides the point icons from screen readers and says nothing of the Co-pilot or an AI", () => {
    const { container } = show();
    for (const li of screen.getAllByRole("listitem")) {
      expect(li.querySelector("[aria-hidden='true'] svg")).not.toBeNull();
    }
    expect(container.textContent).not.toMatch(/co-?pilot|\bAI\b|generat(?:e|ed)|\bdraft/i);
  });
});
