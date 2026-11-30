import fs from "fs";
import path from "path";
import {
  TEMPORARY_ANNOTATE_HOST_OVERRIDES,
  annotateHostOverride,
  buildAnnotateUrl,
  safeVercelOrigin,
} from "../annotateLink";

const TASK = "6c0d851b-fda2-4690-a921-b71d7f538199";
const HOST = "https://calibrate-frontend-bnuanop5d-tech-noorahealths-projects.vercel.app";
const TOKEN = "tok_synthetic_0123456789abcdef";

describe("the default: the address of the page", () => {
  it("is `${window.location.origin}/annotate-job/${token}`, with no task or any other task", () => {
    const base = `${window.location.origin}/annotate-job/${TOKEN}`;
    expect(buildAnnotateUrl(TOKEN)).toBe(base);
    expect(buildAnnotateUrl(TOKEN, undefined)).toBe(base);
    expect(buildAnnotateUrl(TOKEN, null)).toBe(base);
    expect(buildAnnotateUrl(TOKEN, "")).toBe(base);
    expect(buildAnnotateUrl(TOKEN, "00000000-0000-4000-8000-000000000000")).toBe(base);
    expect(buildAnnotateUrl(TOKEN, "t-1")).toBe(base);
  });

  it("has no override for any other task", () => {
    for (const id of [undefined, null, "", "t-1", "6c0d851b-fda2-4690-a921-b71d7f538198", `${TASK}x`, ` x${TASK}`]) {
      expect(annotateHostOverride(id)).toBeNull();
    }
  });
});

describe("the temporary override", () => {
  it("is one entry, for the week-1 ticket review task, to the agreed preview host", () => {
    expect(Object.entries(TEMPORARY_ANNOTATE_HOST_OVERRIDES)).toEqual([[TASK, HOST]]);
    expect(safeVercelOrigin(HOST)).toBe(HOST);
  });

  it("changes only the host of the link for that task", () => {
    const url = buildAnnotateUrl(TOKEN, TASK);
    expect(url).toBe(`${HOST}/annotate-job/${TOKEN}`);
    const a = new URL(url);
    const b = new URL(buildAnnotateUrl(TOKEN));
    expect(a.pathname).toBe(b.pathname);
    expect(a.search).toBe(b.search);
    expect(a.hash).toBe(b.hash);
    expect(a.host).not.toBe(b.host);
  });

  it("matches the task id without regard to case or surrounding spaces", () => {
    expect(buildAnnotateUrl(TOKEN, TASK.toUpperCase())).toBe(`${HOST}/annotate-job/${TOKEN}`);
    expect(buildAnnotateUrl(TOKEN, `  ${TASK} `)).toBe(`${HOST}/annotate-job/${TOKEN}`);
  });

  it("is carried by a comment that says it is temporary and when to remove it", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../annotateLink.ts"), "utf8");
    expect(src).toContain("temporary for the week-1 ticket review, remove after 4 Dec 2026");
  });
});

describe("which hosts an override may name", () => {
  it.each([
    ["an https .vercel.app host", "https://x-y-123.vercel.app", "https://x-y-123.vercel.app"],
    ["the same with capitals and spaces around it", "  HTTPS://My-App.Vercel.App ", "https://my-app.vercel.app"],
    ["the same with a trailing slash", "https://x.vercel.app/", "https://x.vercel.app"],
    ["a longer host", "https://a.b.c.vercel.app", "https://a.b.c.vercel.app"],
  ])("accepts %s", (_n, input, expected) => {
    expect(safeVercelOrigin(input)).toBe(expected);
    expect(buildAnnotateUrl(TOKEN, "ov", { ov: input })).toBe(`${expected}/annotate-job/${TOKEN}`);
  });

  it.each([
    ["http", "http://x.vercel.app"],
    ["another host", "https://example.com"],
    ["a host that only ends in the letters", "https://evilvercel.app"],
    ["a vercel.app host as part of a longer one", "https://x.vercel.app.evil.com"],
    ["a vercel.app name in the path", "https://evil.com/x.vercel.app"],
    ["a vercel.app name in the query", "https://evil.com/?a=.vercel.app"],
    ["a vercel.app name as a login", "https://x.vercel.app@evil.com"],
    ["a login before a vercel.app host", "https://user:pw@x.vercel.app"],
    ["a port", "https://x.vercel.app:8443"],
    ["a path", "https://x.vercel.app/some/path"],
    ["a query", "https://x.vercel.app/?a=1"],
    ["a fragment", "https://x.vercel.app/#a"],
    ["vercel.app itself", "https://vercel.app"],
    ["a bare .vercel.app", "https://.vercel.app"],
    ["a trailing dot", "https://x.vercel.app."],
    ["a bare host with no scheme", "x.vercel.app"],
    ["a scheme-relative address", "//x.vercel.app"],
    ["a script address", "javascript:alert(1)//.vercel.app"],
    ["a data address", "data:text/html,.vercel.app"],
    ["an ftp address", "ftp://x.vercel.app"],
    ["an empty string", ""],
    ["spaces", "   "],
    ["a space in the host", "https://x y.vercel.app"],
    ["an ip address", "https://127.0.0.1"],
    ["localhost", "https://localhost"],
  ])("rejects %s", (_n, input) => {
    expect(safeVercelOrigin(input)).toBeNull();
    // ... and the link falls back to the address of the page, not the bad one
    expect(buildAnnotateUrl(TOKEN, "ov", { ov: input })).toBe(`${window.location.origin}/annotate-job/${TOKEN}`);
  });

  it.each([[undefined], [null], [5], [{}], [["https://x.vercel.app"]]])("rejects a value that is not a string: %p", (input) => {
    expect(safeVercelOrigin(input)).toBeNull();
  });
});
