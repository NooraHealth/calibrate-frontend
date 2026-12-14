import { createRef } from "react";
import { fireEvent, render, screen } from "@/test-utils";
import { JobItemColumns, percentUnderBand } from "../JobItemColumns";

const KEY = "calibrate:labelling-right-column-width";

function draw(
  taskType: string,
  canResize: boolean,
  fold?: { folded: boolean; onToggle: () => void },
  initialRightPercent?: number,
) {
  const rightRef = createRef<HTMLDivElement>();
  render(
    <JobItemColumns
      taskType={taskType}
      canResize={canResize}
      leftHasOwnPadding={false}
      left={<p>the item</p>}
      right={<p>the evaluators</p>}
      rightRef={rightRef}
      rightFolded={fold?.folded}
      onToggleRightFolded={fold?.onToggle}
      initialRightPercent={initialRightPercent}
    />,
  );
  return rightRef;
}

const widthOf = (el: HTMLElement | null) =>
  el?.style.getPropertyValue("--right-column-width");

describe("JobItemColumns", () => {
  beforeEach(() => window.localStorage.clear());

  it.each([
    ["llm", "40%"],
    ["llm-general", "40%"],
    ["conversation", "40%"],
    ["stt", "50%"],
    ["tts", "50%"],
  ])(
    "gives a labeller on a %s task a divider and a %s right column",
    (type, width) => {
      const rightRef = draw(type, true);
      expect(rightRef.current).toHaveClass("md:p-6");
      expect(
        screen.getByRole("separator", { name: "Resize the columns" }),
      ).toBeInTheDocument();
      expect(widthOf(rightRef.current)).toBe(width);
    },
  );

  it("opens at the narrower width a ticket job asks for", () => {
    const rightRef = draw("conversation", true, undefined, 34);
    expect(widthOf(rightRef.current)).toBe("34%");
  });

  it("still opens at the width saved in this browser when a narrower default is asked for", () => {
    window.localStorage.setItem(KEY, "45");
    const rightRef = draw("conversation", true, undefined, 34);
    expect(widthOf(rightRef.current)).toBe("45%");
  });

  it("opens at the width saved in this browser", () => {
    window.localStorage.setItem(KEY, "45");
    const rightRef = draw("conversation", true);
    expect(widthOf(rightRef.current)).toBe("45%");
  });

  it("resizes the right column when the divider is dragged, and saves it", () => {
    const rightRef = draw("conversation", true);
    const handle = screen.getByRole("separator");
    handle.parentElement!.getBoundingClientRect = () =>
      ({ right: 1000, width: 1000 }) as DOMRect;
    fireEvent.mouseDown(handle);
    fireEvent.mouseMove(document, { clientX: 500 });
    fireEvent.mouseUp(document);
    expect(widthOf(rightRef.current)).toBe("50%");
    expect(window.localStorage.getItem(KEY)).toBe("50");
  });

  it("draws no line on the left column when the divider is there", () => {
    draw("conversation", true);
    expect(
      screen.getByText("the item").closest("[data-tutorial]")!.parentElement,
    ).not.toHaveClass("md:border-r");
  });

  it.each([
    ["conversation", "md:flex-[6]", "md:flex-[4]"],
    ["stt", "md:flex-1", "md:flex-1"],
  ])(
    "gives a reader on a %s task fixed widths and no divider",
    (type, left, right) => {
      window.localStorage.setItem(KEY, "45");
      const rightRef = draw(type, false);
      expect(screen.queryByRole("separator")).not.toBeInTheDocument();
      expect(
        screen.getByText("the item").closest("[data-tutorial]")!.parentElement,
      ).toHaveClass(left, "md:border-r");
      expect(rightRef.current).toHaveClass(right);
      expect(widthOf(rightRef.current)).toBeFalsy();
    },
  );

  describe("folding the questions away", () => {
    it("draws no button unless the page asks for one", () => {
      draw("conversation", true);
      expect(screen.queryByRole("button", { name: "Hide questions" })).not.toBeInTheDocument();
    });

    it("puts the labelled Hide questions button inside the questions pane that asks the page to fold", () => {
      const onToggle = jest.fn();
      const rightRef = draw("conversation", true, { folded: false, onToggle });
      expect(rightRef.current).toContainElement(
        screen.getByRole("button", { name: "Hide questions" }),
      );
      fireEvent.click(screen.getByRole("button", { name: "Hide questions" }));
      expect(onToggle).toHaveBeenCalledTimes(1);
    });

    it("keeps its own top padding off a foldable column, so the header stays at the very top while the questions scroll", () => {
      const folding = draw("conversation", true, { folded: false, onToggle: jest.fn() });
      expect(folding.current).toHaveClass("md:p-0");
      expect(folding.current).not.toHaveClass("md:p-6");
    });

    it("hides the questions but keeps them drawn, and gives the item the row", () => {
      const onToggle = jest.fn();
      const rightRef = draw("conversation", true, { folded: true, onToggle });
      expect(rightRef.current).toHaveClass("md:hidden");
      expect(screen.getByText("the evaluators")).toBeInTheDocument();
      expect(screen.queryByRole("separator")).not.toBeInTheDocument();
      expect(
        screen.getByText("the item").closest("[data-tutorial]"),
      ).toHaveClass("md:max-w-3xl");
      fireEvent.click(screen.getByRole("button", { name: "Show questions" }));
      expect(onToggle).toHaveBeenCalledTimes(1);
    });

    it("never folds for someone only reading", () => {
      const rightRef = draw("conversation", false, { folded: true, onToggle: jest.fn() });
      expect(rightRef.current).not.toHaveClass("md:hidden");
      expect(screen.queryByRole("button", { name: /questions/ })).not.toBeInTheDocument();
    });
  });

  describe("aligning under the progress band", () => {
    const rect = (left: number, width: number) =>
      ({ left, width, right: left + width, top: 0, bottom: 0, height: 0, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;

    it("works out the width that starts the column under the 75 percent dot", () => {
      // band 0 to 800, so the dot is at 600; the row ends at 780 and is 760 wide
      expect(percentUnderBand({ left: 0, width: 800 }, { right: 780, width: 760 })).toBeCloseTo((180 / 760) * 100, 5);
    });

    it("keeps the width within the limits and gives nothing when there is nothing to measure", () => {
      expect(percentUnderBand({ left: 0, width: 800 }, { right: 800, width: 100 })).toBe(70);
      expect(percentUnderBand({ left: 0, width: 800 }, { right: 600, width: 1000 })).toBe(20);
      expect(percentUnderBand({ left: 0, width: 0 }, { right: 10, width: 10 })).toBeNull();
      expect(percentUnderBand({ left: 0, width: 10 }, { right: 10, width: 0 })).toBeNull();
    });

    function drawAligned() {
      const band = document.createElement("div");
      band.setAttribute("data-progress-band", "");
      band.getBoundingClientRect = () => rect(0, 800);
      document.body.appendChild(band);
      const rightRef = createRef<HTMLDivElement>();
      const view = render(
        <JobItemColumns
          taskType="conversation"
          canResize
          leftHasOwnPadding={false}
          left={<p>the item</p>}
          right={<p>the evaluators</p>}
          rightRef={rightRef}
          initialRightPercent={25}
          alignToProgressBand
        />,
      );
      const row = screen.getByText("the item").closest("[data-tutorial]")!.parentElement!.parentElement!;
      row.getBoundingClientRect = () => rect(20, 760);
      return { band, rightRef, row, view };
    }

    afterEach(() => document.querySelectorAll("[data-progress-band]").forEach((n) => n.remove()));

    it("moves the column under the dot on a resize, until a width is saved or dragged", () => {
      const { rightRef } = drawAligned();
      fireEvent(window, new Event("resize"));
      expect(parseFloat(widthOf(rightRef.current)!)).toBeCloseTo((180 / 760) * 100, 3);

      fireEvent.mouseDown(screen.getByRole("separator"), { button: 0, clientX: 500 });
      fireEvent.mouseUp(document);
      fireEvent(window, new Event("resize"));
      expect(widthOf(rightRef.current)).not.toBe("");
    });

    it("leaves a saved width alone", () => {
      window.localStorage.setItem(KEY, "55");
      const { rightRef } = drawAligned();
      fireEvent(window, new Event("resize"));
      expect(widthOf(rightRef.current)).toBe("55%");
    });
  });
});
