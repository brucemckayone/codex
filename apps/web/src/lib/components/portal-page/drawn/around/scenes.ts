/**
 * What stands round you at each stop, and where the light is. The story is
 * here and nowhere else. PURE.
 *
 * Near is what has been laid round you. Each stage is one more layer, and none
 * ever leaves. The light is high and cool, and there is less of it the more
 * stands round you, until the last stage brings it back. Every layer keeps one
 * tone: they are seen from above in the overview, one inside the next, and the
 * same ones stand round you at the price.
 *
 * A layer is laid its own way and takes a corner of the screen, never two
 * sides that face each other: that would make lids.
 */
import type { DocStage, WayId } from '$lib/portals/sales/document';
import {
  clamp,
  type Layer,
  lightAt,
  mix,
  N,
  type Point,
  type Ring,
  type Step,
  type Sun,
  smooth,
  TURN,
  type World,
} from './light';
import { type Cut, outside, type Rect, type Run, ring } from './shape';

/** A stop is one thing the page says while everything holds still. */
export type StopKind =
  | 'start'
  | 'plan'
  | 'name'
  | 'work'
  | 'low'
  | 'after'
  | 'guide'
  | 'voices'
  | 'price'
  | 'then'
  | 'faq'
  | 'end';
export interface StopHere {
  kind: StopKind;
  /** Which stage it is about. */
  k?: number;
  /** A photograph lies there. */
  pic: boolean;
  /** Where its words are, about the middle of the screen. `fine`: small red ones. */
  words: (Rect & { fine?: boolean })[];
  /** Its rows: a step is cut in the ground at the top of each. */
  rows: Rect[];
  /** How much more there is to read than the screen holds. */
  over: number;
}
export interface Screen {
  W: number;
  H: number;
  /** Set as a phone's page. */
  tall: boolean;
}
type Stages = readonly Pick<DocStage, 'depth' | 'dawn'>[];

/** The light before it is aimed: where from, in degrees. */
interface Day extends Omit<Sun, 'x' | 'y'> {
  deg: number;
}
export interface Scene {
  on: StopHere;
  /** The middle that everything stands round. */
  c: Point;
  /** It is day here. */
  lit: boolean;
  pic: Layer | null;
  steps: Step[];
  sun: Day;
  /** The last piece, where it waits; and how it stands once it is held over everything. */
  last: Layer & { rest: Ring };
  /** Every layer there is, in one order at every stop, with those that wait. */
  all: Layer[];
}

export const LAYERS = 4;
export const STEPS = 7;
/** Off the screen. */
const OFF = 1500;

export function aim(day: Day): Sun {
  const { deg, ...own } = day;
  const a = (deg * Math.PI) / 180;
  return { ...own, x: Math.cos(a), y: -Math.sin(a) };
}

