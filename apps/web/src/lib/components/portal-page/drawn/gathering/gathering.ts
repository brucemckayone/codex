/**
 * "The gathering" while it is open. The page scrolls as any page does; this
 * reads where it is, stands the words where the lines leave them room, moves
 * the lines, and draws them. It is all SVG and plain text, with two canvases
 * for what is not a line: the turn (`dawn.ts`) and the photographs
 * (`engrave.ts`).
 *
 * Until it has started the words stand one under another, as any page's do
 * (`gathering.css`); `[data-placed]` says that they are placed.
 */
import { hands } from '../hands';
import { type Drawing, type Life, type Next, type Running, run } from '../run';
import type { GatheringColours } from './colours';
import { type Dawn, makeDawn } from './dawn';
import { clamp, ease, ink, mix, type Point } from './lines';
import { type Loose, looseLines } from './loose';
import { type Block, makeNaming, type Names, STAYS } from './naming';
import { makeOver } from './over';
import { makePainter } from './paint';
import { parchment } from './parchment';
import { type Part, place, type Sheet, type StageHere } from './place';
import {
  type Box,
  type Boxes,
  type Moves,
  makeScene,
  type Pic,
  type Shape,
} from './scene';
import { comeBy, type Times, timesOf } from './when';

/** What it needs to know of the portal, read again whenever something is new. */
export interface Tale {
  stages: readonly StageHere[];
  names: Names;
  /** How long each practice is, all through the portal. */
  minutes: readonly number[];
  /** The guide's photograph. */
  guide: string | null;
}
export interface GatheringOf {
  colours: GatheringColours;
  tale: () => Tale;
  /** Told which part of the page is being read, whenever that changes. */
  at: (part: string) => void;
}

/** Below this the page is drawn as a phone's (`gathering.css` says the same). */
const PHONE = '(max-width: 759px)';
/** More practices than this do not each hang in the light: one line a stage. */
const CROWD = 14;
/** How far a thumb may slide and still be touching a line; and how long it lies there before the line answers. */
const SLIP = 9;
const REST = 90;

export const startGathering = (root: HTMLElement, of: GatheringOf): Running =>
  run(root, (life) => gathering(root, of, life));

const total = (list: readonly number[]): number =>
  list.reduce((a, b) => a + b, 0);

/** Where everything is, from the last time the page was read. */
interface Page {
  sheet: Sheet;
  tall: number;
  times: Times;
  parts: Part[];
  boxes: Boxes;
  scene: ReturnType<typeof makeScene>;
  /** How far the return stands still, and how tall its still part is with that. */
  hold: number;
  turn: number;
  /** How much further down the words of the opening reach than there was room for. */
  lower: number;
  read: { id: string; t: number }[];
  /** What a reader could be looking at: when the page is placed anew it stays where it was. */
  stops: { el: Element; t: number }[];
  pics: Pic[];
}

