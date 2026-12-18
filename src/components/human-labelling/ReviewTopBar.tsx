"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import Image from "next/image";
import { useDismissOnOutside } from "@/hooks/useDismissOnOutside";
import type { TicketDensity } from "@/hooks/useTicketDensity";
import type { SaveStatus } from "@/components/human-labelling/questionStepsTypes";

export type ReviewTopBarProps = {
  /** The job's name, already shortened by the page. */
  title: string;
  /** Where the reader is among the cases in play, from 1, and how many of them are done. */
  position: number;
  total: number;
  done: number;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  /** The cases drawer. The centre button opens it. */
  casesOpen: boolean;
  onOpenCases: () => void;
  status: SaveStatus;
  /** An answer is saved but the words it needs are not written yet. */
  reasonNeeded: boolean;
  onRetry: () => void;
  onShowIntro: () => void;
  density: TicketDensity;
  onDensityChange: (next: TicketDensity) => void;
  /** The whole job is completed: a small "Completed" tag sits beside the title. */
  completed?: boolean;
  /** Drawn after the Settings button, such as the page's own job info button. */
  trailing?: ReactNode;
};

const RING = "outline-none focus-visible:ring-2 focus-visible:ring-[#00607F]";
const FADE = "transition-[background-color] duration-150 motion-reduce:transition-none";
const ICON_BUTTON = `inline-flex h-11 w-11 flex-none cursor-pointer items-center justify-center rounded-lg enabled:hover:bg-[#F1ECE6] disabled:cursor-not-allowed disabled:opacity-50 ${RING} ${FADE}`;
const ICON_BUTTON_ON = "bg-[#E3F6FC] text-[#00607F]";
const MENU =
  "absolute right-0 top-full z-30 mt-1.5 w-[272px] max-w-[calc(100vw-1rem)] rounded-xl border border-[#E0D9D1] bg-white p-2 text-[#383838] shadow-[0_12px_32px_rgba(56,56,56,0.14)]";
const MENU_ITEM = `flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 text-left text-sm hover:bg-[#F1ECE6] ${RING} ${FADE}`;
const KEY_CAP =
  "inline-flex h-7 min-w-7 items-center justify-center rounded-md border border-[#E0D9D1] bg-[#FDFAF7] px-2 text-[12.5px] font-medium [font-family:inherit]";

const DENSITY_OPTIONS: { value: TicketDensity; label: string }[] = [
  { value: "comfortable", label: "Comfortable" },
  { value: "compact", label: "Compact" },
];

function Icon({
  size = 20,
  strokeWidth = 1.75,
  className,
  children,
}: {
  size?: number;
  strokeWidth?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`flex-none ${className ?? ""}`}
    >
      {children}
    </svg>
  );
}

function Key({ children }: { children: ReactNode }) {
  return <kbd className={KEY_CAP}>{children}</kbd>;
}

/** An arrow key: the arrow for the eye, its name for a screen reader. */
function ArrowKey({ arrow, name }: { arrow: string; name: string }) {
  return (
    <Key>
      <span aria-hidden="true">{arrow}</span>
      <span className="sr-only">{name}</span>
    </Key>
  );
}

/** Every shortcut of the page: the keys, then what they do. */
const SHORTCUTS: { id: string; keys: ReactNode; does: string }[] = [
  {
    id: "answer",
    keys: (
      <>
        <Key>1</Key> to <Key>5</Key>
      </>
    ),
    does: "Pick an answer for the next open question",
  },
  { id: "continue", keys: <Key>Enter</Key>, does: "Continue to the next step" },
  { id: "cases", keys: <Key>/</Key>, does: "Open the list of cases" },
  { id: "close", keys: <Key>Esc</Key>, does: "Close a panel" },
  {
    id: "messages",
    keys: (
      <>
        <Key>j</Key> and <Key>k</Key>
      </>
    ),
    does: "Move between messages",
  },
  { id: "find", keys: <Key>f</Key>, does: "Find in the chat" },
  {
    id: "case",
    keys: (
      <>
        <ArrowKey arrow="←" name="Left arrow" /> and{" "}
        <ArrowKey arrow="→" name="Right arrow" />
      </>
    ),
    does: "Change the case",
  },
];

/** What the save line says: one of five states, each with its own icon and words. */
type SaveState = "idle" | "saving" | "saved" | "reason" | "error";

