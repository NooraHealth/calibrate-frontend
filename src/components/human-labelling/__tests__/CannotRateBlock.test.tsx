import { render, screen, setupUser } from "@/test-utils";
import {
  CannotRateBlock,
  NO_FLAG,
  flagReady,
  sameFlag,
} from "../CannotRateBlock";

describe("flag helpers", () => {
  it("is ready only when ticked with a written reason", () => {
    expect(flagReady(NO_FLAG)).toBe(false);
    expect(flagReady({ on: true, reason: "   " })).toBe(false);
    expect(flagReady({ on: true, reason: "Chat is empty" })).toBe(true);
    expect(flagReady({ on: false, reason: "Chat is empty" })).toBe(false);
  });

  it("treats two unticked flags as the same, whatever reason is left in the box", () => {
    expect(sameFlag(undefined, undefined)).toBe(true);
    expect(sameFlag(NO_FLAG, { on: false, reason: "old" })).toBe(true);
  });

  it("compares ticked flags by their trimmed reason", () => {
    expect(sameFlag({ on: true, reason: "a " }, { on: true, reason: "a" })).toBe(true);
    expect(sameFlag({ on: true, reason: "a" }, { on: true, reason: "b" })).toBe(false);
    expect(sameFlag({ on: true, reason: "a" }, undefined)).toBe(false);
  });
});

describe("CannotRateBlock", () => {
  it("shows only the tick box while it is off", () => {
    render(<CannotRateBlock value={NO_FLAG} showError={false} onChange={jest.fn()} />);
    expect(
      screen.getByRole("checkbox", { name: "See something wrong? Or this ticket can't be rated?" }),
    ).not.toBeChecked();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("reports a tick and keeps the reason that was already written", async () => {
    const onChange = jest.fn();
    const user = setupUser();
    render(
      <CannotRateBlock value={{ on: false, reason: "kept" }} showError={false} onChange={onChange} />,
    );
    await user.click(screen.getByRole("checkbox"));
    expect(onChange).toHaveBeenCalledWith({ on: true, reason: "kept" });
  });

  it("shows a labelled reason box once ticked and reports what is typed", async () => {
    const onChange = jest.fn();
    const user = setupUser();
    render(<CannotRateBlock value={{ on: true, reason: "" }} showError={false} onChange={onChange} />);
    const box = screen.getByLabelText("Reason (required)");
    expect(box).toHaveAttribute(
      "placeholder",
      "Tell us what is wrong, or why this ticket cannot be rated",
    );
    await user.type(box, "x");
    expect(onChange).toHaveBeenLastCalledWith({ on: true, reason: "x" });
  });

  it("marks an empty reason red only after a try to go on", () => {
    const { rerender } = render(
      <CannotRateBlock value={{ on: true, reason: "" }} showError={false} onChange={jest.fn()} />,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    rerender(<CannotRateBlock value={{ on: true, reason: "" }} showError onChange={jest.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Write a reason to continue");
    expect(screen.getByLabelText("Reason (required)")).toHaveAttribute("aria-invalid", "true");
  });

  it("shows no error once a reason is written", () => {
    render(<CannotRateBlock value={{ on: true, reason: "Because" }} showError onChange={jest.fn()} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("stays quiet about an error while the box is off", () => {
    render(<CannotRateBlock value={NO_FLAG} showError onChange={jest.fn()} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
