"use client";

import { useEffect, useRef } from "react";
import type { ComponentProps, JSX } from "react";
import { TicketCaseList } from "@/components/human-labelling/TicketCaseList";

type ListProps = Omit<
  ComponentProps<typeof TicketCaseList>,
  "variant" | "folded" | "onFoldedChange"
>;

export type CaseDrawerProps = ListProps & {
  open: boolean;
  onClose: () => void;
};

/** The list's search box, which takes the focus when the drawer opens. */
const SEARCH_BOX = '[aria-label="Search cases"]';

/** Everything the Tab key can stop on. */
const TAB_STOPS =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The list of cases of a ticket job, in a drawer that slides in from the left
 * over the page. It is the whole `TicketCaseList` (search, tabs, filters, rows)
 * under a "Cases" heading with a close button: 360px wide on a wide screen and
 * the full width on a phone. Picking a case opens it and closes the drawer.
 *
 * Nothing is drawn while it is closed, so the list's own keys (`/`, Escape) are
 * off until it is opened. It has to be drawn inside the Noora skin, because the
 * list takes its colours from there.
 */
export function CaseDrawer({ open, ...rest }: CaseDrawerProps): JSX.Element | null {
  if (!open) return null;
  return <OpenCaseDrawer {...rest} />;
}

function OpenCaseDrawer({
  onClose,
  onSelect,
  filters,
  onFiltersChange,
  ...list
}: Omit<CaseDrawerProps, "open">) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // The focus goes to the search box on opening, and back to wherever it was
  // (the button that opened the drawer) on closing.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const search = panelRef.current?.querySelector<HTMLElement>(SEARCH_BOX);
    (search ?? closeRef.current)?.focus();
    return () => {
      if (before?.isConnected) before.focus();
    };
  }, []);

  // Escape and Tab. Heard on the way down, before the list hears the same key,
  // so what is read here is the drawer as it was when the key was pressed.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The panel is drawn for as long as this listens.
      const panel = panelRef.current as HTMLDivElement;
      if (e.key === "Escape") {
        // Escape cancels a word still being composed, and nothing else.
        if (e.isComposing) return;
        // The list goes first. An open filter panel closes itself on Escape.
        if (panel.querySelector('[role="dialog"]')) return;
        // Then the search is cleared: the search box does that itself when the
        // focus is in it, and from anywhere else it is done here, so Escape
        // always undoes one thing.
        if (filters.query) {
          if (!(e.target instanceof Element && e.target.matches(SEARCH_BOX)))
            onFiltersChange({ ...filters, query: "" });
          return;
        }
        // Only then does it close the drawer, and nothing under it hears the key.
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      // Tab goes round inside the drawer and never out to the page under it.
      const stops = Array.from(panel.querySelectorAll<HTMLElement>(TAB_STOPS));
      const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
      const active = document.activeElement;
      if (active === edge || !panel.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [filters, onFiltersChange, onClose]);

  return (
    <>
      {/* The page under the drawer, dimmed. Clicking it closes the drawer. It is
          left out of the Tab order: the close button does the same from the keyboard. */}
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close the list of cases"
        data-testid="case-drawer-scrim"
        onClick={onClose}
        className="fixed inset-0 z-50 cursor-pointer bg-[rgba(56,56,56,0.3)] opacity-100 outline-none transition-opacity duration-200 starting:opacity-0 motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00607F]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="List of cases"
        data-testid="case-drawer"
        data-tutorial="case-list"
        className="fixed inset-y-0 left-0 z-50 flex w-full translate-x-0 flex-col bg-white text-[#383838] shadow-[8px_0_32px_rgba(56,56,56,0.18)] transition-transform duration-200 ease-out starting:-translate-x-full motion-reduce:transition-none md:w-[360px]"
      >
        <div className="flex shrink-0 items-center gap-2 px-3 pt-3">
          <h2 className="min-w-0 flex-1 text-[17px] font-semibold text-[#383838]">Cases</h2>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close the list of cases"
            data-testid="case-drawer-close"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#383838] outline-none transition-colors duration-150 hover:bg-[#F1ECE6] motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-[#00607F] md:h-10 md:w-10"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <TicketCaseList
            {...list}
            variant="drawer"
            filters={filters}
            onFiltersChange={onFiltersChange}
            onSelect={(uuid) => {
              onSelect(uuid);
              onClose();
            }}
          />
        </div>
      </div>
    </>
  );
}