const SAVE_WORDS: Record<Exclude<SaveState, "error">, string> = {
  idle: "Saves as you go",
  saving: "Saving",
  saved: "Saved",
  reason: "Saved. A reason is needed",
};

const SAVE_TONE: Record<SaveState, string> = {
  idle: "text-[#5E5A56]",
  saving: "text-[#5E5A56]",
  saved: "text-[#5E5A56]",
  reason: "text-[#6B4000]",
  error: "text-[#9C1F18]",
};

function SaveIcon({ state }: { state: SaveState }) {
  if (state === "saving")
    return (
      <Icon size={18} strokeWidth={2} className="animate-spin motion-reduce:animate-none">
        <path d="M12 3a9 9 0 1 0 9 9" />
      </Icon>
    );
  if (state === "saved")
    return (
      <Icon size={18} strokeWidth={2.5} className="text-[#00956E]">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </Icon>
    );
  if (state === "reason")
    return (
      <Icon size={18} className="text-[#B26A00]">
        <path d="M4 20l1-4L16 5l3 3L8 19l-4 1z" />
      </Icon>
    );
  if (state === "error")
    return (
      <Icon size={18} strokeWidth={2}>
        <path d="M12 8v5m0 3.5v.01M10.3 4.2L2.8 17.5a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z" />
      </Icon>
    );
  return (
    <Icon size={18}>
      <path d="M7 18a4 4 0 0 1-.6-7.96A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.5 8.5H7z" />
      <path d="M9.5 13.6l1.9 1.9 3.4-3.6" />
    </Icon>
  );
}

/** Whether the answers are saved. On a phone only the icon shows, and the
 *  words stay for a screen reader; the Try again button always shows, since it
 *  is the one thing here a reader acts on. */
function SaveLine({
  status,
  reasonNeeded,
  onRetry,
}: Pick<ReviewTopBarProps, "status" | "reasonNeeded" | "onRetry">) {
  const state: SaveState = status === "saved" && reasonNeeded ? "reason" : status;
  const words = "sr-only md:not-sr-only";
  return (
    <span
      data-testid="save-status"
      data-tutorial="job-saved"
      data-status={state}
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] md:mr-2.5 ${SAVE_TONE[state]}`}
    >
      <SaveIcon state={state} />
      {state === "error" ? (
        <>
          <span className={words}>Not saved.</span>
          <button
            type="button"
            onClick={onRetry}
            className={`inline-flex min-h-11 cursor-pointer items-center rounded underline underline-offset-3 md:min-h-6 ${RING}`}
          >
            Try again
          </button>
        </>
      ) : (
        <span className={words}>{SAVE_WORDS[state]}</span>
      )}
    </span>
  );
}

/** The list of shortcuts, in a window over the page. */
function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const headingId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDismissOnOutside(true, cardRef, onClose);
  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  // The window holds one control, so Tab has nowhere else to go.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab") return;
    e.preventDefault();
    closeRef.current?.focus();
  };
  return (
    <div
      data-testid="shortcuts-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(56,56,56,0.3)] p-4 md:p-6"
    >
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        onKeyDown={onKeyDown}
        className="max-h-full w-[440px] max-w-full overflow-y-auto rounded-2xl border border-[#E0D9D1] bg-white p-6 text-[#383838] md:px-8 md:py-7"
      >
        <h2 id={headingId} className="text-[19px] font-semibold leading-[1.3]">
          Keyboard shortcuts
        </h2>
        <dl className="mb-7 mt-4 grid grid-cols-[auto_1fr] items-center gap-x-[18px] gap-y-3 text-sm">
          {SHORTCUTS.map((s) => (
            <div key={s.id} data-testid={`shortcut-${s.id}`} className="contents">
              <dt className="whitespace-nowrap">{s.keys}</dt>
              <dd>{s.does}</dd>
            </div>
          ))}
        </dl>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className={`inline-flex h-11 min-w-[132px] cursor-pointer items-center justify-center rounded-lg bg-[#37B7E6] px-5 text-sm font-semibold text-[#0B2530] hover:bg-[#2BA5D3] ${RING} focus-visible:ring-offset-2 ${FADE}`}
        >
          Got it
        </button>
      </div>
    </div>
  );
}

