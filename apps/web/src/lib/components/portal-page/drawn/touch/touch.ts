/**
 * "Where you touch" on a page whose words are already there. The page scrolls
 * as any page does; this reads where it is, draws what is open there
 * (`scene.ts`, painted by `inside.ts`), and gives way to a hand (`hand.ts`).
 * When it draws, and when it starts and ends, is `../run.ts`'s.
 *
 * With reduced motion nothing moves by itself.
 */
import type { DrawnBrand } from '../brand';
import { hex } from '../colour';
import { hands } from '../hands';
import { type Drawing, type Life, type Next, type Running, run } from '../run';
import { touchColours } from './colours';
import { darkUnder, type Hand, itself, rise, towards, type Wish } from './hand';
import { makeInside } from './inside';
import {
  type BandHere,
  depthAt,
  type Layout,
  type Line,
  measure,
  partAt,
  reader,
  shapeOf,
} from './measure';
import { makePlain } from './plain';
import { type Giving, makeScene, type Scene, stirs } from './scene';
import { meets, trail } from './shape';
import type { TouchView } from './view';
import { fitOf } from './words';

/** Nothing of the second ink is shown. */
const NOTHING = 'polygon(0 0,0 0,0 0)';
/** The mist drifts at thirty frames a second; only a moving page needs more. */
const DRIFT = 24;
/** A mouse that moved less than this, in pixels, is one on a table that was knocked. */
const KNOCKED = 3;

/** Towards a value, quickly at first; there when it is close enough. */
const ease = (a: number, to: number, speed: number, dt: number): number =>
  Math.abs(to - a) < 0.0015 ? to : a + (to - a) * (1 - Math.exp(-speed * dt));

/** at: told which part of the page is being read, whenever that changes. */
export const startTouch = (
  root: HTMLElement,
  brand: DrawnBrand,
  at: (part: string) => void
): Running => run(root, (life) => touch(root, brand, at, life));

