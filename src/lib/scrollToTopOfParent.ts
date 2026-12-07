/**
 * The nearest ancestor that scrolls up and down: the first one whose
 * `overflow-y` is auto, scroll or overlay. Null when nothing above it scrolls.
 */
export function scrollParentOf(el: HTMLElement): HTMLElement | null {
  let parent = el.parentElement;
  while (parent) {
    const overflowY = getComputedStyle(parent).overflowY;
    if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay")
      return parent;
    parent = parent.parentElement;
  }
  return null;
}

/**
 * Scrolls the nearest scrolling ancestor so `el` sits at its top edge, `gap`
 * pixels down, wherever it was scrolled to before. Nothing else is scrolled: a
 * page that is not itself the scroller is left alone. Returns whether a
 * container was found.
 */
export function scrollToTopOfParent(el: HTMLElement, gap = 0): boolean {
  const parent = scrollParentOf(el);
  if (!parent) return false;
  const offset =
    el.getBoundingClientRect().top - parent.getBoundingClientRect().top - gap;
  parent.scrollTop += offset;
  return true;
}
