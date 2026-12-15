/**
 * How strongly each card's world is drawn, and how fast it runs
 * (Codex-4mxee.10.3; prototype H rounds P6c §1, §5 and §6:
 * `kit/portalfade.js` liftFrom, PACE). PURE: pixels in, numbers out.
 *
 * THE LIFT (§1). One dim left every card's world at 55% of its light over its
 * ground: a world in bright colours showed, one in dark colours all but sank
 * into the ground. So each world is drawn once at its own strength, read
 * where it shows (below its cover, or outside Your portal's head), and given
 * the dim that brings its light over the ground to MARK. One already there
 * keeps DIM; one that needs more than its own colours give gets a dim below
 * 0 (drawn stronger than them), down to its floor. Its words' hold firms as
 * its dim falls, so they keep their contrast.
 *
 * THE PACE (§5). Each card's world moves about as much as the next: how far
 * its picture changes in five seconds of its own time is measured once, and
 * its clock is run faster or slower to bring it to the mark. Its shapes,
 * colours and the speeds of its parts against each other stay.
 *
 * Pixels are RGBA rows from the TOP (as `getImageData` and the world's own
 * read hand them over, flipped).
 */

/** The dim of a world that already shows enough: a little over half its light. */
export const DIM = 0.45;
/** A card's floor: drawn at most this much stronger than its own colours. */
export const LIFT_MOST = -1;
/**
 * Your portal's floor: its ground is lighter than a card's (OKLab L 0.22
 * against 0.14), so its world needs more than its own colours to show as
 * much over it.
 */
export const YOURS_MOST = -1.6;
/**
 * How far a world's light should stand over its ground: the 90th
 * percentile's OKLab lightness, less the ground's (H's mark: The Jade Path's
 * own as merged, 0.147).
 */
export const LIFT_MARK = 0.147;

const lin = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;

/** OKLab lightness of an sRGB colour (0 to 1 channels). */
export function oklabL(r: number, g: number, b: number): number {
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
}

/** A box in a picture's pixels: x, y (from the top), width, height. */
export type PixelBox = readonly [number, number, number, number];

export interface Lift {
  /** How far toward its ground the world is mixed (below 0: stronger). */
  dim: number;
  /** How firmly its words keep its light away, 0 to 1. */
  hold: number;
}

/**
 * The lift a world needs, read from its own first frame at its own strength.
 * `box` is where it shows; `ground` the colour it stands on.
 */
export function liftFrom(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
  box: PixelBox,
  ground: readonly [number, number, number],
  most: number = LIFT_MOST
): Lift {
  const [x0, y0, bw, bh] = clampBox(box, width, height);
  if (bw <= 0 || bh <= 0) return { dim: DIM, hold: 0 };
  const samples: [number, number][] = [];
  for (let y = y0; y < y0 + bh; y += 1) {
    // Every other pixel, as H reads it.
    for (let x = x0 + (y % 2); x < x0 + bw; x += 2) {
      const i = (y * width + x) * 4;
      samples.push([
        oklabL(pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255),
        i,
      ]);
    }
  }
  if (!samples.length) return { dim: DIM, hold: 0 };
  samples.sort((a, b) => a[0] - b[0]);
  const at = samples[Math.floor(samples.length * 0.9)][1];
  const light = [pixels[at] / 255, pixels[at + 1] / 255, pixels[at + 2] / 255];
  const g = oklabL(ground[0], ground[1], ground[2]);
  // Its light over the ground at a dim, as the shader mixes it: toward the
  // ground, then held under 0.75.
  const over = (dim: number) => {
    const c = light.map((v, j) =>
      Math.min(0.75, Math.max(0, v * (1 - dim) + ground[j] * dim))
    );
    return oklabL(c[0], c[1], c[2]) - g;
  };
  if (over(DIM) >= LIFT_MARK) return { dim: DIM, hold: 0 };
  if (over(most) <= LIFT_MARK) return { dim: most, hold: 1 };
  let lo = most;
  let hi = DIM;
  for (let n = 0; n < 16; n += 1) {
    const mid = (lo + hi) / 2;
    if (over(mid) >= LIFT_MARK) lo = mid;
    else hi = mid;
  }
  const dim = Math.round(lo * 1000) / 1000;
  return { dim, hold: Math.min(1, Math.max(0, (DIM - dim) / DIM)) };
}

