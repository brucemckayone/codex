/**
 * The small player and Up next, drawn: what the layout's one player is given
 * by the look (`$lib/components/player/drawn.ts`).
 */
import type { DrawnPlayer } from '$lib/components/player/drawn';
import * as m from '$paraglide/messages';
import { onceBack } from '../parts/step.svelte';
import Bin from './Bin.svelte';
import { dock } from './dock-at';
import Next from './Next.svelte';
import { stop } from './stop.svelte';
import Tile from './Tile.svelte';

export const Player: DrawnPlayer = {
  Tile,
  Bin,
  Next,
  letIn: m.drawn_player_small_let_in,
  dock,
  stop,
  goes: onceBack,
};
