/**
 * "It grows around you" while it is open. The page scrolls as any page does;
 * this reads where it is, and sets the light, what stands round you and which
 * words are there to match.
 *
 * The page is a row of stops. At each the words hold still in the middle of
 * the screen, and on the way to the next what stands round them draws back and
 * closes round the new ones. Words come and go by the clock, never by the
 * scroll: wherever a thumb stops they are all there, or not there yet.
 *
 * Until it has started the stops stand one under another, as any page's parts
 * do (`around.css`); `[data-held]` says that the page is held.
 */
import type { WayId } from '$lib/portals/sales/document';
import { contrast, hex, type Rgb } from '../colour';
import { type Drawing, type Life, type Next, type Running, run } from '../run';
import type { AroundColours } from './colours';
import { makeGround } from './ground';
import { clamp, lightAt, mix, type Sun, smooth, type World } from './light';
import { makePlain } from './plain';
import {
  aim,
  below,
  between,
  LAYERS,
  type Opening,
  openingOf,
  piece,
  type Scene,
  type Screen,
  type StopHere,
  type StopKind,
  scenesOf,
  shifted,
  type Timing,
  worldOf,
} from './scenes';
import type { Rect } from './shape';
import type { AroundView, Photograph } from './view';

export interface AroundOf {
  colours: AroundColours;
  /** The portal's stages, read again whenever something is new. */
  stages: () => readonly { depth: number; dawn: number }[];
  /** Told which part of the page is being read, whenever that changes. */
  at: (part: string) => void;
}

/** The stylesheet says the same (`around.css`). */
const TALL = '(max-aspect-ratio: 4/5)';
/** In screens: how long each stop holds, how far it is to the next, and the longer ways when the light goes and when it comes. */
const REST: Record<StopKind, number> = {
  start: 0.22,
  plan: 0.55,
  name: 0.24,
  work: 0.5,
  low: 0.7,
  after: 0.32,
  guide: 0.36,
  voices: 0.4,
  price: 0.7,
  paid: 0.45,
  faq: 0.35,
  end: 0,
};
const WAY = 0.4;
const DIM = 0.56;
const TURN = 0.8;
/** How far it is, in screens, from the last of one stop's words to the first of the next. Short, but where the light turns: that happens with nothing to read on it. */
const GAP = 0.05;
const DARK = 0.28;
const DAWN = 0.45;
/** How far down the screen the words are, when there is room. */
const LIE: Partial<Record<StopKind, number>> = { low: 0.52, end: 0.54 };
/** On a phone a photograph keeps this share of the screen. */
const BAND = 0.27;
/** On a phone the words of a stage's practices lean a little to one side, so what has been laid round you shows on the other. */
const LEAN = 17;
/** Smaller than this, in pixels, the red of the words needs more light to be read. */
const FINE = 24;
/** Big words are red and small ones dark, or both are cream: whichever reads better at its worst. */
const BIG = 'h1, h2, h3, .say, .still, .gloss, .rn, .rc b, .sumup, .org';
/** Every block of words. The ones only read aloud are not on the ground. */
const INKED =
  'h1, h2:not(.vh), h3:not(.vh), p, blockquote, figcaption, li:not(.row), .rn, .rc, .rc b, .keep, .play, summary, .links a, input[type=radio]';
/** Those that are measured as a box, not by their letters. */
const BOXED = '.play, summary, input';

/** What is folded away has a size too, in some browsers. */
const seen = (el: HTMLElement): boolean =>
  el.offsetWidth > 0 &&
  (el.matches('summary') || !el.closest('details:not([open])'));