/* ── The layers ── */
/** What each is made of, going out: the ground's own cream in a warmer shade, the red of the words, that red nearly black, and cream again. */
const TONE = [0.76, 0.86, 0.13, 1.02];
const WARM = [0, 1, 1, 0];
/** Which way each lies. The first goes all round. Each one after takes a corner, and on its other sides has left the screen. */
const WIDE: readonly (readonly Run[])[] = [
  [
    [-14, 150, -0.34],
    [82, 84, -0.3],
    [168, 130, -0.4],
    [258, 84, -0.26],
  ],
  [
    [-74, 150, -0.05],
    [191, 200, 0.1],
    [40, OFF, 0],
    [104, OFF, 0],
  ],
  [
    [67, 150, -0.05],
    [-11, 270, 0.07],
    [150, OFF, 0],
    [240, OFF, 0],
  ],
  [
    [-103, 210, -0.1],
    [84, 215, -0.1],
    [-8, OFF, 0],
    [176, OFF, 0],
  ],
];
const TALL: readonly (readonly Run[])[] = [
  [
    [-12, 12, -0.2],
    [80, 56, -0.7],
    [167, 12, -0.24],
    [257, 56, -0.6],
  ],
  [
    [-70, 84, -0.3],
    [187, 34, 0.1],
    [40, OFF, 0],
    [110, OFF, 0],
  ],
  [
    [74, 100, -0.3],
    [-7, 36, 0.1],
    [150, OFF, 0],
    [236, OFF, 0],
  ],
  [
    [-106, 128, -0.35],
    [81, 150, -0.35],
    [-6, OFF, 0],
    [174, OFF, 0],
  ],
];
/** Where each stage's picture lies, in the gap before its own layer: right, left, right, left. On a phone above or below. */
const GAP: Record<'wide' | 'tall', readonly Point[]> = {
  wide: [
    [-9, 0.12],
    [186, 0.14],
    [8, 0.12],
    [184, 0.12],
  ],
  tall: [
    [-80, 0.3],
    [-96, 0.3],
    [84, 0.3],
    [-98, 0.3],
  ],
};
/** The four as they are seen from above, one inside the next. */
const FROM_ABOVE: readonly (readonly Run[])[] = [
  [
    [-12, 70, 0.3],
    [95, 20, 0.1],
    [170, 70, 0.5],
    [266, 46, 0.2],
  ],
  [
    [-24, 160, 0.3],
    [86, 20, 0.1],
    [150, 170, 0.3],
    [196, 120, 0.2],
    [280, 84, 0.1],
  ],
  [
    [-6, 190, 0.3],
    [44, 260, 0.3],
    [96, 20, 0.1],
    [184, 150, 0.25],
    [262, 116, 0.1],
  ],
  [
    [-20, 330, 0.2],
    [85, 20, 0.12],
    [136, 330, 0.2],
    [197, 330, 0.2],
    [275, 190, 0.1],
  ],
];

/** Which layer a stage is. With more than four stages they stand for the first, the deepest, and those between. */
function slotOf(stages: Stages, k: number): number {
  const n = stages.length;
  if (stages[k].dawn) return LAYERS - 1;
  if (n <= LAYERS) return k;
  return Math.round((k * (LAYERS - 2)) / Math.max(1, n - 2));
}
/** On a phone: is this stage's picture under its name, not over it? */
export const below = (stages: Stages, k: number): boolean =>
  GAP.tall[slotOf(stages, k)][0] > 0;
/** Has the light gone from this stage? With four, from the second on; with many, only from the last few before the turn: nobody should be in the dark for long. */
function isRed(stages: Stages, k: number): boolean {
  const stage = stages[k];
  return (
    !!stage && !stage.dawn && stage.depth > (stages.length > 5 ? 0.84 : 0.31)
  );
}

const further = (r: Ring, by: number): Ring => r.map((v) => v + by);
const nowhere = (at: number): Ring => new Float32Array(N).fill(at);
function boxOf(rects: readonly Rect[]): Rect {
  return {
    l: Math.min(...rects.map((r) => r.l)),
    r: Math.max(...rects.map((r) => r.r)),
    t: Math.min(...rects.map((r) => r.t)),
    b: Math.max(...rects.map((r) => r.b)),
  };
}

/** Lies further off on one side: a picture is there, `a` degrees round. */
interface Aside {
  i: number;
  a: number;
  by: number;
}

