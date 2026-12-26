/**
 * A read pressed in Carry on opens at their place. The press says so here and
 * its page takes it, once the page stands and before any of it is painted
 * (`pages/Piece.svelte`), so nobody sees it move. Opened any other way, a new
 * tab too, a read begins at its top and has "Read on".
 *
 * It is taken at the press and not when the page is there: a page that has a
 * read keeps its place from the first moment (`$lib/piece/reading`), and the
 * first place it keeps is the top.
 */
import { progressCollection } from '$lib/collections';
import { resumeSeconds } from '$lib/piece/piece-page';

let pressed: { id: string; far: number } | null = null;

/** @param far - How far they were, 0 to 1, as the card says it. What is kept here may be further. */
export function readOn(id: string, far: number): void {
  const row = progressCollection?.state.get(id);
  const own =
    row && !row.completed && row.durationSeconds > 0
      ? row.positionSeconds / row.durationSeconds
      : 0;
  pressed = { id, far: Math.max(far, own) };
}

/**
 * How far to open this one, 0 to 1, or null: from its top, as "Read on" has
 * it for one barely begun or nearly done. Asked once, whichever piece is opened.
 */
export function takeReadOn(id: string): number | null {
  const was = pressed;
  pressed = null;
  if (was?.id !== id) return null;
  const { far } = was;
  return resumeSeconds({
    positionSeconds: far,
    durationSeconds: 1,
    completed: false,
  });
}

/**
 * Somebody is part way down these words, and what stands over them is still
 * coming in (the portals it is in). Most browsers keep the words where they
 * are by themselves; Safari does not, so there the page goes along.
 *
 * @returns How to let go.
 */
export function keepStill(words: HTMLElement): () => void {
  if (CSS.supports('overflow-anchor', 'auto')) return () => {};
  const stands = () => words.getBoundingClientRect().top + window.scrollY;
  let was = stands();
  // Told after the page is laid out and before it is painted.
  const watch = new ResizeObserver(() => {
    const now = stands();
    if (now !== was && window.scrollY > was) {
      window.scrollBy({ top: now - was, behavior: 'instant' });
    }
    was = now;
  });
  watch.observe(document.body);
  return () => watch.disconnect();
}
