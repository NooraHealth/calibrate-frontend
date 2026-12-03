import { clearFinds, ensureFindStyles, markFinds } from "../ticketHighlight";

class FakeHighlight {
  ranges: Range[];
  constructor(...ranges: Range[]) {
    this.ranges = ranges;
  }
}

function fakeRegistry() {
  const map = new Map<string, FakeHighlight>();
  return {
    map,
    set: (k: string, v: unknown) => void map.set(k, v as FakeHighlight),
    delete: (k: string) => void map.delete(k),
  };
}

function page() {
  document.body.innerHTML = `
    <div id="root">
      <div data-jump-id="ev-0"><p>User</p><p data-find-text>Fever today, fever yesterday</p></div>
      <div data-jump-id="ev-1"><p data-find-text>No fever here</p><p data-find-text>Bukhar hai</p></div>
      <div data-jump-id="opened"><span>fever pill</span></div>
    </div>`;
  return document.getElementById("root") as HTMLElement;
}

describe("markFinds", () => {
  it("marks every hit in the text boxes, and the current one more strongly", () => {
    const root = page();
    const registry = fakeRegistry();
    const el = markFinds(
      root,
      "fever",
      { id: "ev-0", nth: 1 },
      registry,
      FakeHighlight,
    );
    expect(registry.map.get("ticket-find")!.ranges).toHaveLength(3);
    const now = registry.map.get("ticket-find-current")!.ranges;
    expect(now).toHaveLength(1);
    expect(now[0].toString()).toBe("fever");
    expect(now[0].startOffset).toBe(13);
    // The element to scroll to is the paragraph holding the current hit.
    expect(el).toBe(root.querySelector("[data-jump-id=ev-0] [data-find-text]"));
  });

  it("leaves the label, the time and marks outside the text boxes alone", () => {
    const root = page();
    const registry = fakeRegistry();
    markFinds(root, "user", null, registry, FakeHighlight);
    expect(registry.map.get("ticket-find")!.ranges).toHaveLength(0);
    expect(registry.map.has("ticket-find-current")).toBe(false);
  });

  it("returns nothing for the current hit when it is not drawn, but still marks the rest", () => {
    const root = page();
    const registry = fakeRegistry();
    const el = markFinds(
      root,
      "fever",
      { id: "ev-1", nth: 5 },
      registry,
      FakeHighlight,
    );
    expect(el).toBeNull();
    expect(registry.map.get("ticket-find")!.ranges).toHaveLength(3);
    expect(registry.map.has("ticket-find-current")).toBe(false);
  });

  it("takes the marks away for a search shorter than two letters", () => {
    const root = page();
    const registry = fakeRegistry();
    markFinds(root, "fever", null, registry, FakeHighlight);
    expect(markFinds(root, "f", null, registry, FakeHighlight)).toBeNull();
    expect(registry.map.size).toBe(0);
  });

  it("still gives the element to scroll to in a browser without text highlights", () => {
    const root = page();
    const el = markFinds(
      root,
      "bukhar",
      { id: "ev-1", nth: 0 },
      undefined,
      undefined,
    );
    expect(el).toHaveTextContent("Bukhar hai");
  });

  it("does nothing when there is no page yet", () => {
    expect(
      markFinds(null, "fever", null, fakeRegistry(), FakeHighlight),
    ).toBeNull();
  });
});

describe("clearFinds", () => {
  it("removes both marks", () => {
    const registry = fakeRegistry();
    registry.set("ticket-find", new FakeHighlight());
    registry.set("ticket-find-current", new FakeHighlight());
    clearFinds(registry);
    expect(registry.map.size).toBe(0);
  });
});

describe("ensureFindStyles", () => {
  it("adds the colours of the marked words once", () => {
    document.head.innerHTML = "";
    ensureFindStyles();
    ensureFindStyles();
    const styles = document.querySelectorAll("#ticket-find-styles");
    expect(styles).toHaveLength(1);
    expect(styles[0].textContent).toContain("::highlight(ticket-find-current)");
  });

  it("is added when the words are first marked", () => {
    document.head.innerHTML = "";
    markFinds(page(), "fever", null, fakeRegistry(), FakeHighlight);
    expect(document.getElementById("ticket-find-styles")).not.toBeNull();
  });
});
