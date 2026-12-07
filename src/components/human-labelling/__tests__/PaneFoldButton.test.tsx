import { render, screen, setupUser } from "@/test-utils";
import { PaneFoldButton } from "../PaneFoldButton";

describe("PaneFoldButton", () => {
  it("is a labelled, blue-tinted button with the chevrons before the words on the list", async () => {
    const onClick = jest.fn();
    render(<PaneFoldButton pane="cases" folded={false} onClick={onClick} />);
    const button = screen.getByRole("button", { name: "Hide cases" });
    expect(button).toHaveTextContent("Hide cases");
    expect(button).toHaveClass("h-8", "rounded-lg", "text-xs", "font-semibold", "bg-primary-container");
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button.firstElementChild).toHaveAttribute("data-chevrons", "left");
    await setupUser().click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("puts the chevrons after the words, pointing right, on the questions", () => {
    render(<PaneFoldButton pane="questions" folded={false} onClick={jest.fn()} className="extra" />);
    const button = screen.getByRole("button", { name: "Hide questions" });
    expect(button).toHaveClass("extra");
    expect(button.lastElementChild).toHaveAttribute("data-chevrons", "right");
  });

  it("folds into a vertical pill that points the other way, with the count in a badge", async () => {
    const onClick = jest.fn();
    render(<PaneFoldButton pane="cases" folded count={12} onClick={onClick} />);
    const pill = screen.getByRole("button", { name: "Show cases" });
    expect(pill).toHaveClass("rounded-xl", "flex-col", "w-10");
    expect(pill).toHaveAttribute("aria-expanded", "false");
    expect(pill.querySelector("[data-chevrons]")).toHaveAttribute("data-chevrons", "right");
    expect(screen.getByText("Show cases")).toHaveClass("rotate-180");
    expect(screen.getByTestId("fold-count")).toHaveTextContent("12");
    await setupUser().click(pill);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("is mirrored on the questions rail, with no badge when there is no count", () => {
    render(<PaneFoldButton pane="questions" folded onClick={jest.fn()} />);
    const pill = screen.getByRole("button", { name: "Show questions" });
    expect(pill.querySelector("[data-chevrons]")).toHaveAttribute("data-chevrons", "left");
    expect(screen.getByText("Show questions")).not.toHaveClass("rotate-180");
    expect(screen.queryByTestId("fold-count")).not.toBeInTheDocument();
  });
});
