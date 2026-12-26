import { describe, expect, it } from 'vitest';
import type { Box } from './boxes';
import { type Edges, layOut } from './layout';
import { river } from './river';
import { riverWay, rootsWay, type Words } from './ways';

const NONE: Words = {
  corner: null,
  wood: null,
  alive: null,
  needs: null,
  shot: null,
  try_: null,
  one: null,
  jour: null,
  flag: null,
  flagPicture: null,
  rail: [],
  railWords: null,
  free: null,
  oth: null,
  last: null,
};
const at = (l: number, t: number, r: number, b: number): Edges => ({
  l,
  t,
  r,
  b,
});
const ALL: Words = {
  corner: at(72, 620, 420, 870),
  wood: at(72, 1300, 900, 1700),
  alive: at(72, 2100, 1100, 2700),
  needs: at(72, 4000, 1100, 4700),
  shot: at(40, 5000, 800, 5475),
  try_: at(950, 5000, 1368, 5475),
  one: at(72, 5900, 900, 6600),
  jour: at(72, 13000, 800, 13500),
  flag: at(72, 14000, 456, 14500),
  flagPicture: at(620, 13950, 1390, 14500),
  rail: [at(72, 14800, 504, 15300), at(936, 15070, 1368, 15570)],
  railWords: at(72, 15100, 1368, 15570),
  free: at(72, 16500, 900, 17200),
  oth: at(72, 17700, 830, 17900),
  last: at(72, 19950, 800, 20500),
};
const layout = (phone: boolean) =>
  layOut({
    vw: phone ? 390 : 1440,
    vh: 900,
    H: 24000,
    phone,
    name: { x: 20, y: 98, w: 350, h: 200 },
    corner: 600,
    burn: 3000,
    inn: 7000,
    lake: at(100, 9000, 300, 9400),
    shot: null,
    figure: { x: 0, y: 20000, w: 390, h: 677 },
    begin: { x: 40, y: 21000, w: 300, h: 400 },
    river: null,
  });
const climbs = (points: readonly (readonly number[])[]) =>
  points.every(([y], i) => i === 0 || (y ?? 0) > (points[i - 1]?.[0] ?? 0));

describe('the way of the roots and of the river', () => {
  it.each([
    ['everything', false, ALL],
    ['everything, on a phone', true, ALL],
    ['nothing but what is always there', false, NONE],
    ['nothing but what is always there, on a phone', true, NONE],
    ['one more portal and not two', false, { ...ALL, rail: [ALL.rail[0]] }],
    [
      'no picture to try, nor of the portal',
      false,
      { ...ALL, shot: null, flagPicture: null },
    ],
  ] as [
    string,
    boolean,
    Words,
  ][])('only ever goes down, with %s on the page', (_, phone, words) => {
    const l = layout(phone);
    const roots = rootsWay(l, words, [l.mark.x, 560], [0.4, -0.9], 554);
    expect(climbs(roots.points)).toBe(true);
    // It ends in the sun.
    expect(roots.points.at(-1)).toEqual([l.sun.y - 554, l.vw * 0.5]);
    const plan = riverWay(l, words, []);
    expect(climbs(plan.points)).toBe(true);
    expect(climbs(plan.widths)).toBe(true);
    expect(plan.points.at(-1)?.[0]).toBeGreaterThan(l.fig.y);
    expect(river(plan).out.every(Number.isFinite)).toBe(true);
  });

  it('goes between a picture and its words, and past the rest', () => {
    const l = layout(false);
    const xs = rootsWay(l, ALL, [720, 560], [0.4, -0.9], 554).points.map(
      ([, x]) => x
    );
    expect(xs).toContain((800 + 950) / 2);
    const plan = riverWay(l, ALL, []);
    expect(plan.points.map(([, x]) => x)).toContain((456 + 620) / 2);
  });

  it('goes past both where a picture stands over its words, as on a tablet', () => {
    const l = layout(false);
    const words: Words = {
      ...ALL,
      shot: at(40, 5000, 1400, 5475),
      try_: at(72, 5500, 700, 5900),
      flagPicture: at(40, 13950, 1400, 14500),
      flag: at(72, 14540, 700, 14900),
    };
    const beside = (
      points: readonly (readonly number[])[],
      from: Edges | null
    ) =>
      points
        .filter(([y]) => from && (y ?? 0) > from.t && (y ?? 0) < from.b + 40)
        .map(([, x]) => x ?? 0);
    const roots = rootsWay(l, words, [720, 560], [0.4, -0.9], 554).points.map(
      ([y, x]) => [y + 554, x]
    );
    for (const [points, part] of [
      [roots, words.try_],
      [riverWay(l, words, []).points, words.flag],
    ] as const) {
      const xs = beside(points, part);
      expect(xs.length).toBeGreaterThan(0);
      for (const x of xs) expect(x).toBeGreaterThan(700);
    }
  });

  it('the river keeps off every word it was told of', () => {
    const l = layout(false);
    const words = [ALL.jour, ALL.flag, ALL.free, ALL.oth].map(
      (e): Box => [
        e?.l ?? 0,
        e?.t ?? 0,
        (e?.r ?? 0) - (e?.l ?? 0),
        (e?.b ?? 0) - (e?.t ?? 0),
      ]
    );
    const { out, n, y0 } = river(riverWay(l, ALL, words));
    let met = 0;
    for (let i = 0; i < n; i++) {
      const y = y0 + i * 4;
      const x = out[i * 4] ?? 0;
      const half = out[i * 4 + 1] ?? 0;
      for (const [a, b, w, h] of words)
        if (y > b && y < b + h) {
          met++;
          expect(x - half).toBeGreaterThan(a + w);
        }
    }
    expect(met).toBeGreaterThan(100);
  });
});
