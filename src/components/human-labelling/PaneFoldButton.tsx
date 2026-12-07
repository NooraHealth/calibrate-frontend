"use client";

const NAMES = { cases: "cases", questions: "questions" } as const;

const TINT =
  "border border-[#B9DDF0] bg-primary-container text-secondary outline-none hover:bg-[#D3EEF9] focus-visible:ring-2 focus-visible:ring-secondary";

/** A double chevron, pointing left or right. */
function Chevrons({ dir }: { dir: "left" | "right" }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-chevrons={dir}
      className="shrink-0"
    >
      {dir === "left" ? (
        <path d="M11 17l-5-5 5-5M18 17l-5-5 5-5" />
      ) : (
        <path d="M6 17l5-5-5-5M13 17l5-5-5-5" />
      )}
    </svg>
  );
}

/**
 * The labelled button that folds a side pane of a ticket job away ("Hide
 * cases", "Hide questions") and, once folded, the narrow vertical pill that
 * brings it back ("Show cases", "Show questions", with the number of cases in a
 * small badge). One component for both panes so they cannot drift apart. The
 * caller places it; it is left out on a phone, where the panes are stacked.
 */
export function PaneFoldButton({
  pane,
  folded,
  onClick,
  count,
  className = "",
}: {
  pane: keyof typeof NAMES;
  folded: boolean;
  onClick: () => void;
  /** Shown in a small white badge on the folded pill. */
  count?: number;
  className?: string;
}) {
  const name = NAMES[pane];
  const label = `${folded ? "Show" : "Hide"} ${name}`;
  // The list sits on the left, so its chevrons point left to fold it and right
  // to open it again; the questions on the right do the opposite.
  const dir = (pane === "cases") !== folded ? "left" : "right";
  if (!folded)
    return (
      <button
        type="button"
        aria-label={label}
        aria-expanded
        onClick={onClick}
        className={`hidden h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold md:inline-flex ${TINT} ${className}`}
      >
        {dir === "left" && <Chevrons dir={dir} />}
        {label}
        {dir === "right" && <Chevrons dir={dir} />}
      </button>
    );
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={false}
      onClick={onClick}
      className={`hidden w-10 cursor-pointer flex-col items-center gap-2 rounded-xl py-3 text-xs font-semibold md:flex ${TINT} ${className}`}
    >
      <Chevrons dir={dir} />
      <span
        className={`[writing-mode:vertical-rl] ${pane === "cases" ? "rotate-180" : ""}`}
      >
        {label}
      </span>
      {count !== undefined && (
        <span
          data-testid="fold-count"
          className="rounded-full bg-white px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums"
        >
          {count}
        </span>
      )}
    </button>
  );
}
