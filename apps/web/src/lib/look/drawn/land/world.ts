/**
 * The moving picture behind the front page, from its first frame to when it
 * is let go of. Not drawn yet: until it is, the page keeps its still one.
 */

export interface Land {
  /** Something covers the page: nothing behind it is drawn. */
  cover(covered: boolean): void;
  /** They left: everything it holds is let go of. */
  stop(): void;
}

export function startLand(root: HTMLElement): Land {
  root.dataset.still = '';
  return { cover() {}, stop() {} };
}
