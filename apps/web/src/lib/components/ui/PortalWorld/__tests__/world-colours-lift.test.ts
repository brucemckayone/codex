/**
 * A world's colours, lift and pace (Codex-4mxee.10.1, 10.3; prototype H
 * `kit/portalworld.js` coverColours/tame, `kit/portalfade.js` liftFrom/PACE).
 */
import { describe, expect, test } from 'vitest';
import {
  byWarmth,
  LIGHT_CEILING,
  lightsOfPixels,
  luminance,
  type Rgb,
  tame,
  worldPalette,
} from '../world-colours';
import {
  blockMotion,
  DIM,
  LIFT_MARK,
  LIFT_MOST,
  liftFrom,
  meanMotion,
  oklabL,
  PACE_RANGE,
  paceFor,
} from '../world-lift';

/** A width x height picture of one colour (RGBA, 0 to 255). */
function flat(
  width: number,
  height: number,
  [r, g, b]: Rgb
): Uint8ClampedArray {
  const px = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < px.length; i += 4) {
    px[i] = r * 255;
    px[i + 1] = g * 255;
    px[i + 2] = b * 255;
    px[i + 3] = 255;
  }
  return px;
}

describe('the lights', () => {
  test('tame holds a light under its ceiling and keeps its hue', () => {
    const rose: Rgb = [1, 0.6, 0.7];
    expect(luminance(rose)).toBeGreaterThan(LIGHT_CEILING);
    const held = tame(rose, LIGHT_CEILING);
    expect(luminance(held)).toBeCloseTo(LIGHT_CEILING, 3);
    expect(held[0]).toBeGreaterThan(held[2]);
    expect(held[2]).toBeGreaterThan(held[1]);
    const dim: Rgb = [0.2, 0.1, 0.1];
    expect(tame(dim, LIGHT_CEILING)).toEqual(dim);
  });

  test("a picture's three lights are its strongest hues, not its dull ones", () => {
    // Half grey, a quarter vivid red, a quarter vivid blue.
    const w = 8;
    const px = flat(w, 8, [0.5, 0.5, 0.5]);
    for (let i = 0; i < px.length / 4; i += 1) {
      if (i % 4 === 0) px.set([230, 20, 20], i * 4);
      if (i % 4 === 1) px.set([20, 30, 230], i * 4);
    }
    const [a, b, c] = lightsOfPixels(px, [0, 1, 0]);
    expect(a[0]).toBeGreaterThan(a[2]); // red first or blue first, both vivid
    expect(Math.max(...b) - Math.min(...b)).toBeGreaterThan(0.4);
    // Only two hues: the third repeats the last.
    expect(c).toEqual(b);
  });

  test('a picture with no colour at all gives the fallback', () => {
    expect(lightsOfPixels(new Uint8ClampedArray(0), [0.1, 0.2, 0.3])).toEqual([
      [0.1, 0.2, 0.3],
      [0.1, 0.2, 0.3],
      [0.1, 0.2, 0.3],
    ]);
  });

  test('by warmth: the warmest light is the dawn (last), the coolest the deep (second)', () => {
    const amber: Rgb = [0.9, 0.6, 0.2];
    const blue: Rgb = [0.2, 0.3, 0.9];
    const green: Rgb = [0.3, 0.8, 0.3];
    expect(byWarmth([blue, amber, green])).toEqual([green, blue, amber]);
  });
});

describe('worldPalette', () => {
  const lights: Rgb[] = [
    [0.9, 0.2, 0.3],
    [0.2, 0.3, 0.9],
    [0.9, 0.6, 0.2],
  ];
  const ground: Rgb = [0.05, 0.05, 0.05];

  test('over a dark ground every light is tamed and the ground takes a breath of the first', () => {
    const [c1, c2, c3, bg] = worldPalette({
      lights,
      world: 'mist',
      dark: true,
      ground,
    });
    for (const c of [c1, c2, c3])
      expect(luminance(c)).toBeLessThanOrEqual(LIGHT_CEILING + 1e-9);
    expect(bg[0]).toBeCloseTo(0.05 * 0.8 + 0.9 * 0.06);
  });

  test('Mist keeps the cover order; another world gives each light its part by warmth', () => {
    const mist = worldPalette({ lights, world: 'mist', dark: true, ground });
    const night = worldPalette({ lights, world: 'night', dark: true, ground });
    expect(mist[0]).toEqual(tame(lights[0], LIGHT_CEILING));
    // Night's third light (the moon's glow, the dawn) is the amber.
    expect(night[2]).toEqual(tame(lights[2], LIGHT_CEILING));
  });

  test('over a light ground the lights are pale washes and the ground is its own', () => {
    const light: Rgb = [0.97, 0.96, 0.95];
    const [c1, , , bg] = worldPalette({
      lights,
      world: 'mist',
      dark: false,
      ground: light,
    });
    expect(bg).toEqual(light);
    expect(c1[0]).toBeCloseTo(0.97 * 0.55 + 0.9 * 0.45);
  });
});

