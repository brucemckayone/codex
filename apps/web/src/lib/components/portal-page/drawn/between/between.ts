/**
 * Walks along the slabs as the page is read. The page scrolls down by itself,
 * as every page does: this reads how far it has gone, and moves the eye along
 * by that much. `layout.ts` says where each piece of writing stands, and
 * `slabs.ts` where a slab is on the screen; the words are the page's own
 * elements, put on their slabs with a matrix each.
 *
 * In the page: `[data-k]` is a piece of writing by its key, `.shot` the light
 * a photograph is in, and `.cells` is empty until the title is set out here.
 */
import type { PortalDocument } from '$lib/portals/sales/document';
import { letterWidth } from '../letters';
import type { Drawing, Life, Next, Running } from '../run';
import { run } from '../run';
import type { BetweenColours } from './colours';
import { makeGround } from './ground';
import { type SetOut, type Stop, setOut, type Wall } from './layout';
import { makePlain } from './plain';
import {
  asideOf,
  type Camera,
  cameraOf,
  clamp,
  eyeAt,
  type Hold,
  mix,
  onWall,
  planOf,
  type Shape,
  shapesOf,
  smooth,
  type Two,
} from './slabs';
import { tell } from './story';
import type { BetweenView, Painted, Skin } from './view';
import { growsBy, NARROW, type Screen, type ToldStage } from './words';

export interface BetweenOf {
  colours: BetweenColours;
  /** The space between the letters of large words, in their own heights. */
  track: number;
  doc: () => PortalDocument;
  told: () => readonly ToldStage[];
  /** Which questions stand together, by their places in the list. */
  asked: () => readonly number[][];
  /** The window as it is now: the questions stand in as many columns as it needs. */
  seen: (screen: Screen) => void;
  guideImage: () => string | null;
  /** The part of the page that is being read is another one now. */
  at: (part: string) => void;
}

/** The two slabs part once, when the page is first seen; a photograph comes; the eyes get used to the dark; it gets light; and the stone comes up. In seconds. */
const PARTS = 3.4;
const COMES = 1.1;
const DARK = 6;
const MORNING = 26;
const RISES = 9;
/** Once the reader has stopped for so long, in milliseconds, the slabs come to rest. */
const PAUSE = 380;
/** Quick between the places worth stopping, and all but still at them. */
const STILL = 0.9;
/** A window lower than this, a phone on its side, has no room for a slab with its words: there the page scrolls as any page does. */
const SHORT = 480;
/** Where the words do not fit they are set smaller, by so much at most. With less it is a page like any other too. */
const FITS = [0.9, 0.8];
/** And the ways to pay, which stand closer first. While each of them says what it is, its letters are never smaller than this, in pixels. */
const LEAST_WAYS = 0.85;
const READ = 16;
/** Out of the way. */
const AWAY = 'translate(-300vw, 0)';
const ease = (t: number): number => smooth(0, 1, t);

interface On {
  el: HTMLElement;
  key: string;
  wall: number;
  x: number;
  y: number;
  w: number;
  /** In sight; and kept back, because it belongs to the next stop. */
  shown: boolean | null;
  back: boolean;
}
/** The stone where it comes up: from where to where along the slabs, and how far it has come by itself. */
interface Rising {
  hold: Hold;
  from: number;
  to: number;
  went: number;
}
/** What was being read, so that it can be found again when everything has moved. */
interface Place {
  /** What can be read there, the first of it first, and the part it is in. */
  keys: readonly string[];
  part: string | undefined;
  /** Held on the slabs: how far on towards the next stop, or back. */
  off?: number;
  /** In the page as it scrolls: how far down the screen it stood. */
  top?: number;
}
interface Page extends SetOut {
  W: number;
  H: number;
  L: number;
  phone: boolean;
  /** How far down the page each stop is. */
  at: number[];
  ons: On[];
  rising: Rising[];
}

export function startBetween(root: HTMLElement, of: BetweenOf): Running {
  return run(root, (life) => between(root, of, life));
}