interface Block extends Rect {
  el: HTMLElement;
  fine: boolean;
}
interface Stop extends StopHere {
  el: HTMLElement;
  /** What moves when there is more to read than the screen holds. */
  inner: HTMLElement;
  part: string;
  src: string | null;
  portrait: HTMLElement | null;
  blocks: Block[];
  /** Each line of words, from its top to its bottom, where they move. */
  lines: [number, number][];
  /** Between which heights of the screen its words are. */
  top: number;
  foot: number;
  /** On the page: where it begins, where its words begin to go, and how far it is to the next. */
  from: number;
  till: number;
  rest: number;
  go: number;
  timing: Timing;
}
interface Page {
  screen: Screen;
  /** How tall the ground is: more than the screen while a phone's own bars are in the way. */
  full: number;
  stops: Stop[];
  scenes: Scene[];
  /** What part of the screen each photograph fills. */
  boxes: (Photograph['box'] | null)[];
  price: number;
}
/** Which stop, how far its words have gone up, and how far on the way to the next. */
interface Where {
  i: number;
  up: number;
  t: number;
}

export function startAround(root: HTMLElement, of: AroundOf): Running {
  const hold = root.querySelector<HTMLElement>('.hold');
  if (!hold) throw new Error('"It grows around you" has nothing to hold');
  return run(hold, (life) => around(root, hold, of, life));
}