describe('liftFrom: each card is lifted by what it needs', () => {
  const ground: Rgb = [0.05, 0.05, 0.05];
  const box = [0, 0, 16, 16] as const;

  test('a world already bright over its ground keeps the dim', () => {
    const bright = flat(16, 16, [0.6, 0.5, 0.55]);
    expect(liftFrom(bright, 16, 16, box, ground)).toEqual({
      dim: DIM,
      hold: 0,
    });
  });

  test('a world that sinks into its ground is drawn stronger, its words held firmer', () => {
    const dark = flat(16, 16, [0.16, 0.13, 0.15]);
    const lift = liftFrom(dark, 16, 16, box, ground);
    expect(lift.dim).toBeLessThan(DIM);
    expect(lift.dim).toBeGreaterThan(LIFT_MOST);
    expect(lift.hold).toBeGreaterThan(0);
    // Its light, lifted, stands at the mark over the ground (as read: 8 bits).
    const lit = [dark[0], dark[1], dark[2]].map((v, j) =>
      Math.min(0.75, (v / 255) * (1 - lift.dim) + ground[j] * lift.dim)
    );
    const over = oklabL(lit[0], lit[1], lit[2]) - oklabL(...ground);
    expect(over).toBeCloseTo(LIFT_MARK, 2);
  });

  test('a world that is its ground gets the floor, its words held fully', () => {
    const none = flat(16, 16, ground);
    expect(liftFrom(none, 16, 16, box, ground)).toEqual({
      dim: LIFT_MOST,
      hold: 1,
    });
  });

  test('only where the world shows is read: the box', () => {
    const px = flat(16, 16, [0.12, 0.1, 0.11]);
    // Its top half bright: read below it, the world is still dark.
    for (let i = 0; i < 16 * 8; i += 1) px.set([180, 160, 170], i * 4);
    expect(liftFrom(px, 16, 16, [0, 0, 16, 8], ground).dim).toBe(DIM);
    expect(liftFrom(px, 16, 16, [0, 8, 16, 8], ground).dim).toBeLessThan(DIM);
  });
});

describe('the pace: each card moves about as much as the mark', () => {
  test('a still picture has not moved; a changed one has', () => {
    const a = flat(32, 32, [0.2, 0.2, 0.2]);
    expect(blockMotion(a, a, 32, 32)).toBe(0);
    const b = flat(32, 32, [0.2, 0.3, 0.2]);
    // Each block's largest channel moved by its green's change.
    expect(blockMotion(a, b, 32, 32)).toBe(Math.abs(b[1] - a[1]));
  });

  test('only below its top is read, and there must be one whole block', () => {
    const a = flat(32, 32, [0.2, 0.2, 0.2]);
    const b = flat(32, 32, [0.2, 0.2, 0.2]);
    for (let i = 0; i < 32 * 16; i += 1) b.set([200, 200, 200], i * 4);
    expect(blockMotion(a, b, 32, 32, 16)).toBe(0);
    expect(blockMotion(a, b, 8, 8)).toBeNull();
  });

  test('busier than the mark runs slower, quieter runs faster, within the range', () => {
    expect(paceFor(8.8, 8.8)).toBe(1);
    expect(paceFor(17.6, 8.8)).toBe(0.5);
    expect(paceFor(100, 8.8)).toBe(PACE_RANGE[0]);
    expect(paceFor(1, 8.8)).toBe(PACE_RANGE[1]);
    expect(paceFor(0, 8.8)).toBe(PACE_RANGE[1]);
    expect(paceFor(null, 8.8)).toBe(1);
  });

  test('a pace read at a pace refines it: the motion it gave, scaled to the mark (round 2)', () => {
    // Read at 0.5 it moved 4.4: twice as fast brings it to the mark.
    expect(paceFor(4.4, 8.8, 0.5)).toBe(1);
    expect(paceFor(8.8, 8.8, 1.4)).toBe(1.4);
    expect(paceFor(1, 8.8, 1.5)).toBe(PACE_RANGE[1]);
    // Unread at a pace keeps that pace.
    expect(paceFor(null, 8.8, 1.3)).toBe(1.3);
  });

  test('several windows read as one: their mean, the unread left out', () => {
    expect(meanMotion([4, null, 8])).toBe(6);
    expect(meanMotion([null, null])).toBeNull();
    expect(meanMotion([])).toBeNull();
  });
});
