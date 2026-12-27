/**
 * The turn, on a canvas that keeps every shape it is given. jsdom has none, so
 * everywhere else this work stops before it has begun; and what cannot be
 * worked out is no error on a canvas, only a line that is not there.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MARROW } from '../brand';
import { gatheringColours } from './colours';
import { makeDawn } from './dawn';
import { mix } from './lines';
import type { Sheet } from './place';

const colours = gatheringColours(MARROW);
const WINDOWS: Sheet[] = [
  { W: 1440, H: 900, phone: false, u: 1 },
  { W: 390, H: 844, phone: true, u: 1 },
];
/** Every shape filled since the canvas was last wiped, and its colour. */
let filled: { d: string; colour: unknown }[] = [];

beforeEach(() => {
  filled = [];
  vi.stubGlobal(
    'Path2D',
    class {
      constructor(readonly d: string) {}
    }
  );
  const context = {
    fillStyle: '' as unknown,
    setTransform() {},
    clearRect() {
      filled = [];
    },
    fillRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    fill(path?: { d: string }) {
      if (path) filled.push({ d: path.d, colour: context.fillStyle });
    },
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D & WebGL2RenderingContext
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'offsetHeight', 'get').mockReturnValue(
    900
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const LYING = 60;
function dawnOf(sheet: Sheet, minutes: number[]) {
  const sum = minutes.reduce((a, b) => a + b, 0) || 10;
  return makeDawn({
    sheet,
    el: document.createElement('section'),
    canvas: document.createElement('canvas'),
    colours,
    paper: () => null,
    paperAt: 0,
    minutes,
    last: minutes.at(-1) ?? 0,
    minute: 60 / sum,
    weight: (min) => mix(13, LYING, min / sum),
    lying: LYING,
  });
}
/** How heavy a shape is where it is widest, straight up and down. */
function heavy(d: string): number {
  const at = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [
    Number(x),
    Number(y),
  ]);
  const half = at.length / 2;
  return Math.max(
    ...at
      .slice(0, half)
      .map(([x, y], i) =>
        Math.hypot(x - at[at.length - 1 - i][0], y - at[at.length - 1 - i][1])
      )
  );
}

describe.each(WINDOWS)('the turn, %o', (sheet) => {
  it.each([
    ['practices of every length', [9, 14, 12, 26, 15]],
    ['one practice', [9]],
    // Somebody has named the stages, and put nothing in them yet.
    ['no practice at all', []],
  ])('has the one line in the dark and in the light: %s', (_, minutes) => {
    const dawn = dawnOf(sheet, minutes);
    for (const come of [0, 0.2, 0.4, 0.6, 0.75, 0.9, 1]) {
      dawn?.(come);
      expect(filled.length, `at ${come}`).toBeGreaterThan(0);
      expect(filled.filter(({ d }) => /NaN|Infinity/.test(d))).toEqual([]);
    }
    // In the end it lies there alone, as heavy as it goes on from here.
    expect(filled).toHaveLength(1);
    expect(heavy(filled[0].d)).toBeGreaterThan(LYING * 0.9);
  });
});
