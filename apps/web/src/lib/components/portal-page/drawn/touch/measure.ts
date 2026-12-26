/**
 * Where everything on the page is. Read once, and again when the page changes
 * size; nothing here is asked for while the page scrolls. All in page pixels,
 * from the page's own top.
 */
import {
  type Band,
  type Box,
  type Course,
  course,
  type First,
  type Opening,
} from './shape';

export type Kind = 'start' | 'over' | 'shut' | 'guide' | 'lifting';

/**
 * What each kind of opening is. thick: how far the wall goes back, in
 * screens. ex, ey: where the eye is. amp, wave, seed, round: how its edges are
 * worn. flat: its edges run across the screen, so they take their time from
 * its width. bow: how far a level one strays from level. live: worked out as
 * it is shown, not drawn in pieces.
 */
interface KindOf {
  thick: number;
  light: number;
  haze: number;
  ex: number;
  ey: number;
  amp: number;
  wave: number;
  seed: number;
  round?: number;
  bow?: number;
  ground?: number;
  flat?: boolean;
  live?: boolean;
}
export const KIND: Readonly<Record<Kind, KindOf>> = {
  start: {
    thick: 0.3,
    light: 1,
    haze: 0.02,
    ex: 0.5,
    ey: 0.5,
    amp: 0.045,
    wave: 1.75,
    seed: 0.4,
    round: 0.1,
  },
  over: {
    thick: 0.34,
    light: 1,
    haze: 0.02,
    ex: 0.5,
    ey: 0.6,
    amp: 0.045,
    wave: 1.5,
    seed: 3.4,
    flat: true,
  },
  shut: {
    thick: 0.025,
    light: 0.95,
    haze: 0.8,
    ex: 0.5,
    ey: 0.79,
    ground: 1,
    amp: 0.0027,
    wave: 0.42,
    seed: 5.2,
    bow: 0.015,
    flat: true,
    live: true,
  },
  guide: {
    thick: 0.36,
    light: 1,
    haze: 0,
    ex: 0.8,
    ey: 0.5,
    amp: 0.06,
    wave: 1.9,
    seed: 4.6,
    round: 0.2,
  },
  lifting: {
    thick: 0.13,
    light: 1,
    haze: 0.8,
    ex: 0.5,
    ey: 0.62,
    amp: 0.06,
    wave: 1.6,
    seed: 1.2,
    flat: true,
  },
};

/** A part of the page: one of its sections. */
export interface Part extends Box {
  id: string;
  el: HTMLElement;
}
/** The first stage when it stands beside the opening. */
export interface Beside extends First {
  el: HTMLElement;
  pic: string;
}
/** An opening where it stands on the page. `Shown` (`view.ts`) is the same one in a frame. */
export interface Place extends Opening {
  id: string;
  kind: Kind;
  el: HTMLElement;
  home: Part;
  /** The creator's picture that belongs to it, or ''. */
  pic: string;
  light: number;
  haze: number;
  round: number;
  bow: number;
  ground?: number;
  live?: boolean;
  bands: readonly (readonly [number, number])[];
  /** From where to where its stone lies. */
  need: readonly [number, number] | null;
  /** Of the ones overhead, which this is, and of how many. */
  j: number;
  n: number;
  /** In the dark: how far the wall can come up. */
  lift: number;
}
/** A practice's line of light. k: how far it is open. */
export interface Line extends Box {
  el: HTMLElement;
  home: Part;
  pic: string;
  low: boolean;
  seed: number;
  k: number;
}
export interface BandHere extends Band {
  el: HTMLElement;
}
/** Where a creator's picture is seen: a part of an opening where no words are. */
export interface Sight extends Box {
  pic: string;
  el: HTMLElement | null;
  /** How wide the mist at its edges is. */
  sx: number;
  sy: number;
  /** What the picture has to fill: all that the mist can leave open, or its own edge would show. */
  view: Box;
  mid: number;
  /** In the dark it is only seen from here. */
  from?: number;
  /** Beside words, its left side is further in: from where across, down to where. */
  past?: readonly [number, number];
}
export interface TwoInks extends Box {
  o: HTMLElement;
  i: HTMLElement;
  el: HTMLElement;
  /** Always in the light: the ink never has to change. */
  light: boolean;
  was: string;
}
/** height on the page, across, foot, how tall: where the tree is as the reader walks up to it. */
export type Step = readonly [number, number, number, number];