export function scenesOf(
  stops: readonly StopHere[],
  stages: Stages,
  screen: Screen
): Scene[] {
  const { W, H, tall } = screen;
  const u = tall ? H / 844 : Math.min(H / 900, W / 1300);
  const size = tall ? 0.6 * u : u;
  const ways = tall ? TALL : WIDE;
  const gaps = tall ? GAP.tall : GAP.wide;
  const heights = [76, 152, 236, 320].map((v) => v * u * (tall ? 0.5 : 1));
  const cut: Cut = {
    worn: (tall ? 34 : 54) * u,
    stray: (tall ? 13 : 24) * u,
    size,
  };
  const slot = (k: number) => slotOf(stages, k);
  const has = [...new Set(stages.map((_, k) => slot(k)))];

  const layer = (r: Ring, i: number, more: Partial<Layer> = {}): Layer => ({
    r,
    out: null,
    H: heights[i],
    k: TONE[i],
    warm: WARM[i],
    roll: 80 * size,
    seed: i,
    kind: 1,
    ...more,
  });
  /** Few words get as much ground as many: no shape is ever so small that you see it whole. */
  const roomy = (rects: readonly Rect[], open = false): Rect[] => {
    const { l, r, t, b } = boxOf(rects);
    const few = has.length < 3;
    const wide = tall ? 0.36 : open ? 0.3 : few ? 0.34 : 0.2;
    const high = open ? (tall ? 0.24 : 0.28) : few ? 0.27 : 0.11;
    const w = Math.max((r - l) / 2, W * wide);
    const h = Math.max((b - t) / 2, H * high);
    const x = (l + r) / 2;
    const y = (t + b) / 2;
    return [...rects, { l: x - w, r: x + w, t: y - h, b: y + h }];
  };

  interface Laid {
    on: StopHere;
    c: Point;
    layers: (Layer | undefined)[];
    pic: Layer | null;
    lit: boolean;
    /** How much of the day there is. */
    D: number;
  }
  const lay = (on: StopHere): Laid => {
    const plan = on.kind === 'plan';
    const all = [...on.words, ...on.rows];
    const words = plan
      ? all
      : roomy(on.over ? on.words : all, on.kind === 'start');
    const box = boxOf(words);
    const it: Laid = {
      on,
      c: [(box.l + box.r) / 2, (box.t + box.b) / 2],
      layers: [],
      pic: null,
      lit: true,
      D: 1,
    };
    /** Lays these round the words. room: how far off, 1 is close. */
    const round = (which: readonly number[], room: number, aside?: Aside) => {
      for (const i of which) {
        const runs = ways[i].map(([a, off, bow]): Run => {
          const there =
            aside?.i === i && Math.cos(((a - aside.a) * Math.PI) / 180) > 0.75;
          return [
            a,
            off >= OFF ? off : off * room + (there ? aside.by : 0),
            bow,
          ];
        });
        const to = plan ? roomy(words) : words;
        it.layers[i] = layer(ring(it.c, to, runs, i * 3.7 + 3, cut), i);
      }
    };
    /** A photograph lies on that side, and nowhere else. */
    const photograph = (
      i: number,
      [a, off, bow]: Run,
      more: Partial<Layer>
    ) => {
      const runs: Run[] = [
        [a, off * u, bow],
        ...[90, 180, 270].map((turn): Run => [a + turn, OFF, 0]),
      ];
      it.pic = layer(ring(it.c, words, runs, 9.3, cut), i, {
        kind: 2,
        seed: 4,
        ...more,
      });
    };

    if (on.kind === 'start') {
      // Open ground, with room. What is to come has only reached the edges. On a short phone the first edge keeps clear of the line above it.
      const calm = clamp((H - 640) / 200);
      const runs: Run[] = tall
        ? [
            [-10, 34, -0.2],
            [83, 150, -0.5],
            [168, 30, -0.24],
            [266, mix(24, 64, calm), mix(-0.12, -0.5, calm)],
          ]
        : [
            [-10, 138, 0.3],
            [80, 100, -0.42],
            [168, 190, -0.4],
            [262, 120, -0.3],
          ];
      it.layers[0] = layer(ring(it.c, words, runs, 3, cut), 0, {
        H: heights[1],
      });
      return it;
    }
    if (plan) {
      fromAbove(it, box, round);
      return it;
    }
    const stage = on.k === undefined ? undefined : stages[on.k];
    if (stage && on.k !== undefined) {
      const { k } = on;
      const i = slot(k);
      const name = on.kind === 'name';
      const down = clamp((stage.depth - 0.3) / 0.7);
      it.D = stage.dawn ? (name ? 0.84 : 0.94) : mix(0.9, 0.74, down ** 0.5);
      // The first of the dark ones is still named by day.
      if (isRed(stages, k) && !(name && !isRed(stages, k - 1)))
        it.D = on.kind === 'low' ? 0.1 : mix(0.42, 0.17, down ** 0.6);
      it.lit = it.D > 0.5;
      const [a, bow] = gaps[i];
      const room = on.kind === 'low' ? 0.8 : name ? 1 : tall ? 0.8 : 0.72;
      round(
        stage.dawn ? has : has.filter((one) => one <= i),
        room,
        name && (on.pic || i === 0)
          ? { i, a, by: (tall ? 190 : 250) * u }
          : undefined
      );
      if (name && on.pic)
        photograph(i, [a, tall ? 40 : 64, bow], {
          H: heights[i] - 34 * u,
          k: it.lit ? 1 : 2,
          warm: 0.3,
        });
      return it;
    }
    // Day. They are all still here, and there is room.
    const guide = on.kind === 'guide';
    const rooms: Partial<Record<StopKind, number>> = {
      price: 0.62,
      end: 1.25,
      after: 1.15,
      guide: 0.95,
    };
    round(
      has,
      rooms[on.kind] ?? 0.8,
      guide && on.pic
        ? {
            i: has[has.length - 1] ?? 0,
            a: tall ? -90 : 4,
            by: (tall ? 200 : 300) * u,
          }
        : undefined
    );
    const days: Partial<Record<StopKind, number>> = {
      after: 0.93,
      guide: 0.95,
      price: 1,
      end: 1.04,
    };
    it.D = days[on.kind] ?? 0.98;
    if (guide && on.pic)
      photograph(3, [tall ? -88 : 6, tall ? 36 : 70, 0.12], {
        H: heights[3] - 30 * u,
        k: 1,
      });
    return it;
  };

  /** The overview: a heading, then a row to each. Every shape passes between its own row and the one before. */
  function fromAbove(
    it: Laid,
    box: Rect,
    round: (which: readonly number[], room: number) => void
  ): void {
    const { words: head, rows } = it.on;
    const top = boxOf(head);
    it.c = [box.l + (box.r - box.l) * 0.52, (top.t + top.b) / 2];
    it.D = 0.98;
    if (has.length < 2) {
      round(has, 1);
      return;
    }
    const aside = tall ? 0.24 : 1;
    let last: Ring | null = null;
    has.forEach((j, i) => {
      const first = stages.findIndex((_, k) => slot(k) === j);
      const runs = FROM_ABOVE[i].map(([a, off, bow]): Run => {
        const level = Math.abs(Math.sin((a * Math.PI) / 180)) > 0.9;
        return [a, off * (level ? (tall ? 0.7 : 1) : aside) * u, bow];
      });
      let r = ring(
        it.c,
        [...head, ...rows.slice(0, first)],
        runs,
        i * 4.6 + 3,
        { ...cut, not: rows[first] }
      );
      if (last) r = outside(r, last, 7 * u);
      last = r;
      it.layers[j] = layer(r, j, { H: (i + 1) * (tall ? 34 : 56) * u });
    });
  }

  const list = stops.map(lay);
  const steps = stepsOf(stops, screen, u);
  return list.map((it, i): Scene => {
    /** The nearest stop from here on that has it, then the nearest before. */
    const like = (get: (x: Laid) => Layer | null | undefined) =>
      [...list.slice(i), ...list.slice(0, i).reverse()].map(get).find(Boolean);
    /** What has not been laid yet waits out of sight, the way it will come. */
    const waits = (
      from: Layer | null | undefined,
      j: number,
      by: number,
      more: Partial<Layer> = {}
    ): Layer => {
      const own = from ?? layer(nowhere(600 * u), j, more);
      return {
        ...own,
        r: further(from?.r ?? nowhere(600 * u), by * u),
        away: true,
      };
    };
    const { on, c, lit, D } = it;
    const all = Array.from(
      { length: LAYERS },
      (_, j) =>
        it.layers[j] ??
        waits(
          like((x) => x.layers[j]),
          j,
          640
        )
    );
    all.push(
      it.pic ??
        waits(
          like((x) => x.pic),
          0,
          tall ? 520 : 600,
          { kind: 2 }
        )
    );
    const last = lastPiece(on, c);
    all.push(last);
    // The less light there is, the more of it is only sky.
    const low = clamp((1 - D) / 0.9);
    const scene: Scene = {
      on,
      c,
      lit,
      pic: it.pic,
      steps: steps[i],
      last,
      all,
      sun: {
        dusk: lit ? 0 : 1,
        deg: mix(132, 118, low),
        e: 2.7,
        w: 1.1,
        I: D * mix(0.8, 0.58, low),
        A: D * mix(0.22, 0.42, low),
      },
    };
    if (lit) raise(scene, screen);
    return scene;
  });

  /** A thin one, nearest of all, in the brand's own colour. It waits out of sight until the price. */
  function lastPiece(on: StopHere, c: Point): Scene['last'] {
    const own =
      on.over && on.kind !== 'plan' ? on.words : [...on.words, ...on.rows];
    const runs: Run[] = tall
      ? [
          [-7, 7, 0.4],
          [88, 16, 0.3],
          [174, 7, 0.4],
          [267, 16, 0.3],
        ]
      : [
          [-7, 40, 0.3],
          [88, 26, 0.16],
          [174, 44, 0.3],
          [267, 28, 0.16],
        ];
    const rest = ring(c, has.length < 3 ? roomy(own) : own, runs, 17.1, {
      ...cut,
      stray: cut.stray * 0.6,
    });
    return {
      r: further(rest, 640 * u),
      rest,
      out: further(rest, 670 * u),
      H: 26 * u,
      k: 1,
      warm: 0,
      seed: 5,
      roll: 26 * size,
      kind: 3,
    };
  }
}

