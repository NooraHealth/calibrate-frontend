import { act, fireEvent, renderHook } from "@testing-library/react";
import {
  CASES_FOLDED_KEY,
  QUESTIONS_FOLDED_KEY,
  usePaneFolds,
} from "../usePaneFolds";

describe("usePaneFolds", () => {
  beforeEach(() => window.localStorage.clear());

  it("opens both panes when nothing is saved", () => {
    const { result } = renderHook(() => usePaneFolds(true));
    expect(result.current.casesFolded).toBe(false);
    expect(result.current.questionsFolded).toBe(false);
  });

  it("starts from what this browser saved, and saves each change", () => {
    window.localStorage.setItem(CASES_FOLDED_KEY, "1");
    const { result } = renderHook(() => usePaneFolds(true));
    expect(result.current.casesFolded).toBe(true);
    act(() => result.current.setQuestionsFolded(true));
    expect(result.current.questionsFolded).toBe(true);
    expect(window.localStorage.getItem(QUESTIONS_FOLDED_KEY)).toBe("1");
    act(() => result.current.setQuestionsFolded(false));
    expect(window.localStorage.getItem(QUESTIONS_FOLDED_KEY)).toBe("0");
  });

  it("folds the list with [ and the questions with ]", () => {
    const { result } = renderHook(() => usePaneFolds(true));
    fireEvent.keyDown(window, { key: "[" });
    expect(result.current.casesFolded).toBe(true);
    fireEvent.keyDown(window, { key: "]" });
    expect(result.current.questionsFolded).toBe(true);
    fireEvent.keyDown(window, { key: "[" });
    expect(result.current.casesFolded).toBe(false);
  });

  it("leaves the keys alone while typing, with a modifier held, or when off", () => {
    const { result, rerender } = renderHook(
      ({ on }) => usePaneFolds(on),
      { initialProps: { on: true } },
    );
    const box = document.createElement("textarea");
    document.body.appendChild(box);
    fireEvent.keyDown(box, { key: "[" });
    fireEvent.keyDown(window, { key: "[", metaKey: true });
    fireEvent.keyDown(window, { key: "]", ctrlKey: true });
    fireEvent.keyDown(window, { key: "]", altKey: true });
    expect(result.current.casesFolded).toBe(false);
    expect(result.current.questionsFolded).toBe(false);
    rerender({ on: false });
    fireEvent.keyDown(window, { key: "[" });
    expect(result.current.casesFolded).toBe(false);
    box.remove();
  });

  it("works with site data blocked", () => {
    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const set = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const { result } = renderHook(() => usePaneFolds(true));
    expect(result.current.casesFolded).toBe(false);
    act(() => result.current.setCasesFolded(true));
    expect(result.current.casesFolded).toBe(true);
    get.mockRestore();
    set.mockRestore();
  });
});