export interface Stand {
  a: number;
  rises: boolean;
  first: { foot: number; till: number } | null;
  leaves: { x: number; h: number; gone: number } | null;
  last: { x: number; foot: number; h: number; from: number } | null;
}

export interface Layout {
  W: number;
  H: number;
  end: number;
  phone: boolean;
  /** How far the canvas goes past the screen, above and below. */
  margin: number;
  price: Box;
  waysAt: number;
  parts: Part[];
  tree: { x: number; b: number; h: number; first: number };
  beside: Beside | null;
  /** Where the first opening ends. */
  sill: number;
  places: Place[];
  /** The part where the wall lifts. */
  back: Part;
  /** How dark the wall is, by height. */
  depths: (readonly [number, number])[];
  bands: BandHere[];
  way: Course;
  lines: Line[];
  path: Step[];
  stand: Stand;
  /** From where across the screen the other trees may stand: beside the title's small words, and later. */
  free: readonly [number, number];
  /** Big words that pass in front of the tree. */
  loud: Box[];
  sights: Map<string, Sight>;
  names: TwoInks[];
  /** Small words a hand's opening must stop short of. */
  blocks: Box[];
}

const PHONE = 760;

/** The page's own reader of boxes: from its top, not the window's. */
export function reader(root: HTMLElement) {
  const origin = root.getBoundingClientRect();
  const from = (r: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  }) => ({
    l: r.left - origin.left,
    t: r.top - origin.top,
    r: r.right - origin.left,
    b: r.bottom - origin.top,
  });
  const box = (el: Element): Box => from(el.getBoundingClientRect());
  const rects = (el: Element): DOMRect[] => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return [...range.getClientRects()].filter((r) => r.width > 1);
  };
  /** Where its letters are, which can be less than its box. Null when it has none. */
  const inked = (el: Element | null | undefined): Box | null => {
    const all = el ? rects(el) : [];
    if (!all.length) return null;
    return from({
      left: Math.min(...all.map((r) => r.left)),
      top: Math.min(...all.map((r) => r.top)),
      right: Math.max(...all.map((r) => r.right)),
      bottom: Math.max(...all.map((r) => r.bottom)),
    });
  };
  /** The same, row by row, without the air above and below the letters. */
  const rows = (el: Element): Box[] =>
    rects(el).map((r) => {
      const at = from(r);
      const air = r.height * 0.15;
      return { ...at, t: at.t + air, b: at.b - air };
    });
  return { box, inked, rows };
}
type Reader = ReturnType<typeof reader>;

const all = (root: Element, query: string): HTMLElement[] => [
  ...root.querySelectorAll<HTMLElement>(query),
];
const sizeOf = (el: Element): number =>
  Number.parseFloat(getComputedStyle(el).fontSize);
/** A practice folded away behind "Show the other ten" still says where it would be. It must not count: its light would fall on the next stage's words. */
const shown = (el: Element): boolean =>
  el.matches('.more') || !el.closest('details:not([open])');
const present = <T>(value: T | null | undefined): value is T => value != null;