/** The ground at every stop: a step for every row. Where there are none it is whole, cut where the next rows will be. */
function stepsOf(
  stops: readonly StopHere[],
  { tall }: Screen,
  u: number
): Step[][] {
  const seed = (j: number) => (j % STEPS) * 2.3 + 0.6;
  const cuts = stops.map(({ kind, rows }): Step[] | null => {
    if (kind === 'plan' || !rows.length) return null;
    const n = rows.length;
    const h = clamp(96 / n, 8, tall ? 11 : 14) * u;
    return Array.from({ length: Math.max(STEPS, n + 1) }, (_, j) => ({
      y: j ? (rows[j - 1]?.t ?? 9999) : -9999,
      H: -Math.min(j, n) * h,
      k: 1,
      seed: seed(j),
    }));
  });
  return cuts.map((own, i) => {
    if (own) return own;
    const from =
      cuts.slice(i).find(Boolean) ?? cuts.slice(0, i).reverse().find(Boolean);
    const at = from ? from.slice(1, STEPS).map((step) => step.y) : [0];
    return Array.from({ length: STEPS }, (_, j) => ({
      y: j ? (at[j - 1] ?? at[at.length - 1] ?? 0) : -9999,
      H: -0.001 * j,
      k: 1,
      seed: j * 2.3 + 0.6,
    }));
  });
}

