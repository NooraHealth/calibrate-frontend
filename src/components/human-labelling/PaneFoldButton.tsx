"use client";

import type { CSSProperties } from "react";
import { Tooltip } from "@/components/Tooltip";

const NAMES = { cases: "the case list", questions: "the questions" } as const;

/**
 * The round arrow that folds a side pane of a ticket job away and brings it
 * back. It sits on the pane's edge, positioned by the row it is placed in, and
 * is left out on a phone, where the panes are stacked.
 */
export function PaneFoldButton({
  pane,
  folded,
  onClick,
  className = "",
  style,
}: {
  pane: keyof typeof NAMES;
  folded: boolean;
  onClick: () => void;
  className?: string;
  style?: CSSProperties;
}) {
  const label = `${folded ? "Show" : "Hide"} ${NAMES[pane]}`;
  // The list sits on the left, so its arrow points left to fold it and right to
  // open it again; the questions on the right do the opposite.
  const glyph = (pane === "cases") !== folded ? "«" : "»";
  return (
    <div
      className={`absolute top-5 z-10 hidden md:block ${className}`}
      style={style}
    >
      <Tooltip content={label} position={pane === "cases" ? "right" : "left"}>
        <button
          type="button"
          aria-label={label}
          aria-expanded={!folded}
          onClick={onClick}
          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-secondary bg-background text-sm leading-none text-secondary outline-none hover:bg-primary-container focus-visible:ring-2 focus-visible:ring-secondary"
        >
          {glyph}
        </button>
      </Tooltip>
    </div>
  );
}
