"use client";

import type { CSSProperties, ReactNode, Ref } from "react";
import { ResizeHandle } from "@/components/test-results/shared";
import { useSavedColumnWidth } from "@/hooks/useSavedColumnWidth";
import { PaneFoldButton } from "./PaneFoldButton";

const WIDTH_KEY = "calibrate:labelling-right-column-width";
const MIN_PERCENT = 20;
const MAX_PERCENT = 70;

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
}) {
  const canFold = canResize && onToggleRightFolded !== undefined;
  const folded = canFold && rightFolded;
  const isSpeech = taskType === "stt" || taskType === "tts";
  const { percent, startDrag } = useSavedColumnWidth(
    WIDTH_KEY,
    initialRightPercent ?? (isSpeech ? 50 : 40),
    MIN_PERCENT,
    MAX_PERCENT,
  );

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
        <ResizeHandle onMouseDown={startDrag} label="Resize the columns" />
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