/** By day no shade lies on the words: the light stands higher until none does. Small red ones need the most light of all. */
function raise(scene: Scene, screen: Screen): void {
  const { on } = scene;
  if (on.kind === 'plan') return;
  const whole = worldOf(scene);
  const world: World = { ...whole, steps: whole.steps.slice(0, 1) };
  // The last piece throws its shade at the price too.
  if (on.kind === 'price')
    world.layers[world.layers.length - 1] = {
      ...world.layers[world.layers.length - 1],
      ...piece(scene, OPEN.wide.once, 1, screen),
    };
  const all = on.over ? on.words : [...on.words, ...on.rows];
  const at = all.flatMap((q) =>
    [0, 0.5, 1].flatMap((a): Point[] => {
      const x = mix(q.l, q.r, a);
      return [
        [x, q.t + 8],
        [x, q.b],
      ];
    })
  );
  const fine = (on.over ? [] : on.words.filter((q) => q.fine)).flatMap((q) =>
    [0, 0.25, 0.5, 0.75, 1].flatMap((a) =>
      [0.1, 0.5, 0.92].map((d): Point => [mix(q.l, q.r, a), mix(q.t, q.b, d)])
    )
  );
  for (let i = 0; i < 18; i++) {
    const sun = aim(scene.sun);
    const shaded =
      at.some(([x, y]) => lightAt(x, y, world, sun).seen < 0.7) ||
      fine.some(([x, y]) => lightAt(x, y, world, sun).E < 0.75);
    if (!shaded) return;
    scene.sun = { ...scene.sun, e: scene.sun.e * 1.12 };
  }
}

/** How near an edge is on the whole: what the sky's light goes by in the middle. */
function meanOf(r: Ring): number {
  let sum = 0;
  for (let i = 0; i < N; i += 8) sum += 1 / r[i];
  return N / 8 / sum;
}
export const worldOf = (scene: Scene): World => ({
  c: scene.c,
  layers: scene.all.map((one) => ({ ...one, mean: meanOf(one.r) })),
  steps: scene.steps,
});