/** Null when the page has no stage to open the wall on. */
export function measure(
  root: HTMLElement,
  was: Layout | null,
  /** How far the first opening has opened, 0 to 1. */
  opened: () => number
): Layout | null {
  const read = reader(root);
  const { box, inked } = read;
  const W = root.clientWidth;
  const H = innerHeight;
  const end = root.offsetHeight;
  const phone = W <= PHONE;
  const parts = all(root, '[data-part]').map(
    (el): Part => ({ id: el.dataset.part ?? '', el, ...box(el) })
  );
  const part = (id: string) => parts.find((x) => x.id === id);
  const stages = parts.filter((x) => x.id.startsWith('stage-'));
  const whole = part('whole');
  const price = part('price');
  const low = stages.find((x) => x.el.matches('.shut'));
  const ways = root.querySelector('#ways');
  if (!whole || !price || !low || !ways) return null;

  const beside = besideOf(stages[0], read);
  const sill = beside ? beside.end + H * 0.035 : whole.b;
  const tree = treeOf(root, read, H, phone);
  const overs = stages.filter((x) => x.el.matches('.over'));
  const places = placesOf({ root, read, W, H, end, phone, parts, overs, sill });
  const back = places.find((o) => o.kind === 'lifting')?.home ?? price;

  const bands = all(root, '.whole li').map(
    (el, i): BandHere => ({
      ...box(el),
      el,
      level: Number.parseFloat(el.dataset.open ?? '0'),
      k: was?.bands[i]?.k ?? 0,
    })
  );
  const way = course({
    W,
    H,
    phone,
    bands,
    why: part('why') ?? null,
    whole,
    one: beside,
    sill,
  });
  const first = places[0];
  if (first) {
    first.side = way.rest;
    first.shift = (y) =>
      opened() < 1 || bands.some((b) => b.k)
        ? way.shift(y, 1 - (1 - opened()) ** 3)
        : null;
  }

  const after = part('after');
  const layout: Layout = {
    W,
    H,
    end,
    phone,
    margin: phone ? 130 : 96,
    price,
    waysAt: box(ways).t,
    parts,
    tree,
    beside,
    sill,
    places,
    back,
    depths: depthsOf({ H, end, whole, beside, overs, low, back }),
    bands,
    way,
    lines: linesOf(root, read, stages, was),
    ...standOf({ root, read, W, H, end, phone, price, after, back }),
    free: [
      Math.max(
        0,
        ...all(root, '.again .line,.again .facts').map((e) => inked(e)?.r ?? 0)
      ) + 14,
      W * 0.56,
    ],
    loud: [
      ...all(
        root,
        '.beside .big .o .rw,.lifting .big .o .rw,.after li,.again .big .o .rw'
      ).map((e) => {
        const r = inked(e);
        const air = 0.2 * sizeOf(e);
        return r && { ...r, t: r.t + air, b: r.b - air };
      }),
      ...all(root, '#start :is(.under,.also) .o,.for,.more-of').flatMap(
        read.rows
      ),
    ].filter(present),
    sights: new Map(),
    names: all(root, '.two').flatMap((el): TwoInks[] => {
      const o = el.querySelector<HTMLElement>(':scope > .o');
      const i = el.querySelector<HTMLElement>(':scope > .i');
      return o && i
        ? [
            {
              ...box(o),
              el,
              o,
              i,
              light: el.closest('.lifting,.after,.price') !== null,
              was: '',
            },
          ]
        : [];
    }),
    blocks: all(
      root,
      '.top a,.line,.facts,.name,.about p,.whole h2,.foot p,.more-of,.guide blockquote,.by,.whole a span'
    )
      .map(inked)
      .filter(present),
  };
  layout.sights = sightsOf(layout, read, after);
  return layout;
}

function besideOf(stage: Part | undefined, read: Reader): Beside | null {
  if (!stage?.el.matches('.beside')) return null;
  const head = stage.el.querySelector('.head');
  const rows = all(stage.el, '.row').map(read.box);
  const last = all(stage.el, '.row,.more')
    .filter(shown)
    .map(read.box)
    .filter((r) => r.b > r.t)
    .at(-1);
  return {
    ...stage,
    pic: stage.el.dataset.pic ?? '',
    head: head ? read.box(head).b : stage.b,
    rows: rows[0]?.t ?? stage.b,
    end: last?.b ?? stage.b,
  };
}

/** On the first screen it stands clear of the title, whatever the title's letters are. */
function treeOf(
  root: HTMLElement,
  read: Reader,
  H: number,
  phone: boolean
): Layout['tree'] {
  const tree = phone
    ? { x: 0.64, b: 0.645, h: 0.19 }
    : { x: 0.6, b: 0.785, h: 0.2 };
  const title = root.querySelector('#title');
  const foot = title ? (read.inked(title)?.b ?? 0) - 0.2 * sizeOf(title) : 0;
  return {
    ...tree,
    first: Math.min(tree.h, Math.max(0.11, (tree.b * H - foot) / (0.97 * H))),
  };
}

