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

  it("draws each mark as a flat block as tall as the band, filled with its two colours and faded until reached", () => {
    render(<ProgressBand done={30} total={100} />);
    const [reached, ahead] = dots();
    for (const mark of [reached, ahead]) {
      expect(mark).toHaveClass("h-1", "w-2.5");
      expect(mark.className).not.toMatch(/rounded|border/);
    }
    expect(reached.dataset.reached).toBe("true");
    expect(reached).not.toHaveClass("opacity-40");
    expect(ahead).toHaveClass("opacity-40");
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

  it("names a reached dot by its thank-you and an unreached one by what is left", () => {
    render(<ProgressBand done={3} total={10} />);
    expect(screen.getByRole("img", { name: "🌱 A quarter done" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "🎈 Yet to pop: 2 more cases to halfway" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "🚀 Yet to launch: 5 more cases to three quarters" })).toBeInTheDocument();
  });

  it("fades a dot until it is reached", () => {
    render(<ProgressBand done={3} total={10} />);
    const [a, b] = dots();
    expect(a.className).not.toContain("opacity-40");
    expect(b.className).toContain("opacity-40");
  });

  it("puts the count right below where the filled band ends", () => {
    render(<ProgressBand done={5} total={10} />);
    const count = screen.getByTestId("band-count");
    expect(count).toHaveTextContent("5 of 10 cases");
    expect(count.style.left).toBe("50%");
    expect(count.style.transform).toBe("translateX(-50%)");
  });

  it("keeps the count inside the band at the start and the end", () => {
    const { rerender } = render(<ProgressBand done={0} total={10} />);
    expect(screen.getByTestId("band-count").style.transform).toBe("translateX(-0%)");
    rerender(<ProgressBand done={10} total={10} />);
    expect(screen.getByTestId("band-count").style.transform).toBe("translateX(-100%)");
  });

  it("puts the dots at a quarter, half and three quarters, none at the ends", () => {
    render(<ProgressBand done={0} total={4} />);
    const lefts = dots().map((d) => d.parentElement!.parentElement!.style.left);
    expect(lefts).toEqual(["25%", "50%", "75%"]);
  });

  it("shows the milestone line on hover of a dot", async () => {
    const user = setupUser();
    render(<ProgressBand done={3} total={8} />);
    await user.hover(screen.getByRole("img", { name: "🌱 A quarter done" }));
    expect(await screen.findAllByText("🌱 A quarter done")).not.toHaveLength(0);
  });
});
