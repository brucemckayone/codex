/**
 * The small player as a look draws it. `GlobalPlayer` keeps what plays, and
 * how it is carried about: held, thrown, moved with the arrow keys. The look
 * gives what stands on it, and where its own dock is.
 */
import type { Component } from 'svelte';
import type { PlayablePiece } from './global-player.svelte';

export interface DrawnPlayer {
  /** On the small player: its picture or its mark, its words, its buttons. */
  Tile: Component<{ piece: PlayablePiece }>;
  /** The mark that stops it, there while it is held. `hot`: letting go does. */
  Bin: Component<{ hot: boolean; el: HTMLElement | null }, object, 'el'>;
  /** What waits to play, open or not (`player.upNext`). */
  Next: Component;
  /** What it says while letting go would put it in the dock. */
  letIn: () => string;
  /** The dock, or the bar at the foot, where it can be let go into. */
  dock: () => DOMRect;
  /** Stop it, with a way to carry on. */
  stop: () => void;
  /**
   * The page goes along with what plays, in the place of the one before it.
   * What the look has raised over the page has steps of its own in the
   * history: they are taken back first.
   */
  goes: (go: () => unknown) => void;
}