function placesOf(at: {
  root: HTMLElement;
  read: Reader;
  W: number;
  H: number;
  end: number;
  phone: boolean;
  parts: Part[];
  overs: Part[];
  sill: number;
}): Place[] {
  const { root, read, W, H, end, phone, parts, overs, sill } = at;
  const U = Math.min(H, W * 1.15);
  return all(root, '.open').flatMap((el): Place[] => {
    const kind = el.dataset.open as Kind;
    const home = parts.find((x) => x.el === el.parentElement);
    if (!home) return [];
    const k = KIND[kind];
    const o: Place = {
      ...read.box(el),
      id: `${kind}${home.id}`,
      kind,
      el,
      home,
      pic: el.dataset.pic ?? '',
      wide: W,
      thick: k.thick,
      light: k.light,
      haze: k.haze,
      seed: k.seed,
      ground: k.ground,
      live: k.live,
      upright: kind === 'guide',
      amp: k.amp * U,
      wave: k.wave * (k.flat ? W * (phone ? 1.7 : 1) : H),
      round: (k.round ?? 0) * U,
      bow: (k.bow ?? 0) * U,
      ex: k.ex * W,
      ey: home.t + k.ey * H,
      bands: [],
      need: null,
      j: 0,
      n: 1,
      lift: 0,
    };
    if (kind === 'start')
      Object.assign(o, {
        l: -W * 0.4,
        r: W * 1.4,
        t: -H,
        b: sill,
        ey: sill - H * 0.45,
        bands: [[-H, sill + o.amp * 3]],
      });
    else if (kind === 'lifting') {
      o.b = o.ey + (end + 300 - o.ey) * (1 + o.thick);
      o.level = true;
    } else if (kind === 'over') {
      o.level = true;
      o.j = overs.indexOf(home);
      o.n = overs.length;
    } else if (kind === 'guide') {
      if (phone) o.level = true;
      else
        Object.assign(o, {
          r: W * 1.7,
          t: home.t - 2 * H,
          bands: [[home.t - H * 0.9, o.b + o.amp * 3]],
        });
    } else {
      // How far it comes up: high enough to see the tree, and never as far as the words.
      const said = read.inked(home.el.querySelector('.big .o'))?.b ?? 0;
      o.lift = Math.min(
        H * (phone ? 0.29 : 0.235),
        Math.max(H * 0.07, (o.t - said) / 1.15)
      );
    }
    if (o.level) {
      const deep =
        (Math.max(0, o.ey - o.t) * o.thick) / (1 + o.thick) + o.amp * 3.4;
      o.bands = [
        [o.t - o.amp * 3, o.t + deep],
        [o.b - o.amp * 4, o.b + o.amp * 3],
      ];
    }
    if (o.bands.length)
      o.need = [
        Math.min(...o.bands.map((b) => b[0])),
        Math.max(...o.bands.map((b) => b[1])),
      ];
    return [o];
  });
}

/** The wall is in daylight at first. It darkens as it closes, and it is dark once. */
function depthsOf(at: {
  H: number;
  end: number;
  whole: Box;
  beside: Beside | null;
  /** The stages themselves, not the openings in their walls: it darkens over the whole of each. */
  overs: readonly Part[];
  low: Box;
  back: Box;
}): Layout['depths'] {
  const { H, end, whole, beside, overs, low, back } = at;
  const wanted: (readonly [number, number])[] = [
    [0, 0],
    [whole.t, 0.05],
    [whole.b - (beside ? 0 : H * 0.34), 0.1],
    ...(beside
      ? ([
          [beside.t + H * 0.5, 0.12],
          [beside.end, 0.24],
        ] as const)
      : []),
    ...overs.flatMap((o, j) => {
      const d = (k: number) => 0.24 + 0.64 * ((j + k) / overs.length) ** 1.15;
      return [
        [o.t + H * 0.4, d(0.16)],
        [o.t + (o.b - o.t) * 0.62, d(0.6)],
        [o.b - H * 0.06, d(1)],
      ] as const;
    }),
    [low.t + H * 0.05, 1],
    [low.b - H * 0.12, 1],
    [low.b + H * 0.3, 0.52],
    [Math.max(low.b + H * 0.7, back.t), 0.3],
    [back.t + H * 0.5, 0.16],
    [end + H, 0.1],
  ];
  const depths: (readonly [number, number])[] = [];
  for (const stop of wanted) {
    const last = depths.at(-1);
    if (!last || stop[0] > last[0]) depths.push(stop);
  }
  return depths;
}
/** How dark the wall is at this height. */
export function depthAt(depths: Layout['depths'], y: number): number {
  const next = depths.findIndex(([at]) => at >= y);
  if (next < 0) return depths.at(-1)?.[1] ?? 0;
  const b = depths[next] ?? [0, 0];
  const a = depths[next - 1] ?? b;
  return a === b ? b[1] : a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]);
}