function around(
  root: HTMLElement,
  hold: HTMLElement,
  { colours, stages, at }: AroundOf,
  { signal, still, wake, again }: Life
): Drawing {
  const probe = root.querySelector<HTMLElement>('.probe');
  const top = root.querySelector<HTMLElement>('.top');
  const bar = root.querySelector<HTMLElement>('.bar');
  const inside = <T extends Element = HTMLElement>(
    query: string,
    of: Element
  ) => [...of.querySelectorAll<T>(query)];

  let view: AroundView | null = null;
  let page: Page | null = null;
  let sized = '';

  /* ── Reading the page: the words first, then everything that stands is cut to clear them ── */
  /** Where the page has been scrolled to, from its own top. */
  const scrolled = () => -root.getBoundingClientRect().top;
  const stopsNow = (): Stop[] =>
    inside('[data-stop]', root).flatMap((el) => {
      const inner = el.querySelector<HTMLElement>('.in');
      if (!inner) return [];
      const { stop, stage, pic, part } = el.dataset;
      return {
        el,
        inner,
        part: part ?? '',
        kind: (stop ?? 'end') as StopKind,
        k: stage === undefined ? undefined : Number(stage),
        src: pic ?? null,
        pic: pic !== undefined,
        portrait: el.querySelector<HTMLElement>('.portrait'),
        words: [],
        rows: [],
        blocks: [],
        lines: [],
        over: 0,
        top: 0,
        foot: 0,
        from: 0,
        till: 0,
        rest: 0,
        go: 1,
        timing: { off: 0, back: 1, open: [0, 1], close: [0, 1], turn: [0, 1] },
      };
    });

  /** Finds how much of a stop there is, stands it, and reads where its words are. */
  function stand(s: Stop, i: number, screen: Screen, was: DOMRect): void {
    const { W, H, tall } = screen;
    const css = getComputedStyle(root);
    const rem = Number.parseFloat(
      getComputedStyle(document.documentElement).fontSize
    );
    const inRem = (name: string) =>
      Number.parseFloat(css.getPropertyValue(name)) * rem;
    const head = inRem('--head');
    const end = inRem('--foot');
    /** About the middle of the screen. The letters themselves, unless the whole box is asked for. */
    const box = (el: Element, whole = false): Rect => {
      let r: DOMRect;
      if (whole) r = el.getBoundingClientRect();
      else {
        const range = document.createRange();
        range.selectNodeContents(el.querySelector('.t') ?? el);
        r = range.getBoundingClientRect();
      }
      return {
        l: r.left - was.left - W / 2,
        r: r.right - was.left - W / 2,
        t: r.top - was.top - H / 2,
        b: r.bottom - was.top - H / 2,
      };
    };

    s.inner.style.transform = 'none';
    s.el.style.translate = 'none';
    if (tall && s.kind === 'work')
      s.inner.style.setProperty('--lean', `${i % 4 > 1 ? -LEAN : LEAN}px`);
    else s.inner.style.removeProperty('--lean');

    // On a phone a photograph keeps its share of the screen, above the words or below them. If they need more than what is left, they move past it.
    const high = s.inner.offsetHeight;
    const room = H - head - end;
    const up = tall && s.pic;
    const under =
      up && s.kind === 'name' && s.k !== undefined && below(stages(), s.k);
    const left =
      up && high > room * (1 - BAND) ? Math.round(room * (1 - BAND)) : room;
    s.over = Math.max(0, Math.ceil(high - left));
    s.top = head + (left < room && !under ? room - left : 0);
    s.foot = s.top + left;
    s.el.classList.toggle('deep', s.over > 0);
    const share = up ? (under ? 0.2 : 0.84) : (LIE[s.kind] ?? 0.5);
    const lies = s.over ? 0 : (left - high) * (left < room ? 0.5 : share);
    // The opening stands where the stylesheet has it: it was there before this ran.
    s.inner.style.top =
      s.kind === 'start' && !s.over ? '' : `${Math.round(s.top + lies)}px`;

    s.blocks = inside(INKED, s.inner)
      .filter(seen)
      .map((el) => ({
        el,
        fine:
          el.matches(BIG) &&
          Number.parseFloat(getComputedStyle(el).fontSize) < FINE,
        ...box(el, el.matches(BOXED)),
      }));
    s.rows =
      s.kind === 'plan'
        ? inside('.row a', s.inner).map((row) => ({
            ...box(row, true),
            b: Math.max(...inside('.rn, .rc', row).map((el) => box(el).b)),
          }))
        : inside('.row', s.inner)
            .filter(seen)
            .map((row) => box(row, true));
    const all = [
      ...s.blocks,
      ...inside('.cover, .go', s.inner).map((el) => ({
        el,
        fine: false,
        ...box(el, true),
      })),
    ];
    s.words =
      s.kind === 'plan' ? all.filter(({ el }) => !el.closest('.rows')) : all;
    if (s.over && s.kind !== 'plan')
      s.words = [
        {
          l: Math.min(...all.map((q) => q.l)),
          r: Math.max(...all.map((q) => q.r)),
          t: s.top - H / 2,
          b: s.foot - H / 2,
        },
      ];
    if (!i && top)
      s.blocks.push(
        ...inside('a', top).map((el) => ({ el, fine: false, ...box(el) }))
      );
    s.lines = s.over ? linesOf(s.inner, was.top) : [];
    if (s.over) fadeEnds(s, 0, true);
    s.el.style.translate = '';
  }

  /** Where the page stands, so that it can be found again when it is read anew. */
  function placeNow(): Where {
    if (page) return whereIs(page, now);
    // It has not been held yet: the stop in the middle of the screen, as it stands in the page.
    const middle = innerHeight / 2;
    const all = inside('[data-stop]', root);
    const i = all.findLastIndex(
      (el) => el.getBoundingClientRect().top <= middle
    );
    return { i: Math.max(0, i), up: 0, t: 0 };
  }

  function measure(resized: boolean): void {
    if (!view || !probe) return;
    const W = root.clientWidth;
    const H = probe.offsetHeight;
    if (
      resized &&
      page &&
      page.screen.W === W &&
      page.screen.H === H &&
      page.full === hold.offsetHeight
    )
      return;
    const was = placeNow();
    root.dataset.held = '';
    plainly();
    const screen: Screen = { W, H, tall: matchMedia(TALL).matches };
    const stops = stopsNow();
    const origin = hold.getBoundingClientRect();
    stops.forEach((s, i) => {
      stand(s, i, screen, origin);
    });
    const scenes = scenesOf(stops, stages(), screen);
    const dawns = stages().map((stage) => stage.dawn > 0);
    let y = 0;
    stops.forEach((s, i) => {
      const next = stops[i + 1];
      const turns = !!next && scenes[i].lit !== scenes[i + 1].lit;
      const dawn = next?.k !== undefined && dawns[next.k];
      const go = dawn && next.kind === 'name' ? TURN : turns ? DIM : WAY;
      s.go = go * H;
      s.timing = timingOf(s.kind, next?.kind, go, turns, dawn);
      s.from = y;
      s.rest = REST[s.kind] * H;
      s.till = y + s.rest + s.over;
      y = s.till + s.go;
      s.el.dataset.at = String(placeOf(s, i));
    });
    const last = stops[stops.length - 1];
    root.style.setProperty('--walk', `${Math.ceil((last?.till ?? 0) + 2)}px`);

    const full = hold.offsetHeight;
    page = {
      screen,
      full,
      stops,
      scenes,
      boxes: scenes.map((scene, i) =>
        scene.pic ? photographBox(scene, stops[i], screen, hold) : null
      ),
      price: stops.findIndex((s) => s.kind === 'price'),
    };
    const sharp = Math.min(devicePixelRatio || 1, W > 1600 ? 1 : 1.75);
    const size = `${W}x${full}x${H}x${sharp}`;
    if (size !== sized) {
      sized = size;
      view.size(W, full, H, sharp);
    }
    stops.forEach((s, i) => {
      ink(s, scenes[i], screen);
    });

    // Whoever was reading further on goes on reading the same words.
    const own = stops[Math.min(was.i, stops.length - 1)];
    const to = was.t
      ? own.till + was.t * own.go
      : own.from + (was.i ? own.rest * 0.4 : 0) + Math.min(was.up, own.over);
    if (was.i && Math.abs(to - scrolled()) > 1)
      scrollBy({ top: to - scrolled(), behavior: 'instant' });
    now = scrolled();
    speed = 0;
    shown = null;
    here = null;
    // The light on a way to pay goes on from where it is, unless it lies somewhere else now.
    const ways = picked();
    if (resized || lifted.length !== ways.length) lifted = ways;
    if (resized || !open) open = openingNow();
  }

  /** Each block in the colour that reads better there, at its worst. */
  function ink(s: Stop, scene: Scene, { H }: Screen): void {
    const world = worldOf(scene);
    const sun = aim(scene.sun);
    const ups = s.over ? [0, s.over / 2, s.over] : [0];
    const worlds = ups.map((up) =>
      up ? shifted(world, up, H, s.kind === 'plan') : world
    );
    for (const block of s.blocks) {
      const own = block.el.matches(BIG) ? colours.words : colours.ink;
      let dark = Infinity;
      let pale = Infinity;
      ups.forEach((up, n) => {
        for (const fx of [0, 0.5, 1])
          for (const fy of [0.2, 0.88]) {
            const x = mix(block.l, block.r, fx);
            const y = mix(block.t, block.b, fy) - up;
            const on = y + H / 2;
            // Not where the words are not shown.
            if (
              s.over &&
              s.inner.contains(block.el) &&
              (on < s.top || on > s.foot)
            )
              continue;
            const behind = colourAt(worlds[n], sun, x, y);
            dark = Math.min(dark, contrast(behind, own));
            pale = Math.min(pale, contrast(behind, colours.paper));
          }
      });
      block.el.style.color = hex(dark > pale ? own : colours.paper);
    }
  }
  /** The colour behind a point, as the screen will show it. */
  function colourAt(world: World, sun: Sun, x: number, y: number): Rgb {
    const { E, warm, kind } = lightAt(x, y, world, sun);
    return kind === 3 ? colours.last : colours.of(E, warm, sun.dusk);
  }

  /* ── Where the page is ── */
  let now = 0;
  let speed = 0;
  /** The stop whose words are there, or none; and the one that counts as being read. */
  let shown: number | null = null;
  let here: number | null = null;

  /** Everything changes at once, with nothing fading. */
  function plainly(): void {
    root.dataset.swap = '';
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        delete root.dataset.swap;
      })
    );
  }
  function showWords(stops: Stop[], i: number, on: number): void {
    if (on === shown) return;
    shown = on;
    // The space's name and Sign in go with the opening's words.
    top?.toggleAttribute('data-off', on !== 0);
    stops.forEach((s, j) => {
      s.el.toggleAttribute('data-on', j === on);
      s.el.toggleAttribute('data-past', on < 0 ? j <= i : j < on);
    });
  }
  function draw(): void {
    if (!page || !view) return;
    const { stops, scenes, screen, boxes, price } = page;
    const { i, up, t: along } = whereIs(page, now);
    const t = still() ? Math.round(along) : along;
    const s = stops[i];
    const m = s.timing;
    const next = i < stops.length - 1 ? i + 1 : i;
    const at_ = next > i && t > m.back ? next : i;
    showWords(stops, i, at_ > i || t < m.off ? at_ : -1);
    const moved = up ? `translate3d(0,${-up.toFixed(1)}px,0)` : 'none';
    if (s.inner.style.transform !== moved) s.inner.style.transform = moved;
    if (s.over) fadeEnds(s, up, now === scrolled());

    const worldAt = (j: number): World => {
      const scene = scenes[j];
      const all = worldOf(scene);
      if (j === price)
        // The way you have chosen lies in more light than the others.
        all.steps = all.steps.map((step, r) =>
          r && r <= lifted.length
            ? { ...step, k: step.k * (0.9 + 0.1 * lifted[r - 1]) }
            : step
        );
      const world = shifted(
        all,
        j === i ? up : 0,
        screen.H,
        scene.on.kind === 'plan'
      );
      if (open && j === price)
        world.layers[LAYERS + 1] = {
          ...world.layers[LAYERS + 1],
          ...piece(scene, open, 1, screen),
        };
      return world;
    };
    const world = between(worldAt(i), worldAt(next), t, m);
    const sun = sunOf(scenes[i], scenes[next], t, smooth(...m.turn, t));

    const lying = scenes[i].pic ? i : scenes[next].pic ? next : -1;
    const box = boxes[lying];
    const src = stops[lying]?.src;
    const photograph =
      box && src ? { src, box, light: scenes[lying].lit ? 1.08 : 1.5 } : null;
    view.draw(nearOnly(world, sun, page), sun, photograph);
    if (at_ !== here) arrive(page, at_);
  }
  function arrive({ stops, scenes, price }: Page, i: number): void {
    here = i;
    hold.toggleAttribute('data-night', !scenes[i].lit);
    bar?.toggleAttribute('data-off', i === 0 || i === price);
    at(stops[i].part);
    for (const s of stops.slice(Math.max(0, i - 1), i + 4))
      if (s.src) view?.picture(s.src, wake);
  }

  /* ── One frame ── */
  /** How much each way to pay lies in the light, and where the last piece is open. */
  let lifted: number[] = [];
  let open: Opening | null = null;
  const form = () => root.querySelector<HTMLFormElement>('form');
  const picked = (): number[] => {
    const own = form();
    return own
      ? inside<HTMLInputElement>('input[type=radio]', own).map((one) =>
          Number(one.checked)
        )
      : [];
  };
  const openingNow = (): Opening | null => {
    const way = form()?.dataset.way as WayId | undefined;
    return way && page ? openingOf(way, page.screen.tall) : null;
  };
  const ease = (v: number, to: number, dt: number, k: number) =>
    Math.abs(v - to) < 0.002 ? to : v + (to - v) * (1 - Math.exp(-dt * k));

  function frame(_: number, dt: number): Next {
    if (!page) return 'resting';
    const to = scrolled();
    let going = false;
    // It follows the scroll with some weight, and never swings past.
    if (still() || Math.abs(to - now) > page.screen.H * 1.6) {
      now = to;
      speed = 0;
    } else if (now !== to || speed) {
      const k = 11;
      const x = now - to;
      const a = (speed + k * x) * dt;
      const e = Math.exp(-k * dt);
      now = to + (x + a) * e;
      speed = (speed - k * a) * e;
      if (Math.abs(now - to) < 0.3 && Math.abs(speed) < 2) {
        now = to;
        speed = 0;
      }
      going = true;
    }
    lifted = picked().map((v, i) => {
      const was = lifted[i] ?? v;
      const own = ease(was, v, dt, 5);
      if (own !== was) going = true;
      return own;
    });
    const wanted = openingNow();
    if (wanted && open) {
      const [at, wide] = open;
      const own: Opening = [
        ease(at / 60, wanted[0] / 60, dt, 3.2) * 60,
        ease(wide, wanted[1], dt, 3.2),
      ];
      if (own[0] !== at || own[1] !== wide) going = true;
      open = own;
    } else open = wanted;
    draw();
    return going ? 'moving' : 'resting';
  }

  /* ── Going somewhere ── */
  const goTo = (i: number, up = 0, behavior?: ScrollBehavior): void => {
    const s = page?.stops[i];
    if (!s) return;
    scrollBy({
      top: placeOf(s, i) + up - scrolled(),
      behavior: behavior ?? (still() ? 'instant' : 'smooth'),
    });
  };
  /** Which stop something is in, and how far its words must go up for it to be seen well. */
  function find(el: Element): Pick<Where, 'i' | 'up'> | null {
    const i = page?.stops.findIndex((s) => s.el.contains(el)) ?? -1;
    const s = page?.stops[i];
    if (!s) return null;
    if (!s.over || !s.inner.contains(el)) return { i, up: 0 };
    const r = el.getBoundingClientRect();
    const y = r.top - s.inner.getBoundingClientRect().top;
    const room = s.foot - s.top - r.height;
    return { i, up: clamp(y - Math.max(24, room * 0.4), 0, s.over) };
  }

  /* ── What can happen ── */
  root.addEventListener(
    'click',
    (e) => {
      const target = e.target as Element;
      const summary = target.closest('summary');
      const more = summary?.parentElement;
      if (summary && more instanceof HTMLDetailsElement) {
        // The stop is as long as its words: it is read again in the same moment.
        e.preventDefault();
        more.open = !more.open;
        again();
        const to = find(more.open ? (more.querySelector('li') ?? more) : more);
        if (to) goTo(to.i, to.up);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      const link = target.closest<HTMLAnchorElement>('a[href^="#"]');
      const i = link
        ? (page?.stops.findIndex((s) => s.el.id === link.hash.slice(1)) ?? -1)
        : -1;
      if (i < 0) return;
      e.preventDefault();
      goTo(i);
      // The keyboard and a screen reader go there too.
      page?.stops[i].el.focus({ preventScroll: true });
    },
    { signal }
  );
  const quiet = { signal, passive: true };
  root.addEventListener('change', wake, quiet);
  // Reached with the keyboard, a thing is brought to where it can be seen.
  root.addEventListener(
    'focusin',
    (e) => {
      const target = e.target as Element;
      if (!target.matches(':focus-visible') || target.matches('[data-stop]'))
        return;
      const to = find(target);
      if (to && (to.i !== shown || page?.stops[to.i].over))
        goTo(to.i, to.up, 'instant');
    },
    quiet
  );

  let begun = false;
  return {
    take(next, how) {
      view =
        how === 'webgl' ? makeGround(next, colours) : makePlain(next, colours);
      if (!view) return false;
      sized = '';
      return true;
    },
    measure(resized) {
      measure(resized);
      if (begun || !page) return;
      begun = true;
      const i = page.stops.findIndex((s) => s.el.id === location.hash.slice(1));
      if (location.hash && i > 0) {
        goTo(i, 0, 'instant');
        now = scrolled();
      }
    },
    frame,
    go(to) {
      const at = find(to);
      if (at) goTo(at.i, at.up);
      return !!at;
    },
    release() {
      view?.destroy();
      view = null;
      if (!signal.aborted) return;
      // The page is left, or has no stages any more: its words stand in it as they did.
      delete root.dataset.held;
      root.style.removeProperty('--walk');
      for (const s of page?.stops ?? []) {
        s.inner.style.removeProperty('top');
        s.inner.style.removeProperty('transform');
        s.portrait?.removeAttribute('style');
        s.el.classList.remove('deep');
        for (const { el } of s.blocks) el.style.removeProperty('color');
      }
      page = null;
    },
  };
}

