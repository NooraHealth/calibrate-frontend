import { scrollParentOf, scrollToTopOfParent } from "../scrollToTopOfParent";

const rect = (top: number) =>
  ({ top, bottom: top, left: 0, right: 0, width: 0, height: 0, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

function tree(overflowY: string) {
  const outer = document.createElement("div");
  outer.style.overflowY = overflowY;
  const middle = document.createElement("div");
  const el = document.createElement("div");
  outer.appendChild(middle);
  middle.appendChild(el);
  document.body.appendChild(outer);
  return { outer, middle, el };
}

afterEach(() => {
  document.body.innerHTML = "";
  jest.restoreAllMocks();
});

describe("scrollParentOf", () => {
  it.each(["auto", "scroll", "overlay"])("finds an ancestor that scrolls (%s)", (value) => {
    const { outer, el } = tree(value);
    expect(scrollParentOf(el)).toBe(outer);
  });

  it("skips ancestors that do not scroll, and stops at the nearest one that does", () => {
    const { outer, middle, el } = tree("auto");
    middle.style.overflowY = "hidden";
    expect(scrollParentOf(el)).toBe(outer);
    middle.style.overflowY = "scroll";
    expect(scrollParentOf(el)).toBe(middle);
  });

  it("is null when nothing above it scrolls", () => {
    const { el } = tree("visible");
    expect(scrollParentOf(el)).toBeNull();
  });
});

describe("scrollToTopOfParent", () => {
  // The element sits 900px below the top of a scroller that starts at y=100, less however far it is scrolled.
  function geometry(outer: HTMLElement, el: HTMLElement) {
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this === outer) return rect(100);
      if (this === el) return rect(900 - outer.scrollTop);
      return rect(0);
    });
  }

  it("puts the element at the top edge, a gap below it", () => {
    const { outer, el } = tree("auto");
    geometry(outer, el);
    expect(scrollToTopOfParent(el, 8)).toBe(true);
    expect(outer.scrollTop).toBe(900 - 100 - 8);
  });

  it("lands in the same place whatever it was scrolled to before", () => {
    const { outer, el } = tree("auto");
    geometry(outer, el);
    for (const before of [0, 50, 792, 5000]) {
      outer.scrollTop = before;
      scrollToTopOfParent(el, 8);
      expect(outer.scrollTop).toBe(792);
    }
  });

  it("uses no gap by default", () => {
    const { outer, el } = tree("auto");
    geometry(outer, el);
    scrollToTopOfParent(el);
    expect(outer.scrollTop).toBe(800);
  });

  it("does nothing, and says so, when there is nothing to scroll", () => {
    const { el } = tree("visible");
    expect(scrollToTopOfParent(el, 8)).toBe(false);
  });
});
