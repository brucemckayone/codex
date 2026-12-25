/**
 * The lines of the opening. One is very near: it comes in over the reader's
 * shoulder, sweeps under the words and runs off, finer and finer, into the
 * distance. It is the one to follow, and it is you. The others are practices:
 * the first of them, and the longest.
 */
import {
  type Course,
  drawn,
  ease,
  hang,
  mix,
  type Point,
  points,
  through,
} from './lines';
import type { Sheet } from './place';

type Heavy = readonly (readonly [share: number, wide: number])[];
/** Its course, or where it is held and how far it hangs; how heavy it is along it; how far it may stray. In the drawing's own numbers. */
type Kind = { heavy: Heavy; life: number } & (
  | { on: readonly Point[] }
  | { from: Point; to: Point; sag: number }
);
const WIDE: readonly Kind[] = [
  {
    on: [
      [-70, 300],
      [60, 520],
      [230, 700],
      [470, 815],
      [760, 862],
      [1040, 842],
      [1290, 762],
      [1490, 650],
    ],
    heavy: [
      [0, 170],
      [0.2, 140],
      [0.5, 60],
      [0.8, 22],
      [1, 13],
    ],
    life: 9,
  },
  {
    from: [-40, 352],
    to: [1480, 316],
    sag: 44,
    heavy: [
      [0, 2.2],
      [1, 2.2],
    ],
    life: 6,
  },
  {
    on: [
      [620, 846],
      [800, 868],
      [1010, 872],
      [1260, 806],
      [1490, 698],
    ],
    heavy: [
      [0, 0.4],
      [0.4, 11],
      [1, 4],
    ],
    life: 5,
  },
];
const PHONE: readonly Kind[] = [
  {
    on: [
      [-52, 286],
      [0, 470],
      [28, 630],
      [92, 752],
      [214, 806],
      [318, 794],
      [414, 716],
    ],
    heavy: [
      [0, 96],
      [0.35, 48],
      [0.7, 20],
      [1, 7],
    ],
    life: 4,
  },
  {
    from: [-14, 206],
    to: [404, 214],
    sag: 26,
    heavy: [
      [0, 1.8],
      [1, 1.8],
    ],
    life: 3,
  },
];

export interface Loose {
  /** Which practice it is, counted through the portal; -1 is you. */
  who: number;
  seed: number;
  P: Course;
  /** Half of how wide it is, at each of its points. */
  half: Float64Array;
}

/** t: how slack they hang, 1 as they are, less as they are drawn up. `lower`: how much further down the words of the opening reach than the drawing had room for. */
export function looseLines(
  { W, phone, u }: Sheet,
  minutes: readonly number[],
  t: number,
  lower: number
): Loose[] {
  const longest = minutes.indexOf(Math.max(...minutes));
  const who = [-1, 0, longest || Math.max(0, minutes.length - 1)];
  const kx = W / (phone ? 390 : 1440);
  const low = (y: number) => y * u + (y > 600 ? lower : 0);
  return (phone ? PHONE : WIDE).slice(0, minutes.length + 1).map((kind, i) => {
    const P = drawn(courseOf(kind), i + 3, kind.life * u);
    return { who: who[i], seed: i + 3, P, half: halves(P, kind.heavy) };
  });

  function courseOf(kind: Kind): Course {
    if ('from' in kind)
      return hang(
        [kind.from[0] * kx, kind.from[1] * u],
        [kind.to[0] * kx, kind.to[1] * u],
        kind.sag * u * t
      );
    const P = through(kind.on.map(([x, y]): Point => [x * kx, low(y)]));
    const e = P.length - 2;
    for (let q = 0; q <= e; q += 2) {
      const taut = mix(P[1], P[e + 1], (P[q] - P[0]) / (P[e] - P[0]));
      P[q + 1] = mix(taut, P[q + 1], 1 - (1 - t) * 0.7);
    }
    return P;
  }
  function halves(P: Course, heavy: Heavy): Float64Array {
    const far = [0];
    for (let q = 1; q < points(P); q++)
      far.push(
        far[q - 1] +
          Math.hypot(P[q * 2] - P[q * 2 - 2], P[q * 2 + 1] - P[q * 2 - 1])
      );
    const all = far[far.length - 1];
    return Float64Array.from(far, (at) => {
      const s = at / all;
      let k = 0;
      while (k < heavy.length - 2 && s > heavy[k + 1][0]) k++;
      const [a, b] = [heavy[k], heavy[k + 1]];
      return (mix(a[1], b[1], ease((s - a[0]) / (b[0] - a[0]))) * u) / 2;
    });
  }
}

/** How far a point is from a line's ink; less than nothing inside it. */
export function away({ P, half }: Loose, [x, y]: Point): number {
  let least = Infinity;
  for (let i = 0; i < points(P); i++)
    least = Math.min(
      least,
      Math.hypot(P[i * 2] - x, P[i * 2 + 1] - y) - half[i]
    );
  return least;
}
