"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties, ReactNode, Ref } from "react";
import { ResizeHandle } from "@/components/test-results/shared";
import { useSavedColumnWidth } from "@/hooks/useSavedColumnWidth";
import { PaneFoldButton } from "./PaneFoldButton";

const WIDTH_KEY = "calibrate:labelling-right-column-width";
const MIN_PERCENT = 20;
const MAX_PERCENT = 70;

/** How far across the progress band the questions column starts. */
const BAND_ALIGN_FRACTION = 0.75;

/** The questions column's width, as a percentage of the row, that puts its left
 *  edge under the 75 percent dot of the band. Null when nothing is measurable. */
export function percentUnderBand(
  band: { left: number; width: number },
  row: { right: number; width: number },
): number | null {
  if (band.width <= 0 || row.width <= 0) return null;
  const edge = band.left + band.width * BAND_ALIGN_FRACTION;
  const percent = ((row.right - edge) / row.width) * 100;
  return Math.min(MAX_PERCENT, Math.max(MIN_PERCENT, percent));
}

const hasSavedWidth = () => {
  try {
    return window.localStorage.getItem(WIDTH_KEY) !== null;
  } catch {
    return false;
  }
};

/**
 * The item on the left and the evaluators on the right of a labelling job,
 * each scrolling on its own. Stacked on a phone. A labeller can drag the
 * divider between them; someone only reading gets fixed widths and no divider.
 * Given `onToggleRightFolded` (a ticket job), a "Hide questions" button folds the
 * evaluators away, leaving the item the whole row. They stay drawn, only
 * hidden, so nothing the labeller has typed is lost.
 */
export function JobItemColumns({
  taskType,
  canResize,
  leftHasOwnPadding,
  left,
  right,
  rightRef,
  rightFolded = false,
  onToggleRightFolded,
  initialRightPercent,
  alignToProgressBand = false,
}: {
  taskType: string;
  canResize: boolean;
  leftHasOwnPadding: boolean;
  left: ReactNode;
  right: ReactNode;
  rightRef: Ref<HTMLDivElement>;
  rightFolded?: boolean;
  onToggleRightFolded?: () => void;
  /** Where the questions column opens when this browser has no saved width. A ticket job passes a narrower one. */
  initialRightPercent?: number;
  /** Open the questions column with its left edge under the band's 75 percent dot, wherever the window is sized. A saved or dragged width wins. */
  alignToProgressBand?: boolean;
}) {
  const canFold = canResize && onToggleRightFolded !== undefined;
  const folded = canFold && rightFolded;
  const isSpeech = taskType === "stt" || taskType === "tts";
  const { percent, setPercent, startDrag } = useSavedColumnWidth(
    WIDTH_KEY,
    initialRightPercent ?? (isSpeech ? 50 : 40),
    MIN_PERCENT,
    MAX_PERCENT,
  );

  const leftRef = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);

  useEffect(() => {
    if (!alignToProgressBand || !canResize) return;
    const row = leftRef.current?.parentElement;
    const band = document.querySelector("[data-progress-band]");
    if (!row || !band) return;
    const align = () => {
      if (dragged.current || hasSavedWidth()) return;
      const next = percentUnderBand(
        band.getBoundingClientRect(),
        row.getBoundingClientRect(),
      );
      if (next !== null) setPercent(next);
    };
    align();
    window.addEventListener("resize", align);
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(align);
    observer?.observe(row);
    return () => {
      window.removeEventListener("resize", align);
      observer?.disconnect();
    };
  }, [alignToProgressBand, canResize, setPercent]);

  const leftWidth = canResize
    ? "md:flex-1 md:min-w-0"
    : `${isSpeech ? "md:flex-1" : "md:flex-[6]"} md:border-r border-border`;
  const rightWidth = canResize
    ? "md:w-[var(--right-column-width)] md:shrink-0"
    : isSpeech
      ? "md:flex-1"
      : "md:flex-[4]";

  return (
    <>
      <div
        ref={leftRef}
        className={`${leftWidth} md:min-h-0 md:overflow-y-auto px-4 md:px-6 ${
          leftHasOwnPadding ? "pb-4 md:pb-6" : "py-4 md:py-6"
        }`}
      >
        <div
          data-tutorial="job-item"
          className={folded ? "md:mx-auto md:max-w-3xl" : undefined}
        >
          {left}
        </div>
      </div>
      {canResize && !folded && (
        <ResizeHandle
          onMouseDown={(e) => {
            dragged.current = true;
            startDrag(e);
          }} label="Resize the columns"
        />
      )}
      {folded && (
        <div className="hidden w-14 shrink-0 justify-center border-l border-border bg-background p-2 md:flex">
          <PaneFoldButton
            pane="questions"
            folded
            onClick={onToggleRightFolded}
          />
        </div>
      )}
      <div
        ref={rightRef}
        style={
          canResize
            ? ({ "--right-column-width": `${percent}%` } as CSSProperties)
            : undefined
        }
        className={`${rightWidth} ${folded ? "md:hidden" : ""} md:min-h-0 md:overflow-y-auto md:scroll-pt-28 p-4 ${
          // A ticket job has no padding of its own above the questions, so the header that stays at the top covers the whole column and nothing scrolls past it.
          canFold ? "md:p-0" : "md:p-6"
        }`}
      >
        {canFold && (
          <div className="sticky top-0 z-10 hidden h-0 md:block">
            <div className="absolute right-3 top-2">
              <PaneFoldButton
                pane="questions"
                folded={false}
                onClick={onToggleRightFolded}
              />
            </div>
          </div>
        )}
        {right}
      </div>
    </>
  );
}