function linesOf(
  root: HTMLElement,
  read: Reader,
  stages: Part[],
  was: Layout | null
): Line[] {
  const old = new Map(was?.lines.map((line) => [line.el, line.k]));
  return all(root, '.row').flatMap((el, i): Line[] => {
    const home = stages.find((x) => x.el === el.closest('.stage'));
    const at = read.box(el);
    if (!home || home.el.matches('.lifting') || at.b <= at.t || !shown(el))
      return [];
    return [
      {
        ...at,
        el,
        home,
        pic: home.el.dataset.pic ?? '',
        low: home.el.matches('.shut'),
        seed: 2 + i * 1.83,
        k: old.get(el) ?? 0,
      },
    ];
  });
}

/**
 * From the last stage on, the reader walks up to the tree: where it stands
 * across the screen, how low its foot is, and how tall it has become. It never
 * stands behind small words. On a phone it belongs to the page at the return,
 * and passes up out of the picture with it; with the title it has its moment
 * beside the words, and then it is left behind there. On a wide screen it
 * comes once more, beside the questions, below everything in the price's
 * right column.
 */
function standOf(at: {
  root: HTMLElement;
  read: Reader;
  W: number;
  H: number;
  end: number;
  phone: boolean;
  price: Box;
  after: Box | undefined;
  back: Part;
}): Pick<Layout, 'path' | 'stand'> {
  const { root, read, W, H, end, phone, price, after, back } = at;
  const a = after?.t ?? price.t;
  const stage = back.el.matches('.stage');
  const deal = root.querySelector('#ways .deal') !== null;
  const beside = phone
    ? ([0.84, 0.95, 0.37] as const)
    : ([0.8, 0.97, 0.375] as const);
  const keys: Step[] = phone
    ? [
        [a, 0.7, 0.87, 0.3],
        [price.t - H * 0.3, ...beside],
        [price.t, ...beside],
      ]
    : [
        ...(stage
          ? [-1.1, 0.12].map((k): Step => [back.t + H * k, 0.86, 0.75, 0.25])
          : []),
        [a, 0.76, 0.93, 0.35],
        [price.t, ...beside],
        ...(deal ? [] : [[end - H, 0.79, 0.98, 0.66] as const]),
      ];
  const path: Step[] = [];
  for (const key of keys) {
    const last = path.at(-1);
    if (!last || key[0] > last[0]) path.push(key);
  }
  const [, x, b, h] = path.at(-1) ?? [0, ...beside];
  const gone = price.t + b * H;
  const low = Math.max(
    ...all(root, '.pay,.then,.unsure,.cover').map((e) => read.box(e).b),
    price.t + H
  );
  const foot = end - H * 0.02;
  const tall = Math.min(
    0.8,
    (foot - low - H * 0.05) / (0.97 * H),
    (W * 0.21) / (0.42 * H)
  );
  const from = Math.max(gone, foot - tall * H * 0.97 - H * 0.95);
  return {
    path,
    stand: {
      a,
      rises: phone || !stage,
      first:
        phone && stage ? { foot: back.t + H * 0.43, till: a - H * 0.6 } : null,
      leaves: phone || deal ? { x, h, gone } : null,
      last:
        !phone && deal && tall > 0.3 && end - H - from > H * 0.25
          ? { x: 0.79, foot, h: tall, from }
          : null,
    },
  };
}

/**
 * Each stage's photograph is seen once, out there through the opening, in a
 * part of it where no words ever are. The words and that part both belong to
 * the page, so they never meet.
 */
