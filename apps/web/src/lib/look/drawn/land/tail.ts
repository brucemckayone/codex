/**
 * Where the mark's own line ends, and which way it was going there: the roots
 * go on from it, a little way back inside the stroke, so there is no seam.
 * PURE; ported as it was (`tailOf` in `front/elements/page.js`).
 */
import type { Point } from './boxes';
import { type Field, fieldOf } from './field-of';

/** All as shares of the mark's whole width, from its eye, y up. */
export interface Tail {
  from: Point;
  going: Point;
  tip: Point;
  /** Half the width of the line there. */
  half: number;
}

export function tailOf({ out, n, eye }: Field): Tail {
  const inside = (i: number) => out[i * 4] < 0 && out[i * 4 + 1] < 3;
  const along = (i: number) => out[i * 4 + 1];
  const at = (i: number): Point => [
    ((i % n) + 0.5) / n,
    (Math.floor(i / n) + 0.5) / n,
  ];
  let last = -1;
  for (let i = 0; i < n * n; i++)
    if (inside(i) && (last < 0 || along(i) > along(last))) last = i;
  const tip = at(Math.max(0, last));
  /** The middle of the line a little way back from its end. */
  const back = (from: number, to: number): [number, number, number] => {
    let x = 0;
    let y = 0;
    let count = 0;
    let wide = 0;
    for (let i = 0; i < n * n; i++) {
      if (!inside(i)) continue;
      const far = along(last) - along(i);
      if (far <= from || far >= to) continue;
      const p = at(i);
      if (Math.hypot(p[0] - tip[0], p[1] - tip[1]) >= 0.16) continue;
      x += p[0];
      y += p[1];
      count++;
      wide = Math.max(wide, out[i * 4 + 2]);
    }
    return count ? [x / count, y / count, wide] : [...tip, 0.012];
  };
  const a = back(0.012, 0.022);
  const z = back(0.035, 0.05);
  const long = Math.hypot(a[0] - z[0], a[1] - z[1]) || 1;
  return {
    from: [a[0] - eye[0], a[1] - eye[1]],
    going: [(a[0] - z[0]) / long, (a[1] - z[1]) / long],
    tip: [tip[0] - eye[0], tip[1] - eye[1]],
    half: a[2],
  };
}

/** The mark, for a drawing that hangs from it: the field it stands in, and where its line ends. */
export type Mark = Field & { tail: Tail };

/** Both at once, in a worker: looking for the end of the line goes over every point three times. */
export function markOf(plan: { mask: Uint8Array; n: number }): Mark {
  const field = fieldOf(plan);
  return { ...field, tail: tailOf(field) };
}