/** On the page: where a stop is seen at its best. */
const placeOf = (s: Stop, i: number): number =>
  Math.round(s.from + (i ? s.rest * 0.4 : 0));

function whereIs({ stops }: Page, y: number): Where {
  const i = Math.max(
    0,
    stops.findLastIndex((s) => y >= s.from)
  );
  const s = stops[i];
  return {
    i,
    up: clamp(y - s.from - s.rest * 0.4, 0, s.over),
    t: i < stops.length - 1 ? clamp((y - s.till) / s.go) : 0,
  };
}

/** When things happen on the way from one stop to the next. In the overview the layers pass between the words, so they only move while its words are away. */
function timingOf(
  kind: StopKind,
  next: StopKind | undefined,
  go: number,
  turns: boolean,
  dawn: boolean | undefined
): Timing {
  if (kind === 'plan')
    return {
      off: 0.16,
      back: 0.6,
      open: [0.16, 0.6],
      close: [0.55, 1],
      turn: [0.16, 0.6],
    };
  if (next === 'plan')
    return {
      off: 0.36,
      back: 0.8,
      open: [0, 0.4],
      close: [0.36, 0.84],
      turn: [0.36, 0.8],
    };
  const away = (turns ? (dawn ? DAWN : DARK) : GAP) / go / 2;
  return {
    off: 0.5 - away,
    back: 0.5 + away,
    open: [0, 0.5],
    close: [0.5, 1],
    turn: turns ? [0.5 - away, 0.5 + away] : [0, 1],
  };
}

