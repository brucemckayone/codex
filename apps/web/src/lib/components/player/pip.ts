/**
 * Where the small player sits (Codex-4mxee.8.2; prototype H, kit/morph.js
 * and round M2's `moland=corner`). Pure, so the spots, the throw and the
 * arrow keys are unit-tested without a page.
 *
 * `dock` is the foot of the screen where it joins the frame: on a phone the
 * dock (its play button fuses with Watch, Listen and Read), from 1024 the
 * action bar's Now playing. Where there is a dock, the foot IS the dock, so
 * the spots are the two top corners and the dock; a phone also has bottom
 * right, just above the dock (where a page pulled down lands). With no dock
 * (someone not inside the org) the spots are the four corners.
 */
export type PlaySpot = 'tl' | 'tr' | 'bl' | 'br' | 'dock';

export interface Frame {
  /** Below 1024: the phone's frame. */
  narrow: boolean;
  /** A dock to join here: the phone's dock, or the desktop's action bar. */
  docks: boolean;
  /**
   * All four corners, whether or not there is a dock: a look whose dock takes
   * only what is let go over it, so a throw is always to a corner.
   */
  corners?: boolean;
}

/** The spots there are on this screen, in a stable order. */
export function pipSpots({ narrow, docks, corners }: Frame): PlaySpot[] {
  if (docks && corners) return ['tl', 'tr', 'bl', 'br', 'dock'];
  if (!docks) return ['tl', 'tr', 'bl', 'br'];
  return narrow ? ['tl', 'tr', 'br', 'dock'] : ['tl', 'tr', 'dock'];
}

/**
 * Where it starts: a video where you can see it (top right), a recording out
 * of the way (in the dock where there is one, else bottom right).
 */
export function pipStart(kind: 'video' | 'audio', frame: Frame): PlaySpot {
  // With every corner a film on a desktop keeps off what is read first.
  if (kind === 'video' && frame.corners) return frame.narrow ? 'tr' : 'br';
  if (kind === 'video' && (frame.narrow || frame.docks)) return 'tr';
  return frame.docks ? 'dock' : 'br';
}

/** A spot kept from before, made to fit this screen (null: start afresh). */
export function pipFit(spot: PlaySpot | null, frame: Frame): PlaySpot | null {
  if (!spot) return null;
  const spots = pipSpots(frame);
  if (spots.includes(spot)) return spot;
  if (spot === 'dock') return 'br';
  if (spot === 'bl' || spot === 'br') return frame.docks ? 'dock' : spot;
  return null;
}

/** The arrow keys: up, down, left and right between the spots there are. */
export function pipMove(
  spot: PlaySpot,
  key: string,
  spots: readonly PlaySpot[]
): PlaySpot {
  // Up out of the dock: just above it where a phone has that, else top right.
  if (spot === 'dock') {
    if (key !== 'ArrowUp') return spot;
    return spots.includes('br') ? 'br' : 'tr';
  }
  const nv = key === 'ArrowUp' ? 't' : key === 'ArrowDown' ? 'b' : spot[0];
  const nh = key === 'ArrowLeft' ? 'l' : key === 'ArrowRight' ? 'r' : spot[1];
  const want = `${nv}${nh}` as PlaySpot;
  if (want !== spot && spots.includes(want)) return want;
  // Down where the foot is the dock (or from just above it): into the dock.
  if (key === 'ArrowDown' && spots.includes('dock')) return 'dock';
  return spot;
}

/** Where a flick comes to rest: iOS's normal deceleration, 0.998 a ms. */
export function project(velocityPxPerS: number, rate = 0.998): number {
  return ((velocityPxPerS / 1000) * rate) / (1 - rate);
}

/**
 * The spot nearest to where a throw would carry it: its centre plus the
 * projected flick, in the screen's quarters. A bottom quarter that is the
 * dock here goes to the dock (bottom right stays bottom right on a phone).
 */
export function nearestSpot(
  x: number,
  y: number,
  width: number,
  height: number,
  spots: readonly PlaySpot[]
): PlaySpot {
  const want =
    `${y < height / 2 ? 't' : 'b'}${x < width / 2 ? 'l' : 'r'}` as PlaySpot;
  if (spots.includes(want)) return want;
  if (want[0] === 'b' && spots.includes('dock')) return 'dock';
  return spots[0] ?? 'br';
}

const SPOT_WORD: Record<PlaySpot, string> = {
  tl: 'top left',
  tr: 'top right',
  bl: 'bottom left',
  br: 'bottom right',
  dock: 'in the bar at the foot',
};

/** The words a screen reader hears when it moves. */
export function spotWord(spot: PlaySpot): string {
  return SPOT_WORD[spot];
}