/**
 * The one top row of the ticket review page: the logo and the job's name, the
 * case the reader is on with Previous and Next, whether the answers are saved,
 * and the Help and Settings menus.
 */
export function ReviewTopBar({
  title,
  position,
  total,
  done,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  casesOpen,
  onOpenCases,
  status,
  reasonNeeded,
  onRetry,
  onShowIntro,
  density,
  onDensityChange,
  completed = false,
  trailing,
}: ReviewTopBarProps) {
  const [menu, setMenu] = useState<"help" | "settings" | null>(null);
  const [keysOpen, setKeysOpen] = useState(false);
  const menusRef = useRef<HTMLDivElement>(null);
  const helpButtonRef = useRef<HTMLButtonElement>(null);
  const firstHelpItemRef = useRef<HTMLButtonElement>(null);
  const helpMenuId = useId();
  const settingsMenuId = useId();

  // Reads the page rather than `menu`: the hook keeps the function it was
  // given when the first menu opened, and the reader may have switched menus
  // since. Focus goes back to the button only when it was inside the menu, so
  // a click elsewhere keeps whatever it clicked.
  useDismissOnOutside(menu !== null, menusRef, () => {
    const root = menusRef.current;
    if (root?.contains(document.activeElement)) {
      root.querySelector<HTMLElement>('button[aria-expanded="true"]')?.focus();
    }
    setMenu(null);
  });

  useEffect(() => {
    if (menu === "help") firstHelpItemRef.current?.focus();
  }, [menu]);

  const onHelpMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Tab") {
      setMenu(null);
      return;
    }
    const items = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    );
    const at = items.indexOf(document.activeElement as HTMLElement);
    const last = items.length - 1;
    let to: number;
    if (e.key === "ArrowDown") to = at >= last ? 0 : at + 1;
    else if (e.key === "ArrowUp") to = at <= 0 ? last : at - 1;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = last;
    else return;
    e.preventDefault();
    items[to].focus();
  };

  const closeKeys = () => {
    setKeysOpen(false);
    helpButtonRef.current?.focus();
  };

  return (
    <header
      data-testid="review-topbar"
      // Above the page while the shortcuts window is up, so nothing shows through it.
      className={`sticky top-0 grid h-14 flex-none grid-cols-[auto_1fr_auto] items-center gap-2 bg-white pl-3 pr-2 text-sm text-[#383838] md:h-16 md:grid-cols-[1fr_auto_1fr] md:gap-4 md:pl-6 md:pr-5 ${
        keysOpen ? "z-50" : "z-20"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2 md:gap-3.5">
        <Image
          src="/brand/noora-health-logo.png"
          alt="Noora Health"
          width={716}
          height={203}
          priority
          className="h-6 w-auto max-w-none shrink-0 md:h-[30px]"
        />
        <span aria-hidden="true" className="hidden h-6 w-px flex-none bg-[#E0D9D1] md:block" />
        <h1 className="hidden truncate text-[15px] font-semibold md:block">{title}</h1>
        {completed && (
          <span
            data-testid="job-completed"
            className="inline-flex h-6 flex-none items-center gap-1.5 rounded-full bg-[#E3F5EE] px-1.5 text-xs font-medium text-[#00704F] md:px-2.5"
          >
            <Icon size={12} strokeWidth={3}>
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </Icon>
            <span className="sr-only md:not-sr-only">Completed</span>
          </span>
        )}
      </div>

      <div role="group" aria-label="Cases" className="flex items-center justify-center gap-0.5">
        <button
          type="button"
          data-testid="case-prev"
          aria-label="Previous case"
          disabled={!hasPrev}
          onClick={onPrev}
          className={`${ICON_BUTTON} max-md:hidden`}
        >
          <Icon>
            <path d="M15 6l-6 6 6 6" />
          </Icon>
        </button>
        <button
          type="button"
          data-testid="case-switcher"
          aria-haspopup="dialog"
          aria-expanded={casesOpen}
          aria-label={`Case ${position} of ${total}, ${done} done. Open the list of cases`}
          onClick={onOpenCases}
          className={`inline-flex h-11 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-lg border border-[#E0D9D1] bg-white px-3 font-semibold tabular-nums hover:bg-[#F1ECE6] md:px-3.5 ${RING} ${FADE}`}
        >
          <Icon size={18}>
            <path d="M9 6h11M9 12h11M9 18h11" />
            <path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
          </Icon>
          <span data-testid="case-switcher-short" className="md:hidden">
            {position} / {total}
          </span>
          <span data-testid="case-switcher-long" className="hidden items-center md:inline-flex">
            <span>
              Case {position} of {total}
            </span>
            <span className="sr-only"> · </span>
            <span className="ml-2.5 border-l border-[#E0D9D1] pl-2.5 text-[13px] font-normal text-[#5E5A56]">
              {done} done
            </span>
          </span>
        </button>
        <button
          type="button"
          data-testid="case-next"
          aria-label="Next case"
          disabled={!hasNext}
          onClick={onNext}
          className={`${ICON_BUTTON} max-md:hidden`}
        >
          <Icon>
            <path d="M9 6l6 6-6 6" />
          </Icon>
        </button>
      </div>

      <div className="flex items-center justify-end gap-0.5">
        <SaveLine status={status} reasonNeeded={reasonNeeded} onRetry={onRetry} />
        <div ref={menusRef} className="flex items-center gap-0.5">
          <div className="relative">
            <button
              ref={helpButtonRef}
              type="button"
              data-testid="help-menu-button"
              aria-label="Help"
              aria-haspopup="menu"
              aria-expanded={menu === "help"}
              aria-controls={menu === "help" ? helpMenuId : undefined}
              onClick={() => setMenu((m) => (m === "help" ? null : "help"))}
              className={`${ICON_BUTTON} ${menu === "help" ? ICON_BUTTON_ON : ""}`}
            >
              <Icon>
                <circle cx="12" cy="12" r="9" />
                <path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.7.4-1.2.9-1.2 1.7v.3" />
                <path d="M12 16.8h.01" />
              </Icon>
            </button>
            {menu === "help" && (
              <div
                id={helpMenuId}
                role="menu"
                aria-label="Help"
                onKeyDown={onHelpMenuKey}
                className={MENU}
              >
                <button
                  ref={firstHelpItemRef}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(null);
                    onShowIntro();
                  }}
                  className={MENU_ITEM}
                >
                  <Icon size={18}>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 11v5.5" />
                    <path d="M12 7.8h.01" />
                  </Icon>
                  How this works
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(null);
                    setKeysOpen(true);
                  }}
                  className={MENU_ITEM}
                >
                  <Icon size={18}>
                    <rect x="3" y="6" width="18" height="12" rx="2" />
                    <path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8" />
                  </Icon>
                  Keyboard shortcuts
                </button>
              </div>
            )}
          </div>
          <div className="relative">
            <button
              type="button"
              data-testid="settings-menu-button"
              aria-label="Settings"
              aria-expanded={menu === "settings"}
              aria-controls={menu === "settings" ? settingsMenuId : undefined}
              onClick={() => setMenu((m) => (m === "settings" ? null : "settings"))}
              className={`${ICON_BUTTON} ${menu === "settings" ? ICON_BUTTON_ON : ""}`}
            >
              <Icon>
                <path d="M4 7h8M16 7h4M4 17h4M12 17h8" />
                <circle cx="14" cy="7" r="2" />
                <circle cx="10" cy="17" r="2" />
              </Icon>
            </button>
            {menu === "settings" && (
              <div id={settingsMenuId} role="group" aria-label="Settings" className={MENU}>
                <div className="px-3 pb-1.5 pt-2 text-[12.5px] text-[#5E5A56]">Density</div>
                <div className="px-3 pb-1">
                  <div
                    role="group"
                    aria-label="Density"
                    className="inline-flex gap-0.5 rounded-lg bg-[#F1ECE6] p-[3px]"
                  >
                    {DENSITY_OPTIONS.map((o) => {
                      const on = density === o.value;
                      return (
                        <button
                          key={o.value}
                          type="button"
                          aria-pressed={on}
                          onClick={() => onDensityChange(o.value)}
                          className={`h-11 cursor-pointer rounded-md px-3 text-[13px] md:h-[30px] ${RING} ${
                            on
                              ? "bg-white font-medium text-[#383838] shadow-[0_1px_2px_rgba(56,56,56,0.12)]"
                              : "text-[#5E5A56] hover:text-[#383838]"
                          }`}
                        >
                          {o.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        {trailing}
      </div>

      {keysOpen && <ShortcutsDialog onClose={closeKeys} />}
    </header>
  );
}
