/**
 * The maps the shader reads, one for each part of the picture: each is worked
 * out from the page in a worker, once for this screen, and again only when
 * what it hangs from has moved. A part that is not ready is simply not in the
 * picture yet.
 */
import { NAVEL, SOLES } from './body';
import type { Box, Point } from './boxes';
import { hushed } from './crew';
import type { Field } from './field-of';
import type { landCrew } from './jobs';
import type { Layout, Scene } from './layout';
import { endLetters, nameLetters, typefaceOf } from './letters';
import type { Measurer } from './measure';
import type { Picture } from './picture';
import { river, STEP } from './river';
import type { Tail } from './tail';
import { riverWay, rootsWay } from './ways';

/** The shader's maps, by its own names for them. */
export const MAPS = [
  'u_field',
  'u_film',
  'u_pics',
  'u_net',
  'u_quiet',
  'u_fig',
  'u_thr',
  'u_word',
  'u_end',
  'u_land',
  'u_nma',
  'u_nmb',
] as const;
export type MapName = (typeof MAPS)[number];

type Four = [number, number, number, number];

/** What the shader is told of each part. Off the page until it is there. */
export interface Ready {
  name: Four;
  roots: Four;
  land: Four;
  river: Four;
  end: Four;
  word: Four | null;
}
const NOT_YET: Ready = {
  name: [0, -1e7, 1, 1],
  roots: [-1e6, 1, 0, 0],
  land: [0, 1e7, 1, 1],
  river: [1e7, 1e7 + 8, STEP, 2],
  end: [0, 1e7, 1, 1],
  word: null,
};

/** Where on the person the water ends, for the shader. */
export const navelOf = ({ fig }: Layout): Point => [
  fig.x + NAVEL[0] * fig.H,
  fig.y + NAVEL[1] * fig.H,
];

interface SceneAsk {
  root: HTMLElement;
  look: Measurer;
  picture: Picture<MapName>;
  work: ReturnType<typeof landCrew>;
  mark: Field;
  tail: Tail;
  layout: () => Layout;
  /** Something is there that was not: draw. */
  wake: () => void;
  gone: AbortSignal;
}