function gathering(
  root: HTMLElement,
  { colours, tale, at }: GatheringOf,
  { signal, still, wake, again }: Life
): Drawing {
  const one = <T extends Element = HTMLElement>(
    query: string,
    of: Element = root
  ) => of.querySelector<T>(query);
  const all = (query: string) => [...root.querySelectorAll<HTMLElement>(query)];
  /** What the page always has (`Gathering.svelte`). */
  const need = <T extends Element = HTMLElement>(query: string): T => {
    const el = root.querySelector<T>(query);
    if (!el) throw new Error(`"The gathering" has no ${query} to be drawn on`);
    return el;
  };
  const planes = need<SVGSVGElement>('.planes');
  const held = need<SVGSVGElement>('.held');
  const start = need('#start');
  const title = need('h1');
  const dock = one('.dock');

  const where = () => -root.getBoundingClientRect().top;
  const boxOf = (el: Element): Box => {
    const origin = root.getBoundingClientRect();
    const { left, top, right, bottom, width, height } =
      el.getBoundingClientRect();
    return {
      l: left - origin.left,
      t: top - origin.top,
      r: right - origin.left,
      b: bottom - origin.top,
      w: width,
      h: height,
    };
  };
  const boxAt = (query: string): Box | null => {
    const el = one(query);
    return el && boxOf(el);
  };
  const painter = makePainter({
    art: { planes, pics: need('.pics'), held },
    colours,
    signal,
    boxOf,
  });
  const over = makeOver(need('.held defs'));
  const naming = makeNaming({
    held,
    heard: need('.heard'),
    colours,
    signal,
    still,
    wake,
  });

  let page: Page | null = null;
  let H = innerHeight;
  let dawn: Dawn | null = null;
  let makeLight: (() => Dawn | null) | null = null;
  let paper: HTMLCanvasElement | null = null;

  /* ── The paper, when there is time for it ── */
  const asPicture = (canvas: HTMLCanvasElement, name: string) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || signal.aborted) return;
        const url = URL.createObjectURL(blob);
        signal.addEventListener('abort', () => URL.revokeObjectURL(url));
        root.style.setProperty(name, `url(${url})`);
      },
      'image/webp',
      0.9
    );
  };
  const paperSoon = () => {
    if (signal.aborted) return;
    asPicture(grain(), '--grain');
    paper = parchment(colours.paper);
    if (!paper) return;
    asPicture(paper, '--parchment');
    // The turn is painted on the same paper.
    dawn = makeLight?.() ?? null;
    dawn?.(come.dawn ?? 1);
  };
  if ('requestIdleCallback' in window) requestIdleCallback(paperSoon);
  else setTimeout(paperSoon, 200);

  /* ── Reading the page, and standing its words ── */
  /** What this writes on an element. A stage can be told anew as something else: nothing of the old may stay. */
  function clear(): void {
    for (const el of all(
      '.whole, .band, .stage, .low, .fall, .head, .say, .pr, .more > ol'
    ))
      for (const side of [
        'top',
        'left',
        'width',
        'height',
        'grid-template-columns',
      ])
        el.style.removeProperty(side);
  }
  /** The words of the return stand over the line that lies there. If they are many they are set smaller. */
  function settle(up: HTMLElement, { phone, u }: Sheet, high: number): void {
    const foot = high - (phone ? 844 - 588 : 900 - 640) * u;
    for (let k = 1; k > 0.4; k -= 0.06) {
      up.style.setProperty('--f', k.toFixed(2));
      if (up.offsetTop + up.offsetHeight <= foot) break;
    }
  }
  const stopsNow = () =>
    all('[data-part], .band, .head, .say, .pr, .up, .way, h3').map((el) => ({
      el,
      t: boxOf(el).t,
    }));

  function measure(resized: boolean): void {
    const W = root.clientWidth;
    if (
      resized &&
      page &&
      W === page.sheet.W &&
      Math.abs(root.offsetHeight - page.tall) < 1
    ) {
      // Only the window: a phone's address bar came or went. The page is set by the small window.
      H = innerHeight;
      return;
    }
    const was = where();
    const from = was > H * 0.3 ? (page?.stops ?? stopsNow()) : [];
    const kept = from
      .filter(({ el }) => el.isConnected)
      .reduce<(typeof from)[number] | null>((best, stop) => {
        const far = Math.abs(stop.t - was - H * 0.4);
        return best && Math.abs(best.t - was - H * 0.4) <= far ? best : stop;
      }, null);

    H = innerHeight;
    clear();
    root.dataset.placed = '';
    const { stages, minutes, names, guide } = tale();
    const phone = matchMedia(PHONE).matches;
    const u = boxOf(title).h / (phone ? 400 : 570);
    const sheet: Sheet = { W, H, phone, u };
    const sum = total(minutes) || 10;
    const first = one('.go')?.offsetHeight || 60 * u;
    const button = one('#price .go')?.offsetHeight || first;
    const thin = (phone ? 7 : 13) * u;
    const weight = (min: number) =>
      thin + min * (phone ? 0.42 : 0.62) * ((button - thin) / sum);
    const lying = mix(weight(sum), button, 0.6);

    const back = one('.return');
    const sky = back && one('.sky', back);
    const up = back && one('.up', back);
    // The light needs time.
    const hold = back && !still() ? H * (phone ? 1.04 : 1.2) : 0;
    back?.style.setProperty('--hold', `${hold}px`);
    const turn = (sky?.offsetHeight ?? 0) + hold;
    if (up && sky) settle(up, sheet, sky.offsetHeight);

    const placed = place(sheet, stages, root);
    for (const part of placed.parts) part.y = boxOf(part.el).t;
    const { parts } = placed;
    const boxes: Boxes = {
      before: boxAt('.before'),
      whole: boxAt('.whole'),
      low: boxAt('.low'),
      guide: boxAt('.guide'),
      price: boxAt('#price'),
      go: boxAt('#price .go'),
    };
    const returned = parts.find((part) => part.way === 'return');
    const last = parts.at(-1);
    const ends = last
      ? last.y + (last.way === 'return' ? turn : last.h)
      : (boxes.before ?? boxOf(start)).b;
    const minute = first / sum;
    const scene = makeScene({
      ...placed,
      sheet,
      stages,
      boxes,
      colours,
      weight,
      lying,
      minute,
      nightEnd: returned ? returned.y + 4 : 0,
      ends,
    });

    const canvas = one<HTMLCanvasElement>('.light');
    makeLight =
      returned && canvas
        ? () =>
            makeDawn({
              sheet,
              el: returned.el,
              canvas,
              colours,
              paper: () => paper,
              paperAt: returned.y + hold,
              minutes:
                minutes.length > CROWD
                  ? stages.map((stage) => total(stage.minutes))
                  : minutes,
              last: total(stages[stages.length - 1]?.minutes ?? []),
              minute,
              weight,
              lying,
            })
        : null;
    dawn = makeLight?.() ?? null;

    const tall = root.offsetHeight;
    painter.forget(sheet, tall);
    const { b: foot } = boxOf(start);
    one<SVGRectElement>('.first rect', held)?.setAttribute(
      'height',
      String(foot)
    );
    const there = one<HTMLCanvasElement>('.there');
    if (there)
      painter.picture(there, {
        src: there.dataset.src ?? null,
        role: 'return',
        w: there.offsetWidth,
        h: there.offsetHeight,
      });
    page = {
      sheet,
      tall,
      times: timesOf({ sheet, parts, boxes, hold, ends }),
      parts,
      boxes,
      scene,
      hold,
      turn,
      lower: phone ? Math.max(0, foot - Math.max(H, 832 * u)) : 0,
      read: all('[data-part]').map((el) => ({
        id: el.dataset.part ?? '',
        t: boxOf(el).t,
      })),
      stops: stopsNow(),
      pics: guidePic(sheet, boxes.guide, guide, stages.length < 2),
    };
    over.forget();
    blocks = blocksOf(start, boxOf);
    over.read(
      [...start.querySelectorAll<HTMLElement>('.lede p, .once, .facts')],
      boxOf
    );
    fieldNames = names;
    fieldMinutes = minutes;
    loose = null;
    fresh = true;

    // Whoever was reading further down goes on reading the same words.
    const moved = kept ? boxOf(kept.el).t - kept.t : 0;
    if (Math.abs(moved) > 1) scrollBy({ top: moved, behavior: 'instant' });
  }

  /* ── The loose lines of the opening ── */
  let blocks: Block[] = [];
  let fieldNames: Names = [];
  let fieldMinutes: readonly number[] = [];
  let loose: { t: number; lines: Loose[]; shapes: Shape[] } | null = null;
  function opening({ sheet, lower }: Page, t: number): Shape[] {
    if (loose?.t === t) return loose.shapes;
    const lines = looseLines(sheet, fieldMinutes, 1 - 0.42 * ease(t), lower);
    // You are nearest, so you are on top.
    const shapes = lines
      .map(
        ({ P, half, seed }, i): Shape => ({
          key: `loose${i}`,
          on: 'held',
          within: 'gathering-first',
          d: ink(P, (_, __, j) => half[j] * 2, seed),
          fill: i ? colours.line : colours.you,
        })
      )
      .reverse();
    loose = { t, lines, shapes };
    // You are the first of them, and the only one as dark as the words.
    over.cut(t > 0 ? (lines[0] ?? null) : null, shapes.at(-1)?.d ?? '');
    naming.set({ sheet, lines, names: fieldNames, blocks });
    return shapes;
  }

  /* ── One frame ── */
  /** How far each thing has come, and what it runs after: it starts slowly and it stops slowly. */
  let come: Record<string, number> = {};
  let lag: Record<string, number> = {};
  /** Everything is to be where it belongs, now. */
  let fresh = true;
  let wasY = 0;
  function moveOn(to: Moves, y: number, dt: number): boolean {
    // When the page is moved fast the lines keep up with it, so nothing goes by half drawn.
    const ms = clamp(dt * 1000, 4, 64);
    const pace = Math.abs(y - wasY) / ms;
    const k = 1 - Math.exp(-ms / mix(85, 6, clamp((pace - 2.5) / 4)));
    let going = false;
    for (const name of Object.keys(to)) {
      const end = to[name];
      const led = lag[name] ?? end;
      const own = come[name] ?? end;
      const next = led + (end - led) * k;
      const now = own + (next - own) * k;
      if (Math.abs(end - now) < 0.0006 && Math.abs(end - next) < 0.0006) {
        lag[name] = come[name] = end;
        if (own !== end) going = true;
        continue;
      }
      lag[name] = next;
      come[name] = now;
      going = true;
    }
    return going;
  }
  function frame(now: number, dt: number): Next {
    if (!page) return 'resting';
    const y = where();
    const to = comeBy(page.times, y + H, still());
    to.start = still() ? 0 : clamp(y / H);
    let going = false;
    if (fresh) {
      come = { ...to };
      lag = { ...to };
    } else going = moveOn(to, y, dt);
    wasY = y;
    if (fresh || going) {
      const { shapes, pics, held } = page.scene.now(come);
      painter.paint({
        shapes: [...shapes, ...opening(page, come.start)],
        pics: [...pics, ...page.pics],
        held,
      });
      dawn?.(come.dawn ?? 1);
    }
    fresh = false;
    whereNow(page, y);
    return naming.frame(now) || going ? 'moving' : 'resting';
  }

  /* ── Where you are, and the way to the price ── */
  let read = '';
  function whereNow(
    { read: parts, boxes, scene, parts: all_, turn }: Page,
    y: number
  ) {
    const middle = y + H * 0.55;
    const here = parts.findLast((part) => part.t <= middle)?.id ?? '';
    if (here !== read) {
      read = here;
      at(read);
    }
    if (!dock) return;
    const { price } = boxes;
    const foot = y + H - 40;
    const back = all_.find((part) => part.way === 'return');
    // Before the turn it is night, whatever has already come: with less motion that is everything, the dawn too.
    const waiting =
      !!back && foot < back.y + turn + 40 && (come.dawn ?? 1) < 0.26;
    const dark =
      scene.night !== null &&
      foot > scene.night &&
      (!back || foot < back.y || waiting);
    dock.classList.toggle('night', dark);
    const pays =
      price !== null && y + H > price.t + H * 0.45 && y < price.b - H * 0.2;
    const on = y > H * 0.55 && !pays;
    dock.classList.toggle('on', on);
    dock.inert = !on;
  }

  /* ── Going somewhere ── */
  let leaving: Animation | null = null;
  /** Near things are scrolled to. For anything far the page goes quiet for a moment, and when it comes back everything there is finished. */
  function go(to: HTMLElement): boolean {
    if (!page) return false;
    const wait = to.matches('.return') ? page.hold : 0;
    const most = document.documentElement.scrollHeight - innerHeight;
    const top = clamp(to.getBoundingClientRect().top + scrollY + wait, 0, most);
    const land = () => {
      scrollTo({ top, behavior: 'instant' });
      fresh = true;
      wake();
      painter.near();
    };
    leaving?.cancel();
    leaving = null;
    if (still()) land();
    else if (Math.abs(top - scrollY) < H * 1.3)
      scrollTo({ top, behavior: 'smooth' });
    else {
      const out = root.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 170,
        easing: 'ease-in',
        fill: 'forwards',
      });
      leaving = out;
      out.onfinish = () => {
        if (signal.aborted) return;
        land();
        leaving = root.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 420,
          easing: 'ease-out',
          fill: 'backwards',
        });
        out.cancel();
      };
    }
    return true;
  }
  /** Opens or shuts the rest of a stage's practices. The lines make room for them in the same moment. */
  function unfold(summary: HTMLElement, more: HTMLDetailsElement): void {
    const was = summary.getBoundingClientRect().top;
    more.open = !more.open;
    again();
    const moved = summary.getBoundingClientRect().top - was;
    if (Math.abs(moved) > 1) scrollBy({ top: moved, behavior: 'instant' });
    fresh = true;
    wake();
    painter.near();
  }

  /* ── What can happen ── */
  const quiet = { signal, passive: true };
  /** The top and the bottom of what can be seen, on the page. */
  const screen = (): Point => {
    const y = where();
    return [y, y + H];
  };
  root.addEventListener(
    'click',
    (e) => {
      const target = e.target as Element;
      if (target.closest('.touch')) {
        pointed = false;
        naming.next(screen());
        return;
      }
      const summary = target.closest<HTMLElement>('summary');
      const more = summary?.parentElement;
      if (summary && more instanceof HTMLDetailsElement) {
        e.preventDefault();
        unfold(summary, more);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      const link = target.closest<HTMLAnchorElement>('a[href^="#"]');
      const to = link && one(link.hash);
      if (!to) return;
      e.preventDefault();
      go(to);
      // The keyboard and a screen reader go there too.
      to.focus({ preventScroll: true });
    },
    { signal }
  );
  addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') naming.hush();
    },
    quiet
  );
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener(
    'change',
    () => again(),
    quiet
  );

  /** A mouse is what said the name: it goes when the mouse does. */
  let pointed = false;
  /** A thumb that is down, and the line it is on. */
  let thumb: {
    x: number;
    y: number;
    on: Point;
    line: number | null;
    wait?: ReturnType<typeof setTimeout>;
  } | null = null;
  signal.addEventListener('abort', () => clearTimeout(thumb?.wait));
  hands(root, signal, (hand, _, lifted) => {
    if (!hand) {
      if (thumb) {
        clearTimeout(thumb.wait);
        const { line, on } = thumb;
        thumb = null;
        if (lifted && line !== null) {
          pointed = false;
          naming.say(line, on, screen());
          naming.later(STAYS);
        } else naming.hush();
      } else if (pointed) naming.later(320);
      root.style.cursor = '';
      return;
    }
    const y = where();
    const on: Point = [hand.x, hand.y + y];
    if (hand.touch) {
      if (!thumb) {
        const line = y > H ? null : naming.under(on, 30);
        thumb = { x: hand.x, y: hand.y, on, line };
        if (line !== null)
          thumb.wait = setTimeout(() => naming.hold(line, on), REST);
      } else if (Math.hypot(hand.x - thumb.x, hand.y - thumb.y) > SLIP) {
        // It is a scroll, and the line lets go.
        clearTimeout(thumb.wait);
        thumb.line = null;
        if (naming.busy() === 'hold') naming.hush();
      }
      return;
    }
    const line = y > H ? null : naming.under(on, 13);
    root.style.cursor = line === null ? '' : 'pointer';
    if (line !== null) {
      pointed = true;
      naming.say(line, on, screen());
    } else if (pointed) naming.later(320);
  });

  return {
    measure,
    frame,
    go,
    release() {
      leaving?.cancel();
      naming.hush();
      over.forget();
      painter.release();
      delete root.dataset.placed;
      page = null;
    },
  };
}

