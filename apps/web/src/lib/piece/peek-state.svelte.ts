/**
 * The open peek (Codex-4mxee.9.1): which piece, its page's data (read with
 * `preloadData`, as SvelteKit's shallow routing does), and the card it came
 * from (focus goes back there). The history entry says whether it shows
 * (`page.state.frame === 'piece'`); this holds what it shows, so Forward to
 * that entry shows it again.
 *
 * Its controls are a context, for the piece's own top inside it: the glass
 * chevron brings the page back to the peek, rather than leaving.
 */
import { getContext, setContext } from 'svelte';
import type { Snap } from './peek';

export interface OpenPeek {
  href: string;
  /** The page's data; null while it is read (the sheet rises at once, a skeleton in it). */
  data: unknown;
  from: HTMLElement | null;
  /** The card's picture and title, drawn in the sheet until the page is there. */
  card: { image: string | null; title: string };
}

class PeekState {
  open = $state.raw<OpenPeek | null>(null);
}

export const peekState = new PeekState();

export interface PeekControls {
  readonly snap: Snap;
  toPeek(): void;
  toFull(): void;
  close(): void;
}

const KEY = Symbol('piece-peek');

export function setPeekControls(controls: PeekControls): void {
  setContext(KEY, controls);
}

/** Inside a peek, its controls; on a page of its own, none. */
export function getPeekControls(): PeekControls | undefined {
  return getContext<PeekControls | undefined>(KEY);
}
