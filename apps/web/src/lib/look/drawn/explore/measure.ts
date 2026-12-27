/** Where things stand on the page, for the drawings behind them (`./draw`). */
import type { Box, Source } from './draw';

/** Under 64rem the page is one column and the streams come out of the mark. */
export const isNarrow = (): boolean =>
  !matchMedia('(min-width: 64rem)').matches;

/** Up next stands at the right, and there is no room for six side by side. */
export const isTight = (el: HTMLElement): boolean =>
  innerWidth < 1600 && !!el.closest('.org-layout[data-up-next]');

/** A box from the corner of another. */
export function boxIn(root: DOMRect): (el: Element) => Box {
  return (el) => {
    const box = el.getBoundingClientRect();
    return {
      l: box.left - root.left,
      t: box.top - root.top,
      r: box.right - root.left,
      b: box.bottom - root.top,
    };
  };
}

/** The mark in the phone's top bar. */
export function markIn(root: DOMRect): Source | null {
  const mark = document
    .querySelector(':is(.dr-bar, .vb) .dr-me .dr-mark')
    ?.getBoundingClientRect();
  return mark?.width
    ? { x: mark.left + mark.width / 2 - root.left, w: mark.width }
    : null;
}

/**
 * Draws now, when the type is in, and when what it is drawn from changes
 * size. Returns the way to stop.
 */
export function redraws(el: HTMLElement, draw: () => void): () => void {
  let live = true;
  let soon: ReturnType<typeof setTimeout> | undefined;
  const size = () => `${el.offsetWidth} ${el.offsetHeight}`;
  let drawnAt = '';
  const now = () => {
    if (!live) return;
    drawnAt = size();
    draw();
  };
  now();
  const watch = new ResizeObserver(() => {
    if (size() === drawnAt) return;
    clearTimeout(soon);
    soon = setTimeout(now, 50);
  });
  watch.observe(el);
  void document.fonts?.ready.then(now);
  return () => {
    live = false;
    clearTimeout(soon);
    watch.disconnect();
  };
}
