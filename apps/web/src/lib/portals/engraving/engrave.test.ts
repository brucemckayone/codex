// @vitest-environment node

/**
 * A cover's engraving is the prototype's (`front/tools/engrave.mjs`), number
 * for number: the owner chose that drawing, and the covers already drawn with
 * it stand beside the ones drawn here. `__fixtures__/engraved.json` was made
 * by that tool from the picture below: each tile's ink and colour, averaged.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import engraved from './__fixtures__/engraved.json';
import { type EngravingInks, engrave, type Rgb } from './engrave';

const [WIDTH, HEIGHT, TILE] = [312, 208, 8];
const INKS: Record<'paper' | 'dark', EngravingInks> = {
  paper: { bare: [244, 232, 210], line: [168, 13, 20], deep: [58, 8, 12] },
  dark: { bare: [26, 3, 4], line: [214, 74, 52], deep: [255, 214, 160] },
};

function picture(colour: (u: number, v: number) => Rgb) {
  const rgb = new Uint8Array(WIDTH * HEIGHT * 3);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      rgb.set(colour(x / WIDTH, y / HEIGHT), (y * WIDTH + x) * 3);
    }
  }
  return rgb;
}
/** Hills: every light from black to white, and a colour in each. */
const HILLS = picture((u, v) => [
  255 * (0.5 + 0.5 * Math.sin(u * 9) * Math.cos(v * 7)),
  200 * u,
  255 * v,
]);

/** Each tile's mean ink, then its mean colour. */
function tiles(rgba: ArrayLike<number>): number[] {
  const ink: number[] = [];
  const colour: number[] = [];
  for (let top = 0; top < HEIGHT; top += TILE) {
    for (let left = 0; left < WIDTH; left += TILE) {
      let [a, c] = [0, 0];
      for (let y = top; y < top + TILE; y++) {
        for (let x = left; x < left + TILE; x++) {
          const i = (y * WIDTH + x) * 4;
          a += rgba[i + 3];
          c += rgba[i] + rgba[i + 1] + rgba[i + 2];
        }
      }
      ink.push(Math.round(a / TILE ** 2));
      colour.push(Math.round(c / 3 / TILE ** 2));
    }
  }
  return [...ink, ...colour];
}
const inkOf = (rgba: ArrayLike<number>) =>
  tiles(rgba).slice(0, (WIDTH / TILE) * (HEIGHT / TILE));

describe.each(['paper', 'dark'] as const)('engraved for %s', (ground) => {
  const drawn = engrave(HILLS, WIDTH, HEIGHT, { ground, inks: INKS[ground] });

  it("is the prototype's drawing", () => {
    const wanted = [...Buffer.from(engraved[ground], 'base64')];
    const got = tiles(drawn);
    expect(got).toHaveLength(wanted.length);
    // One either way: another processor may round a sine's last digit.
    const off = got.filter((n, i) => Math.abs(n - wanted[i]) > 1);
    expect(off).toEqual([]);
  });

  it('is the same size, as a canvas takes it, on a clear ground', () => {
    expect(drawn).toBeInstanceOf(Uint8ClampedArray);
    expect(drawn).toHaveLength(WIDTH * HEIGHT * 4);
    const ink = inkOf(drawn);
    // Nothing in the corners, and lines with clear ground between them.
    expect(ink[0]).toBe(0);
    expect(ink.at(-1)).toBe(0);
    expect(Math.max(...ink)).toBeGreaterThan(150);
    expect(
      drawn.filter((n, i) => i % 4 === 3 && n === 0).length
    ).toBeGreaterThan(WIDTH * HEIGHT * 0.2);
  });

  it('is drawn in the inks it is given, and nothing between others', () => {
    const inks: EngravingInks = {
      bare: [0, 0, 0],
      line: [10, 200, 30],
      deep: [90, 120, 40],
    };
    const again = engrave(HILLS, WIDTH, HEIGHT, { ground, inks });
    for (const k of [0, 1, 2]) {
      const low = Math.min(inks.line[k], inks.deep[k]);
      const high = Math.max(inks.line[k], inks.deep[k]);
      const outside = again.filter(
        (n, i) => i % 4 === k && (n < low - 1 || n > high)
      );
      expect(outside).toHaveLength(0);
    }
    // The inks change the colour and never the lines.
    expect(again.filter((_, i) => i % 4 === 3)).toEqual(
      drawn.filter((_, i) => i % 4 === 3)
    );
  });
});

describe('any picture', () => {
  it('has more ink on paper where it is darker, and on a dark ground where it is lighter', () => {
    const across = picture((u) => [255 * u, 255 * u, 255 * u]);
    const middle = (ground: 'paper' | 'dark') => {
      const ink = inkOf(
        engrave(across, WIDTH, HEIGHT, { ground, inks: INKS[ground] })
      );
      const row = ink.slice(39 * 13, 39 * 14);
      return { left: row[8], right: row[30] };
    };
    const paper = middle('paper');
    const dark = middle('dark');
    expect(paper.left).toBeGreaterThan(paper.right + 50);
    expect(dark.right).toBeGreaterThan(dark.left + 50);
  });

  it('that is mostly white keeps a hairline in the white, on paper', () => {
    const spot = picture((u, v) => {
      const light = Math.hypot(u - 0.5, v - 0.5) < 0.15 ? 40 : 250;
      return [light, light, light];
    });
    const ink = inkOf(
      engrave(spot, WIDTH, HEIGHT, { ground: 'paper', inks: INKS.paper })
    );
    // The whole white part, edges aside: a tile alone can fall between lines.
    const white = ink.filter((_, tile) => {
      const [column, row] = [tile % 39, Math.floor(tile / 39)];
      const far = Math.hypot((column + 0.5) / 39 - 0.5, (row + 0.5) / 26 - 0.5);
      return far > 0.25 && column > 2 && column < 36 && row > 1 && row < 24;
    });
    const mean = white.reduce((sum, n) => sum + n, 0) / white.length;
    expect(mean).toBeGreaterThan(2);
    expect(Math.max(...white)).toBeLessThan(80);
  });
});

it('imports nothing, so a web worker can run it', () => {
  const source = readFileSync(join(import.meta.dirname, 'engrave.ts'), 'utf8');
  expect(source).not.toMatch(/^\s*import\b|\bimport\(|require\(/m);
  expect(source).not.toMatch(/\b(document|window|process|Buffer)\b/);
});
