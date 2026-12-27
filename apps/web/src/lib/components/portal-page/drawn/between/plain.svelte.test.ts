/** "Between" without a graphics card: the same stone in the same light. */
import { afterEach, expect, it, vi } from 'vitest';
import { bringCanvas } from '../__fixtures__/canvas';
import { MARROW } from '../brand';
import { hex } from '../colour';
import { betweenColours } from './colours';
import { makePlain } from './plain';
import type { CutRow, Seen } from './slabs';
import type { Painted } from './view';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const colours = betweenColours(MARROW);
const at = (x: number, y: number): Seen => [x, y, 1];
const rows: CutRow[] = [0, 900].map((y) => ({
  v: 450 - y,
  k: 1,
  FL: at(0, y),
  FR: at(900, y),
  BL: at(100, y),
  BR: at(800, y),
}));
/** What the place the light comes from is filled with, for a gap that is so much of the page. */
function lightOf(full: number): number[] {
  bringCanvas({ webgl: false });
  const canvas = document.createElement('canvas');
  const view = makePlain(canvas, colours, () => {});
  const skin = { tone: 0.92, full };
  view?.size(1440, 900, 1);
  view?.draw(
    [
      {
        shape: { kind: 'light', slab: 1, left: {}, rows },
        skin,
        before: skin,
        hue: 0,
        power: 1,
      },
    ] as unknown as Painted[],
    { W: 1440, H: 900, L: 900, F: 1000, vx: 0, turned: 0 },
    () => 1
  );
  const filled = String(canvas.getContext('2d')?.fillStyle);
  return [1, 3, 5].map((i) => Number.parseInt(filled.slice(i, i + 2), 16));
}
const cream = [1, 3, 5].map((i) =>
  Number.parseInt(hex(colours.face).slice(i, i + 2), 16)
);

it('has the price on the brand’s own cream, not on white', () => {
  const seen = lightOf(1);
  for (const [i, v] of seen.entries())
    expect(Math.abs(v - cream[i])).toBeLessThan(9);
  // A narrow gap is brighter than the stone round it: there it is light.
  expect(lightOf(0)[2]).toBeGreaterThan(seen[2] + 8);
});
