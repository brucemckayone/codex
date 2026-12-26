/**
 * The rooms' colours. The first is the brand's own; the cover tints the ones
 * after it; the way out is the warmest light there is. Walls are held at a
 * brightness that words can stand on, whatever the brand. PURE.
 */
import type { DocStage } from '$lib/portals/sales/document';
import type { DrawnBrand } from '../brand';
import { fittedLch, lch, type Rgb, rgb } from '../colour';
import { clamp, mix } from './walk';

export interface Rooms {
  /** Each room's wall, and the light in it. One more light than rooms: what is past the last door. */
  wall: Rgb[];
  glow: Rgb[];
  /** The ground outside. */
  day: Rgb;
}

const FULL = 2 * Math.PI;
/** A warm gold, and ember, as hues. */
const AMBER = 1.2;
const EMBER = 0.84;

/** From one hue towards another, the short way round. */
function turn(a: number, b: number, t: number): number {
  let d = ((b - a + Math.PI) % FULL) - Math.PI;
  if (d < -Math.PI) d += FULL;
  return a + d * t;
}
const apart = (a: number, b: number): number => Math.abs(turn(a, b, 1) - a);
const degrees = (hue: number): number => ((hue * 180) / Math.PI + 720) % 360;

/** cover: the lights of its picture, when they have been read. */
export function roomsOf(
  brand: DrawnBrand,
  stages: readonly Pick<DocStage, 'depth' | 'dawn'>[],
  cover: readonly Rgb[] | null,
  night: boolean
): Rooms {
  const primary = rgb(brand.primary);
  const [, colourful, own] = lch(primary);
  const lights = (cover ?? brand.lights.map(rgb))
    .map(lch)
    .filter(([, c]) => c > 0.03)
    .map(([, , h]) => h);
  // The warmest colour is kept back for the way out. The way down borrows only the cover's cool ones (blue to magenta), nearest the brand's own first: a photograph's greens and yellows never read as depth.
  const warm = [...lights].sort((a, b) => apart(a, AMBER) - apart(b, AMBER))[0];
  const last_ = warm ?? own;
  const down = cover
    ? lights
        .filter((h) => h !== last_ && degrees(h) > 200 && degrees(h) < 350)
        .sort((a, b) => apart(a, own) - apart(b, own))
    : [];
  let near = own - 0.3;
  if (down.length > 1) near = down[0];
  else if (down.length) near = turn(own, down[0], 0.45);
  const far = down.at(-1) ?? own - 0.75;
  const last = apart(last_, own) < 1.1 ? turn(last_, own, 0.45) : last_;
  // On a dark wall a gold turns to mustard: the wall goes to ember, and the gold stays in the light.
  const golden = degrees(last_) > 50 && degrees(last_) < 125;
  const ember = turn(
    golden ? EMBER : last_,
    own,
    apart(EMBER, own) < 1.2 ? 0.35 : 0
  );
  const much = colourful < 0.04 ? 0.25 : 1;

  const wall = [fittedLch(0.128, 0.008, own)];
  const glow = [primary];
  const n = stages.length;
  stages.forEach(({ depth, dawn }, i) => {
    const deep = clamp((depth - 0.3) / 0.7);
    // By its place on the path, so the first room is always the brand's own colour, even when there are only two.
    const t = n > 2 ? i / (n - 2) : 0;
    const hue =
      t < 0.5 ? turn(own, near, t * 2) : turn(near, far, (t - 0.5) * 2 * 0.6);
    if (dawn) {
      // First light is the brand's colour warmed, not a brown.
      wall.push(fittedLch(0.385, 0.125 * much, ember));
      glow.push(fittedLch(0.76, 0.165 * much, last));
      return;
    }
    wall.push(
      fittedLch(mix(0.285, 0.165, deep), mix(0.115, 0.05, deep) * much, hue)
    );
    glow.push(
      fittedLch(mix(0.6, 0.47, deep), mix(0.225, 0.15, deep) * much, hue)
    );
  });
  // Past the last door: moonlight, or the warmest light there is.
  glow.push(
    night ? fittedLch(0.72, 0.05, 4.65) : fittedLch(0.94, 0.055 * much, last_)
  );
  return { wall, glow, day: rgb(brand.paper) };
}

/** The light a picture gives off: its own average colour, at the strength of a room's light. average: in linear light. */
export function lightOf(average: Rgb): Rgb {
  const [, c, h] = lch(average);
  const at = degrees(h);
  // Yellow and green turn mustard and olive on a coloured wall: they become pale stone.
  const stone = step(48, 72, at) * (1 - step(165, 195, at));
  return fittedLch(
    0.6 + 0.14 * stone,
    clamp(c * 1.7, 0.025, 0.19) * (1 - 0.74 * stone),
    h
  );
}
const step = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
