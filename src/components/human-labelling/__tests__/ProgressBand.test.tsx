import { render, screen, setupUser } from "@/test-utils";
import { ProgressBand } from "../ProgressBand";

const fills = () =>
  screen.getAllByTestId("band-fill").map((el) => (el as HTMLElement).style.width);
const dots = () => screen.getAllByTestId("band-dot");

describe("ProgressBand", () => {
  it("is empty at the start, with four segments and every dot unreached", () => {
    render(<ProgressBand done={0} total={10} />);
    expect(screen.getAllByTestId("band-segment")).toHaveLength(4);
    expect(fills()).toEqual(["0%", "0%", "0%", "0%"]);
    expect(dots().map((d) => d.dataset.reached)).toEqual(["false", "false", "false"]);
  });

  it("fills each segment by its own share of the cases done", () => {
    render(<ProgressBand done={42} total={100} />);
    const [a, b, c, d] = fills();
    expect(a).toBe("100%");
    expect(parseFloat(b)).toBeCloseTo(68, 5);
    expect(c).toBe("0%");
    expect(d).toBe("0%");
    expect(dots().map((x) => x.dataset.reached)).toEqual(["true", "false", "false"]);
  });

  it("paints a reached dot to the edge of its border, so the gradient is not tiled into a square", () => {
    render(<ProgressBand done={30} total={100} />);
    const reached = dots()[0];
    expect(reached.dataset.reached).toBe("true");
    expect(reached.style.backgroundOrigin).toBe("border-box");
  });

  it("is full at the end, with all dots reached", () => {
    render(<ProgressBand done={10} total={10} />);
    expect(fills()).toEqual(["100%", "100%", "100%", "100%"]);
    expect(dots().map((d) => d.dataset.reached)).toEqual(["true", "true", "true"]);
  });

  it("treats a job with no cases as empty", () => {
    render(<ProgressBand done={0} total={0} />);
    expect(fills()).toEqual(["0%", "0%", "0%", "0%"]);
    expect(dots().map((d) => d.dataset.reached)).toEqual(["false", "false", "false"]);
  });

  it("reports progress to a screen reader", () => {
    render(<ProgressBand done={3} total={8} />);
    const bar = screen.getByRole("progressbar", { name: "Cases done" });
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "8");
    expect(bar).toHaveAttribute("aria-valuenow", "3");
  });

  it("names each dot by its milestone, reached or not", () => {
    render(<ProgressBand done={1} total={10} />);
    expect(screen.getByRole("img", { name: "🌱 A quarter done" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "🎉 Halfway there" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "⭐ Three quarters done" })).toBeInTheDocument();
  });

  it("puts the dots at a quarter, half and three quarters, none at the ends", () => {
    render(<ProgressBand done={0} total={4} />);
    const lefts = dots().map((d) => d.parentElement!.parentElement!.style.left);
    expect(lefts).toEqual(["25%", "50%", "75%"]);
  });

  it("shows the count on hover of the band and the milestone on hover of a dot", async () => {
    const user = setupUser();
    render(<ProgressBand done={3} total={8} />);
    await user.hover(screen.getByRole("progressbar", { name: "Cases done" }));
    expect(await screen.findByText("3 of 8 cases done")).toBeInTheDocument();
    await user.unhover(screen.getByRole("progressbar", { name: "Cases done" }));
    await user.hover(screen.getByRole("img", { name: "🌱 A quarter done" }));
    expect(await screen.findAllByText("🌱 A quarter done")).not.toHaveLength(0);
  });
});
