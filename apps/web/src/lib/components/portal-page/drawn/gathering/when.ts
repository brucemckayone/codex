/**
 * When each line moves: from and to, as heights on the page that the foot of
 * the screen has reached. Worked out from where the words landed, not fixed by
 * hand, so it holds at any window and with any words. PURE.
 */
import { type Part, type Sheet, scaled } from './place';
import type { Boxes } from './scene';

export type Times = Readonly<Record<string, readonly [number, number]>>;

export interface WhenOf {
  sheet: Sheet;
  parts: readonly Part[];
  boxes: Boxes;
  /** How far the return stands still while it gets light, and how tall that part is with it. */
  hold: number;
  turn: number;
}

/** How far below the middle of a block its line has come to rest, in screens: the block is whole by then. */
const KEEP = 0.27;

export function timesOf(of: WhenOf): Times {
  const { sheet, parts, boxes, hold, turn } = of;
  const { H, phone } = sheet;
  const { U } = scaled(sheet);
  const { before, whole, low, guide, price, go } = boxes;
  const M: Record<string, readonly [number, number]> = {};
  if (before) M.before = [before.t + H * 0.06, before.b + H * 0.12];
  if (whole) M.whole = [whole.t + H * 0.22, whole.t + H * 0.96];

  for (const it of parts) {
    const { y, h, i, rest } = it;
    const rows = it.tops.map((top, n) => ({
      t: y + top,
      b: y + top + it.heights[n],
    }));
    const settled = (row: { t: number; b: number }) =>
      (row.t + row.b) / 2 + KEEP * H;
    const foot = y + h - rest;
    if (rest) M[`y${i}`] = [foot + H * 0.04, y + h + H * 0.1];
    if (it.way === 'deep') {
      rows.forEach((row, n) => {
        M[`p${i}.${n}`] = [row.t + H * 0.04, row.t + H * 0.42];
      });
      continue;
    }
    if (it.way === 'hold') {
      const end = Math.max(y + it.row, ...rows.map((row) => row.b));
      rows.forEach((_, n) => {
        M[`f${i}.${n}`] = [end + H * 0.06 * n, end + H * (0.26 + 0.05 * n)];
      });
    } else
      rows.forEach((row, n) => {
        M[`f${i}.${n}`] = [row.t - U(24), settled(row)];
      });
    switch (it.way) {
      case 'side':
        M[`x${i}`] = [y - 40, y + h];
        break;
      case 'cross':
        M[`x${i}`] = [y + H * 0.1, y + H * 1.02];
        break;
      case 'sweep':
      case 'hold':
        M[`x${i}`] = [y + H * 0.04, y + (h - rest) * 0.9 + H * 0.1];
        break;
      case 'shore':
        M[`t${it.id}`] = [
          y + it.turn + H * 0.02,
          (rows[0]?.t ?? y + h) + H * 0.12,
        ];
        break;
      case 'fall':
        M[`t${it.id}`] = [
          y + H * 0.02,
          rows[0] ? settled(rows[0]) : y + h * 0.5 + H * 0.3,
        ];
        break;
    }
  }

  if (low) {
    const bend = Math.min(U(phone ? 250 : 430), low.h * 0.72);
    M.low = [low.t, low.b - bend];
    M.lay = [low.b - bend, low.b + H * 0.06];
    if (guide) M.edge = [low.b + 40, guide.b + 4];
  }
  const last = parts[parts.length - 1];
  const back = last?.way === 'return' ? last : null;
  if (back)
    M.dawn = hold
      ? [back.y + H * 0.82, back.y + H + hold * 0.97]
      : [back.y, back.y + 1];
  if (price && last) {
    const end = go ?? { t: price.b - U(100), b: price.b - U(60) };
    M.tail = [back ? back.y + turn : last.y + last.h - H * 0.1, end.t - U(40)];
    M.press = [end.t - U(40), end.b + H * 0.14];
  }
  return M;
}

/** How far each has come, when the foot of the screen is there. With less motion everything is where it belongs. */
export function comeBy(
  times: Times,
  foot: number,
  still: boolean
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [name, [from, to]] of Object.entries(times))
    out[name] = still
      ? 1
      : Math.min(1, Math.max(0, (foot - from) / Math.max(1, to - from)));
  return out;
}
