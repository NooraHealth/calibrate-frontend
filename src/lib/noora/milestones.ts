/** The points on a job's progress band where the labeller is thanked, and the
 *  words for each. The dots on the band and the toasts read from here, so the
 *  two cannot say different things. */

export type MilestonePercent = 25 | 50 | 75 | 100;

export type Milestone = {
  percent: MilestonePercent;
  emoji: string;
};

export const MILESTONES: readonly Milestone[] = [
  { percent: 25, emoji: "🌱" },
  { percent: 50, emoji: "🎉" },
  { percent: 75, emoji: "⭐" },
  { percent: 100, emoji: "🙏" },
];

/** Milestones that get a dot on the band: the end of the band needs none. */
export const DOT_MILESTONES: readonly Milestone[] = MILESTONES.filter(
  (m) => m.percent < 100,
);

export type MilestoneCopy = { emoji: string; title: string; body: string };

/** What the toast for a milestone says. */
export function milestoneCopy(
  milestone: Milestone,
  done: number,
  total: number,
): MilestoneCopy {
  const { emoji } = milestone;
  switch (milestone.percent) {
    case 25:
      return {
        emoji,
        title: "A quarter done",
        body: `${done} of ${total} cases reviewed. Thank you.`,
      };
    case 50:
      return {
        emoji,
        title: "Halfway there",
        body: `${done} of ${total} cases reviewed.`,
      };
    case 75: {
      const left = Math.max(0, total - done);
      return {
        emoji,
        title: "Three quarters done",
        body: `Only ${left} ${left === 1 ? "case" : "cases"} left.`,
      };
    }
    default:
      return {
        emoji,
        title: `All ${total} cases reviewed`,
        body: "Thank you. Your reviews help make replies safer for families.",
      };
  }
}

/** The one line a dot on the band shows: the emoji, then the title. */
export function milestoneMessage(
  milestone: Milestone,
  done: number,
  total: number,
): string {
  const { emoji, title } = milestoneCopy(milestone, done, total);
  return `${emoji} ${title}`;
}

/** Cases still to finish before a milestone is reached (never below zero). */
export function casesToMilestone(
  milestone: Milestone,
  done: number,
  total: number,
): number {
  return Math.max(0, Math.ceil((milestone.percent * total) / 100) - done);
}

const YET_TO_DO: Record<MilestonePercent, { emoji: string; text: string; target: string }> = {
  25: { emoji: "🌰", text: "Yet to sprout", target: "a quarter" },
  50: { emoji: "🎈", text: "Yet to pop", target: "halfway" },
  75: { emoji: "🚀", text: "Yet to launch", target: "three quarters" },
  100: { emoji: "🏁", text: "Yet to finish", target: "the end" },
};

/** What a dot shows on hover: the thank-you once reached, otherwise a light
 *  "yet to do" line with how many cases are left to get there. */
export function milestoneDotMessage(
  milestone: Milestone,
  done: number,
  total: number,
): string {
  if (milestoneReached(milestone, done, total)) {
    return milestoneMessage(milestone, done, total);
  }
  const left = casesToMilestone(milestone, done, total);
  const { emoji, text, target } = YET_TO_DO[milestone.percent];
  return `${emoji} ${text}: ${left} more ${left === 1 ? "case" : "cases"} to ${target}`;
}

/** Whether `done` of `total` has reached a milestone. */
export function milestoneReached(
  milestone: Milestone,
  done: number,
  total: number,
): boolean {
  return total > 0 && done * 100 >= milestone.percent * total;
}

/** Every milestone passed on the way up from `previous` to `current` done. */
export function milestonesCrossed(
  previous: number,
  current: number,
  total: number,
): Milestone[] {
  if (total <= 0) return [];
  return MILESTONES.filter(
    (m) => previous * 100 < m.percent * total && current * 100 >= m.percent * total,
  );
}

/** The highest milestone newly crossed between two counts, or null. */
export function highestMilestoneCrossed(
  previous: number,
  current: number,
  total: number,
): Milestone | null {
  const crossed = milestonesCrossed(previous, current, total);
  return crossed.length > 0 ? crossed[crossed.length - 1] : null;
}
