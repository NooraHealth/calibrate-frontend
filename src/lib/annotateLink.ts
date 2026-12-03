/**
 * The address an annotator opens a labelling job at: this site's own address, then /annotate-job/<token>.
 * Every place that copies or shows such a link builds it here, so the rule is in one spot.
 */

/**
 * TEMPORARY: temporary for the week-1 ticket review, remove after 4 Dec 2026.
 *
 * A task id mapped to the address its links should use instead of the address of the page they are copied on. It exists because the
 * review's rater page is served from a Vercel preview, while the person making the links works on another address. A link for any
 * other task is built exactly as before.
 *
 * Only an https address ending in .vercel.app is ever used (see `safeVercelOrigin`); anything else here is ignored.
 */
export const TEMPORARY_ANNOTATE_HOST_OVERRIDES: Readonly<Record<string, string>> = {
  "6c0d851b-fda2-4690-a921-b71d7f538199":
    "https://calibrate-frontend-ngj13hhor-tech-noorahealths-projects.vercel.app",
};

/**
 * The address as a bare origin ("https://name.vercel.app"), or null when it is not acceptable: it must be https, its host must end in
 * ".vercel.app" with at least one label before that, and it must carry nothing but the host (no login, port, path, query or fragment).
 */
export function safeVercelOrigin(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const plain =
    url.protocol === "https:" &&
    url.username === "" &&
    url.password === "" &&
    url.port === "" &&
    url.pathname === "/" &&
    url.search === "" &&
    url.hash === "";
  const label = host.slice(0, -".vercel.app".length);
  const ok = host.endsWith(".vercel.app") && /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(label);
  return plain && ok ? `https://${host}` : null;
}

/** The temporary override for a task, when there is one and it is acceptable. */
export function annotateHostOverride(
  taskId: string | null | undefined,
  overrides: Readonly<Record<string, string>> = TEMPORARY_ANNOTATE_HOST_OVERRIDES,
): string | null {
  if (!taskId) return null;
  const key = taskId.trim().toLowerCase();
  const found = Object.keys(overrides).find((k) => k.toLowerCase() === key);
  return found ? safeVercelOrigin(overrides[found]) : null;
}

/**
 * `${window.location.origin}/annotate-job/${token}`, which is what every caller built before, unless the page's task has an
 * acceptable temporary override, in which case only the host changes. On the server there is no origin, so the link is relative.
 */
export function buildAnnotateUrl(
  token: string,
  taskId?: string | null,
  overrides: Readonly<Record<string, string>> = TEMPORARY_ANNOTATE_HOST_OVERRIDES,
): string {
  if (typeof window === "undefined") return `/annotate-job/${token}`;
  const origin = annotateHostOverride(taskId, overrides) ?? window.location.origin;
  return `${origin}/annotate-job/${token}`;
}
