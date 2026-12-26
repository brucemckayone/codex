/**
 * The paper itself. The tone of parchment is never quite even, and there is a
 * trace of fibre in it. A cool paper is smooth, and has none of this. One
 * tile, that repeats without a seam: the page wears it, and the turn is
 * painted on the same (`dawn.ts`).
 */
import { lch, rgb } from '../colour';
import { clamp, mix } from './lines';

/** As wide as it is tall. */
const TILE = 640;
const COARSE = 256;
const FIBRES = 34;

const chance = (i: number, j: number, n: number, seed: number): number => {
  const v =
    Math.sin(
      (((i % n) + n) % n) * 127.1 + (((j % n) + n) % n) * 311.7 + seed * 74.7
    ) * 43758.5453;
  return v - Math.floor(v);
};
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Meets itself at the edges: n blots across. */
function blots(u: number, v: number, n: number, seed: number): number {
  const i = Math.floor(u * n);
  const j = Math.floor(v * n);
  const f = smooth(u * n - i);
  return mix(
    mix(chance(i, j, n, seed), chance(i + 1, j, n, seed), f),
    mix(chance(i, j + 1, n, seed), chance(i + 1, j + 1, n, seed), f),
    smooth(v * n - j)
  );
}

/** Null for a paper that is smooth, and where nothing can be painted. */
export function parchment(paper: string): HTMLCanvasElement | null {
  const [light, colourful] = lch(rgb(paper));
  const much = clamp(colourful / 0.032) * clamp((light - 0.8) / 0.1);
  if (much < 0.3) return null;
  const [r, g, b] = [1, 3, 5].map((at) =>
    Number.parseInt(paper.slice(at, at + 2), 16)
  );
  const sheet = document.createElement('canvas');
  const coarse = document.createElement('canvas');
  sheet.width = sheet.height = TILE;
  coarse.width = coarse.height = COARSE;
  const c = sheet.getContext('2d');
  const small = coarse.getContext('2d');
  if (!c || !small) return null;

  const tone = small.createImageData(COARSE, COARSE);
  for (let i = 0; i < COARSE; i++)
    for (let j = 0; j < COARSE; j++) {
      const u = j / COARSE;
      const v = i / COARSE;
      const n =
        0.5 * blots(u, v, 3, 1) +
        0.32 * blots(u, v, 7, 2) +
        0.18 * blots(u, v, 19, 3);
      const k = (n - 0.44) * 0.058 * much;
      tone.data.set(
        [r * (1 - k * 0.72), g * (1 - k), b * (1 - k * 1.45), 255],
        (i * COARSE + j) * 4
      );
    }
  small.putImageData(tone, 0, 0);
  c.fillStyle = paper;
  c.fillRect(0, 0, TILE, TILE);
  c.imageSmoothingQuality = 'high';
  // Its neighbours too, so that what is smoothed at an edge meets.
  for (const x of [-TILE, 0, TILE])
    for (const y of [-TILE, 0, TILE]) c.drawImage(coarse, x, y, TILE, TILE);

  c.lineWidth = 0.8;
  c.strokeStyle = `rgb(${Math.round(r * 0.72)} ${Math.round(g * 0.62)} ${Math.round(b * 0.5)} / ${(0.1 * much).toFixed(3)})`;
  for (let i = 0; i < FIBRES; i++) {
    const x = 30 + chance(i, 1, 99, 5) * (TILE - 60);
    const y = 30 + chance(i, 2, 99, 6) * (TILE - 60);
    const way = chance(i, 3, 99, 7) * 6.3;
    const long = 7 + chance(i, 4, 99, 8) * 16;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(
      x + Math.cos(way) * long * 0.5 + 3,
      y + Math.sin(way) * long * 0.5 - 3,
      x + Math.cos(way) * long,
      y + Math.sin(way) * long
    );
    c.stroke();
  }
  return sheet;
}
