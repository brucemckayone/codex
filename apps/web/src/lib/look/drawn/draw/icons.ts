/**
 * The drawn look's icons, each a few strokes of the pen in a 24 by 24 box, in
 * the colour of the words beside it. Drawn once, when first asked for.
 */
import { arc, flat, type PenOptions, type Point, stroke, thru } from './pen';

const round = (n: number) => Math.round(n * 100) / 100;
const pen = (points: readonly Point[], options?: PenOptions) =>
  stroke(points, { w: 1.75, swell: 0.28, taper: 0.08, every: 7, ...options });
const line = (a: Point, b: Point, seed: number) =>
  pen(flat([a, b], 5), { seed });
const outline = (points: readonly Point[]) =>
  `M${points.map((q) => `${round(q[0])} ${round(q[1])}`).join('L')}Z`;
const dot = (x: number, y: number, r: number, seed = 1) =>
  outline(arc(x, y, r, 0, 1, { seed, wobble: 0.07, n: 14 }));

/** An open ring with a hook at its end: the other way round for `on`. */
function turned(on: boolean): string[] {
  const side = (points: readonly Point[]): Point[] =>
    points.map(([x, y]) => [on ? 24 - x : x, y]);
  return [
    pen(side(arc(12, 12.6, 7.9, -0.09, 0.8, { seed: 4, n: 60 })), { seed: 4 }),
    pen(
      side(
        thru(
          [
            [11.2, 1.9],
            [8.1, 5],
            [11.5, 8.2],
          ],
          5
        )
      ),
      { seed: 6 }
    ),
  ];
}
const horn = () =>
  pen(
    flat(
      [
        [4, 9.4],
        [7.6, 9.3],
        [12.2, 5.2],
        [12.1, 18.9],
        [7.5, 14.8],
        [4, 14.7],
        [4, 9.4],
      ],
      5
    ),
    { seed: 3, w: 1.6 }
  );
/** A wide frame, its two arrows pointing out, or in. */
function wide(inward: boolean): string[] {
  const [left, right] = inward ? [6.5, 17.5] : [9.1, 14.9];
  const tip = inward ? 2.6 : -2.6;
  const arrow = (x: number, by: number, seed: number) =>
    pen(
      thru(
        [
          [x, 9.5],
          [x + by, 12],
          [x, 14.6],
        ],
        4
      ),
      { seed, w: 1.6 }
    );
  return [
    pen(
      flat(
        [
          [2.6, 6.6],
          [21.4, 6.4],
          [21.3, 17.5],
          [2.7, 17.6],
          [2.6, 6.6],
        ],
        5
      ),
      { seed: 2, w: 1.6 }
    ),
    arrow(left, tip, 3),
    arrow(right, -tip, 6),
  ];
}
/** The four corners of a screen, open to it or turned in. */
const corners = (open: boolean): string[] =>
  (
    [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ] as const
  ).map(([x, y], i) => {
    const at = (a: number, b: number): Point => [12 - x * a, 12 - y * b];
    return pen(
      flat(
        open
          ? [at(7.6, 3.4), at(7.7, 7.6), at(3.4, 7.7)]
          : [at(3.2, 7.7), at(3.1, 3.2), at(7.7, 3.1)],
        4
      ),
      { seed: i + 2 }
    );
  });