function clampBox(box: PixelBox, width: number, height: number): PixelBox {
  const x = Math.max(0, Math.min(width, Math.round(box[0])));
  const y = Math.max(0, Math.min(height, Math.round(box[1])));
  return [
    x,
    y,
    Math.max(0, Math.min(width - x, Math.round(box[2]))),
    Math.max(0, Math.min(height - y, Math.round(box[3]))),
  ];
}

/** The block the motion is read in, in the world's own pixels. */
const BLOCK = 16;

/**
 * How far a picture changed between two frames (H tools/motion-portal-6c):
 * in blocks of 16 by 16 from row `top` down, each block's mean colour; each
 * block's change is its largest channel's, 0 to 255; the mean of those.
 * Null when there is not one whole block.
 */
export function blockMotion(
  a: ArrayLike<number>,
  b: ArrayLike<number>,
  width: number,
  height: number,
  top = 0
): number | null {
  const y0 = Math.max(0, Math.min(height - BLOCK, Math.round(top)));
  const across = Math.floor(width / BLOCK);
  const down = Math.floor((height - y0) / BLOCK);
  if (across < 1 || down < 1) return null;
  let total = 0;
  for (let by = 0; by < down; by += 1) {
    for (let bx = 0; bx < across; bx += 1) {
      const sums = [0, 0, 0, 0, 0, 0];
      for (let y = y0 + by * BLOCK; y < y0 + (by + 1) * BLOCK; y += 1) {
        for (let x = bx * BLOCK; x < (bx + 1) * BLOCK; x += 1) {
          const i = (y * width + x) * 4;
          sums[0] += a[i];
          sums[1] += a[i + 1];
          sums[2] += a[i + 2];
          sums[3] += b[i];
          sums[4] += b[i + 1];
          sums[5] += b[i + 2];
        }
      }
      const n = BLOCK * BLOCK;
      total += Math.max(
        Math.abs(sums[0] - sums[3]) / n,
        Math.abs(sums[1] - sums[4]) / n,
        Math.abs(sums[2] - sums[5]) / n
      );
    }
  }
  return total / (across * down);
}

/** How long, in its own seconds, a world's motion is read over. */
export const MOTION_WINDOW_S = 5;
/** Its clock is run no slower or faster than this (H's paces: 0.45 to 1.9). */
export const PACE_RANGE = [0.45, 1.9] as const;

/**
 * The pace that brings a world's motion to the mark, from the motion it gave
 * read at pace `at` (1: its own). A world that did not move at all keeps the
 * fastest pace; an unread one keeps the pace it was read at.
 */
export function paceFor(motion: number | null, mark: number, at = 1): number {
  if (motion == null || !Number.isFinite(motion) || mark <= 0) return at;
  if (motion <= 0) return PACE_RANGE[1];
  const pace = (at * mark) / motion;
  return (
    Math.round(Math.max(PACE_RANGE[0], Math.min(PACE_RANGE[1], pace)) * 100) /
    100
  );
}

/**
 * Several windows' motion read as one: their mean, an unread window left
 * out; null when none was read. One window is a poor guess of a world's
 * motion (its field moves unevenly), and the live card is seen at any time.
 */
export function meanMotion(values: readonly (number | null)[]): number | null {
  const read = values.filter(
    (v): v is number => v != null && Number.isFinite(v)
  );
  return read.length ? read.reduce((sum, v) => sum + v, 0) / read.length : null;
}