function between(root: HTMLElement, of: BetweenOf, life: Life): Drawing {
  const { signal, still, wake } = life;
  const all = (query: string, inside: Element = root) => [
    ...inside.querySelectorAll<HTMLElement>(query),
  ];
  const one = (query: string): HTMLElement => {
    const found = root.querySelector<HTMLElement>(query);
    if (!found) throw new Error(`"Between" has no ${query}`);
    return found;
  };
  const piece = (key: string) =>
    root.querySelector<HTMLElement>(`[data-k="${key}"]`);
  const narrow = matchMedia(NARROW);

  let view: BetweenView | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let page: Page | null = null;
  let sized = '';
  /** The sizes everything was last read at. */
  let sizes = '';
  let started = false;

  /** Where the page has been scrolled to, from its own top. */
  const scrolled = () => -root.getBoundingClientRect().top;
  const scrollTo = (y: number, behavior: ScrollBehavior) =>
    scrollBy({ top: y - scrolled(), behavior });

  /* ── The words ── */
  /** What a text said before it was broken into lines, and after. */
  const words = new Map<Text, { own: string; now: string }>();
  function setLines(el: HTMLElement | null, lines: string[], f?: number): void {
    if (!el) return;
    if (f !== undefined) el.style.fontSize = `${f}px`;
    const text = (el.querySelector('.say') ?? el).firstChild;
    if (!(text instanceof Text)) return;
    const now = lines.join('\n');
    const kept = words.get(text);
    // A text that is not what was put there is the page's own, and new.
    const own = kept && kept.now === text.data ? kept.own : text.data;
    words.set(text, { own, now });
    if (text.data !== now) text.data = now;
  }
  /** The title in its pieces, one for each slab and line. A screen reader has the whole one. */
  function setTitle({ rows, columns, joined }: SetOut['title']): void {
    const cells = one('.cells');
    const wanted = columns
      ? [0, 1].flatMap((k) => rows.map((row, i) => [row[k], i, k] as const))
      : rows.flatMap((row, i) => [0, 1].map((k) => [row[k], i, k] as const));
    const pieces = wanted
      .filter(([text]) => text)
      .map(([text, i, k]) => [`t${i}.${k}`, text] as const);
    cells.toggleAttribute('data-joined', joined);
    // Those that say the same stay: a finger may be on one, and its end is told to nobody else.
    const now = all('.t', cells).map((el) => [el.dataset.k, el.textContent]);
    if (JSON.stringify(now) === JSON.stringify(pieces)) return;
    cells.replaceChildren(
      ...pieces.map(([key, text]) => {
        const cell = document.createElement('span');
        cell.className = 'on t';
        cell.dataset.k = key;
        cell.textContent = text;
        return cell;
      })
    );
  }
  const sizeOf = (key: string) => {
    const el = piece(key);
    return el ? Number.parseFloat(getComputedStyle(el).fontSize) || 16 : 16;
  };

  /** The page is left, has no stages any more, or has no room to stand still in: its words stand in it as they did. */
  function putBack(): void {
    for (const name of ['run', 'at', 'cut', 'few', 'tight'])
      delete root.dataset[name];
    for (const name of [
      '--f',
      '--step',
      '--facts',
      '--line',
      '--tight',
      '--fit',
    ])
      root.style.removeProperty(name);
    root.querySelector('.cells')?.replaceChildren();
    for (const [text, { own, now }] of words)
      if (text.data === now) text.data = own;
    for (const el of all('.on, section[data-part]')) {
      for (const name of [
        'transform',
        'will-change',
        'font-size',
        'width',
        'height',
        '--seen',
      ])
        el.style.removeProperty(name);
      el.removeAttribute('data-wait');
      el.removeAttribute('data-pale');
    }
    page = null;
  }

  /* ── Finding the place again ── */
  /** Null at the top: there is nothing to go back to. */
  function placeNow(): Place | null {
    const y = scrolled();
    if (y < 1) return null;
    if (page) {
      const n = nearest(page, y);
      const { keys, part } = page.stops[n];
      return { keys, part, off: (y - page.at[n]) / stepFrom(page, n, y) };
    }
    const middle = innerHeight / 2;
    const el = all('.on[data-k]').findLast(
      (one) => one.offsetHeight && one.getBoundingClientRect().top <= middle
    );
    if (!el) return null;
    return {
      keys: [el.dataset.k ?? ''],
      part: el.closest<HTMLElement>('section')?.dataset.part,
      top: el.getBoundingClientRect().top,
    };
  }
  /** From a stop to the one on that side of it, down the page. */
  function stepFrom({ at, H }: Page, n: number, y: number): number {
    const next = at[y < at[n] ? n - 1 : n + 1];
    return next === undefined ? H : Math.abs(next - at[n]);
  }
  function backTo({ keys, part, off = 0 }: Place): void {
    if (!page) return;
    const { stops, at } = page;
    let n = -1;
    for (const key of keys) {
      if (n < 0) n = stops.findIndex((stop) => stop.keys.includes(key));
    }
    if (n < 0) n = stops.findIndex((stop) => stop.part === part);
    if (n < 0) return;
    const y = at[n] + off * stepFrom(page, n, at[n] + off);
    if (Math.abs(y - scrolled()) < 1) return;
    scrollTo(y, 'instant');
    s = null;
    pull = 0;
  }
  /** A page like any other, at the same words. */
  function plainAt(was: Place | null): void {
    putBack();
    if (!was) return;
    const el =
      was.keys.map(piece).find((one) => one?.offsetHeight) ??
      root.querySelector(`section[data-part="${was.part}"]`);
    if (!el) return;
    const by = el.getBoundingClientRect().top - (was.top ?? 0.2 * innerHeight);
    if (Math.abs(by) > 1) scrollBy({ top: by, behavior: 'instant' });
  }

  /* ── Reading the page ── */
  const sizesNow = (): string =>
    [root.clientWidth, one('.probe').offsetHeight, canvas?.offsetHeight].join();
  function measure(resized: boolean): void {
    if (!view || !canvas) return;
    // A phone's own bars come and go as it is scrolled, and nothing here is another size for it.
    if (resized && sizesNow() === sizes) return;
    const was = placeNow();
    setPage(was);
    sizes = sizesNow();
    if (!page) return;
    if (was) backTo(was);
    else if (!started) {
      const id = location.hash.slice(1);
      const n = id ? stopOf(({ part }) => part === id) : -1;
      if (n > 0) go(n, true);
    }
    started = true;
  }
  function setPage(was: Place | null): void {
    if (!view || !canvas) return;
    const doc = of.doc();
    const told = of.told();
    const W = root.clientWidth;
    const H = one('.probe').offsetHeight;
    if (H < SHORT) {
      plainAt(was);
      return;
    }
    root.dataset.run = '';
    const L = canvas.offsetHeight || H;
    const phone = narrow.matches;
    of.seen({ W, H, phone });
    // Only one stage: it is where it gets light.
    const alone = doc.stages.length === 1;
    const stages = doc.stages.map((stage) => ({
      name: stage.name,
      gloss: stage.gloss,
      image: stage.image,
      dawn: alone ? 1 : stage.dawn,
      minutes: stage.practices.map(({ min }) => min ?? 0),
    }));
    const led = doc.guide || doc.voices.length;
    const places = () =>
      tell(
        {
          stages,
          brief: told.map(({ brief }) => brief),
          guide: led ? { image: doc.guide ? of.guideImage() : null } : null,
        },
        { W, H, phone }
      );
    for (const { id, set } of places())
      if (set) one(`#stage-${Number(id.slice(1)) + 1}`).dataset.set = set;

    const ew = (text: string) => letterWidth(text, of.track);
    const { style } = root;
    for (const name of ['--facts', '--line', '--tight', '--fit'])
      style.removeProperty(name);
    delete root.dataset.tight;
    /** A column of questions has to have room for its longest answer. */
    const opened = (el: HTMLElement): number => {
      const column = of.asked()[Number(el.dataset.k?.slice(4))];
      if (!column) return 0;
      const now = [...el.querySelectorAll('details')].findIndex(
        ({ open }) => open
      );
      return growsBy(doc.faq, column, column[now], { W, H, phone });
    };
    const read = (): SetOut => {
      const size = new Map<string, Two>();
      for (const el of all('.on[data-k]'))
        if (!el.matches('.t, .shot, [data-rest]'))
          size.set(el.dataset.k ?? '', [
            el.offsetWidth,
            el.offsetHeight + (el.matches('.faq') ? opened(el) : 0),
          ]);
      return setOut({
        W,
        H,
        phone,
        title: doc.title,
        forYou: doc.forYou?.say ?? null,
        stages,
        voices: doc.voices.length,
        places: places(),
        size,
        ew,
        stepWide: ew,
        bigWide: ew,
        wholeWide: ew,
        forWide: ew,
        lineBase: sizeOf('line') * 0.96,
        factLine: sizeOf('facts') * 1.08,
        stepMeta: sizeOf('step.0') * 1.5,
      });
    };
    let set = read();
    // Twice: the second time, the lines under the title know how much room they have.
    if (set.factsWide !== null && set.lineWide !== null) {
      style.setProperty('--facts', `${Math.floor(set.factsWide)}px`);
      style.setProperty('--line', `${Math.floor(set.lineWide)}px`);
      set = read();
    }
    // Nothing scrolls here, so the ways to pay have to fit: closer together, then a little smaller, then only the chosen one explained, and then that smaller.
    const closer = (step: string): void => {
      if (set.waysOver <= 1) return;
      root.dataset.tight = step;
      style.removeProperty('--tight');
      set = read();
    };
    // Not all of it gets smaller with the letters, so once is not always enough.
    const smaller = (least: number): void => {
      for (let size = 1; set.waysOver > 1 && size > least; ) {
        size = Math.max(least, (0.995 * size) / set.waysOver);
        style.setProperty('--tight', `${size}`);
        set = read();
      }
    };
    // This is where they are compared: each says what it is for as long as they all fit.
    closer('1');
    smaller(Math.max(LEAST_WAYS, READ / sizeOf('ways')));
    closer('2');
    smaller(LEAST_WAYS);
    for (const fit of FITS) {
      if (set.over <= 1) break;
      style.setProperty('--fit', `${fit}`);
      set = read();
    }
    // Every word can be read before anything is drawn behind it.
    if (set.over > 1 || set.waysOver > 1) {
      plainAt(was);
      return;
    }

    style.setProperty('--f', `${set.f}px`);
    setTitle(set.title);
    stages.forEach((stage, i) => {
      const { f, lines } = set.names[i];
      setLines(piece(`s${i}.${stage.gloss ? 'gloss' : 'name'}`), lines, f);
      if (!set.steps) return;
      const row = piece(`step.${i}`)?.querySelector('b') ?? null;
      setLines(row, set.steps.lines[i]);
    });
    if (set.steps) style.setProperty('--step', `${set.steps.size}px`);
    root.toggleAttribute('data-few', !!set.steps?.few);
    if (set.forYou) setLines(piece('for'), set.forYou.lines, set.forYou.f);
    setLines(piece('whole'), set.whole.lines, set.whole.f);
    for (const el of all('.shot')) {
      const spot = set.spots.get(el.dataset.k ?? '');
      if (!spot?.w || !spot.h) continue;
      el.style.width = `${spot.w}px`;
      el.style.height = `${spot.h}px`;
    }

    const ons = all('.on[data-k]').flatMap((el): On[] => {
      const key = el.dataset.k ?? '';
      const spot = el.matches('[data-rest]') ? undefined : set.spots.get(key);
      if (!spot) {
        el.style.transform = AWAY;
        return [];
      }
      el.toggleAttribute('data-pale', !!set.walls[spot.wall].dark);
      const { wall, x, y } = spot;
      const w = el.offsetWidth;
      // It may have been kept back when everything was read again.
      const back = el.hasAttribute('data-wait');
      return [{ el, key, wall, x, y, w, shown: null, back }];
    });

    const { stops, walls } = set;
    const speed = phone ? 0.86 : 1.7;
    const at = [0];
    stops.slice(1).forEach((stop, i) => {
      const long = Math.abs(stop.s - stops[i].s) / speed;
      at.push(at[i] + Math.max(0.34 * H, long));
    });
    const rising: Rising[] = [];
    walls.forEach((wall, i) => {
      const hold = wall.gap?.hold;
      if (!hold) return;
      hold.v = H / 2 - hold.y[hold.y.length - 1] * H;
      const n = stops.findIndex((stop) => stop.wall === i);
      if (hold.y.length > 1 && n > 0)
        rising.push({ hold, from: stops[n - 1].s, to: stops[n].s, went: 0 });
    });
    // What it had come to stays, when only the size is another.
    page?.rising.forEach(({ went }, i) => {
      if (rising[i]) rising[i].went = went;
    });

    // Each part of the page is as long as the way through it, so a link to it lands where it can be read.
    const parts = all('section[data-part]').flatMap((el) => {
      const n = stops.findIndex(({ part }) => part === el.dataset.part);
      return n < 0 ? [] : [{ el, from: at[n] }];
    });
    parts.forEach(({ el, from }, i) => {
      const to = parts[i + 1]?.from ?? at[at.length - 1] + H;
      el.style.height = `${to - from}px`;
    });
    page = { ...set, W, H, L, phone, at, ons, rising };
    stopNow = -1;
    sharpen();
  }
  /** Sharpness is given up before smoothness. */
  let sharp = 1;
  function sharpen(): void {
    if (!page || !view) return;
    const { W, L, phone } = page;
    const want = Math.min(devicePixelRatio || 1, phone ? 2 : 1.75);
    const own = Math.min(want, Math.sqrt(3.4e6 / (W * L))) * sharp;
    const now = `${W} ${L} ${own}`;
    if (now === sized) return;
    sized = now;
    view.size(W, L, own);
  }
  let slow = 0;
  function tune(dt: number): void {
    slow = slow * 0.94 + dt * 60;
    if (slow <= 23 || sharp <= 0.5) return;
    sharp *= 0.84;
    slow = 15;
    sharpen();
  }

  /** How far along the slabs, for how far down the page. */
  function along({ stops, at }: Page, y: number): number {
    const n = stops.length - 1;
    if (y <= 0) return stops[0].s;
    if (y >= at[n]) return stops[n].s;
    let i = 0;
    while (y > at[i + 1]) i++;
    const t = (y - at[i]) / (at[i + 1] - at[i]);
    if (still()) return stops[t > 0.5 ? i + 1 : i].s;
    return mix(
      stops[i].s,
      stops[i + 1].s,
      t - (STILL * Math.sin(2 * Math.PI * t)) / (2 * Math.PI)
    );
  }
  const nearest = ({ at }: Page, y: number): number =>
    at.reduce((b, a, i) => (Math.abs(a - y) < Math.abs(at[b] - y) ? i : b), 0);

  /* ── Moving ── */
  /** Where the eye is along the slabs, how fast it goes, and how far it is drawn to the nearest stop. */
  let s: number | null = null;
  let speed = 0;
  let pull = 0;
  let wasY = Number.NaN;
  let moved = 0;
  let held = false;
  let begun = 0;
  let opened = 0;
  let used = 0;
  let sun = 0;
  let stopNow = -1;
  const sway = [0, 0];
  const swayTo = [0, 0];

  function frame(now: number, dt: number): Next {
    if (!page || !view) return 'resting';
    const { W, H, stops, walls } = page;
    const calm = still();
    const y = scrolled();
    let busy = false;
    // What comes so slowly that half as many pictures show it as well: the eyes in the dark, and the morning.
    let slowly = false;
    if (opened < 1) {
      begun ||= now;
      opened = calm || y > H * 0.4 ? 1 : clamp((now - begun) / (1000 * PARTS));
      busy = true;
    }
    const near = nearest(page, y);
    if (y !== wasY) {
      pull *= Math.exp(-Math.abs(y - wasY) / (0.1 * H)) || 0;
      wasY = y;
      moved = now;
    }
    // When the reader has stopped, the slabs come to rest at the nearest stop, and the page itself never moves.
    if (!calm) {
      const want = stops[near].s - along(page, y);
      if (!held && now - moved > PAUSE) {
        pull += (want - pull) * (1 - Math.exp(-dt * 2.6));
        if (Math.abs(want - pull) < 0.3) pull = want;
      }
      if (pull !== want) busy = true;
    }
    const to = along(page, y) + (calm ? 0 : pull);
    if (s === null || calm || Math.abs(to - s) > W * 2.4) {
      s = to;
      speed = 0;
    } else {
      const k = 10;
      const off = s - to;
      const a = (speed + k * off) * dt;
      const e = Math.exp(-k * dt);
      s = to + (off + a) * e;
      speed = (speed - k * a) * e;
      if (Math.abs(s - to) < 0.12 && Math.abs(speed) < 2) {
        s = to;
        speed = 0;
      } else busy = true;
    }
    for (const i of [0, 1]) {
      sway[i] += (swayTo[i] - sway[i]) * Math.min(1, dt * 2.6);
      if (Math.abs(sway[i] - swayTo[i]) > 0.0006) busy = true;
      else sway[i] = swayTo[i];
    }

    // At the lowest point the light never changes. The reader's eyes do.
    const here = stops[near];
    const down = walls[here.wall].low && Math.abs(s - here.s) < 0.12 * W;
    const eyes = used;
    if (calm) used = down ? 1 : 0;
    else used = clamp(used + (down ? dt / DARK : -dt / 2));
    if (Math.abs(used - eyes) > 1e-4 && used < 1) slowly = true;

    // Morning. It comes with the last of the walking, and then it goes on by itself, as slowly as a morning does.
    const turn = walls.findIndex((wall) => wall.turn);
    let came = 1;
    if (turn > 0) {
      const n = stops.findIndex((stop) => stop.wall === turn);
      const [from, end] = [stops[n - 1].s, stops[n].s];
      came = smooth(0.25, 1, clamp((s - from) / (end - from)));
      // With less motion it stays gold.
      if (s > end - 0.2 * W && sun < 1 && !calm) {
        sun = Math.min(1, sun + dt / MORNING);
        slowly = true;
      }
    }
    // The stone moves as the words do: it goes down slowly, and it comes back up.
    for (const one of page.rising) {
      const { hold, from, to: end } = one;
      const walked = clamp((s - from) / (end - from));
      if (walked > 0.96 && one.went < 1) {
        one.went = calm ? 1 : Math.min(1, one.went + dt / RISES);
        busy = true;
      }
      const t = 0.5 * smooth(0.35, 1, walked) + 0.5 * ease(one.went);
      hold.v = H / 2 - mix(hold.y[0], hold.y[1], t) * H;
    }
    if (near !== stopNow) arrive(page, near);
    if (draw(page, view, s, { now, came, near })) busy = true;
    if (busy) tune(dt);
    if (busy) return 'moving';
    return slowly ? 'drifting' : 'resting';
  }

  /** Paints the slabs that are in sight and puts the words on them. Says whether a photograph is still coming. */
  function draw(
    page: Page,
    view: BetweenView,
    here: number,
    { now, came, near }: { now: number; came: number; near: number }
  ): boolean {
    const { W, H, L, F, vx, vy, walls, starts, phone, turnIn, turnOut } = page;
    const last = walls.length - 1;
    const first = opened < 1 ? 1 - (1 - ease(opened)) ** 3 : 1;
    let at = 0;
    while (at < last && here > starts[at + 1] + 0.1 * W) at++;
    const from = Math.max(0, at - 1);
    const to = Math.min(last, at + 1);
    const light = ease(sun);
    for (const { morning, gap } of walls)
      if (morning && gap)
        gap.reach = mix(
          mix(morning.low, morning.mid, came),
          morning.all,
          light ** 2
        );
    const plan = planOf(walls, [undefined, first]);
    const eye = eyeAt(plan, starts, here, { F, W, turnIn, turnOut });
    const ex =
      asideOf(plan, eye, starts, here, { F, W, vx, phone }) +
      sway[0] * 0.06 * H;
    const camera = cameraOf(plan, eye, {
      F,
      vx,
      vy,
      ex,
      ey: sway[1] * 0.04 * H,
    });
    const shapes = shapesOf(plan, camera, walls, { H, L, W }, [from, to]);
    let coming = false;
    const seen = (src: string): number => {
      const since = view.since(src);
      if (since === null) return 0;
      const t = still() ? 1 : clamp((now - since) / (1000 * COMES));
      if (t < 1) coming = true;
      return t;
    };
    view.draw(
      shapes.map((shape) => painted(shape, walls, { first, came, light })),
      { W, H, L, F, vx: vx + ex, turned: eye.a },
      seen
    );
    putWords(page, camera, here, { from, to, near });
    return coming;
  }
  /** How a shape looks now: the morning, the eyes, and the first opening change it. */
  function painted(
    shape: Shape,
    walls: readonly Wall[],
    { first, came, light }: { first: number; came: number; light: number }
  ): Painted {
    const wall = walls[shape.slab];
    const before: Skin = walls[shape.slab - 1] ?? wall;
    const skin: Skin = { ...wall, full: fullOf(wall, walls) };
    const g = shape.left?.g;
    let hue = g?.hue ?? 0;
    let power = g?.power ?? 1;
    if (wall.low) skin.tone *= 0.6 + 1.5 * used;
    else if (shape.slab === 1 && first < 1)
      skin.tone = mix(walls[0].tone, wall.tone, first);
    if (wall.morning) {
      hue = mix(mix(1.2, 0.72, came), 0.08, light);
      power *= mix(0.7, 1, came);
      skin.full = 0.75 * light;
      skin.shines = mix(0.05, 0.85, came);
    }
    return { shape, skin, before, hue, power: power * (g?.o ?? 1) };
  }
  const fullOf = (wall: Wall, walls: readonly Wall[]): number => {
    if (wall === walls[walls.length - 1]) return 1;
    return wall.id === 'guide' ? 0.8 : 0;
  };

  function putWords(
    page: Page,
    { walls: faced }: Camera,
    here: number,
    { from, to, near }: { from: number; to: number; near: number }
  ): void {
    const { W, ons, stops, walls } = page;
    const stop = stops[near];
    // At rest, only the words that belong here are here: nothing of the next stop shows at the edge.
    const rests = Math.abs(here - stop.s) < 0.05 * W;
    const belongs = ({ key }: On) =>
      stop.keys.includes(key) ||
      key.endsWith('.shot') ||
      (/^t\d/.test(key) && stop.part === 'start');
    // They stay on the screen as the ground does, and leave with the page.
    const y0 = scrolled();
    const over =
      Math.min(0, y0) + Math.max(0, y0 - (root.offsetHeight - page.H));
    const lift = over ? `translateY(${-over}px) ` : '';
    const dpr = devicePixelRatio || 1;
    const whole = (v: number) => (speed ? v : Math.round(v * dpr) / dpr);
    for (const on of ons) {
      const { el, wall, x, y, w } = on;
      const slab = faced[wall];
      let shown = wall >= from && wall <= to;
      if (shown) {
        const [a, , za] = onWall(slab, x, y);
        const [b, , zb] = onWall(slab, x + w, y);
        shown =
          Math.min(za, zb) > 0.12 &&
          Math.min(a, b) < W * 1.4 &&
          Math.max(a, b) > -W * 0.4;
      }
      if (shown !== on.shown) {
        on.shown = shown;
        el.style.willChange = shown ? 'transform' : '';
        if (!shown) el.style.transform = AWAY;
      }
      if (!shown) continue;
      const back = rests && !belongs(on);
      if (back !== on.back) {
        on.back = back;
        el.toggleAttribute('data-wait', back);
      }
      const [k0, k1, k2, k3, k4, k5] = slab.m;
      el.style.transform = slab.square
        ? `${lift}translate3d(${whole(k3 + x)}px, ${whole(y + k4)}px, 0)`
        : `${lift}matrix3d(${k0}, ${k1}, 0, ${k2}, 0, 1, 0, 0, 0, 0, 1, 0, ${k3}, ${k4}, 0, ${k5}) translate(${x}px, ${y}px)`;
      if (walls[wall].low && el.matches('.big'))
        el.style.setProperty('--seen', (0.62 + 0.34 * used).toFixed(3));
    }
  }

  /* ── Arriving somewhere ── */
  function arrive({ stops, walls }: Page, n: number): void {
    stopNow = n;
    const { part, wall } = stops[n];
    if (root.dataset.at !== part) {
      root.dataset.at = part;
      of.at(part);
    }
    // The photographs of the slabs on either side of here.
    for (const { picture } of walls.slice(Math.max(0, wall - 1), wall + 3))
      if (picture) view?.picture(picture, wake);
  }
  /** Straight to a stop, however far: the slabs don't race past on the way. */
  function go(n: number, at_once = false): void {
    if (!page) return;
    const y = page.at[n];
    const far = Math.abs(y - scrolled()) > page.H * 1.6;
    const jump = () => {
      scrollTo(y, 'instant');
      s = null;
      pull = 0;
      wake();
    };
    if (at_once || still()) {
      jump();
      return;
    }
    if (!far) {
      scrollTo(y, 'smooth');
      return;
    }
    root.dataset.cut = '';
    setTimeout(() => {
      if (signal.aborted) return;
      jump();
      setTimeout(() => delete root.dataset.cut, 90);
    }, 200);
  }
  const stopOf = (find: (stop: Stop) => boolean) =>
    page?.stops.findIndex(find) ?? -1;

  root.addEventListener(
    'click',
    (e) => {
      const target = e.target as Element;
      const more = target.closest<HTMLElement>('[data-more]');
      if (more) asked = more.dataset.more ?? null;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      const link = target.closest<HTMLAnchorElement>('a[href^="#"]');
      const id = link?.hash.slice(1);
      const n = id ? stopOf(({ part }) => part === id) : -1;
      if (n < 0) return;
      e.preventDefault();
      go(n);
      // The keyboard and a screen reader go there too.
      root
        .querySelector<HTMLElement>(`#${CSS.escape(id ?? '')}`)
        ?.focus({ preventScroll: true });
    },
    { signal }
  );
  /** The stage somebody asked to see the rest of: they are taken to the first of it, once it is there. */
  let asked: string | null = null;
  function bring(): void {
    if (asked === null) return;
    const i = Number(asked);
    asked = null;
    const button = piece(`s${i}.more`);
    // What is there now that was not: the practices, or what the stage is about.
    const fresh = button?.querySelector('[aria-expanded="true"]')
      ? (root.querySelector<HTMLElement>(`[data-new="${i}"]`) ??
        piece(`s${i}.about`))
      : null;
    const el = fresh ?? button;
    const key = el?.dataset.k;
    const n = key ? stopOf(({ keys }) => keys.includes(key)) : -1;
    if (n >= 0) go(n, true);
    (el?.querySelector<HTMLElement>('h3, button') ?? el)?.focus({
      preventScroll: true,
    });
  }

  const quiet = { signal, passive: true };
  // By the keyboard: at once, so the ring is never out of sight.
  root.addEventListener(
    'focusin',
    (e) => {
      const target = e.target as Element;
      if (!target.matches(':focus-visible')) return;
      const key = target.closest<HTMLElement>('.on')?.dataset.k;
      const n = key ? stopOf(({ keys }) => keys.includes(key)) : -1;
      if (page && n >= 0 && n !== nearest(page, scrolled())) go(n, true);
    },
    quiet
  );
  addEventListener(
    'touchstart',
    () => {
      held = true;
    },
    quiet
  );
  for (const over of ['touchend', 'touchcancel'] as const)
    addEventListener(
      over,
      (e) => {
        held = e.touches.length > 0;
        moved = performance.now();
        wake();
      },
      quiet
    );
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' || still()) return;
      swayTo[0] = (e.clientX / innerWidth) * 2 - 1;
      swayTo[1] = (e.clientY / innerHeight) * 2 - 1;
      wake();
    },
    quiet
  );

  return {
    take(next, how) {
      view =
        how === 'webgl'
          ? makeGround(next, of.colours)
          : makePlain(next, of.colours, wake);
      if (!view) return false;
      canvas = next;
      sized = '';
      return true;
    },
    measure(resized) {
      measure(resized);
      if (page) bring();
    },
    frame,
    go(to) {
      const { part, k } = to.dataset;
      const n = stopOf((stop) =>
        k ? stop.keys.includes(k) : stop.part === part
      );
      if (n >= 0) go(n);
      return n >= 0;
    },
    release() {
      view?.destroy();
      view = null;
      canvas = null;
      if (signal.aborted) putBack();
    },
  };
}
