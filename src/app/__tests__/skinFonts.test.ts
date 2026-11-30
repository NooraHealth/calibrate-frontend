import { readFileSync } from "fs";
import { join } from "path";

const css = readFileSync(join(__dirname, "..", "globals.css"), "utf8");
// The font-family the ticket skin sets on itself, as the list of names in it.
function skinFonts(): string[] {
  const block = /\.skin-noora\s*{([\s\S]*?)\n}/.exec(css)![1];
  const decl = /font-family:\s*([^;]+);/.exec(block)![1];
  return decl.split(",").map((f) => f.replace(/["\s]+/g, " ").trim());
}

describe("the ticket skin's font stack", () => {
  const fonts = skinFonts();

  it("sets everything in Poppins first, with the system sans-serif last", () => {
    expect(fonts[0]).toBe("Poppins");
    expect(fonts[fonts.length - 1]).toBe("sans-serif");
    expect(fonts).toContain("system-ui");
  });

  it("names a fallback for every script a ticket can be written in", () => {
    for (const f of [
      "Noto Sans Devanagari", // Hindi, Marathi
      "Noto Sans Kannada",
      "Noto Sans Telugu",
      "Noto Sans Oriya", // Odia
      "Noto Sans Gurmukhi", // Punjabi
      "Nirmala UI", // Windows, which covers all of them
    ]) {
      expect(fonts).toContain(f);
    }
  });

  it("puts the named script fonts before the generic system ones", () => {
    expect(fonts.indexOf("Nirmala UI")).toBeLessThan(fonts.indexOf("system-ui"));
    expect(fonts.indexOf("Noto Sans Telugu")).toBeLessThan(fonts.indexOf("system-ui"));
  });

  it("brings in Poppins for Latin and for Devanagari, the scripts it covers", () => {
    expect(css).toMatch(/poppins\/latin-600\.css/);
    expect(css).toMatch(/poppins\/devanagari-600\.css/);
  });

  it("keeps the display serif available for the other ticket jobs' title only", () => {
    expect(css).toMatch(/--noora-display:\s*"Playfair Display"/);
  });
});