/** Never lower on the way than at either end, so no shade reaches words it does not reach at rest. e: how far the light has turned. */
function sunOf(a: Scene, b: Scene, t: number, e: number): Sun {
  const highest = Math.max(a.sun.e, b.sun.e);
  const own = (k: 'deg' | 'w' | 'I' | 'A' | 'dusk') =>
    mix(a.sun[k], b.sun[k], e);
  return aim({
    deg: own('deg'),
    w: own('w'),
    I: own('I'),
    A: own('A'),
    dusk: own('dusk'),
    e:
      t < 0.5
        ? mix(a.sun.e, highest, smooth(0, 0.5, t))
        : mix(highest, b.sun.e, smooth(0.5, 1, t)),
  });
}

/** Only what can be seen, or can throw its shade where you are. The rest costs time and changes nothing. */
function nearOnly(world: World, sun: Sun, { screen, full }: Page): World {
  const reach = Math.hypot(
    screen.W / 2 + Math.abs(world.c[0]),
    full / 2 + Math.abs(world.c[1])
  );
  return {
    ...world,
    layers: world.layers.filter((one) => {
      const most = reach + Math.min(260, (one.H * 1.4) / sun.e);
      return one.r.some((v, i) => i % 3 === 0 && v < most);
    }),
  };
}