/** Where the words of the opening are, so that no name is written over them. */
function blocksOf(start: HTMLElement, boxOf: (el: Element) => Box): Block[] {
  const { t: top, l: left } = boxOf(start);
  const own = start.getBoundingClientRect();
  return [...start.querySelectorAll('.row, p, .top a')].flatMap((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    // Large letters have air above and below them.
    const air =
      Number.parseFloat(getComputedStyle(el).fontSize) > 60 ? 0.16 : 0;
    return [...range.getClientRects()].map(
      (r): Block => [
        r.left - own.left + left,
        r.top - own.top + top + r.height * air,
        r.right - own.left + left,
        r.bottom - own.top + top - r.height * air,
      ]
    );
  });
}

/** The guide's photograph, beside what they say. */
function guidePic(
  { W, phone, u }: Sheet,
  box: Box | null,
  src: string | null,
  day: boolean
): Pic[] {
  if (!box || !src) return [];
  const side = day ? (phone ? 18 : 100) * u : 0;
  const lies = phone
    ? ([side, box.t + 40 * u, W - side, 372 * u] as const)
    : ([side, box.t + 30 * u, W * 0.52 - side, box.h - 40 * u] as const);
  const [x, y, w, h] = lies;
  return [
    {
      key: 'guide',
      src,
      role: day ? 'day' : 'guide',
      lies,
      corners: [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
    },
  ];
}

/** The tooth of the paper: noise, almost too faint to see. */
function grain(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  const c = canvas.getContext('2d');
  if (!c) return canvas;
  const dots = c.createImageData(160, 160);
  for (let i = 0; i < dots.data.length; i += 4) {
    const v = Math.random() < 0.5 ? 0 : 255;
    dots.data.set([v, v, v, Math.random() * 12], i);
  }
  c.putImageData(dots, 0, 0);
  return canvas;
}
