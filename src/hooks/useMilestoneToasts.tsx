"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import {
  MILESTONES,
  milestoneCopy,
  milestoneReached,
  milestonesCrossed,
} from "@/lib/noora/milestones";

const storageKey = (jobUuid: string) =>
  `calibrate:labelling-milestones:${jobUuid}`;

/** The milestone percentages already shown for this job in this browser. */
function readSeen(jobUuid: string): number[] {
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(storageKey(jobUuid)) ?? "[]",
    );
    return Array.isArray(parsed)
      ? parsed.filter((n): n is number => typeof n === "number")
      : [];
  } catch {
    return [];
  }
}

function writeSeen(jobUuid: string, seen: number[]) {
  try {
    window.localStorage.setItem(storageKey(jobUuid), JSON.stringify(seen));
  } catch {
    // Not remembered, so a reload could thank the labeller twice. Harmless.
  }
}

/**
 * Thanks the labeller at the bottom centre of the screen when the number of
 * finished cases passes a quarter, half, three quarters or all of the job.
 *
 * The first count seen is the baseline, so opening or reloading a job never
 * shows one, and a milestone is shown once per job per browser. A save that
 * crosses several shows only the highest. Does nothing when `enabled` is false.
 */
export function useMilestoneToasts({
  jobUuid,
  done,
  total,
  enabled,
}: {
  jobUuid: string;
  done: number;
  total: number;
  enabled: boolean;
}) {
  const previous = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled || total <= 0) return;
    if (previous.current === null) {
      previous.current = done;
      const passed = MILESTONES.filter((m) => milestoneReached(m, done, total)).map(
        (m) => m.percent,
      );
      if (passed.length > 0) {
        writeSeen(jobUuid, Array.from(new Set([...readSeen(jobUuid), ...passed])));
      }
      return;
    }
    const crossed = milestonesCrossed(previous.current, done, total);
    previous.current = done;
    if (crossed.length === 0) return;
    const seen = readSeen(jobUuid);
    const fresh = crossed.filter((m) => !seen.includes(m.percent));
    if (fresh.length === 0) return;
    writeSeen(jobUuid, [...seen, ...crossed.map((m) => m.percent)]);
    const { emoji, title, body } = milestoneCopy(
      fresh[fresh.length - 1],
      done,
      total,
    );
    // Its own position, so the app's other toasts stay where they are.
    toast(
      <div className="flex items-start gap-3">
        <span aria-hidden className="text-2xl leading-none">
          {emoji}
        </span>
        <div>
          <p className="font-semibold">{title}</p>
          <p className="text-sm">{body}</p>
        </div>
      </div>,
      { position: "bottom-center" },
    );
  }, [jobUuid, done, total, enabled]);
}
