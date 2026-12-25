/**
 * A space that draws the moves between its own pages itself. The look's
 * engine takes them while its frame stands and hands them back when it goes
 * (`$lib/look/drawn/move`); `pageTransition` asks here first. Nobody else
 * downloads more than this file.
 */

/** A navigation as `onNavigate` hands it: the load is in, the old page still stands. */
export interface Moving {
  from: MovingEnd | null;
  to: MovingEnd | null;
  type?: string;
  /** Back is below zero, Forward above. */
  delta?: number;
  /** The press, or the browser's own Back. */
  event?: Event;
  complete: Promise<void>;
}
interface MovingEnd {
  url: URL;
  route: { id: string | null };
}

/**
 * The move was taken. `land`, where something is drawn, runs once the new
 * page is there, at its own scroll. The navigation never waits for any of it.
 */
export interface TakenMove {
  land?: () => void;
}

/** Null: not a move of this space, so it is drawn as everywhere else. */
export type OwnMoves = (navigation: Moving) => TakenMove | null;

let own: OwnMoves | null = null;

/** Who draws the moves now, if it is not the app. */
export const ownMoves = (): OwnMoves | null => own;

/** Take them. Returns how to hand them back. */
export function takeMoves(draw: OwnMoves): () => void {
  own = draw;
  return () => {
    if (own === draw) own = null;
  };
}
