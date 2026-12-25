/**
 * The mark as a map a shader can stand in: for each place, how far it is from
 * the line's edge (less than nothing: in the ink), how far along the line it
 * is there, and half the line's width. Made from the traced line alone, in a
 * few milliseconds, so there is no picture to fetch.
 */
import { clamp } from '../../draw/pen';
import { LINE, type Pen, SQUARE } from './line';

export interface Field {
  /** Four numbers a place, the bottom row first, as WebGL has it. */
  map: Float32Array;
  size: number;
  /** The middle of the mark, 0 to 1, from the bottom left. */
  eye: [number, number];
}

/** What is asked for past the line's edge: beyond it, it is simply far. */
const ROUND = 7;
const FAR = 0.1;

export function fieldOf(size = 384): Field {
  const map = new Float32Array(size * size * 4);
  for (let i = 0; i < map.length; i += 4) {
    map[i] = FAR;
    map[i + 1] = 9;
    map[i + 2] = 1.5 / size;
    map[i + 3] = 1;
  }
  const k = size / SQUARE;
  for (let i = 1; i < LINE.length; i++) {
    const to = LINE[i] as Pen;
    // Where the pen was put down there is no line from the one before.
    const from = to.lifted ? to : (LINE[i - 1] as Pen);
    draw(map, size, k, from, to);
  }
  const { x, y } = LINE[0] as Pen;
  return { map, size, eye: [x / SQUARE, 1 - y / SQUARE] };
}

function draw(
  map: Float32Array,
  size: number,
  k: number,
  from: Pen,
  to: Pen
): void {
  const [ax, ay, bx, by] = [from.x * k, from.y * k, to.x * k, to.y * k];
  const [dx, dy] = [bx - ax, by - ay];
  const long = dx * dx + dy * dy || 1;
  const reach = Math.max(from.half, to.half) * k + ROUND;
  const low = (n: number) => Math.max(0, Math.floor(n - reach));
  const high = (n: number) => Math.min(size - 1, Math.ceil(n + reach));
  for (let y = low(Math.min(ay, by)); y <= high(Math.max(ay, by)); y++) {
    for (let x = low(Math.min(ax, bx)); x <= high(Math.max(ax, bx)); x++) {
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / long);
      const half = (from.half + (to.half - from.half) * t) * k;
      const edge = (Math.hypot(x - ax - dx * t, y - ay - dy * t) - half) / size;
      const at = ((size - 1 - y) * size + x) * 4;
      if (edge >= (map[at] ?? 0)) continue;
      map[at] = edge;
      map[at + 1] = from.along + (to.along - from.along) * t;
      map[at + 2] = Math.max(half, 1.5) / size;
    }
  }
}

/** How far along the nearest ink is, within `reach` places of there; null for none. */
export function alongAt(
  { map, size }: Field,
  u: number,
  v: number,
  reach: number
): number | null {
  const cx = Math.round(u * size);
  const cy = Math.round(v * size);
  const r = Math.ceil(reach);
  let best: number | null = null;
  let near = r * r + 1;
  for (let y = Math.max(0, cy - r); y <= Math.min(size - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(size - 1, cx + r); x++) {
      const far = (x - cx) ** 2 + (y - cy) ** 2;
      if (far >= near) continue;
      const at = (y * size + x) * 4;
      if ((map[at] ?? 1) > 0) continue;
      near = far;
      best = map[at + 1] ?? null;
    }
  }
  return best === null ? null : clamp(best);
}