function touch(
  root: HTMLElement,
  brand: DrawnBrand,
  at: (part: string) => void,
  { signal, still, wake }: Life
): Drawing {
  const colours = touchColours(brand);
  const all = (query: string) => [...root.querySelectorAll<HTMLElement>(query)];
  const bar = root.querySelector<HTMLElement>('.bar');

  /* ── What paints it: WebGL, or a flat canvas where there is none ── */
  let canvas: HTMLCanvasElement | null = null;
  let view: TouchView | null = null;
  let sharp = true;
  let scene: Scene | null = null;

  let L: Layout | null = null;
  let sized = '';
  let drawnFor = '';
  let stone = '';
  let dirty = true;

  /* ── What is open now ── */
  let hand: Hand | null = null;
  /** The practice or the stage someone points at. */
  let over: Line | BandHere | null = null;
  let opened = still() ? 1 : 0;
  let opening = false;
  let clock = still() ? 9 : 0;
  const giving: Giving = { el: null, side: 0, at: 0, w: 1, amt: 0 };

  const where = () => -root.getBoundingClientRect().top;
  const wakeUp = () => {
    dirty = true;
    wake();
  };

  /* ── Names as wide as the wall ── */
  const ruler = document.createElement('canvas').getContext('2d');
  function fitNames(): void {
    if (!ruler) return;
    const { family, weight, track } = brand.head;
    ruler.font = `${weight} 200px ${family}`;
    const wide = (text: string) =>
      ruler.measureText(text).width / 200 + track * text.length;
    for (const big of all('.big')) {
      const rows = [...big.querySelectorAll('.o .rw')].map((row) =>
        (row.textContent ?? '').split(' ')
      );
      if (!rows.length) continue;
      const { wide: wall, phone } = fitOf(rows, wide);
      big.style.setProperty('--em-d', wall.toFixed(3));
      big.style.setProperty('--em-p', phone.toFixed(3));
    }
  }

  /* ── Read once, and again when the page changes size ── */
  function readPage(): void {
    fitNames();
    L = measure(root, L, () => opened);
    if (!L || !view) return;
    const { W, H, phone, margin } = L;
    const ratio = Math.min(devicePixelRatio || 1, phone ? 2.5 : 2);
    const size = `${W}x${H}x${ratio}`;
    if (size !== sized) {
      sized = size;
      view.size(W, H + 2 * margin, ratio);
    }
    const shape = shapeOf(L);
    if (shape !== drawnFor) {
      drawnFor = shape;
      view.forget();
    }
    paint();
    dirty = true;
  }
  /** The wall is the page's own background: darker as it closes, in even steps, with the stone's grain over it. */
  function paint(): void {
    if (!L) return;
    const stops = L.depths.flatMap(([y, d], i) => {
      const [y0, d0] = L?.depths[i - 1] ?? [y, d];
      return (i ? [0.25, 0.5, 0.75, 1] : [1]).map(
        (k) =>
          `${hex(colours.wall(d0 + (d - d0) * k))} ${Math.round(y0 + (y - y0) * k)}px`
      );
    });
    root.style.background = `${stone}linear-gradient(${stops.join(',')})`;
  }

  /* ── Drawing it ── */
  /** A name is written twice. What stands in the bright place is the wall's colour; the rest is pale. Neither ever covers the other. */
  function ink(y: number): void {
    if (!L) return;
    const first = L.places[0];
    const now = first && scene?.current.get(first);
    const sight = { l: 0, r: L.W, t: y - 80, b: y + L.H + 80 };
    for (const n of L.names) {
      if (!meets(n, sight)) continue;
      const cut = !n.light && now && n.t < now.b ? trail(now, n) : '';
      const key = n.light ? 'light' : cut || 'wall';
      if (key === n.was) continue;
      n.was = key;
      n.i.style.clipPath = cut ? `path("${cut}")` : NOTHING;
      n.o.style.clipPath = cut
        ? `path(evenodd,"M-40 -40H${n.r - n.l + 80}V${n.b - n.t + 80}H-40Z${cut}")`
        : 'none';
      if (n.light) n.el.classList.add('there');
      if (cut) n.el.classList.add('deep');
    }
    for (const r of L.lines) r.el.classList.toggle('lit', !r.low && r.k > 0.45);
  }
  /** Says how many pieces of stone had to be made for it. */
  function draw(y: number): number {
    if (!L || !view || !scene || !canvas) return 0;
    const open = scene.now(L, { y, giving, opened, still: still() });
    ink(y);
    const top = y - L.margin;
    canvas.style.transform = `translate3d(0,${top}px,0)`;
    const wall = (at: number) => colours.wall(depthAt(L?.depths ?? [], at));
    return view.draw({
      open,
      time: clock,
      y: top,
      wall: [wall(top), wall(top + L.H + 2 * L.margin)],
    });
  }

  /* ── One frame ── */
  let drawn = 0;
  let wasY = -1;
  let moved = 0;
  let down = true;
  /** Where a hand in the dark last was, and since when. */
  let resting = { x: 0, y: 0, t: 0 };
  let lastHand = 0;

  /** What the wall wants to do for a hand, or by itself. */
  function wish(y: number, t: number): { wish: Wish | null; dark: boolean } {
    if (!L || !scene) return { wish: null, dark: false };
    const low = hand && darkUnder(L, scene, hand, y);
    if (hand && low) {
      if (
        Math.hypot(hand.x - resting.x, hand.y - resting.y) > 14 ||
        t - lastHand > 400
      )
        resting = { x: hand.x, y: hand.y, t };
      lastHand = t;
      return { wish: rise(L, low, hand, t - resting.t, still()), dark: true };
    }
    return {
      wish:
        (hand && towards(L, scene, hand, y)) ??
        itself(L, scene, y, t - moved, still()),
      dark: false,
    };
  }
  /** Moves the wall towards what is wished. True while it is still on its way. */
  function give(y: number, t: number, dt: number): boolean {
    const now = still();
    const { wish: to, dark } = wish(y, t);
    if (rested && !dark) unrest();
    if (!to) {
      if (!giving.amt) return false;
      // The dark falls back more slowly than any edge.
      const low =
        !giving.side &&
        L?.places.some((o) => o.kind === 'shut' && o.el === giving.el);
      giving.amt =
        now || giving.amt < 0.6 ? 0 : ease(giving.amt, 0, low ? 0.8 : 1.9, dt);
      return true;
    }
    // One place lets go before another gives way.
    if (
      giving.el &&
      (giving.el !== to.el || giving.side !== to.side) &&
      giving.amt > 4
    ) {
      giving.amt = now ? 0 : ease(giving.amt, 0, 11, dt);
      return true;
    }
    if (giving.amt < 4)
      Object.assign(giving, { el: to.el, side: to.side, at: to.at, w: to.w });
    const at = ease(giving.at, to.at, now ? 99 : to.slow ? 2.6 : 9, dt);
    const slow = to.amt > giving.amt ? 1.9 : 0.9;
    const amt = ease(giving.amt, to.amt, now ? 99 : to.slow ? slow : 5.5, dt);
    const going =
      Math.abs(at - giving.at) > 0.05 || Math.abs(amt - giving.amt) > 0.05;
    giving.w = ease(giving.w, to.w, now ? 99 : 5, dt);
    giving.at = at;
    giving.amt = amt;
    return going || to.waits === true;
  }
  /** Opens a little what someone points at, and what they have reached. True while anything is on its way. */
  function open(y: number, dt: number): boolean {
    if (!L) return false;
    let going = false;
    const to = (it: { k: number }, on: boolean, speed: number) => {
      const k = still() ? Number(on) : ease(it.k, on ? 1 : 0, speed, dt);
      if (k === it.k) return;
      it.k = k;
      going = true;
    };
    if (opened < 1) {
      // It takes its time, but not from somebody who goes on: the next words stand in its light.
      const passed = y / (L.H * 0.7);
      const next = Math.max(passed, opening ? opened + dt / 2.6 : opened);
      const now = still() && next > 0 ? 1 : Math.min(1, next);
      going = now !== opened;
      opened = now;
    }
    for (const band of L.bands) to(band, over === band, 6);
    const middle = y + L.H * 0.52;
    const pointed = L.lines.find((line) => line === over);
    const reached =
      pointed ?? L.lines.find((line) => middle >= line.t && middle < line.b);
    for (const line of L.lines) to(line, line === reached, 5.5);
    return going;
  }
  function frame(t: number, dt: number): Next {
    if (!L || !view) return 'resting';
    const { W, H, places } = L;
    const y = where();
    if (!still()) clock += dt;
    if (y !== wasY) {
      down = y > wasY;
      wasY = y;
      dirty = true;
      moved = t;
      whereNow(y);
    }
    const opens = open(y, dt);
    const gives = give(y, t, dt);
    let going = opens || gives;
    const screen = { l: 0, r: W, t: y, b: y + H };
    // Asked of what was last drawn, and asked again once this frame is.
    const alive = () =>
      !still() &&
      sharp &&
      [...(scene?.current.values() ?? [])].some((n) => stirs(n, screen));
    let made = 0;
    if (dirty || going || (t - drawn > DRIFT && alive())) {
      drawn = t;
      dirty = false;
      made = draw(y);
    }
    // The next piece of stone, one to a frame and never in a frame that made one, so the wall is always ready before it is seen.
    if (!made) {
      const soon = places.filter(
        (o) => o.need && o.need[0] < y + H * 2.4 && o.need[1] > y - H * 1.4
      );
      if (
        view.ahead(
          soon,
          down ? y - 300 : y - H * 1.1,
          down ? y + H * 2.1 : y + H + 300,
          1
        )
      )
        going = true;
    }
    if (going || dirty) return 'moving';
    return alive() ? 'drifting' : 'resting';
  }

  /* ── Where you are ── */
  let read = '';
  function whereNow(y: number): void {
    if (!L || !bar) return;
    const { H, parts, price, places } = L;
    const here = partAt(parts, y + H * 0.5);
    const lifting = places.find((o) => o.kind === 'lifting');
    const light = !!lifting && y + H - 40 > lifting.t + H * 0.06;
    const pays = y + H * 0.8 > price.t && y < price.b - H * 0.35;
    bar.classList.toggle('plain', here?.id === 'whole');
    bar.classList.toggle('away', y < H * 0.62 || pays);
    bar.classList.toggle('light', light);
    bar.style.setProperty(
      '--barwall',
      light ? '' : hex(colours.wall(depthAt(L.depths, y + H * 0.95)))
    );
    if (here?.id !== read) {
      read = here?.id ?? '';
      at(read);
    }
  }

  /** Where the page stops to show something: a stage from its top, the ways to pay with their button, anything else a third of the way down. */
  function restOf(el: HTMLElement): number {
    if (!L) return 0;
    const { H, phone } = L;
    const { box } = reader(root);
    const r = box(el);
    if (el.closest('#start')) return 0;
    if (el.id === 'ways') {
      const first = el.firstElementChild;
      return first ? box(first).t - H * (phone ? 0.05 : 0.09) : r.t;
    }
    const part = el.closest('.stage,#guide,#why,#after');
    if (part) {
      const t = box(part).t;
      if (part === el || r.b < t + H * 0.86) return t;
    }
    return Math.min(r.t - H * 0.3, Math.max(r.t - H * 0.12, r.b - H * 0.8));
  }
  function go(to: HTMLElement): void {
    over = null;
    hand = null;
    window.scrollTo({
      top: restOf(to) + scrollY - where(),
      behavior: still() ? 'instant' : 'smooth',
    });
  }

  /* ── The button in the dark, for someone without a hand on the wall ── */
  let rested: HTMLElement | null = null;
  function unrest(): void {
    if (!rested) return;
    rested.textContent = 'Rest your hand here';
    rested = null;
    if (hand?.stuck) hand = null;
  }
  function rest(button: HTMLElement): void {
    if (rested) unrest();
    else if (L) {
      const r = button.getBoundingClientRect();
      rested = button;
      button.textContent = 'Take it away';
      hand = {
        x: L.phone ? L.W * 0.5 : Math.min(L.W * 0.62, r.left),
        y: r.top + r.height / 2,
        touch: false,
        stuck: true,
      };
    }
    wake();
  }

  /** The practice, or the stage in the overview, that this is in. */
  function pointedAt(target: Element): Line | BandHere | null {
    const row = target.closest('.row');
    if (row) return L?.lines.find((r) => r.el === row) ?? null;
    const item = target.closest('.whole li');
    return (item && L?.bands.find((b) => b.el === item)) || null;
  }

  root.addEventListener(
    'click',
    (e) => {
      const target = e.target as Element;
      const button = target.closest<HTMLElement>('[data-rest]');
      if (button) {
        rest(button);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      const link = target.closest<HTMLAnchorElement>('a[href^="#"]');
      const to = link && root.querySelector<HTMLElement>(link.hash);
      if (!to) return;
      e.preventDefault();
      go(to);
      // The keyboard and a screen reader go there too.
      to.focus({ preventScroll: true });
    },
    { signal }
  );
  let mouse = { x: -99, y: -99 };
  hands(root, signal, (lies, target) => {
    if (lies?.touch) {
      // A thumb on "Take it away" has come to take it away.
      if (rested && target?.closest('[data-rest]')) return;
      unrest();
      hand = lies;
      wake();
      return;
    }
    over = target && pointedAt(target);
    if (!target) {
      // Gone: a hand that was put there with the button stays.
      if (!hand?.stuck) hand = null;
      wake();
      return;
    }
    const knocked =
      lies && Math.hypot(lies.x - mouse.x, lies.y - mouse.y) < KNOCKED;
    if (rested && knocked) return;
    if (lies) mouse = lies;
    unrest();
    hand = over || target.closest('.bar') ? null : lies;
    wakeUp();
  });
  const quiet = { signal, passive: true };
  root.addEventListener(
    'focusin',
    (e) => {
      const target = e.target as Element;
      if (!target.matches(':focus-visible')) return;
      over = pointedAt(target);
      wakeUp();
    },
    quiet
  );
  root.addEventListener(
    'focusout',
    () => {
      over = null;
      wake();
    },
    quiet
  );
  /* ── Begin ── */
  function ready(): void {
    opening = true;
    wake();
  }
  // The place is worth waiting for, but not for long.
  setTimeout(ready, 1500);

  return {
    take(next, how) {
      sharp = how === 'webgl';
      const own = sharp ? makeInside(next, colours) : makePlain(next, colours);
      if (!own) return false;
      canvas = next;
      view = own;
      scene = makeScene(own, (url) => own.get(url, wakeUp));
      sized = drawnFor = stone = '';
      // The place without its tree is still the place.
      own.grow(wakeUp).then(ready, ready);
      const stoneSoon = () => {
        if (view !== own) return;
        own.face().then((css) => {
          if (view !== own) return;
          stone = css;
          paint();
        });
      };
      if ('requestIdleCallback' in window) requestIdleCallback(stoneSoon);
      else setTimeout(stoneSoon, 200);
      return true;
    },
    measure() {
      readPage();
      if (!L || !view) return;
      whereNow(where());
      for (const { pic } of [...L.places, ...(L.beside ? [L.beside] : [])])
        if (pic) view.get(pic, wakeUp);
    },
    frame,
    go(to) {
      go(to);
      return true;
    },
    release() {
      view?.destroy();
      view = scene = null;
    },
  };
}