const DRAW = {
  home: () => [
    pen(
      thru(
        [
          [3.4, 11.9],
          [7.6, 8],
          [12, 3.9],
          [16.6, 8.2],
          [20.7, 12],
        ],
        6
      ),
      { seed: 2 }
    ),
    pen(
      flat([
        [5.9, 10.6],
        [5.8, 20.1],
        [18.3, 20],
        [18.1, 10.4],
      ]),
      { seed: 5 }
    ),
    pen(arc(12, 20, 3.5, -0.25, 0.25, { n: 40 }), { seed: 3 }),
  ],
  explore: () => [
    pen(arc(12, 12, 8.6, 0.02, 1.01, { seed: 4 }), { seed: 4 }),
    `M15.9 8.1L13.4 13.5L8 15.9L10.5 10.4ZM12 11A1 1 0 1 0 12 13A1 1 0 1 0 12 11Z`,
  ],
  portals: () => [
    pen(
      [
        ...flat([
          [4, 20.4],
          [4.1, 12],
        ]),
        ...arc(12, 12, 7.9, -0.25, 0.25, { n: 60, wobble: 0.012 }),
        ...flat([
          [19.9, 12],
          [20, 20.4],
        ]),
      ],
      { seed: 7 }
    ),
    pen(
      [
        ...flat([
          [7.9, 20.4],
          [8, 13],
        ]),
        ...arc(12, 13, 4, -0.25, 0.25, { n: 50, wobble: 0.02 }),
        ...flat([
          [16, 13],
          [16.1, 20.4],
        ]),
      ],
      { seed: 9, w: 1.5 }
    ),
    pen(
      flat([
        [12, 14.2],
        [12, 20.4],
      ]),
      { seed: 2, w: 1.9 }
    ),
  ],
  // A portal that is yours: the same arch, inked in, with its doorway open. An
  // outline is not yet, filled is yours, as Save and Saved.
  yours: () => [
    `M${[[3.6, 20.7], [3.8, 12.2], ...arc(12, 12, 8.2, -0.25, 0.25, { n: 60, wobble: 0.014, seed: 3 }), [20.2, 12.2], [20.4, 20.6], [15.4, 20.7], [15.2, 14.6], ...arc(12, 14.4, 3.2, -0.25, 0.25, { n: 40, wobble: 0.03, seed: 5 }).reverse(), [8.8, 14.6], [8.7, 20.7]].map((q) => `${round(q[0])} ${round(q[1])}`).join('L')}Z`,
  ],
  library: () => [
    pen(
      flat([
        [4.6, 4.4],
        [4.7, 20.2],
      ]),
      { seed: 3, w: 2 }
    ),
    pen(
      flat([
        [8.9, 4.2],
        [8.8, 20.2],
      ]),
      { seed: 6, w: 2 }
    ),
    pen(
      flat([
        [13, 5],
        [19.6, 19.6],
      ]),
      { seed: 8, w: 2 }
    ),
    pen(
      flat([
        [3.4, 20.4],
        [20.8, 20.3],
      ]),
      { seed: 1, w: 1.4 }
    ),
  ],
  you: () => [
    pen(arc(12, 8, 3.9, 0.02, 1.02, { seed: 3 }), { seed: 3 }),
    pen(
      thru(
        [
          [4.6, 20.4],
          [5.6, 16.6],
          [8.6, 14.5],
          [12, 14],
          [15.5, 14.5],
          [18.5, 16.7],
          [19.4, 20.4],
        ],
        5
      ),
      { seed: 6 }
    ),
  ],
  // The Studio: a pencil, the place where things are made.
  studio: () => [
    pen(
      flat([
        [16.1, 3.9],
        [20.2, 7.9],
        [8.4, 19.5],
        [3.8, 20.4],
        [4.8, 15.6],
        [16.1, 3.9],
      ]),
      { seed: 6 }
    ),
    pen(
      flat(
        [
          [13.3, 6.8],
          [17.3, 10.8],
        ],
        4
      ),
      { seed: 3, w: 1.6 }
    ),
  ],
  search: () => [
    pen(arc(10.4, 10.4, 6.4, 0.38, 1.38, { seed: 2 }), { seed: 2, w: 1.9 }),
    pen(
      flat([
        [15.1, 15.2],
        [20.6, 20.7],
      ]),
      { seed: 5, w: 2.4 }
    ),
  ],
  membership: () => [
    pen(arc(12, 12, 8.8, 0.05, 1.02, { seed: 5, wobble: 0.03 }), { seed: 5 }),
    pen(arc(12, 12, 5.6, 0.4, 1.36, { seed: 8, wobble: 0.05 }), {
      seed: 8,
      w: 1.5,
    }),
    pen(arc(12, 12, 2.4, 0.7, 1.6, { seed: 2, wobble: 0.08 }), {
      seed: 2,
      w: 1.5,
    }),
  ],
  play: () => [
    'M7.6 4.6C7.8 4.1 8.4 4.1 8.8 4.4C12 6.6 15.6 8.9 18.9 11.2C19.6 11.7 19.6 12.4 18.9 12.9C15.6 15.1 12.2 17.4 8.9 19.7C8.4 20 7.7 19.9 7.6 19.3C7.3 14.4 7.4 9.5 7.6 4.6Z',
  ],
  pause: () => [
    'M7.2 4.7C8.3 4.4 9.3 4.5 9.9 4.8C10.1 9.6 10.1 14.4 9.8 19.3C9 19.6 8 19.6 7.1 19.3C6.8 14.4 6.9 9.5 7.2 4.7Z',
    'M14.3 4.6C15.3 4.4 16.2 4.5 16.9 4.8C17.2 9.6 17.1 14.5 16.8 19.3C15.9 19.6 15 19.5 14.2 19.2C14 14.4 14 9.5 14.3 4.6Z',
  ],
  next: () => [
    line([3.6, 6.1], [19.6, 5.9], 2),
    line([3.7, 11.6], [14.4, 11.8], 5),
    line([3.6, 17.3], [10.6, 17.2], 7),
    line([17.4, 12.8], [17.5, 21], 3),
    line([13.4, 17], [21.5, 16.9], 6),
  ],
  // ── The player's own ──
  /** Fifteen seconds back, and on: the number stands inside. */
  back: () => turned(false),
  on: () => turned(true),
  /** What waits to play. */
  list: () => [
    line([3.6, 6.1], [19.6, 5.9], 2),
    line([3.7, 11.6], [15.4, 11.8], 5),
    line([3.6, 17.3], [11.2, 17.2], 7),
    'M15.6 14.1C15.8 13.7 16.2 13.7 16.6 13.9L21 16.9C21.4 17.2 21.4 17.6 21 17.9L16.7 20.7C16.2 21 15.8 20.9 15.7 20.4Z',
  ],
  sound: () => [
    horn(),
    pen(arc(12.4, 12, 4.1, 0.09, 0.41, { n: 60, seed: 2 }), { seed: 2 }),
    pen(arc(12.4, 12, 7.9, 0.1, 0.4, { n: 60, seed: 5 }), { seed: 5 }),
  ],
  mute: () => [
    horn(),
    line([15.6, 9.3], [20.8, 14.8], 4),
    line([20.7, 9.2], [15.5, 14.9], 7),
  ],
  /** Speed and picture. */
  tune: () =>
    (
      [
        [6, 15.4, 2],
        [12, 7.8, 5],
        [18, 13.2, 8],
      ] as const
    ).flatMap(([y, x, seed]) => [
      pen(
        flat(
          [
            [3.6, y + 0.1],
            [20.4, y - 0.1],
          ],
          5
        ),
        { seed, w: 1.5 }
      ),
      dot(x, y, 2.3, seed),
    ]),
  /** The film as wide as the page, and back. */
  cinema: () => wide(false),
  cinemaOff: () => wide(true),
  /** The whole screen, and back. */
  full: () => corners(true),
  fullOff: () => corners(false),
  up: () => [
    pen(
      thru(
        [
          [4.8, 15],
          [8.5, 11.6],
          [12, 8.2],
          [15.6, 11.7],
          [19.3, 15.1],
        ],
        5
      ),
      { seed: 5, w: 2 }
    ),
  ],
  /** One line that parts into two: from one to others. */
  share: () => [
    pen(
      thru(
        [
          [2.8, 12.3],
          [6.4, 12.1],
          [10, 10.7],
          [13.6, 8],
          [17.6, 5.6],
        ],
        5
      ),
      { seed: 3, w: 2 }
    ),
    pen(
      thru(
        [
          [7.4, 12.2],
          [10.6, 13.6],
          [13.8, 16.2],
          [17.7, 18.5],
        ],
        5
      ),
      { seed: 6, w: 1.9 }
    ),
    dot(19.6, 5, 2.1, 1),
    dot(19.7, 19, 2.1, 4),
  ],
  check: () => [
    pen(
      thru(
        [
          [4.4, 12.8],
          [7.4, 15.2],
          [9.7, 18.4],
          [13.2, 11.6],
          [20, 5],
        ],
        6
      ),
      { seed: 4, w: 2.4, swell: 0.4 }
    ),
  ],
  more: () => [
    dot(5.4, 12, 1.55, 1),
    dot(12.1, 12.1, 1.6, 3),
    dot(18.7, 11.9, 1.5, 5),
  ],
  left: () => [
    pen(
      thru(
        [
          [14.8, 4.8],
          [11.4, 8.6],
          [8, 12.1],
          [11.6, 15.6],
          [15, 19.4],
        ],
        5
      ),
      { seed: 3, w: 2 }
    ),
  ],
  right: () => [
    pen(
      thru(
        [
          [9.1, 4.8],
          [12.6, 8.5],
          [16, 12],
          [12.4, 15.7],
          [9, 19.4],
        ],
        5
      ),
      { seed: 5, w: 2 }
    ),
  ],
  down: () => [
    pen(
      thru(
        [
          [4.8, 9],
          [8.5, 12.4],
          [12, 15.8],
          [15.6, 12.3],
          [19.3, 8.9],
        ],
        5
      ),
      { seed: 5, w: 2 }
    ),
  ],
  close: () => [
    pen(
      flat([
        [5.4, 5.6],
        [18.6, 18.5],
      ]),
      { seed: 3, w: 2 }
    ),
    pen(
      flat([
        [18.5, 5.4],
        [5.5, 18.7],
      ]),
      { seed: 6, w: 2 }
    ),
  ],
  fold: () => [
    pen(
      flat([
        [3.8, 5],
        [20.3, 4.8],
        [20.2, 19.2],
        [3.9, 19.3],
        [3.8, 5],
      ]),
      { seed: 2, w: 1.5 }
    ),
    pen(
      flat([
        [9.4, 5],
        [9.3, 19.2],
      ]),
      { seed: 5, w: 1.5 }
    ),
  ],
  save: () => [
    pen(
      flat([
        [6.3, 20.2],
        [6.2, 4.2],
        [17.8, 4.1],
        [17.8, 20.3],
        [12, 15.6],
        [6.3, 20.2],
      ]),
      { seed: 4 }
    ),
  ],
  saved: () => [
    'M6.2 4.2C10 3.9 14 3.9 17.8 4.1C18 9.5 18 14.9 17.9 20.3C15.9 18.8 14 17.2 12 15.6C10.1 17.1 8.2 18.7 6.2 20.2C6 14.9 6 9.5 6.2 4.2Z',
  ],
  moon: () => [
    pen(
      thru(
        [
          [14.4, 3.7],
          [9.8, 5.2],
          [6.7, 9.2],
          [6.5, 14],
          [9.4, 18.4],
          [14.2, 20.2],
          [19.2, 18.3],
          [15.4, 16.8],
          [12.9, 13.4],
          [12.4, 8.6],
          [14.4, 3.7],
        ],
        5
      ),
      { seed: 3 }
    ),
  ],
  sun: () => [
    pen(arc(12, 12, 4.1, 0.03, 1.02, { seed: 2 }), { seed: 2 }),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const a = (i / 8) * Math.PI * 2 + 0.06,
        c = Math.cos(a),
        s = Math.sin(a);
      return pen(
        flat(
          [
            [12 + c * 6.6, 12 + s * 6.6],
            [12 + c * 9.6, 12 + s * 9.6],
          ],
          3
        ),
        { seed: i, w: 1.6 }
      );
    }),
  ],
  out: () => [
    pen(
      flat([
        [11, 4.3],
        [4.4, 4.2],
        [4.3, 19.9],
        [11, 19.8],
      ]),
      { seed: 3 }
    ),
    pen(
      flat([
        [9.4, 12],
        [20, 12.1],
      ]),
      { seed: 2 }
    ),
    pen(
      thru(
        [
          [16.2, 7.8],
          [18.4, 10],
          [20.4, 12.1],
          [18.3, 14.3],
          [16.1, 16.4],
        ],
        4
      ),
      { seed: 4 }
    ),
  ],
  film: () => [
    pen(
      flat([
        [3.6, 6],
        [20.4, 5.8],
        [20.3, 18.2],
        [3.7, 18.3],
        [3.6, 6],
      ]),
      { seed: 2, w: 1.5 }
    ),
    'M10 9C10.1 8.7 10.4 8.7 10.7 8.9L14.7 11.6C15.1 11.9 15.1 12.3 14.7 12.6L10.7 15.2C10.4 15.4 10 15.3 10 15Z',
  ],
  recording: () => [
    pen(arc(12, 12, 8.4, 0.05, 0.97, { seed: 5 }), { seed: 5, w: 1.5 }),
    pen(arc(12, 12, 4.7, 0.5, 1.4, { seed: 8 }), { seed: 8, w: 1.5 }),
    dot(12, 12, 1.6),
  ],
  // The kinds without their words, on the dock once it has drawn in.
  all: () =>
    [
      [4.3, 4.4],
      [13.6, 4.2],
      [4.2, 13.7],
      [13.8, 13.6],
    ].map(([x, y], i) =>
      pen(
        flat(
          [
            [x, y],
            [x + 6.2, y + (i % 2 ? 0.2 : -0.1)],
            [x + 6.1, y + 6.1],
            [x + 0.1, y + 6.2],
            [x, y],
          ],
          4
        ),
        { seed: i * 3 + 2, w: 1.7 }
      )
    ),
  listen: () => [
    pen(
      thru(
        [
          [4.2, 15.6],
          [4.3, 11.2],
          [6.6, 6.7],
          [12, 4.5],
          [17.5, 6.8],
          [19.7, 11.3],
          [19.8, 15.6],
        ],
        8
      ),
      { seed: 4, w: 1.9 }
    ),
    'M3.4 14.6C4.4 13.6 6.2 13.5 7.4 14.1C7.8 16 7.8 18 7.3 19.9C6 20.4 4.4 20.2 3.5 19.2C3 17.7 3 16.1 3.4 14.6Z',
    'M20.6 14.6C19.6 13.6 17.8 13.5 16.6 14.1C16.2 16 16.2 18 16.7 19.9C18 20.4 19.6 20.2 20.5 19.2C21 17.7 21 16.1 20.6 14.6Z',
  ],
  read: () => [
    pen(
      thru(
        [
          [12, 6.4],
          [9.4, 4.9],
          [6.4, 4.5],
          [3.6, 5],
        ],
        5
      ),
      { seed: 2, w: 1.5 }
    ),
    pen(
      flat([
        [3.6, 5],
        [3.7, 18.4],
      ]),
      { seed: 6, w: 1.5 }
    ),
    pen(
      thru(
        [
          [3.7, 18.4],
          [6.6, 18],
          [9.5, 18.5],
          [12, 20],
        ],
        5
      ),
      { seed: 4, w: 1.5 }
    ),
    pen(
      thru(
        [
          [12, 6.4],
          [14.6, 4.9],
          [17.6, 4.5],
          [20.4, 5],
        ],
        5
      ),
      { seed: 3, w: 1.5 }
    ),
    pen(
      flat([
        [20.4, 5],
        [20.3, 18.4],
      ]),
      { seed: 7, w: 1.5 }
    ),
    pen(
      thru(
        [
          [20.3, 18.4],
          [17.4, 18],
          [14.5, 18.5],
          [12, 20],
        ],
        5
      ),
      { seed: 5, w: 1.5 }
    ),
    pen(
      flat([
        [12, 6.4],
        [12, 20],
      ]),
      { seed: 9, w: 1.4 }
    ),
  ],
} satisfies Record<string, () => string[]>;

export type IconName = keyof typeof DRAW;

const drawn: Partial<Record<IconName, string>> = {};

/** The `d` of an icon. */
export function iconPath(name: IconName): string {
  drawn[name] ??= DRAW[name]().join('');
  return drawn[name];
}