/** Every line of words and every button, from its top to its bottom. Two that stand side by side count as one. */
function linesOf(inner: HTMLElement, from: number): [number, number][] {
  const controls = '.go, .play, summary';
  const boxes: DOMRect[] = [...inner.querySelectorAll<HTMLElement>(controls)]
    .filter((el) => el.offsetWidth)
    .map((el) => el.getBoundingClientRect());
  const walk = document.createTreeWalker(inner, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let text = walk.nextNode(); text; text = walk.nextNode()) {
    if (!text.textContent?.trim()) continue;
    if (text.parentElement?.closest(`.vh, ${controls}`)) continue;
    range.selectNodeContents(text);
    boxes.push(...range.getClientRects());
  }
  const out: [number, number][] = [];
  const all = boxes
    .map((r): [number, number] => [r.top - from, r.bottom - from])
    .sort((a, b) => a[0] - b[0]);
  for (const [top, end] of all) {
    const last = out[out.length - 1];
    const least = last && Math.min(end - top, last[1] - last[0]);
    if (last && last[1] - top > 0.35 * least) last[1] = Math.max(last[1], end);
    else out.push([top, end]);
  }
  return out;
}

/** Where long words begin and end on the screen. While they move the edges are soft. When they rest, each edge lies between two lines, so a line is there whole or not at all. */
function fadeEnds(s: Stop, up: number, resting: boolean): void {
  let from = s.top - 14;
  let to = s.foot + 3;
  let soft = 24;
  const first = s.lines.findIndex(([top]) => top - up >= from);
  const last = s.lines.findLastIndex(([, end]) => end - up <= to);
  if (resting && first >= 0 && last >= first) {
    const above = s.lines[first - 1];
    const under = s.lines[last + 1];
    const [top] = s.lines[first];
    const [, end] = s.lines[last];
    from = Math.max(top - 2, above ? (above[1] + top) / 2 : -Infinity) - up;
    to = Math.min(end + 2, under ? (end + under[0]) / 2 : Infinity) - up;
    soft = 1;
  }
  s.el.style.setProperty('--deep-a', `${from.toFixed(1)}px`);
  s.el.style.setProperty('--deep-b', `${to.toFixed(1)}px`);
  s.el.style.setProperty('--deep-f', `${soft}px`);
}