export function createScenes(ask: SceneAsk) {
  const { root, look, picture, work, mark, tail, layout, wake, gone } = ask;
  const ready: Ready = { ...NOT_YET };
  /** What each was last made from: the same again is not made again. */
  const made = new Map<string, string>();
  const isMade = (what: string, from: readonly (number | string)[]) => {
    const key = from
      .map((v) => (typeof v === 'number' ? Math.round(v) : v))
      .join();
    if (made.get(what) === key) return true;
    made.set(what, key);
    return false;
  };
  const corner = () => {
    const { left, top } = root.getBoundingClientRect();
    return { x: left, y: top };
  };

  /** Where the drawing goes quiet: behind every word on the page. */
  async function quiet(): Promise<void> {
    const { vw, H, phone } = layout();
    const small = look.everyLine();
    const name = look.one('.fp-name');
    const big = name ? look.wholeOf(name) : [];
    if (isMade('quiet', [vw, H, ...small.flat()])) return;
    const map = await hushed(gone, {
      small,
      big,
      W: vw,
      H,
      pad: phone ? 12 : 24,
      wide: phone ? 2 : 3,
    });
    if (!map) return;
    picture.map('u_quiet', 'bytes2', map.w, map.h, map.out);
    picture.set('u_page', [vw, H]);
    wake();
  }

  /** The name, pressed into the paper. A long one stays as it is set. */
  async function press(): Promise<void> {
    const name = look.one('.fp-name:not([data-long])');
    if (!name) return;
    await typefaceOf(name);
    if (gone.aborted) return;
    const { vw, k } = layout();
    const { x, y, w } = look.rectOf(name);
    if (isMade('name', [vw, x, y, w])) return;
    const letters = nameLetters(name, corner(), k);
    if (!letters) return;
    const { sharp, box } = letters;
    const soft = await work('press', letters.plan);
    if (!soft) return;
    picture.map('u_nma', 'bytes4', sharp.w, sharp.h, sharp.pixels);
    picture.map('u_nmb', 'fine2', soft.w, soft.h, soft.out);
    ready.name = box;
    root.dataset.pressed = '';
    wake();
  }

  /** From the end of the mark, past the words, through the dark, into the sun. */
  async function roots(): Promise<void> {
    const l = layout();
    const { vw, k, phone, sun, sunS } = l;
    const S = l.mark.w / 0.76;
    const from: Point = [
      l.mark.x + (mark.eye[0] - 0.5 + tail.from[0]) * S,
      l.mark.y - (mark.eye[1] - 0.5 + tail.from[1]) * S,
    ];
    const top = from[1] - 6;
    const H = Math.ceil(l.water[0] + 40 * k - top);
    const words = look.words();
    const way = rootsWay(l, words, from, tail.going, top);
    if (isMade('roots', [vw, H, ...way.points.flat()])) return;
    const map = await work('roots', {
      W: vw,
      H,
      k,
      points: way.points,
      lean: way.lean,
      words: look.keptClear().map(([x, y, w, h]): Box => [x, y - top, w, h]),
      weight: Math.max(2.6 * k, tail.half * S * 0.9),
      dark: [l.heat[1] - top, l.dawn[0] - top],
      // Where the last words before the sun end, or where the dark does.
      free: (words.one ? words.one.b + 40 * k : l.dawn[0] - l.vh * 0.3) - top,
      sun: {
        x: sun.x,
        y: sun.y - top,
        R: sun.R,
        tail: [
          sun.x + (mark.eye[0] - 0.5 + tail.tip[0]) * sunS,
          sun.y - (mark.eye[1] - 0.5 + tail.tip[1]) * sunS - top,
        ],
      },
      phone,
      gw: phone ? 390 : 1100,
      rows: Math.min(
        6144,
        picture.gl.getParameter(picture.gl.MAX_TEXTURE_SIZE)
      ),
    });
    if (!map) return;
    picture.map('u_net', 'fine4', map.gw, map.gh, map.out);
    ready.roots = [top, H, l.inn, l.inn];
    wake();
  }

  /** The two mountainsides. */
  async function land(): Promise<void> {
    const { vw, vh, k, water, pool, gapW, phone } = layout();
    const [horizon, lip] = water;
    if (isMade('land', [vw, vh, horizon, lip, pool])) return;
    const step = phone ? 2 : 4;
    const top = Math.round(horizon - vh * (phone ? 0.4 : 0.72));
    const map = await work('hills', {
      vw,
      vh,
      k,
      horizon,
      lip,
      pool,
      gap: gapW,
      top,
      bottom: Math.round(pool + (pool - lip) * 0.08),
      step,
      narrow: phone,
    });
    if (!map) return;
    picture.map('u_land', 'fine4', map.w, map.h, map.out);
    ready.land = [-step / 2, top - step / 2, map.w * step, map.h * step];
    wake();
  }

  /** From the pool under the fall to the crown of the head. Quick enough to do here. */
  function water(): void {
    const l = layout();
    const plan = riverWay(
      l,
      look.words(),
      look.everyBlock().filter(([, y]) => y > l.pool - 40)
    );
    if (isMade('river', plan.points.flat())) return;
    const map = river(plan);
    picture.map('u_thr', 'exact4', map.cols, map.rows, map.out);
    ready.river = [map.y0, map.y1, STEP, map.n];
    wake();
  }

  async function someone(): Promise<void> {
    const { fig, phone } = layout();
    const way = phone ? 'near' : 'wide';
    const n = Math.min(520, Math.round(fig.H * 0.8));
    if (isMade('someone', [way, n])) return;
    const map = await work('someone', { n, way });
    if (!map) return;
    picture.map('u_fig', 'fine4', map.w, map.h, map.out);
    wake();
  }

  /** Begin, in its own letters, and the roots that grow into it and on to every way out. */
  async function end(): Promise<void> {
    const begin = look.one('.fp-begin__b span');
    if (!begin) return;
    await typefaceOf(begin);
    if (gone.aborted) return;
    const l = layout();
    const { vw, k, fig, phone, H: pageHigh } = l;
    const links = look.every('.vf a');
    const { x, y, w } = l.begin;
    const at = links.map((link) => look.rectOf(link));
    const places = at.flatMap((box) => [box.x, box.y]);
    if (isMade('end', [vw, fig.x, fig.y, fig.H, x, y, w, ...places])) return;
    const letters = endLetters(begin, corner(), k, phone);
    if (!letters) return;
    const top = fig.y + fig.H * 0.9;
    const H = pageHigh - top - 2;
    const down = ([a, b]: Point): Point => [a, b - top];
    const s = fig.H / 1000;
    const [field, map] = await Promise.all([
      work('field', { mask: letters.mask, n: letters.n }),
      work('ending', {
        W: vw,
        H,
        k,
        phone,
        soles: SOLES.map(([a, b]) => [
          fig.x + a * fig.H,
          fig.y + b * fig.H - top,
          30 * s,
        ]),
        tops: letters.tops.map(down),
        feet: letters.feet.map(down),
        links: links.flatMap((link): [number, number, number][] => {
          const [box] = look.wholeOf(link);
          if (!box) return [];
          const [bx, by, bw, bh] = box;
          const middle = by + bh / 2 - top;
          if (!phone) return [[bx + bw / 2, by - 5 - top, 0]];
          return bx < vw / 2 - 20
            ? [[bx + bw + 8, middle, 1]]
            : [[bx - 8, middle, -1]];
        }),
        words: [...look.every('.fp-begin__c, .fp-begin__b b, .vf p'), ...links]
          .flatMap(look.wholeOf)
          .map(([bx, by, bw, bh]): Box => [bx, by - top, bw, bh]),
        gw: phone ? 560 : 1700,
        rows: 4096,
      }),
    ]);
    if (!field || !map) return;
    // The shader reads this one from the top down.
    const { n, out } = field;
    const turned = new Float32Array(out.length);
    for (let v = 0; v < n; v++)
      turned.set(out.subarray((n - 1 - v) * n * 4, (n - v) * n * 4), v * n * 4);
    picture.map('u_word', 'fine4', n, n, turned);
    picture.map('u_end', 'fine4', map.gw, map.gh, map.out);
    ready.end = [0, top, vw, H];
    ready.word = letters.box;
    root.dataset.grown = '';
    wake();
  }

  const make: Record<Scene, () => void> = {
    mark() {
      void press();
      void roots();
    },
    land: () => void land(),
    river: water,
    someone: () => void someone(),
    end: () => void end(),
  };
  const asked = new Set<Scene>();
  return {
    ready,
    quiet,
    /** Made once, as they come near. */
    need(scenes: readonly Scene[]) {
      for (const scene of scenes) {
        if (asked.has(scene)) continue;
        asked.add(scene);
        make[scene]();
      }
    },
    /** The page was laid out again: whatever has moved is made again. */
    again() {
      void quiet();
      for (const scene of asked) make[scene]();
    },
  };
}

export type Scenes = ReturnType<typeof createScenes>;
