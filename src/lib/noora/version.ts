/**
 * The version of Noora's own changes to the labelling page (the ticket view),
 * kept apart from the Calibrate version and its CHANGELOG.MD so pulling in
 * upstream never touches it. Bump it with every release, add a line to
 * NOORA-CHANGELOG.md, and tag the commit `noora-v<version>`.
 */
export const NOORA_VERSION = "0.4.0";

/** The first seven characters of the commit this build came from, when Vercel tells us; empty otherwise. */
export function nooraCommit(): string {
  return (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7);
}

/** "v0.1.0 · 1a2b3c4", or "v0.1.0" when the commit is not known. What a person quotes when something looks wrong. */
export function nooraVersionLabel(): string {
  const sha = nooraCommit();
  return sha ? `v${NOORA_VERSION} · ${sha}` : `v${NOORA_VERSION}`;
}
