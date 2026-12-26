/**
 * What the page asks of whatever paints the rooms. `ground.ts` paints with
 * WebGL, `plain.ts` with a flat canvas where there is none; the page does not
 * know which it is talking to.
 */
import type { PortalWorldId } from '$lib/components/ui/PortalWorld/world-model';
import type { Rooms } from './colours';
import type { Sight } from './walk';

export interface Seen {
  sight: Sight;
  /** How far the walk has come, in rooms. */
  cam: number;
  /** In seconds: what moves by itself. */
  time: number;
  /** One even veil over the picture, when long words cover the doorway. */
  dim: number;
  /** How far the head has moved aside. */
  sway: readonly [number, number];
  /** How far each room lies below the one before it, in screens. */
  drop: number;
  /** A picture's own light stands in for the light of the room it hangs in. */
  rooms: Rooms;
}
export interface RoomsView {
  size(width: number, high: number, sharp: number): void;
  draw(seen: Seen): void;
  destroy(): void;
}
export type World = PortalWorldId;
