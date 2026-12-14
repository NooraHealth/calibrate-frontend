import { renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { useMilestoneToasts } from "../useMilestoneToasts";

jest.mock("sonner", () => ({ toast: jest.fn() }));

const KEY = "calibrate:labelling-milestones:job-1";
type Props = { done: number; total?: number; enabled?: boolean; jobUuid?: string };
const setup = (initial: Props) =>
  renderHook(
    (p: Props) =>
      useMilestoneToasts({ jobUuid: "job-1", total: 8, enabled: true, ...p }),
    { initialProps: initial },
  );
const shown = () => (toast as unknown as jest.Mock).mock.calls;
const text = (call: unknown[]) => JSON.stringify(call[0]);

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
});

describe("useMilestoneToasts", () => {
  it("shows a toast at the bottom centre when a milestone is crossed", () => {
    const { rerender } = setup({ done: 0 });
    rerender({ done: 2 });
    expect(shown()).toHaveLength(1);
    expect(shown()[0][1]).toEqual({ position: "bottom-center" });
    expect(text(shown()[0])).toContain("A quarter done");
    expect(text(shown()[0])).toContain("2 of 8 cases reviewed. Thank you.");
  });

  it("does not show one for the count it first sees, and remembers those as passed", () => {
    const { rerender } = setup({ done: 5 });
    expect(shown()).toHaveLength(0);
    expect(JSON.parse(window.localStorage.getItem(KEY)!)).toEqual([25, 50]);
    rerender({ done: 5 });
    expect(shown()).toHaveLength(0);
    rerender({ done: 6 });
    expect(text(shown()[0])).toContain("Three quarters done");
  });

  it("stores nothing when the baseline has passed no milestone", () => {
    setup({ done: 0 });
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it("shows only the highest milestone when one save crosses several", () => {
    const { rerender } = setup({ done: 0 });
    rerender({ done: 6 });
    expect(shown()).toHaveLength(1);
    expect(text(shown()[0])).toContain("Three quarters done");
    expect(JSON.parse(window.localStorage.getItem(KEY)!)).toEqual([25, 50, 75]);
  });

  it("shows each milestone once, even after going down and up again", () => {
    const { rerender } = setup({ done: 0 });
    rerender({ done: 2 });
    rerender({ done: 1 });
    rerender({ done: 2 });
    expect(shown()).toHaveLength(1);
  });

  it("does not repeat a milestone seen in an earlier visit", () => {
    window.localStorage.setItem(KEY, JSON.stringify([25]));
    const { rerender } = setup({ done: 0 });
    rerender({ done: 2 });
    expect(shown()).toHaveLength(0);
  });

  it("thanks the labeller on the last case", () => {
    const { rerender } = setup({ done: 7 });
    rerender({ done: 8 });
    expect(text(shown()[0])).toContain("All 8 cases reviewed");
  });

  it("never fires when disabled", () => {
    const { rerender } = setup({ done: 0, enabled: false });
    rerender({ done: 4, enabled: false });
    expect(shown()).toHaveLength(0);
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it("does nothing for a job with no cases", () => {
    const { rerender } = setup({ done: 0, total: 0 });
    rerender({ done: 0, total: 0 });
    expect(shown()).toHaveLength(0);
  });

  it("copes with storage that throws or holds rubbish", () => {
    window.localStorage.setItem(KEY, "not json");
    const { rerender } = setup({ done: 0 });
    rerender({ done: 2 });
    expect(shown()).toHaveLength(1);

    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    rerender({ done: 4 });
    expect(shown()).toHaveLength(2);
    get.mockRestore();
    set.mockRestore();
  });

  it("ignores a stored value that is not a list", () => {
    window.localStorage.setItem(KEY, JSON.stringify({ a: 1 }));
    const { rerender } = setup({ done: 0 });
    rerender({ done: 2 });
    expect(shown()).toHaveLength(1);
  });
});