/** The words have gone up by `by`, and what is cut under them goes with them. Only the steps that can be seen are drawn. */
export function shifted(
  world: World,
  by: number,
  H: number,
  plan: boolean
): World {
  const { c, steps } = world;
  let first = 1;
  while (first < steps.length - 1 && steps[first].y - by < -H / 2 - 60) first++;
  const last = steps[steps.length - 1];
  return {
    ...world,
    c: plan ? [c[0], c[1] - by] : c,
    steps: [
      { ...steps[first - 1], y: -9999 },
      ...Array.from({ length: STEPS - 1 }, (_, j): Step => {
        const own = steps[first + j];
        if (!own) return { ...last, y: 9999 };
        return { ...own, y: own.y > 9000 ? own.y : own.y - by };
      }),
    ],
  };
}

/** Where the last piece is left open, in degrees, and how wide. */
export type Opening = readonly [at: number, wide: number];
/** What has no end goes all the way round. What can be stopped has a side left open, where it can be seen: on a phone that is above or below. */
const OPEN: Record<
  'wide' | 'tall',
  Record<'once' | 'month' | 'member', Opening>
> = {
  wide: { once: [-20, -0.8], month: [24, 0.6], member: [-58, 0.95] },
  tall: { once: [-20, -0.8], month: [82, 0.5], member: [-58, 0.95] },
};
export const openingOf = (way: WayId, tall: boolean): Opening =>
  OPEN[tall ? 'tall' : 'wide'][way === 'year' ? 'month' : way];

/** The last piece as it lies for a way to pay. up: 1 while it is held over everything. */
export function piece(
  { last }: Scene,
  [at, wide]: Opening,
  up: number,
  { tall, H }: Screen
): Pick<Layer, 'r' | 'out' | 'H' | 'k' | 'warm' | 'seed' | 'roll' | 'kind'> {
  const u = tall ? H / 844 : H / 900;
  const thick = (tall ? 18 : 50) * u;
  const r = further(last.rest, up * (tall ? 24 : 118) * u);
  const out = r.map((v, i) => {
    const a = (i / N) * TURN;
    const turned = (a - (at * Math.PI) / 180 + Math.PI * 3) % TURN;
    const d = Math.abs(turned - Math.PI);
    const full =
      v +
      thick *
        (1 + 0.42 * Math.sin(a * 2 + 0.6) + 0.2 * Math.sin(a * 5 + 2)) *
        clamp((d - wide) / 0.6) ** 0.7;
    return d < wide ? full - 90 * u * clamp((wide - d) / 0.4) : full;
  });
  const { k, warm, seed, roll, kind } = last;
  return {
    k,
    warm,
    seed,
    roll,
    kind,
    r,
    out,
    H: mix(last.H, (tall ? 210 : 390) * u, up),
  };
}

/* ── From one stop to the next ── */
const COS = Float32Array.from({ length: N }, (_, i) =>
  Math.cos((i / N) * TURN)
);
const SIN = Float32Array.from({ length: N }, (_, i) =>
  Math.sin((i / N) * TURN)
);
const round = (i: number): number => ((i % N) + N) % N;

