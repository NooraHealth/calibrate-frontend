"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * Switches for the ticket view, so a change that misbehaves can be put away
 * without a new deploy.
 *
 * - `?noora_view=classic` (or `NEXT_PUBLIC_NOORA_VIEW=classic` at build time)
 *   draws the timeline as it was before v0.1.0: plain text, nothing to click.
 *   The address wins over the build setting, so a person can compare the two.
 * - `?debug=1` shows the version, the commit and what each timeline step points at.
 */
export type TicketViewFlags = { classic: boolean; debug: boolean };

export function readTicketViewFlags(
  search: string,
  buildSetting: string | undefined = process.env.NEXT_PUBLIC_NOORA_VIEW,
): TicketViewFlags {
  const q = new URLSearchParams(search);
  const view = q.get("noora_view") ?? buildSetting ?? "";
  return { classic: view === "classic", debug: q.get("debug") === "1" };
}

const subscribe = () => () => {};
const clientSearch = () => window.location.search;
const serverSearch = () => "";

/** The address is read on the client only, and the server and the first draw agree on "off". */
export function useTicketViewFlags(): TicketViewFlags {
  const search = useSyncExternalStore(subscribe, clientSearch, serverSearch);
  return useMemo(() => readTicketViewFlags(search), [search]);
}
