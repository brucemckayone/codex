/**
 * The wall's edge, as numbers. The words are cut along it and the picture is
 * painted along it, so what matters is that it is always somewhere sensible:
 * on the page, left before right, shut where the story says it is shut.
 */
import { describe, expect, it } from 'vitest';
import {
  type Band,
  type Box,
  course,
  type First,
  type Give,
  type Opening,
  outline,
  through,
  trail,
  wander,
} from './shape';

const opening = (over: Partial<Opening> = {}): Opening => ({
  l: 200,
  t: 100,
  r: 1000,
  b: 700,
  wide: 1440,
  thick: 0.3,
  amp: 18,
  wave: 400,
  seed: 2,
  ex: 600,
  ey: 400,
  ...over,
});
const numbers = (path: string) => (path.match(/-?[\d.]+/g) ?? []).map(Number);

describe('how an edge strays', () => {
  it('never strays far', () => {
    for (let t = -40; t < 40; t += 0.37)
      for (const z of [0, 0.4, 1]) {
        expect(Math.abs(wander(t, 3, z))).toBeLessThan(1.5);
      }
  });

  /**
   * `shaders.ts` does these sums again on the graphics card. If this test
   * fails because a sum was changed, the same change is owed there.
   */
  it('is the edge the shader draws', () => {
    expect(wander(1, 2, 0)).toBeCloseTo(0.081014, 5);
    expect(wander(7.5, 0.4, 0.5)).toBeCloseTo(0.567719, 5);
    expect(wander(-3, 11, 1)).toBeCloseTo(0.591494, 5);
  });
});

describe('the outline the words are cut along', () => {
  const words: Box = { l: 300, t: 300, r: 900, b: 380 };

  it('is a closed path from the corner of the words', () => {
    const path = trail(opening(), words);
    expect(path).toMatch(/^M[\d .L-]+Z$/);
    for (const n of numbers(path)) expect(Number.isFinite(n)).toBe(true);
  });

  it('is nothing at all where the opening is not', () => {
    expect(trail(opening(), { l: 300, t: 2000, r: 900, b: 2080 })).toBe('');
    expect(through(opening(), 2000, 3000)).toEqual([]);
  });

  it('keeps to the opening: none of the place shows through solid wall', () => {
    const [stretch] = through(opening(), 0, 900);
    expect(stretch?.length).toBeGreaterThan(20);
    for (const [x, y] of stretch ?? []) {
      expect(x).toBeGreaterThan(200 - 2 * 18);
      expect(x).toBeLessThan(1000 + 2 * 18);
      expect(y).toBeGreaterThanOrEqual(100);
      expect(y).toBeLessThanOrEqual(700);
    }
  });

  it.each([
    1, 2,
  ] as const)('gives way towards a hand on its side, edge %i', (gside) => {
    const give: Give = [400, 90, 70, 60];
    const still = through(opening(), 100, 700).flat();
    const given = through(opening({ give, gside }), 100, 700).flat();
    const far = (points: typeof still) =>
      gside === 1
        ? Math.min(...points.map(([x]) => x))
        : -Math.max(...points.map(([x]) => x));
    expect(far(given)).toBeLessThan(far(still) - 30);
  });

  it('is there at the front of the wall and at the back, smaller behind', () => {
    const span = (z: 0 | 1) => {
      const xs = outline(opening({ upright: true }), 0, 900, z).map(([x]) => x);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(span(1)).toBeLessThan(span(0));
    expect(span(1)).toBeGreaterThan(300);
  });
});

describe('the first opening, down the page', () => {
  const H = 900;
  /** A page with this many stages: the overview starts two screens down. */
  const page = (levels: readonly number[], phone: boolean, first = true) => {
    const W = phone ? 390 : 1440;
    const top = 2 * H;
    const tall = 150;
    const bands: Band[] = levels.map((level, i) => ({
      l: 0,
      r: W,
      t: top + i * tall,
      b: top + (i + 1) * tall,
      level,
      k: 0,
    }));
    const foot = top + levels.length * tall;
    const one: First | null = first
      ? {
          l: 0,
          r: W,
          t: foot + 200,
          b: foot + 200 + 1.6 * H,
          head: foot + 200 + 0.8 * H,
          rows: foot + 200 + H,
          end: foot + 200 + 1.6 * H,
        }
      : null;
    return {
      W,
      bands,
      end: foot + 3 * H,
      ...course({
        W,
        H,
        phone,
        bands,
        why: null,
        whole: { l: 0, r: W, t: top - 200, b: foot },
        one,
        sill: foot + 2 * H,
      }),
    };
  };
  const middle = (band: Band | undefined) =>
    ((band?.t ?? 0) + (band?.b ?? 0)) / 2;

  it.each([true, false])('starts wide, phone %s', (phone) => {
    const { rest, W } = page([0.7, 0, 1], phone);
    const [l, r] = rest(0);
    expect((r - l) / W).toBeGreaterThan(0.85);
  });

  it.each([
    true,
    false,
  ])('is a hair where the wall is shut, and open again at the last, phone %s', (phone) => {
    const { rest, bands, W } = page([0.7, 0, 1], phone);
    const wide = (i: number) => {
      const [l, r] = rest(middle(bands[i]));
      return (r - l) / W;
    };
    expect(wide(1)).toBeLessThan(0.02);
    expect(wide(0)).toBeGreaterThan(0.1);
    expect(wide(2)).toBeGreaterThan(0.1);
  });

  it('closes only beside the stage where the wall is shut, on every page', () => {
    const levels = [
      [0],
      [0.7, 1],
      [0.7, 0, 1],
      Array.from({ length: 14 }, (_, i) => (i === 9 ? 0 : i === 13 ? 1 : 0.3)),
    ];
    for (const level of levels)
      for (const phone of [true, false])
        for (const first of [true, false]) {
          const { rest, shift, bands, end, W } = page(level, phone, first);
          const shut = bands.find((band) => band.level === 0);
          for (let y = -H; y < end; y += 5) {
            const side = rest(y);
            expect(side.every(Number.isFinite)).toBe(true);
            expect(shift(y, 1).every(Number.isFinite)).toBe(true);
            // Off the right of the page there is nothing of it to see.
            const seen = side[0] < W && !(shut && y >= shut.t && y <= shut.b);
            if (seen) expect(side[1]).toBeGreaterThan(side[0]);
          }
        }
  });

  it('opens once: narrower before the page has started than after', () => {
    const { rest, shift } = page([0.7, 0, 1], false);
    const wide = (open: number) => {
      const [l, r] = rest(0);
      const [dl, dr] = shift(0, open);
      return r + dr - (l + dl);
    };
    expect(wide(0)).toBeLessThan(wide(0.5));
    expect(wide(0.5)).toBeLessThan(wide(1));
  });
});
