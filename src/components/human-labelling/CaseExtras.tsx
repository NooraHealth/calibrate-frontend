"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { CannotRateValue } from "@/components/human-labelling/CannotRateBlock";

export type CaseExtrasProps = {
  /** Which case this is. A change puts both parts back to how that case's own values say they should start. */
  itemKey: string;
  comment: string;
  onCommentChange: (text: string) => void;
  /** Job setting: false leaves the comment link out. */
  commentsEnabled: boolean;
  /** The flag of this ticket. Null leaves the flag link out. */
  flag: {
    value: CannotRateValue;
    /** The reason is empty and the reader tried to go on: marks the box red. */
    showError: boolean;
    onChange: (next: CannotRateValue) => void;
  } | null;
};

const RING = "outline-none focus-visible:ring-2 focus-visible:ring-[#00607F]";
/** A quiet link with an icon in front: it only becomes ink when pointed at. */
const QUIET_LINK = `inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded text-left text-[13.5px] text-[#5E5A56] transition-[color] duration-150 hover:text-[#383838] motion-reduce:transition-none md:min-h-9 ${RING}`;
const KEEP_LINK = `inline-flex min-h-11 cursor-pointer items-center rounded text-left text-[13.5px] font-medium text-[#00607F] underline underline-offset-3 hover:text-[#004A63] md:min-h-7 ${RING}`;
const BOX = "flex flex-col gap-1.5";
const BOX_LABEL = "text-[13px] text-[#5E5A56]";
const TEXT_BOX = `block min-h-[72px] w-full resize-y rounded-[10px] px-3.5 py-2.5 text-sm text-[#383838] placeholder:text-[#7A736B] placeholder:opacity-100 ${RING}`;

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      {children}
    </svg>
  );
}

function FlagIcon() {
  return (
    <Icon>
      <path d="M5 21V4" />
      <path d="M5 4h13l-2.5 4 2.5 4H5" />
    </Icon>
  );
}

/** What to put the cursor in once the page has drawn it, and the case it was asked for on. */
type FocusRequest = { target: "comment" | "reason" | "flag-link"; itemKey: string };

/**
 * The two quiet links under every step of the questions: a comment about the
 * case, and the flag for a ticket that has something wrong with it or cannot
 * be rated. Each opens into its own box only when it is wanted.
 */
export function CaseExtras({
  itemKey,
  comment,
  onCommentChange,
  commentsEnabled,
  flag,
}: CaseExtrasProps) {
  const [forItem, setForItem] = useState(itemKey);
  // The box stays open once the reader has opened it or typed in it, so
  // deleting every word does not fold it away under the cursor.
  const [commentOpen, setCommentOpen] = useState(comment !== "");
  if (forItem !== itemKey) {
    setForItem(itemKey);
    setCommentOpen(comment !== "");
  }

  const commentId = useId();
  const reasonId = useId();
  const errorId = `${reasonId}-error`;
  const commentRef = useRef<HTMLTextAreaElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const flagLinkRef = useRef<HTMLButtonElement>(null);
  const focusRequest = useRef<FocusRequest | null>(null);

  // The flag belongs to the page, so its box is only there a render after the
  // link is clicked. This runs after every render and moves the cursor as soon
  // as the thing asked for is on the page; a request made on another case is dropped.
  useEffect(() => {
    const request = focusRequest.current;
    if (!request) return;
    if (request.itemKey !== itemKey) {
      focusRequest.current = null;
      return;
    }
    const refs = { comment: commentRef, reason: reasonRef, "flag-link": flagLinkRef };
    const el = refs[request.target].current;
    if (!el) return;
    el.focus();
    focusRequest.current = null;
  });

  const showComment = commentsEnabled || comment !== "";
  if (!showComment && !flag) return null;

  const commentOn = commentOpen || comment !== "";
  const invalid = !!flag && flag.showError && flag.value.on && flag.value.reason.trim().length === 0;

  return (
    <div
      data-testid="case-extras"
      className="flex flex-col gap-1.5 border-t border-[#E0D9D1] pt-3.5"
    >
      {showComment && (
        <div data-tutorial="job-comments" className="flex flex-col">
          {commentOn ? (
            <div className={BOX}>
              <label htmlFor={commentId} className={BOX_LABEL}>
                Comments (optional)
              </label>
              <textarea
                id={commentId}
                ref={commentRef}
                value={comment}
                onChange={(e) => {
                  setCommentOpen(true);
                  onCommentChange(e.target.value);
                }}
                placeholder="Add any notes about this case"
                className={`${TEXT_BOX} bg-[#F3EEE6]`}
              />
            </div>
          ) : (
            <button
              type="button"
              data-testid="case-comment-link"
              onClick={() => {
                focusRequest.current = { target: "comment", itemKey };
                setCommentOpen(true);
              }}
              className={QUIET_LINK}
            >
              <Icon>
                <path d="M4 20l1-4L16 5l3 3L8 19l-4 1z" />
              </Icon>
              Add a comment about this case
            </button>
          )}
        </div>
      )}

      {flag &&
        (flag.value.on ? (
          <div
            data-testid="cannot-rate"
            data-tutorial="job-cannot-rate"
            className={`${BOX} mt-1`}
          >
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#6B4000]">
              <FlagIcon />
              This ticket is flagged
            </span>
            <label htmlFor={reasonId} className={BOX_LABEL}>
              Reason (required)
            </label>
            <textarea
              id={reasonId}
              ref={reasonRef}
              value={flag.value.reason}
              onChange={(e) => flag.onChange({ on: true, reason: e.target.value })}
              placeholder="Tell us what is wrong, or why this ticket cannot be rated"
              aria-required="true"
              aria-invalid={invalid}
              aria-describedby={invalid ? errorId : undefined}
              className={`${TEXT_BOX} ${invalid ? "bg-[#FDECEA]" : "bg-[#F3EEE6]"}`}
            />
            {invalid && (
              <p id={errorId} role="alert" className="text-[13px] text-[#9C1F18]">
                Write a reason to continue
              </p>
            )}
            <div>
              <button
                type="button"
                onClick={() => {
                  focusRequest.current = { target: "flag-link", itemKey };
                  flag.onChange({ on: false, reason: flag.value.reason });
                }}
                className={KEEP_LINK}
              >
                Remove the flag
              </button>
            </div>
          </div>
        ) : (
          <button
            ref={flagLinkRef}
            type="button"
            data-testid="cannot-rate-link"
            onClick={() => {
              focusRequest.current = { target: "reason", itemKey };
              flag.onChange({ on: true, reason: flag.value.reason });
            }}
            className={QUIET_LINK}
          >
            <FlagIcon />
            See something wrong? Or this ticket can&apos;t be rated?
          </button>
        ))}
    </div>
  );
}
