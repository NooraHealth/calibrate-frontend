"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * The mouse handling behind every draggable divider. Call the returned function
 * from `onMouseDown`: `onMove` then gets each mouse movement, anywhere on the
 * page, and `onRelease` runs when the button comes up. A drag cut short by a new
 * press or by unmounting gets no `onRelease`.
 */
export function useMouseDrag() {
  const stopListening = useRef<(() => void) | null>(null);

  // Drop the listeners if the component unmounts mid-drag.
  useEffect(() => () => stopListening.current?.(), []);

  return useCallback(
    (
      e: React.MouseEvent,
      onMove: (ev: MouseEvent) => void,
      onRelease?: () => void,
    ) => {
      // A right-click, or Control-click on a Mac, opens a menu that swallows
      // the mouse release.
      if (e.button !== 0 || e.ctrlKey) return;
      e.preventDefault();
      stopListening.current?.();

      // Safari starts selecting text under a drag unless told not to, which
      // also stops the move events it sends to the page.
      const body = document.body.style;
      const previousSelect = body.userSelect;
      const previousWebkitSelect = body.getPropertyValue("-webkit-user-select");
      body.userSelect = "none";
      body.setProperty("-webkit-user-select", "none");

      const remove = () => {
        body.userSelect = previousSelect;
        body.setProperty("-webkit-user-select", previousWebkitSelect);
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", up);
        stopListening.current = null;
      };
      const up = () => {
        remove();
        onRelease?.();
      };
      stopListening.current = remove;
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", up);
    },
    [],
  );
}
