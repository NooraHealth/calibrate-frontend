import { useState } from "react";
import { render, screen, setupUser } from "@/test-utils";
import { CaseExtras, type CaseExtrasProps } from "../CaseExtras";
import { NO_FLAG, type CannotRateValue } from "../CannotRateBlock";

const COMMENT_LINK = "Add a comment about this case";
const FLAG_LINK = "See something wrong? Or this ticket can't be rated?";
const REASON_PLACEHOLDER = "Tell us what is wrong, or why this ticket cannot be rated";

type FlagProps = NonNullable<CaseExtrasProps["flag"]>;

function flagOf(value: CannotRateValue, over: Partial<FlagProps> = {}): FlagProps {
  return { value, showError: false, onChange: jest.fn(), ...over };
}

function setup(over: Partial<CaseExtrasProps> = {}) {
  const props: CaseExtrasProps = {
    itemKey: "case-1",
    comment: "",
    onCommentChange: jest.fn(),
    commentsEnabled: true,
    flag: flagOf(NO_FLAG),
    ...over,
  };
  const view = render(<CaseExtras {...props} />);
  return { props, ...view };
}

/** Holds the comment and the flag the way the page does, so typing and the links really change them. */
function Harness({
  itemKey = "case-1",
  startComment = "",
  startFlag = NO_FLAG,
  showError = false,
  onFlag,
}: {
  itemKey?: string;
  startComment?: string;
  startFlag?: CannotRateValue;
  showError?: boolean;
  onFlag?: (next: CannotRateValue) => void;
}) {
  const [comment, setComment] = useState(startComment);
  const [flag, setFlag] = useState(startFlag);
  return (
    <CaseExtras
      itemKey={itemKey}
      comment={comment}
      onCommentChange={setComment}
      commentsEnabled
      flag={{
        value: flag,
        showError,
        onChange: (next) => {
          onFlag?.(next);
          setFlag(next);
        },
      }}
    />
  );
}

describe("CaseExtras: what is drawn", () => {
  it("shows the two quiet links and no box to start with", () => {
    setup();
    expect(screen.getByRole("button", { name: COMMENT_LINK })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: FLAG_LINK })).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByTestId("cannot-rate")).not.toBeInTheDocument();
  });

  it("draws nothing when comments are off, none is written and there is no flag", () => {
    const { container } = setup({ commentsEnabled: false, flag: null });
    expect(container).toBeEmptyDOMElement();
  });

  it("leaves the comment link out when the job has comments off", () => {
    const { container } = setup({ commentsEnabled: false });
    expect(screen.queryByRole("button", { name: COMMENT_LINK })).not.toBeInTheDocument();
    expect(container.querySelector('[data-tutorial="job-comments"]')).toBeNull();
    expect(screen.getByRole("button", { name: FLAG_LINK })).toBeInTheDocument();
  });

  it("still shows a comment that was already written when comments are off", () => {
    setup({ commentsEnabled: false, comment: "Wrong language", flag: null });
    expect(screen.getByLabelText("Comments (optional)")).toHaveValue("Wrong language");
  });

  it("leaves the flag link out when the ticket has no flag", () => {
    setup({ flag: null });
    expect(screen.getByRole("button", { name: COMMENT_LINK })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FLAG_LINK })).not.toBeInTheDocument();
    expect(screen.queryByTestId("cannot-rate-link")).not.toBeInTheDocument();
  });
});

