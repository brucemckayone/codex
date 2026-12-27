/**
 * A read keeps its place as it is scrolled. Written content has no player to
 * say how far somebody is, so the scroll does: the share of the text that has
 * gone past the top, of its reading time. It lands in the same store as a
 * film's place, so Continue and the library take up a read as they do a film.
 */
import { updateLocalProgress } from '$lib/collections/progress';

/** Scrolling asks many times a second; the place is kept once in this long. */
const SAVE_EVERY_MS = 1000;

/** How far through the text the top of the screen is: 0 above it, 1 when its end is in sight. */
export function readSoFar(
  body: Pick<DOMRect, 'top' | 'height'>,
  screen: number
): number {
  const past = Math.max(0, -body.top);
  const whole = Math.max(1, body.height - screen);
  return Math.min(1, past / whole);
}

/** The way back: how far below the top of the text the screen stood, `far` through it. */
export function readTo(
  body: Pick<DOMRect, 'height'>,
  screen: number,
  far: number
): number {
  return Math.max(1, body.height - screen) * far;
}

/**
 * Keep the place in this read until it is let go of: at once, as it scrolls,
 * when the page is hidden, and as it goes.
 *
 * @param seconds - How long it takes to read.
 * @returns How to let go.
 */
export function keepReadingPlace(
  body: HTMLElement,
  contentId: string,
  seconds: number
): () => void {
  let frame = 0;
  let savedAt = 0;
  let far = 0;

  function look() {
    const box = body.getBoundingClientRect();
    // Svelte takes the page away before it lets go: its words have no box by
    // then, and the last that was seen of them stands.
    if (box.height === 0) return;
    const screen = window.innerHeight || document.documentElement.clientHeight;
    far = readSoFar(box, screen);
  }
  function save() {
    look();
    updateLocalProgress(contentId, Math.round(far * seconds), seconds);
    savedAt = Date.now();
  }
  function onScroll() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      look();
      if (Date.now() - savedAt >= SAVE_EVERY_MS) save();
    });
  }
  function onHide() {
    if (document.visibilityState === 'hidden') save();
  }

  // So there is a row for it from the start, at 0 unless they came in part way.
  save();
  // On its way in: a phone's peek scrolls by itself, and that does not bubble.
  const hears = { passive: true, capture: true };
  window.addEventListener('scroll', onScroll, hears);
  document.addEventListener('visibilitychange', onHide);
  return () => {
    window.removeEventListener('scroll', onScroll, hears);
    document.removeEventListener('visibilitychange', onHide);
    if (frame) cancelAnimationFrame(frame);
    save();
  };
}

/**
 * A piece's own words, under the page's one title. Text that opens with a
 * first-level heading would give the page two: then every heading in it goes
 * down a level, so they stand to each other as they were written.
 *
 * @param html - Rendered and sanitised on the server: whatever looks like a
 *   tag in it is one, for a `<` somebody wrote is `&lt;`.
 */
export const underATitle = (html: string): string =>
  /<h1[\s>]/i.test(html)
    ? html.replace(
        /<(\/?)h([1-5])(?=[\s>])/gi,
        (_tag, end: string, level: string) => `<${end}h${Number(level) + 1}`
      )
    : html;
