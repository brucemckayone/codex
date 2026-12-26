/**
 * A photograph drawn as lines, on a canvas that takes everything and shows
 * nothing. jsdom has none, so everywhere else this work stops before it has
 * begun, and an error in it is seen by nobody (26 December 2026).
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MARROW } from '../brand';
import { gatheringColours } from './colours';
import { type Engraving, engrave } from './engrave';
import type { PictureRole } from './scene';

const ROLES: Record<PictureRole, true> = {
  cross: true,
  down: true,
  deep: true,
  return: true,
  guide: true,
  day: true,
};
const colours = gatheringColours(MARROW);
let pressed = 0;
let printed = 0;

beforeEach(() => {
  pressed = 0;
  printed = 0;
  const context = {
    scale() {},
    beginPath() {},
    closePath() {},
    moveTo: numbers,
    lineTo: numbers,
    quadraticCurveTo: numbers,
    fill: () => pressed++,
    stroke: () => pressed++,
    fillRect: numbers,
    drawImage(_: unknown, ...where: number[]) {
      numbers(...where);
      printed++;
    },
    createLinearGradient: () => ({ addColorStop() {} }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => i % 251),
    }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D & WebGL2RenderingContext
  );
  vi.stubGlobal('fetch', async () => ({ ok: true, blob: async () => null }));
  vi.stubGlobal('createImageBitmap', async () => ({
    width: 800,
    height: 600,
    close() {},
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
/** What is drawn has to be somewhere. */
function numbers(...all: number[]): void {
  expect(all.filter((value) => !Number.isFinite(value))).toEqual([]);
}
const picture = (role: PictureRole, over: Partial<Engraving>): Engraving => ({
  src: '/a.jpg',
  role,
  w: 300,
  h: 200,
  u: 1,
  phone: false,
  ...over,
});

it.each(
  (Object.keys(ROLES) as PictureRole[]).flatMap((role) =>
    [false, true].map((phone) => ({ role, phone }))
  )
)('is drawn in lines and printed in its own colours: $role, phone $phone', async ({
  role,
  phone,
}) => {
  const canvas = document.createElement('canvas');
  const { signal } = new AbortController();
  await engrave(canvas, picture(role, { phone }), colours, signal);
  expect(canvas.width).toBe(300);
  expect(pressed).toBeGreaterThan(0);
  // Once to see how light it is, once for its colours.
  expect(printed).toBe(2);
});

it('leaves only the ground where there is no picture, and nothing where there is no ground', async () => {
  const { signal } = new AbortController();
  const alone = async (role: PictureRole) => {
    pressed = 0;
    const canvas = document.createElement('canvas');
    await engrave(canvas, picture(role, { src: null }), colours, signal);
    return pressed;
  };
  expect(await alone('down')).toBeGreaterThan(0);
  expect(await alone('guide')).toBe(0);
  expect(printed).toBe(0);
});
