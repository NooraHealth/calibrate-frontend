import { typingInto } from "../typingInto";

describe("typingInto", () => {
  it("is true for a box someone can type in", () => {
    for (const tag of ["input", "textarea", "select"]) {
      expect(typingInto(document.createElement(tag))).toBe(true);
    }
    const editable = document.createElement("div");
    Object.defineProperty(editable, "isContentEditable", { value: true });
    expect(typingInto(editable)).toBe(true);
  });

  it("is false for anything else, or no target", () => {
    expect(typingInto(document.createElement("button"))).toBe(false);
    expect(typingInto(null)).toBe(false);
  });
});
