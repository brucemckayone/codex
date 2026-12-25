import { describe, expect, test } from 'vitest';
import { bringDown } from './bring-down';
import { engrave } from './engrave';
import { INKS } from './inks';

/** One 2x2 block of one RGBA colour, brought down to its one pixel. */
const one = (rgba: readonly number[], ground: 'paper' | 'dark' = 'paper') => [
  ...bringDown(
    Uint8ClampedArray.from([...rgba, ...rgba, ...rgba, ...rgba]),
    1,
    1,
    INKS[ground]
  ),
];

describe('bringDown', () => {
  test('nothing drawn stays clear', () => {
    expect(one([168, 13, 20, 0])).toEqual([0, 0, 0, 0]);
  });

  test('a full line keeps its ink', () => {
    expect(one([...INKS.paper.line, 255])).toEqual([...INKS.paper.line, 255]);
    expect(one([...INKS.dark.line, 255], 'dark')).toEqual([
      ...INKS.dark.line,
      255,
    ]);
  });

  test('the deepest ink is `most` of the way, and never past it', () => {
    const { line, deep, most } = INKS.dark;
    const deepest = line.map((v, k) => Math.round(v + (deep[k] - v) * most));
    expect(one([...deepest, 255], 'dark')).toEqual([...deepest, 255]);
    expect(one([...deep, 255], 'dark')).toEqual([...deepest, 255]);
  });

  test('four pixels become their average strength', () => {
    const clear = [0, 0, 0, 0];
    const full = [...INKS.paper.line, 255];
    const half = bringDown(
      Uint8ClampedArray.from([...full, ...clear, ...full, ...clear]),
      1,
      1,
      INKS.paper
    );
    // Half, at the nearest of six strengths; the clear pixels add no colour.
    expect([...half]).toEqual([...INKS.paper.line, 153]);
  });

  test.each([
    'paper',
    'dark',
  ] as const)('a real drawing on %s has at most four inks and five strengths', (ground) => {
    const [width, height] = [120, 80];
    const rgb = new Uint8Array(width * height * 4 * 3);
    for (let i = 0; i < rgb.length; i += 1) {
      const x = Math.floor(i / 3) % (width * 2);
      const y = Math.floor(i / 3 / (width * 2));
      rgb[i] = 127 + 120 * Math.sin(x / 23) * Math.cos(y / 17);
    }
    const drawn = engrave(rgb, width * 2, height * 2, {
      ground,
      inks: INKS[ground],
    });
    const small = bringDown(drawn, width, height, INKS[ground]);
    const inks = new Set<string>();
    const strengths = new Set<number>();
    for (let i = 0; i < small.length; i += 4) {
      if (small[i + 3] === 0) continue;
      inks.add(small.slice(i, i + 3).join());
      strengths.add(small[i + 3]);
    }
    expect(inks.size).toBeGreaterThan(1);
    expect(inks.size).toBeLessThanOrEqual(4);
    expect(strengths.size).toBeLessThanOrEqual(5);
  });
});
