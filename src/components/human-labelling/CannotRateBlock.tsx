"use client";

import { useId } from "react";

/** The flag on one ticket: on or off, and the reason written for it. */
export type CannotRateValue = { on: boolean; reason: string };

export const NO_FLAG: CannotRateValue = { on: false, reason: "" };

/** True when a ticket is flagged and the reason is written, which is what lets it be saved. */
export function flagReady(v: CannotRateValue): boolean {
  return v.on && v.reason.trim().length > 0;
}

/** Two flags say the same thing: both off, or both on with the same reason. */
export function sameFlag(a: CannotRateValue | undefined, b: CannotRateValue | undefined): boolean {
  const x = a ?? NO_FLAG;
  const y = b ?? NO_FLAG;
  if (!x.on && !y.on) return true;
  return x.on === y.on && x.reason.trim() === y.reason.trim();
}

/**
 * "See something wrong? Or this ticket can't be rated?" with a tick box, and,
 * once it is ticked, a box for the reason, which is required. Sits under the
 * questions of a ticket: while it is ticked the questions are optional.
 */
export function CannotRateBlock({
  value,
  showError,
  onChange,
}: {
  value: CannotRateValue;
  /** The reason is empty and the reviewer tried to go on: marks the box red. */
  showError: boolean;
  onChange: (next: CannotRateValue) => void;
}) {
  const boxId = useId();
  const reasonId = useId();
  const errorId = `${reasonId}-error`;
  const invalid = showError && value.on && value.reason.trim().length === 0;
  return (
    <div
      data-testid="cannot-rate"
      data-tutorial="job-cannot-rate"
      className={`rounded-xl border px-4 py-3 ${
        value.on
          ? "border-[#DD3E77] bg-[#DD3E77]/5"
          : "border-border bg-background noora:border-outline-variant"
      }`}
    >
      <label
        htmlFor={boxId}
        className="flex min-h-6 cursor-pointer items-start gap-3 text-sm font-medium text-foreground noora:max-md:min-h-11"
      >
        <input
          id={boxId}
          type="checkbox"
          checked={value.on}
          onChange={(e) => onChange({ on: e.target.checked, reason: value.reason })}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#DD3E77]"
        />
        <span>See something wrong? Or this ticket can&apos;t be rated?</span>
      </label>
      {value.on && (
        <div className="mt-3 space-y-1.5">
          <label htmlFor={reasonId} className="text-xs font-semibold text-foreground">
            Reason (required)
          </label>
          <textarea
            id={reasonId}
            value={value.reason}
            onChange={(e) => onChange({ on: true, reason: e.target.value })}
            rows={3}
            placeholder="Tell us what is wrong, or why this ticket cannot be rated"
            aria-invalid={invalid}
            aria-describedby={invalid ? errorId : undefined}
            className={`w-full resize-y rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/20 ${
              invalid ? "border-red-500 ring-1 ring-red-500" : "border-border"
            }`}
          />
          {invalid && (
            <p id={errorId} role="alert" className="text-xs font-medium text-red-600">
              Write a reason to continue
            </p>
          )}
        </div>
      )}
    </div>
  );
}