function sightsOf(
  layout: Layout,
  read: Reader,
  after: Part | undefined
): Map<string, Sight> {
  const { W, H, phone, beside, sill, tree, price } = layout;
  const { inked } = read;
  const sights = new Map<string, Sight>();
  const spots: [HTMLElement, Partial<CSSStyleDeclaration>][] = [];
  type Seen = Omit<Sight, 'view' | 'pic' | 'el' | 'mid'> & {
    view: readonly [number, number, number, number];
  };
  const seenIn = (o: Place, el: HTMLElement): Seen | null => {
    const said = all(el, '.big .o .rw').map(inked).filter(present);
    const say = {
      t: Math.min(1e9, ...said.map((r) => r.t)),
      r: Math.max(0, ...said.map((r) => r.r)),
      b: Math.max(0, ...said.map((r) => r.b)),
    };
    switch (o.kind) {
      case 'start': {
        if (!beside) return null;
        if (phone) {
          const about = inked(el.querySelector('.about'));
          const foot = (about?.t ?? beside.rows) - H * 0.015;
          return {
            l: W * 0.1,
            t: say.b - H * 0.01,
            r: W * 1.4,
            b: foot,
            view: [W * 0.3, say.b, W, foot],
            sx: W * 0.1,
            sy: H * 0.085,
          };
        }
        const most = Math.min(H * 0.42, Math.max(0, W * 0.5 - (sill - say.b)));
        const side = say.r + W * 0.02;
        const t = say.b - (side < W * 0.84 ? most : 0);
        return {
          l: W * 0.3,
          t: t - H * 0.03,
          r: W * 1.3,
          b: sill + H * 0.4,
          view: [W * 0.52, t, W, sill],
          sx: W * 0.13,
          sy: H * 0.2,
          past: [side - W * 0.03, say.b - H * 0.06],
        };
      }
      // Overhead there is room beside the tree on a wide screen, so both are seen.
      case 'over': {
        const r = phone ? W * 1.3 : W * (tree.x - 0.03);
        return {
          l: -W * 0.3,
          t: o.t - H * 0.3,
          r,
          b: o.b + H * 0.3,
          view: [0, o.t, Math.min(W, r), o.b],
          sx: W * 0.24,
          sy: H * 0.1,
        };
      }
      case 'shut': {
        const w = Math.min(W * 0.5, o.lift * 2.4);
        const x = W * (tree.x - (phone ? 0.05 : 0.02));
        return {
          l: x - w,
          t: o.t - o.lift * 1.6,
          r: x + w,
          b: o.t + 60,
          view: [x - w * 0.97, o.t - o.lift, Math.min(W, x + w * 0.97), o.t],
          sx: w * 0.6,
          sy: 14,
          from: o.home.t,
        };
      }
      case 'lifting': {
        if (phone) {
          const name = inked(el.querySelector('.name')) ?? say;
          return {
            l: -W,
            t: o.t - H * 0.3,
            r: 2 * W,
            b: name.t - H * 0.005,
            view: [0, o.t, W, name.t],
            sx: 40,
            sy: H * 0.15,
          };
        }
        const words = all(el, '.about p,.row h3,.row p')
          .map(inked)
          .filter(present);
        const l = Math.max(...words.map((w) => w.r), W * 0.48);
        const t = say.b - H * 0.02;
        const next =
          after?.el ?? layout.parts.find((x) => x.id === 'price')?.el;
        const b = Math.max(
          (inked(next?.querySelector('.big .o,li'))?.t ?? (after ?? price).t) +
            H * 0.01,
          t + H * 0.3
        );
        return {
          l: l + 6,
          t: t - H * 0.05,
          r: W * 1.4,
          b: b + H * 0.03,
          view: [l + W * 0.015, t, W, b],
          sx: W * 0.2,
          sy: H * 0.2,
        };
      }
      case 'guide':
        return null;
    }
  };
  for (const o of layout.places) {
    const el = o.kind === 'start' ? beside?.el : o.home.el;
    const pic = el?.dataset.pic;
    if (!el || !pic || !el.matches('.stage')) continue;
    const seen = seenIn(o, el);
    if (!seen) continue;
    const [l, t, r, b] = seen.view;
    const spot = el.querySelector<HTMLElement>('.pic');
    if (spot) {
      const at = read.box(el);
      spots.push([
        spot,
        {
          left: `${l - at.l}px`,
          top: `${t - at.t}px`,
          width: `${r - l}px`,
          height: `${b - t}px`,
        },
      ]);
    }
    sights.set(o.id, {
      ...seen,
      pic,
      el: spot,
      mid: (t + b) / 2,
      view: { l, t: t - H * 0.05, r, b: b + H * 0.05 },
    });
  }
  // After the last box is read: one written among them lays the page out again for each stage.
  for (const [spot, lies] of spots) Object.assign(spot.style, lies);
  return sights;
}

/** What the drawing depends on, so an unchanged page is not drawn again. */
export function shapeOf({ W, H, places, bands, beside }: Layout): string {
  return [
    W,
    H,
    ...places.flatMap((o) => [o.t, o.b, o.l]),
    ...bands.flatMap((b) => [b.t, b.b, b.level * 99]),
    beside?.head ?? 0,
    beside?.rows ?? 0,
    beside?.end ?? 0,
  ]
    .map(Math.round)
    .join();
}

/** Which part a height belongs to. */
export const partAt = (parts: readonly Part[], y: number): Part | undefined =>
  parts.findLast((x) => x.t <= y);