const kept = new WeakMap<Ring, { dx: number; dy: number; out: Ring }>();
/** The same edge from another middle. 0 where a direction does not meet it. */
function seenFrom(r: Ring, a: Point, b: Point): Ring {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  if (Math.abs(dx) + Math.abs(dy) < 0.01) return r;
  const was = kept.get(r);
  if (was && was.dx === dx && was.dy === dy) return was.out;
  const out = new Float32Array(N);
  let from = 0;
  let before = 0;
  for (let i = 0; i <= N; i++) {
    const j = i % N;
    const x = dx + r[j] * COS[j];
    const y = dy + r[j] * SIN[j];
    const q = Math.hypot(x, y);
    const at = (Math.atan2(y, x) / TURN) * N;
    if (i) {
      let d = at - from;
      if (d > N / 2) d -= N;
      else if (d < -N / 2) d += N;
      const end = Math.max(from, from + d);
      for (let k = Math.ceil(Math.min(from, from + d)); k <= end; k++) {
        const v = d
          ? before + ((q - before) * (k - from)) / d
          : Math.max(q, before);
        const m = round(k);
        if (v > out[m]) out[m] = v;
      }
    }
    from = at;
    before = q;
  }
  kept.set(r, { dx, dy, out });
  return out;
}
/** Where nothing was met, it is as far out as where it last was. */
function filled(r: Ring): Ring {
  let last = r.findLast((v) => v !== 0) ?? 0;
  return r.map((v) => {
    if (v) last = v;
    return last;
  });
}
function partly(p: Ring, q: Ring, t: number): Ring {
  if (t <= 0) return p;
  return t >= 1 ? q : p.map((v, i) => v + (q[i] - v) * t);
}

/** How far a corner between two outlines is rounded. */
const REACH = 9;
const met = new WeakMap<Ring, { with: Ring; out: Ring }>();
/** Room for both: never inside either of them, and rounded where they meet. */
function wider(p: Ring, q: Ring): Ring {
  const was = met.get(p);
  if (was?.with === q) return was.out;
  const most = p.map((v, i) => Math.max(v, q[i]));
  // What is furthest within reach, then evened out over half that reach, twice: it can never come out nearer.
  let out = most.map((_, i) => {
    let v = 0;
    for (let j = -2 * REACH; j <= 2 * REACH; j++)
      v = Math.max(v, most[round(i + j)]);
    return v;
  });
  for (let n = 0; n < 2; n++) {
    const from = out;
    let sum = 0;
    for (let j = -REACH; j <= REACH; j++) sum += from[round(j)];
    out = from.map((_, i) => {
      const v = sum / (2 * REACH + 1);
      sum += from[round(i + REACH + 1)] - from[round(i - REACH)];
      return v;
    });
  }
  met.set(p, { with: q, out });
  return out;
}

/** When things happen on the way from one stop to the next, in shares of it. */
export interface Timing {
  /** When the words that go have gone, and those that come begin to. */
  off: number;
  back: number;
  /** When the layers draw back, and close again. */
  open: Point;
  close: Point;
  /** When the light turns. */
  turn: Point;
}

/**
 * What stands round you first draws back until there is room for both, then
 * closes round the new words. So nothing drawn ever crosses a word, and words
 * can stay until the next ones come. The cuts in the ground flatten under the
 * old words and rise under the new.
 */
export function between(a: World, b: World, t: number, m: Timing): World {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const [middle] = m.close;
  const opened = smooth(...m.open, t);
  const closed = smooth(...m.close, t);
  const w = smooth(middle - 0.07, middle + 0.07, t);
  const g = smooth(middle - 0.15, middle + 0.15, t);
  const e = smooth(...m.turn, t);
  const c: Point = [mix(a.c[0], b.c[0], g), mix(a.c[1], b.c[1], g)];
  const way = (p: Ring, q: Ring): Ring => {
    const going =
      w < 1
        ? filled(
            seenFrom(partly(p, wider(p, seenFrom(q, b.c, a.c)), opened), a.c, c)
          )
        : p;
    const coming =
      w > 0
        ? filled(
            seenFrom(partly(wider(q, seenFrom(p, a.c, b.c)), q, closed), b.c, c)
          )
        : q;
    return partly(going, coming, w);
  };
  const layers = a.layers.map((p, i): Layer => {
    const q = b.layers[i];
    const r = way(p.r, q.r);
    return {
      ...p,
      r,
      out: p.out && q.out && way(p.out, q.out),
      H: mix(p.H, q.H, e),
      k: mix(p.k, q.k, e),
      warm: mix(p.warm, q.warm, e),
      roll: mix(p.roll, q.roll, e),
      mean: meanOf(r),
    };
  });
  const first = t < (m.off + m.back) / 2;
  const f = first ? 1 - smooth(0, m.off, t) : smooth(m.back, 1, t);
  const steps = (first ? a : b).steps.map((step) => ({
    ...step,
    H: step.H * f,
    k: mix(1, step.k, f),
  }));
  return { c, layers, steps };
}