/** The part of the screen a photograph has to fill: everything of it that can be seen, and no more. The guide's own place in the page is the largest plain rectangle of that. */
function photographBox(
  scene: Scene,
  s: Stop,
  { W, H }: Screen,
  hold: HTMLElement
): Photograph['box'] {
  const world = worldOf(scene);
  const sun = aim(scene.sun);
  const n = 44;
  const box = { l: W / 2, t: H / 2, r: -W / 2, b: -H / 2 };
  /** How many rows of it there are above each point, without a break. */
  const column = new Array<number>(n + 1).fill(0);
  let best = { area: 0, x: 0, y: 0, w: 0, h: 0 };
  for (let j = 0; j <= n; j++) {
    const y = (j / n - 0.5) * H;
    const clear = y + H / 2 < s.foot;
    for (let i = 0; i <= n; i++) {
      const x = (i / n - 0.5) * W;
      const seen = lightAt(x, y, world, sun).kind === 2;
      column[i] = seen && clear ? column[i] + 1 : 0;
      if (!seen) continue;
      box.l = Math.min(box.l, x);
      box.t = Math.min(box.t, y);
      box.r = Math.max(box.r, x);
      box.b = Math.max(box.b, y);
    }
    if (!s.portrait) continue;
    for (let i = 0; i <= n; i++) {
      let low = Infinity;
      for (let k = i; k <= n && column[k]; k++) {
        low = Math.min(low, column[k]);
        const [w, h] = [k - i, low - 1];
        if (w * h > best.area) best = { area: w * h, x: i, y: j - h, w, h };
      }
    }
  }
  if (s.portrait)
    Object.assign(s.portrait.style, {
      left: `${(best.x * W) / n}px`,
      top: `${(best.y * H) / n}px`,
      width: `${(best.w * W) / n}px`,
      height: `${(best.h * H) / n}px`,
    });
  const more = Math.max(W, H) / n;
  return box.r > box.l
    ? [box.l - more, box.t - more, box.r + more, box.b + more]
    : [-W / 2, -H / 2, W / 2, hold.offsetHeight - H / 2];
}
