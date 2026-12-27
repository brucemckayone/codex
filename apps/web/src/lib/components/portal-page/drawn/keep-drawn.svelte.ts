/**
 * Keeps a drawn page's picture going while its component is there. It starts
 * once: a document that is read again is a new object with the same words in
 * it (coming back to the tab does that), and starting afresh for it would play
 * the opening again and throw away what the reader had opened.
 */
import { untrack } from 'svelte';
import type { Running } from './run';

export interface Kept {
  /** The page's element, or nothing while there is nothing to draw on it. */
  root: () => HTMLElement | null | undefined;
  start: (root: HTMLElement) => Running;
  /** Reads everything the page shows that can change after it has started. */
  news: () => unknown;
}

/** Called while a component is being made. */
export function keepDrawn({ root, start, news }: Kept): void {
  const on = $derived(root() ?? null);
  let running: Running | null = null;
  // First, so that what a page starts with is not news.
  $effect(() => {
    news();
    // With nothing to draw on any more it is let go in the same moment: it must not read a page that is not there.
    untrack(() => on && running?.refresh());
  });
  $effect(() => {
    if (!on) return;
    const own = untrack(() => start(on));
    running = own;
    return () => {
      own.destroy();
      running = null;
    };
  });
}