describe("CaseExtras: the comment", () => {
  it("opens the box from the link and puts the cursor in it", async () => {
    const user = setupUser();
    const { container, props } = setup();
    await user.click(screen.getByRole("button", { name: COMMENT_LINK }));

    const box = screen.getByLabelText("Comments (optional)");
    expect(box).toHaveFocus();
    expect(box).toHaveAttribute("placeholder", "Add any notes about this case");
    expect(screen.queryByRole("button", { name: COMMENT_LINK })).not.toBeInTheDocument();
    // The walkthrough's anchor holds the link first and the box after.
    expect(container.querySelector('[data-tutorial="job-comments"]')).toContainElement(box);
    expect(props.onCommentChange).not.toHaveBeenCalled();
  });

  it("keeps the walkthrough's anchor on the link while the box is closed", () => {
    const { container } = setup();
    expect(container.querySelector('[data-tutorial="job-comments"]')).toContainElement(
      screen.getByRole("button", { name: COMMENT_LINK }),
    );
  });

  it("is already open, without taking the cursor, when the case has a comment", () => {
    setup({ comment: "Caller hung up" });
    const box = screen.getByLabelText("Comments (optional)");
    expect(box).toHaveValue("Caller hung up");
    expect(box).not.toHaveFocus();
    expect(screen.queryByRole("button", { name: COMMENT_LINK })).not.toBeInTheDocument();
  });

  it("reports what is typed", async () => {
    const user = setupUser();
    const { props } = setup();
    await user.click(screen.getByRole("button", { name: COMMENT_LINK }));
    await user.type(screen.getByLabelText("Comments (optional)"), "H");
    expect(props.onCommentChange).toHaveBeenCalledWith("H");
  });

  it("stays open under the cursor when every word is deleted", async () => {
    const user = setupUser();
    render(<Harness startComment="No" />);
    const box = screen.getByLabelText("Comments (optional)");
    await user.clear(box);
    expect(screen.getByLabelText("Comments (optional)")).toHaveValue("");
    expect(screen.queryByRole("button", { name: COMMENT_LINK })).not.toBeInTheDocument();
  });

  it("stays open once typed in, even when the comment arrived after the case opened", async () => {
    const user = setupUser();
    const onCommentChange = jest.fn();
    const base = {
      itemKey: "case-1",
      onCommentChange,
      commentsEnabled: true,
      flag: null,
    };
    const { rerender } = render(<CaseExtras {...base} comment="" />);
    // A saved draft arrives: the box opens by itself.
    rerender(<CaseExtras {...base} comment="x" />);
    await user.type(screen.getByLabelText("Comments (optional)"), "{Backspace}");
    expect(onCommentChange).toHaveBeenCalledWith("");
    rerender(<CaseExtras {...base} comment="" />);
    expect(screen.getByLabelText("Comments (optional)")).toBeInTheDocument();
  });
});

describe("CaseExtras: the flag", () => {
  it("turns the flag on from the link, keeping a reason written before", async () => {
    const user = setupUser();
    const flag = flagOf({ on: false, reason: "Chat is empty" });
    setup({ flag });
    await user.click(screen.getByRole("button", { name: FLAG_LINK }));
    expect(flag.onChange).toHaveBeenCalledWith({ on: true, reason: "Chat is empty" });
  });

  it("shows the flagged box with its heading, label and the way out", () => {
    setup({ flag: flagOf({ on: true, reason: "Chat is empty" }) });
    const box = screen.getByTestId("cannot-rate");
    expect(box).toHaveAttribute("data-tutorial", "job-cannot-rate");
    expect(box).toHaveTextContent("This ticket is flagged");
    const reason = screen.getByLabelText("Reason (required)");
    expect(reason).toHaveValue("Chat is empty");
    expect(reason).toHaveAttribute("placeholder", REASON_PLACEHOLDER);
    expect(reason).toHaveAttribute("aria-invalid", "false");
    expect(reason).not.toHaveAttribute("aria-describedby");
    expect(screen.getByRole("button", { name: "Remove the flag" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FLAG_LINK })).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("puts the cursor in the reason box when the link turned the flag on", async () => {
    const user = setupUser();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: FLAG_LINK }));
    expect(screen.getByLabelText("Reason (required)")).toHaveFocus();
  });

  it("does not take the cursor when the case opens already flagged", () => {
    setup({ flag: flagOf({ on: true, reason: "" }) });
    expect(screen.getByLabelText("Reason (required)")).not.toHaveFocus();
  });

  it("reports the reason as it is typed, with the flag still on", async () => {
    const user = setupUser();
    const flag = flagOf({ on: true, reason: "" });
    setup({ flag });
    await user.type(screen.getByLabelText("Reason (required)"), "N");
    expect(flag.onChange).toHaveBeenCalledWith({ on: true, reason: "N" });
  });

  it("marks an empty reason red only after the reader tried to go on", () => {
    const { rerender, props } = setup({ flag: flagOf({ on: true, reason: "  " }) });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    rerender(<CaseExtras {...props} flag={flagOf({ on: true, reason: "  " }, { showError: true })} />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Write a reason to continue");
    const reason = screen.getByLabelText("Reason (required)");
    expect(reason).toHaveAttribute("aria-invalid", "true");
    expect(reason).toHaveAttribute("aria-describedby", alert.id);
    expect(reason.className).toContain("bg-[#FDECEA]");
  });

  it("drops the red line once a reason is written", () => {
    setup({ flag: flagOf({ on: true, reason: "Chat is empty" }, { showError: true }) });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Reason (required)")).toHaveAttribute("aria-invalid", "false");
  });

  it("shows no red line on the link while the flag is off", () => {
    setup({ flag: flagOf({ on: false, reason: "" }, { showError: true }) });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: FLAG_LINK })).toBeInTheDocument();
  });

  it("removes the flag, keeps the reason, and hands the keyboard back to the link", async () => {
    const user = setupUser();
    const onFlag = jest.fn();
    render(<Harness startFlag={{ on: true, reason: "Chat is empty" }} onFlag={onFlag} />);
    await user.click(screen.getByRole("button", { name: "Remove the flag" }));
    expect(onFlag).toHaveBeenCalledWith({ on: false, reason: "Chat is empty" });
    expect(screen.queryByTestId("cannot-rate")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: FLAG_LINK })).toHaveFocus();
  });

  it("takes a whole reason typed after the link", async () => {
    const user = setupUser();
    const onFlag = jest.fn();
    render(<Harness onFlag={onFlag} />);
    await user.click(screen.getByRole("button", { name: FLAG_LINK }));
    await user.keyboard("No chat");
    expect(screen.getByLabelText("Reason (required)")).toHaveValue("No chat");
    expect(onFlag).toHaveBeenLastCalledWith({ on: true, reason: "No chat" });
  });
});

