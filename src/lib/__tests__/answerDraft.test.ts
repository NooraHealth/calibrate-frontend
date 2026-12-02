import {
  applyDraft,
  readAnswerDraft,
  unsavedDraft,
  writeAnswerDraft,
} from "../answerDraft";

const KEY = "calibrate:labelling-draft:job-x";

describe("answer draft", () => {
  beforeEach(() => window.localStorage.removeItem(KEY));

  it("keeps only what differs from what is saved", () => {
    const draft = unsavedDraft(
      {
        "i:a": { value: true, comment: "" },
        "i:b": { value: 3, comment: "why" },
        "i:c": { value: "", comment: "" },
        "i:d": { value: 5, comment: "" },
      },
      {
        "i:a": { value: true, comment: "" },
        "i:b": { value: 3, comment: "" },
        "i:d": { value: 4, comment: "" },
      },
      { i: " a note ", j: "  ", k: "same" },
      { k: "same" },
    );
    expect(draft).toEqual({
      fields: {
        "i:b": { value: 3, comment: "why" },
        "i:d": { value: 5, comment: "" },
      },
      comments: { i: " a note " },
    });
  });

  it("writes, reads back and forgets an empty draft", () => {
    const draft = { fields: { "i:a": { value: true, comment: "" } }, comments: {} };
    writeAnswerDraft("job-x", draft);
    expect(readAnswerDraft("job-x")).toEqual(draft);
    writeAnswerDraft("job-x", { fields: {}, comments: {} });
    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(readAnswerDraft("job-x")).toEqual({ fields: {}, comments: {} });
  });

  it("reads nothing from a damaged or odd draft", () => {
    window.localStorage.setItem(KEY, "{not json");
    expect(readAnswerDraft("job-x")).toEqual({ fields: {}, comments: {} });
    window.localStorage.setItem(KEY, "null");
    expect(readAnswerDraft("job-x")).toEqual({ fields: {}, comments: {} });
    window.localStorage.setItem(KEY, JSON.stringify({ fields: 3, comments: "x" }));
    expect(readAnswerDraft("job-x")).toEqual({ fields: {}, comments: {} });
  });

  it("carries on when this browser blocks site data", () => {
    const spy = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() =>
      writeAnswerDraft("job-x", { fields: { a: { value: 1, comment: "" } }, comments: {} }),
    ).not.toThrow();
    spy.mockRestore();
    const get = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readAnswerDraft("job-x")).toEqual({ fields: {}, comments: {} });
    get.mockRestore();
  });

  it("lays the draft over what the server holds", () => {
    expect(
      applyDraft(
        { a: { value: 1, comment: "" }, b: { value: 2, comment: "" } },
        { i: "old" },
        { fields: { b: { value: 9, comment: "" } }, comments: { j: "new" } },
      ),
    ).toEqual({
      fields: { a: { value: 1, comment: "" }, b: { value: 9, comment: "" } },
      comments: { i: "old", j: "new" },
    });
  });
});
