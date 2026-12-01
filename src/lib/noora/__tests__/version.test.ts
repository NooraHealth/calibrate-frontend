import { NOORA_VERSION, nooraCommit, nooraVersionLabel } from "../version";

describe("Noora ticket view version", () => {
  const original = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;
  afterEach(() => {
    if (original === undefined)
      delete process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;
    else process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA = original;
  });

  it("is a plain major.minor.patch number", () => {
    expect(NOORA_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("says only the version when the commit is not known", () => {
    delete process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;
    expect(nooraCommit()).toBe("");
    expect(nooraVersionLabel()).toBe(`v${NOORA_VERSION}`);
  });

  it("adds the first seven characters of the commit when it is known", () => {
    process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA = "1a2b3c4d5e6f";
    expect(nooraCommit()).toBe("1a2b3c4");
    expect(nooraVersionLabel()).toBe(`v${NOORA_VERSION} · 1a2b3c4`);
  });
});
