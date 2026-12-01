"use client";

import { useCallback, useEffect, useState } from "react";
import { typingInto } from "@/lib/typingInto";

export const CASES_FOLDED_KEY = "calibrate:ticket-cases-folded";
export const QUESTIONS_FOLDED_KEY = "calibrate:ticket-questions-folded";

/** The saved choice, or open when there is none or this browser blocks site data. */
function savedFolded(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function saveFolded(key: string, folded: boolean) {
  try {
    window.localStorage.setItem(key, folded ? "1" : "0");
  } catch {
    // Site data is blocked, so the choice lasts for this visit only.
  }
}

/**
 * Whether the list of cases and the questions are folded away on a ticket job,
 * remembered in this browser for every job. `[` and `]` fold them while
 * `enabled`. Mount it once, above both panes, and hand the values down: two
 * copies would not see each other's changes. The chat is never folded, so a
 * reader always has something to read.
 */
export function usePaneFolds(enabled: boolean) {
  const [casesFolded, setCases] = useState(() => savedFolded(CASES_FOLDED_KEY));
  const [questionsFolded, setQuestions] = useState(() =>
    savedFolded(QUESTIONS_FOLDED_KEY),
  );

  const setCasesFolded = useCallback((folded: boolean) => {
    setCases(folded);
    saveFolded(CASES_FOLDED_KEY, folded);
  }, []);
  const setQuestionsFolded = useCallback((folded: boolean) => {
    setQuestions(folded);
    saveFolded(QUESTIONS_FOLDED_KEY, folded);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typingInto(e.target)) return;
      if (e.key === "[") setCasesFolded(!casesFolded);
      else if (e.key === "]") setQuestionsFolded(!questionsFolded);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    enabled,
    casesFolded,
    questionsFolded,
    setCasesFolded,
    setQuestionsFolded,
  ]);

  return { casesFolded, setCasesFolded, questionsFolded, setQuestionsFolded };
}
