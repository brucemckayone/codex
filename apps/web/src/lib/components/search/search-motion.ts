import type SearchScreen from './SearchScreen.svelte';

/**
 * How the search screen comes out of its button and goes back into it, where
 * an org's look (`$lib/look`) has a way of its own. The screen keeps every
 * rule: when it opens and closes, which button, the focus, and what happens
 * under Reduce Motion (its own short fade, so none of this is ever asked).
 */
export interface SearchMotion {
  /** Out of `from`. The screen is drawn whole already and holds the focus. */
  open(screen: HTMLElement, from: Element): void;
  /** Back into `to`; done when it has gone. */
  close(screen: HTMLElement, to: Element): Promise<void>;
  /** The look's own search screen, read when it is wanted; without it, today's. */
  screen?(): Promise<typeof SearchScreen>;
  /**
   * Read the screen when somebody goes for it, and not before: for pages most
   * people only pass through. Without it, it is read once a page has settled.
   */
  onlyWhenAsked?: boolean;
  /**
   * The look keeps a search in the address: `open` is asked when a page is
   * entered at one. Called while the screen's host is made.
   */
  onSought?(open: () => void): void;
}
