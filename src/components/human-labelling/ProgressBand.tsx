"use client";

import { Tooltip } from "@/components/Tooltip";
import {
  DOT_MILESTONES,
  milestoneDotMessage,
  milestoneReached,
} from "@/lib/noora/milestones";

const COLOURS = ["pink", "blue", "green", "orange"] as const;
const colour = (name: string) => `var(--noora-${name})`;

/** The four Noora Health colours, in the thin band under the top row, filling
 *  as cases are finished: each colour is a quarter of the job. A dot at each
 *  quarter holds the two colours it sits between. */
export function ProgressBand({ done, total }: { done: number; total: number }) {
  const percent = total > 0 ? Math.min(100, (done * 100) / total) : 0;
  return (
    <div data-progress-band className="relative mb-6 md:mb-7 h-1 shrink-0">
      <div
        role="progressbar"
        aria-label="Cases done"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="flex h-1"
      >
        {COLOURS.map((name, i) => {
          const fill = Math.max(0, Math.min(1, (percent - 25 * i) / 25));
          return (
            <span
              key={name}
              data-testid="band-segment"
              className="relative flex-1 overflow-hidden"
              style={{
                backgroundColor: `color-mix(in srgb, ${colour(name)} 22%, transparent)`,
              }}
            >
              <span
                data-testid="band-fill"
                className="absolute inset-y-0 left-0 transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${fill * 100}%`, backgroundColor: colour(name) }}
              />
            </span>
          );
        })}
      </div>
      <span
        aria-hidden="true"
        data-testid="band-count"
        className="absolute top-full mt-1 whitespace-nowrap text-[11px] leading-none tabular-nums text-muted-foreground"
        style={{
          left: `${percent}%`,
          transform: `translateX(-${Math.round(percent)}%)`,
        }}
      >
        {done} of {total} cases
      </span>
      {DOT_MILESTONES.map((m, i) => {
        const message = milestoneDotMessage(m, done, total);
        const gradient = `linear-gradient(135deg, ${colour(COLOURS[i])}, ${colour(COLOURS[i + 1])})`;
        const reached = milestoneReached(m, done, total);
        return (
          <div
            key={m.percent}
            className="absolute top-1/2 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
            style={{ left: `${m.percent}%` }}
          >
            <Tooltip content={message} position="bottom">
              <span
                role="img"
                aria-label={message}
                data-testid="band-dot"
                data-reached={reached}
                className={`block h-2.5 w-2.5 rounded-full border-2 border-transparent transition-opacity ${reached ? "" : "opacity-40"}`}
                style={
                  reached
                    ? { backgroundImage: gradient, backgroundOrigin: "border-box" }
                    : {
                        background: `linear-gradient(#fff, #fff) padding-box, ${gradient} border-box`,
                      }
                }
              />
            </Tooltip>
          </div>
        );
      })}
    </div>
  );
}
