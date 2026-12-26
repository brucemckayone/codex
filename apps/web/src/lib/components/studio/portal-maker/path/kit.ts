/** What every part of the path is handed: the portal's own state, and the ways to change it. */
import type { PortalDocStage } from '@codex/shared-types';
import type { Carry } from '$lib/portal-maker/carry.svelte';
import type { Spot } from '$lib/portal-maker/path';
import type { PathMoves } from '$lib/portal-maker/path-moves';
import type { Pieces } from '$lib/portal-maker/pieces.svelte';
import type { StagePictures } from '$lib/portal-maker/stage-pictures.svelte';

export interface PathKit {
  readonly stages: readonly PortalDocStage[];
  /** People can open it now, so what is taken out stays theirs. */
  readonly inside: boolean;
  /** The longest stage, which the others are drawn against. */
  readonly longest: number;
  moves: PathMoves;
  pieces: Pieces;
  pictures: StagePictures;
  addressOf(picture: { key: string } | null): string | null;
  carry: Carry;
  isOpen(stage: string): boolean;
  fold(stage: string): void;
  /** Choose practices for a stage. */
  choose(stage: string): void;
  /** Choose another piece in the place of one. */
  swap(spot: Spot): void;
  /** One place on, with the cursor on its grip still. */
  step(spot: Spot, by: -1 | 1): void;
  shift(stage: string, by: -1 | 1): void;
  addAfter(stage: string): void;
  publish(content: string): void;
}

export const stepOfKey = (event: KeyboardEvent): -1 | 1 | null =>
  event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : null;