describe("CaseExtras: moving to another case", () => {
  it("folds an opened, empty comment box away on the next case", async () => {
    const user = setupUser();
    const { rerender, props } = setup({ flag: null });
    await user.click(screen.getByRole("button", { name: COMMENT_LINK }));
    expect(screen.getByLabelText("Comments (optional)")).toBeInTheDocument();

    rerender(<CaseExtras {...props} itemKey="case-2" />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: COMMENT_LINK })).toBeInTheDocument();
  });

  it("opens the box on the next case when that case has a comment", () => {
    const { rerender, props } = setup({ flag: null });
    rerender(<CaseExtras {...props} itemKey="case-2" comment="Seen before" />);
    expect(screen.getByLabelText("Comments (optional)")).toHaveValue("Seen before");
  });

  it("keeps the box open on the same case when other things change", async () => {
    const user = setupUser();
    const { rerender, props } = setup({ flag: null });
    await user.click(screen.getByRole("button", { name: COMMENT_LINK }));
    rerender(<CaseExtras {...props} flag={flagOf(NO_FLAG)} />);
    expect(screen.getByLabelText("Comments (optional)")).toBeInTheDocument();
  });

  it("follows each case's own flag", () => {
    const { rerender, props } = setup({ flag: flagOf({ on: true, reason: "Chat is empty" }) });
    expect(screen.getByTestId("cannot-rate")).toBeInTheDocument();
    rerender(<CaseExtras {...props} itemKey="case-2" flag={flagOf(NO_FLAG)} />);
    expect(screen.queryByTestId("cannot-rate")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: FLAG_LINK })).toBeInTheDocument();
  });

  it("forgets a cursor move asked for on the case before", async () => {
    const user = setupUser();
    // The page did not turn the flag on, so the reason box never appeared on case 1.
    const { rerender, props } = setup();
    await user.click(screen.getByRole("button", { name: FLAG_LINK }));
    expect(screen.queryByTestId("cannot-rate")).not.toBeInTheDocument();

    rerender(<CaseExtras {...props} itemKey="case-2" />);
    rerender(<CaseExtras {...props} itemKey="case-2" flag={flagOf({ on: true, reason: "" })} />);
    expect(screen.getByLabelText("Reason (required)")).not.toHaveFocus();
  });

  it("waits for the reason box when the page turns the flag on a moment later", async () => {
    const user = setupUser();
    const { rerender, props } = setup();
    await user.click(screen.getByRole("button", { name: FLAG_LINK }));
    // Something else redraws first: the request is still waiting.
    rerender(<CaseExtras {...props} comment="" />);
    rerender(<CaseExtras {...props} flag={flagOf({ on: true, reason: "" })} />);
    expect(screen.getByLabelText("Reason (required)")).toHaveFocus();
  });
});
