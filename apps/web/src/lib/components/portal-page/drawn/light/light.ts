/**
 * "One light" while it is open. You start in the day. The dark comes up from
 * the far corner and you pass through it, and on its other side it is morning.
 *
 * The page scrolls as any page does. This reads where it is, and says where
 * the day, the dark, the morning and your own warmth are (`way.ts`). Only the
 * turn is held still, by the stylesheet, while the morning comes.
 */
import { hex, mixed } from '../colour';
import type { Drawing, Life, Next, Running } from '../run';
import { run } from '../run';
import type { LightColours } from './colours';
import { makeGround } from './ground';
import { makePlain } from './plain';
import type { Hung, LightView, Photograph, Warmth } from './view';
import {
  clamp,
  clearOfMorning,
  dark,
  type Place,
  type Sky,
  type Stop,
  skyAt,
  skyOf,
  smooth,
  type Window,
} from './way';
import { shownTo } from './words';

export interface LightOf {
  colours: LightColours;
  /** The portal has more stages than fit as large ones: the page goes faster as it goes down. */
  many: () => boolean;
  /** Told which part of the page is being read, whenever that changes. */
  at: (part: string) => void;
}

/** The stylesheet says the same (`light.css`). */
const NARROW = '(max-width: 699px)';
/** How much of the light each photograph takes, by where it hangs. */
const GAIN = { first: 1.5, mid: 1.4, low: 1, guide: 3.4, rise: 0.9 } as const;
type Hangs = keyof typeof GAIN;
/** A photograph is this long in coming, in milliseconds. */
const COMING = 700;
/** Stand still in front of the morning and it goes on coming by itself, for this long. */
const STAY = 34;
/** One step of what is said at the turn: when it comes and when it goes, in shares of the turn. */
const BEATS = [
  [-1, 0.24],
  [0.42, 0.9],
] as const;

interface Beat {
  el: HTMLElement;
  /** How far it has moved up, and how much of it is there. */
  y: number;
  o: number;
  /** Where its lines end, in the held part of the page. */
  lines: { r: number; b: number }[];
}
interface Own extends Warmth {
  el: HTMLElement;
  top: number;
  all: boolean;
  sky: boolean;
  beat: Beat | null;
  deep: boolean;
  small: boolean;
  was: string;
}
interface Pic {
  el: HTMLElement;
  src: string;
  hangs: Hangs;
  /** It stays where it is while the page goes on under it. */
  held: boolean;
  x: number;
  top: number;
  w: number;
  h: number;
  /** How far down its own section it hangs. */
  rest: number;
}
/** Words that wait for the dark, or for the light. */
interface Shy {
  el: HTMLElement;
  x: number;
  y: number;
  w: number;
  h: number;
  was: string;
}
/** The first words after the opening. Each line waits until the light is behind it. */
interface First {
  el: HTMLElement;
  lines: { x: number; y: number; end: number }[];
  /** How tall one of them is. */
  tall: number;
  at: number | null;
  was: string;
}
interface Page {
  screen: Window;
  stops: Stop[];
  owns: Own[];
  pics: Pic[];
  shy: Shy[];
  sunny: Shy[];
  first: First | null;
  parts: (readonly [y: number, part: string])[];
  rise: { el: HTMLElement; sky: HTMLElement; y: number; long: number };
  beats: Beat[];
  /** Where the way to the price is not needed: the opening, the price itself, and the end. */
  price: { open: number; from: number; to: number; foot: number };
}

export function startLight(root: HTMLElement, of: LightOf): Running {
  return run(root, (life) => light(root, of, life));
}

function light(
  root: HTMLElement,
  { colours, many, at }: LightOf,
  { signal, still, wake }: Life
): Drawing {
  const one = (query: string, of: Element = root): HTMLElement => {
    const found = of.querySelector<HTMLElement>(query);
    if (!found) throw new Error(`"One light" has no ${query}`);
    return found;
  };
  const all = (query: string, of: Element = root) => [
    ...of.querySelectorAll<HTMLElement>(query),
  ];
  const narrow = matchMedia(NARROW);

  let view: LightView | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let page: Page | null = null;
  let sized = '';

  /* ── Reading the page ── */
  /** Where the page has been scrolled to, from its own top. */
  const scrolled = () => -root.getBoundingClientRect().top;

  function measure(): void {
    if (!view) return;
    const from = root.getBoundingClientRect().top;
    const W = root.clientWidth;
    const H = one('.probe').offsetHeight;
    const s = narrow.matches;
    const screen: Window = { W, H, narrow: s };
    const lots = many();
    const top = (el: Element) => el.getBoundingClientRect().top - from;
    /** Where the last of it is read. */
    const last = (el: HTMLElement) => {
      const y = top(el);
      return Math.max(y, y + el.offsetHeight - H);
    };
    /** Its letters, on the page: a line, or a part of one, at a time. */
    const letters = (el: Element) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return [...range.getClientRects()].map((r) => ({
        l: r.left,
        r: r.right,
        t: r.top - from,
        b: r.bottom - from,
      }));
    };
    const sky = (place: Place, t?: number) => skyOf(place, screen, t, lots);
    /** Next to the edge the light is orange: how far a red word has to be from it to be read. */
    const clear = (s ? 0.07 : 0.16) * H;
    const stops: Stop[] = [];
    const put = (y: number, own: Sky) => stops.push([y, own]);
    /** The day reaches past all these words. */
    const past = (own: Sky, box: Element, query: string, up = 0): Sky => {
      const y = top(box);
      const ends = all(query, box)
        .flatMap(letters)
        .map((r) => r.b - y + own.fall * r.r + up + clear);
      return { ...own, day: Math.max(own.day, ...ends) };
    };

    put(0, past(sky('open'), one('.open'), '.t, .line, .led, .yet, .also > *'));
    const why = root.querySelector<HTMLElement>('.why');
    let first: First | null = null;
    if (why) {
      const y = top(why);
      const up = 0.4 * H;
      if (y - up > 0.2 * H) put(y - up, past(sky('why'), why, '.t', up));
      put(y, past(sky('why'), why, '.t, .more-of'));
      first = firstOf(one('.t', why), letters);
    }

    // The whole way at once. The two edges pass between the rows, so only the deepest stage is in the dark, and they move with the page.
    const plan = one('.plan');
    const rows = all('li', plan);
    const n = rows.length;
    const few = Math.min(1, 4.4 / n);
    const fall = (s ? 0.12 : 0.15) * few;
    const planY = top(plan);
    /** Where an edge through this point meets the left side, from the top of the overview. */
    const meets = (x: number, y: number) => y - planY + fall * x;
    const band = (els: Element[]) => {
      const rects = els.flatMap(letters);
      return {
        from: Math.min(...rects.map((r) => meets(r.l, r.t))),
        to: Math.max(...rects.map((r) => meets(r.r, r.b))),
      };
    };
    const deep = rows.findIndex((row) => row.classList.contains('deep'));
    const gap = (s ? 0.06 : 0.075) * H * (lots ? 0.75 : 1);
    const look = () => {
      const each = rows.map((row) => band(all('.do, .count', row)));
      const own = each[deep];
      const above = [band([one('.tell', plan)]), ...each.slice(0, deep)];
      const under = each.slice(deep + 1);
      return {
        ...own,
        above: Math.max(...above.map((row) => row.to)),
        under: under.length
          ? Math.min(...under.map((row) => row.from))
          : own.to + 2 * gap,
      };
    };
    // Both edges need room between the rows, whatever was written in them.
    const low = rows[deep].style;
    low.margin = '';
    let seen = look();
    const room = [0, 0];
    for (let i = 0; i < 3; i++) {
      const a = gap - (seen.from - seen.above);
      const b = gap - (seen.under - seen.to);
      if (a < 1 && b < 1) break;
      room[0] += Math.max(0, a);
      room[1] += Math.max(0, b);
      low.margin = `${room[0].toFixed(0)}px 0 ${room[1].toFixed(0)}px`;
      seen = look();
    }
    const planEnd = last(plan);
    const whole = (y: number, more?: Partial<Sky>) =>
      dark(screen, fall, (s ? 0.9 : 0.4) * few, {
        day: (seen.above + seen.from) / 2 - (y - planY),
        morn: (seen.to + seen.under) / 2 - (y - planY),
        late: 0.4,
        dawn: 0.5,
        span: s ? 0.36 : 0.15,
        span2: s ? 0.36 : 0.18,
        red: 0.8,
        show: 0.16,
        ...more,
      });
    for (const y of [
      planY - 0.5 * H,
      planY,
      ...(planEnd > planY ? [planEnd] : []),
      planEnd + 0.4 * H,
    ])
      put(y, whole(y));
    // Then you go in: for a moment there is nothing but light, and the dark comes up to meet you.
    const down = all('.first, .mid, .low');
    const mids = all('.mid');
    let into = 0.35;
    if (!s) into = 1.7;
    else if (down[0].classList.contains('low')) into = 1;
    const inside = planEnd + 0.62 * H;
    put(inside, whole(inside, { morn: -0.25 * H, full: 1 }));
    put(
      inside,
      dark(screen, into, 0.9, {
        day: 1.2 * H + into * W,
        late: 0.38,
        full: 1,
        span: s ? 0.5 : 0.3,
        show: 0.2,
      })
    );

    for (const el of down) {
      const y = top(el);
      const end = last(el);
      if (el.classList.contains('first')) {
        // Its edge lies between what is said, which is still in the day, and what you do, which is across it. It is a place in the page: you pass it.
        const near = all('.near .t, .near .nm', el)
          .flatMap(letters)
          .map((r) => r.b - y + into * r.r);
        const far = el.querySelector('.in > *')?.getBoundingClientRect();
        const over = far
          ? far.top - from - y + into * far.left
          : Math.max(...near) + 0.3 * H;
        const day = (Math.max(...near) + over) / 2;
        const own = dark(screen, into, s ? 0.9 : 0.8, {
          day,
          late: 0.42,
          reach: s ? 0.9 : 0.27,
          span: s ? 0.5 : 0.3,
          show: 0.42,
        });
        put(y, own);
        if (s) {
          const stop = Math.max(0, day - 0.3 * H);
          put(y + stop, { ...own, day: day - stop, late: 0.38, show: 0.6 });
        }
      } else if (el.classList.contains('mid')) {
        const i = mids.indexOf(el);
        const own = sky('mid', i / mids.length);
        put(y, own);
        // What you do there begins clear of the edge, however far down the page it stands.
        const does = el.querySelector<HTMLElement>('.does');
        if (!s && does) {
          const pad = Number.parseFloat(getComputedStyle(el).paddingLeft);
          const at = (own.day - (top(does) - y) + 0.07 * H) / own.fall;
          does.style.setProperty(
            '--clear',
            `${Math.max(0, at - pad + 0.02 * W).toFixed(0)}px`
          );
        }
        if (end > y + 40) put(end, sky('mid', (i + 0.45) / mids.length));
      } else {
        const soon = el.classList.contains('soon');
        const rest = y + (soon ? 0.5 * H : 0);
        if (soon) put(y, sky('soon'));
        put(rest, sky('low'));
        if (s) put(Math.max(end, rest + 0.5 * H), sky('low'));
        else {
          // While the last of it is still being read, the first of the morning shows in the far corner.
          const next = sky('guide');
          put(Math.max(end - 0.45 * H, rest + 0.3 * H), sky('low'));
          put(Math.max(end, rest + 0.5 * H), {
            ...next,
            morn: H + next.fall * W - 0.42 * H,
            day: -0.2 * H,
            chill: 0.6,
          });
        }
      }
    }
    const guide = root.querySelector<HTMLElement>('.guide');
    if (guide) {
      put(top(guide), sky('guide'));
      if (last(guide) > top(guide) + 40) put(last(guide), sky('guide'));
    }
    const el = one('.rise');
    const rise = {
      el,
      sky: one('.sky', el),
      y: top(el),
      long: Math.max(1, el.offsetHeight - H),
    };
    for (const [t, place, a] of [
      [0, 'rise', 0],
      [0.2, 'rise', 0],
      [0.44, 'great', 0],
      [0.76, 'great', 1],
      [0.86, 'great', 1],
      [1, 'came', 0],
    ] as const)
      put(rise.y + t * rise.long, sky(place, a));
    const cost = one('.cost');
    const costEnd = last(cost);
    const price = {
      open: one('.open').offsetHeight,
      from: top(one('#price')),
      to: costEnd,
      foot: top(one('.below')),
    };
    put(rise.y + rise.long + 0.75 * H, sky('day', 0.46));
    put(price.from - 0.4 * H, sky('day', 0.46));
    put(costEnd, sky('day', 0.5));
    put(costEnd + 0.6 * H, sky('day', 0.62));
    put(Math.max(costEnd + 0.7 * H, root.offsetHeight - H), sky('day', 0.34));
    stops.sort((a, b) => a[0] - b[0]);

    const holdY = one('.hold').getBoundingClientRect().top;
    const was = new Map(page?.beats.map((beat) => [beat.el, beat]));
    const beats = all('.beat', el).map(
      (beat): Beat => was.get(beat) ?? { el: beat, y: 0, o: 1, lines: [] }
    );
    // By their letters: what holds them is as wide as the screen.
    for (const beat of beats)
      beat.lines = all('.nm, .t', beat.el)
        .flatMap(letters)
        .map(({ r, b }) => ({ r, b: b + from - holdY - beat.y }));
    const place = (el: Element): Shy => {
      const r = el.getBoundingClientRect();
      return {
        el: el as HTMLElement,
        x: r.left,
        y: r.top - from,
        w: r.width,
        h: r.height,
        was: '',
      };
    };
    const before = page;
    page = {
      screen,
      stops,
      first,
      rise,
      beats,
      price,
      owns: ownsOf(screen, from, holdY, beats),
      pics: all('[data-src]').map((el) => {
        const hangs = (Object.keys(GAIN) as Hangs[]).find((name) =>
          el.closest(`.${name}`)
        );
        const held = hangs === 'rise';
        const r = el.getBoundingClientRect();
        return {
          el,
          src: el.dataset.src ?? '',
          hangs: hangs ?? 'mid',
          held,
          x: r.left,
          top: r.top - (held ? holdY : from),
          w: r.width,
          h: r.height,
          rest: el.offsetTop,
        };
      }),
      shy: all(
        '.deep a, .soon .in_, :is(.first, .mid) :is(.about, .prs > li, .more)'
      ).map(place),
      // The overview's words are dark ones: measured by their letters, not by their box, which can be wider.
      sunny: all('.tell > *, .plan li:not(.deep) :is(.do, .count)').map(
        (el) => {
          const rects = letters(el);
          const l = Math.min(...rects.map((r) => r.l));
          const t = Math.min(...rects.map((r) => r.t));
          return {
            el,
            x: l,
            y: t,
            w: Math.max(...rects.map((r) => r.r)) - l,
            h: Math.max(...rects.map((r) => r.b)) - t,
            was: '',
          };
        }
      ),
      parts: all('[data-part]').map(
        (el) => [top(el), el.dataset.part ?? ''] as const
      ),
    };

    // Told anew, a row of the overview can have another part in it: what it left faint is taken back.
    const waits = new Set([...page.shy, ...page.sunny].map(({ el }) => el));
    for (const { el } of [...(before?.shy ?? []), ...(before?.sunny ?? [])])
      if (!waits.has(el)) el.style.removeProperty('opacity');

    const full = canvas?.offsetHeight ?? H;
    const sharp = Math.min(2, devicePixelRatio || 1);
    const size = `${W}x${full}x${sharp}`;
    if (size !== sized) {
      sized = size;
      view.size(W, full, sharp);
    }
    now = scrolled();
    drawn = '';
  }

  /** The warmth is in the last word of what is being said, and lies around that word. */
  function ownsOf(
    { W, narrow: s }: Window,
    from: number,
    holdY: number,
    beats: readonly Beat[]
  ): Own[] {
    const read = all('[data-own]').flatMap((el) => {
      const every = el.dataset.own === 'all';
      const word = every ? el : el.querySelector<HTMLElement>('.own');
      if (!word?.offsetWidth) return [];
      const q = word.getBoundingClientRect();
      const z = Number.parseFloat(getComputedStyle(word).fontSize);
      const sky = !!el.closest('.sky');
      const beat = beats.find((beat) => beat.el.contains(el)) ?? null;
      let near = 1;
      if (el.closest('.lone')) near = 1.7;
      else if (el.classList.contains('ink')) near = 1.9;
      const own: Own = {
        el,
        all: every,
        sky,
        beat,
        deep: !!el.closest('.deep'),
        small: el.tagName === 'H3',
        was: '',
        x0: q.left + 0.08 * q.width,
        x1: q.right - 0.12 * q.width,
        top:
          q.top +
          q.height * 0.6 -
          (beat?.y ?? 0) -
          (sky || beat ? holdY : from),
        y: 0,
        a: 0,
        reach: every
          ? 0.34 * W
          : Math.max(s ? 0.2 * W : 0.06 * W, 1.05 * z) * near,
      };
      const box = (el.querySelector('.t') ?? el).getBoundingClientRect();
      return [{ own, q, z, box }];
    });
    // Once the morning has come it spreads through the line; until then it stays with its word.
    for (const { own, q, z, box } of read) {
      const { style } = own.el;
      const px = (...all: number[]) =>
        all.map((v) => `${v.toFixed(1)}px`).join(' ');
      style.setProperty('--ox', px(q.left + 0.56 * q.width - box.left));
      style.setProperty('--oy', px(q.top + 0.55 * q.height - box.top));
      style.setProperty(
        '--or',
        own.sky
          ? px(0.95 * box.width, 1.1 * box.height)
          : px(0.6 * q.width + 0.5 * z, 0.78 * z)
      );
    }
    return read.map(({ own }) => own);
  }

  /* ── Drawing it ── */
  let now = 0;
  let drawn = '';
  let here = '';
  let ground = '';
  let outward = '';
  /** How long somebody has stood still in front of the morning, 0 to 1. */
  let stay = 0;
  let breath = false;
  const styled = (el: HTMLElement, name: string, value: string) => {
    if (el.style.getPropertyValue(name) !== value)
      el.style.setProperty(name, value);
  };

  function frame(time: number, dt: number): Next {
    if (!page || !view) return 'resting';
    const { screen, rise, beats, stops } = page;
    const { H } = screen;
    const calm = still();
    const y0 = scrolled();
    now = calm ? y0 : y0 + (now - y0) * Math.exp(-dt / 0.08);
    if (Math.abs(y0 - now) < 0.3) now = y0;
    let going = now !== y0;

    const t = (now - rise.y) / rise.long;
    const great = t > 0.4 && t < 0.97;
    stay = calm ? 0 : clamp(stay + (great ? dt / STAY : -dt / 0.9));
    let sky = skyAt(stops, now);
    if (stay > 0)
      sky = {
        ...sky,
        dawn: Math.min(1, sky.dawn + 0.45 * stay * smooth((t - 0.34) / 0.1)),
      };

    for (const beat of beats) {
      const [from, to] = BEATS[Number(beat.el.dataset.beat)] ?? BEATS[0];
      const comes = calm
        ? Number(t >= from - 0.05)
        : smooth((t - from + 0.07) / 0.09);
      const stays = calm ? Number(t < to + 0.05) : 1 - smooth((t - to) / 0.1);
      beat.y = calm ? 0 : -0.05 * H * smooth((t - to) / 0.12);
      // On a phone they come up over the light: they wait until it is not behind them. In their own place they are there, however long they are.
      const free = Math.max(
        clearOfMorning(sky, beat.lines, Math.max(0, rise.y - y0), screen.W),
        smooth(t / 0.04)
      );
      beat.o = comes * stays * (calm ? Math.round(free) : free);
      styled(beat.el, 'opacity', beat.o.toFixed(3));
      styled(beat.el, 'pointer-events', beat.o > 0.3 ? 'auto' : 'none');
      styled(
        beat.el,
        'transform',
        `translate3d(0px, ${beat.y.toFixed(1)}px, 0px)`
      );
    }
    /** What is said in the morning comes by itself too. */
    const up = calm
      ? Number(t > 0.72)
      : Math.max(
          smooth((t - 0.66) / 0.08),
          great ? smooth((stay - 0.5) / 0.16) : 0
        );
    styled(rise.sky, 'opacity', up.toFixed(3));
    const pictured = 1 - smooth((t - 0.36) / 0.12);

    if (shine(page, view, sky, y0, up, pictured, time)) going = true;
    if (wait(page, sky, y0, calm, dt)) going = true;
    around(page, sky, y0);
    if (going) return 'moving';
    // The morning goes on by itself, slowly: half as many pictures are enough.
    return !calm && (great ? stay < 1 : stay > 0) ? 'drifting' : 'resting';
  }

  /** What the light falls on, and your own warmth. Says whether a picture is still coming. */
  function shine(
    { screen, rise, pics, owns }: Page,
    view: LightView,
    sky: Sky,
    y0: number,
    up: number,
    pictured: number,
    time: number
  ): boolean {
    const { W, H } = screen;
    /** Where the held part of the page is, on the screen. */
    const held = rise.y + clamp(y0 - rise.y, 0, rise.long) - y0;
    const all = H + sky.fall * W;
    const lit = [
      smooth(sky.day / (0.14 * H)),
      smooth((all - sky.morn) / (0.14 * H)),
    ] as const;
    let reach = sky.reach * W;
    // A morning that has only just come in falls only a little way.
    if (lit[0] < 0.01)
      reach = Math.min(
        reach,
        0.05 * W + (2 * Math.max(0, all - sky.morn)) / Math.hypot(sky.fall, 1)
      );

    let coming = false;
    const pictures: Hung[] = [];
    for (const pic of pics) {
      const y = pic.top + (pic.held ? held : -y0);
      if (y < 3.2 * H && y + pic.h > -1.5 * H) view.picture(pic.src, wake);
      const photograph = view.known(pic.src);
      if (!photograph || y >= H || y + pic.h <= 0 || !pic.w) continue;
      const age = still() ? COMING : time - photograph.since;
      if (age < COMING) coming = true;
      const there = smooth(age / COMING) * (pic.held ? pictured : 1);
      if (there > 0.002 && pictures.length < 2)
        pictures.push({
          src: pic.src,
          x: pic.x,
          y,
          w: pic.w,
          h: pic.h,
          cut: cutOf(pic, photograph, screen.narrow, many()),
          gain: GAIN[pic.hangs],
          there,
          coming: (y - pic.rest) / H,
        });
    }

    // There is only one warmth. It is with whatever is nearest the middle of the screen, and passes from one to the next.
    const near: { own: Own; far: number; o: number }[] = [];
    for (const own of owns) {
      own.y = own.top + (own.sky || own.beat ? (own.beat?.y ?? 0) + held : -y0);
      own.a = 0;
      let o = 1;
      if (own.beat) o = own.beat.o;
      else if (own.sky) o = up;
      const far = Math.abs(own.y - 0.47 * H);
      if (far < 0.75 * H && o > 0.02) near.push({ own, far, o });
    }
    near.sort((a, b) => a.far - b.far);
    const two = near.slice(0, 2);
    two.forEach(({ own, far, o }, i) => {
      const other = two[1 - i];
      const share = other ? smooth(0.5 + (other.far - far) / (0.09 * H)) : 1;
      own.a =
        share *
        o *
        smooth(1.35 - far / (0.5 * H)) *
        (own.deep || own.all ? 1 : sky.show);
    });
    for (const own of owns) {
      if (own.all || own.y < -H || own.y > 2 * H) continue;
      let shows = sky.show;
      if (own.small) shows = own.a;
      else if (own.deep) shows = 1;
      else if (own.sky) shows = 0.9;
      const show = `${Math.round(100 * shows)}%`;
      if (show === own.was) continue;
      own.was = show;
      own.el.style.setProperty('--show', show);
    }
    const warm = two.map(({ own }) => own).filter((own) => own.a > 0.004);

    // The paper goes with the page, and stands still where the page is held.
    const paper = lit[0] + lit[1] ? rise.y - held : 0;
    const key = [
      ...Object.values(sky),
      reach,
      paper,
      ...pictures.flatMap((p) => [p.x, p.y, p.there]),
      ...warm.flatMap((own) => [own.x0, own.y, own.a]),
    ]
      .map((v) => v.toFixed(3))
      .join(' ');
    if (key !== drawn) {
      drawn = key;
      view.draw({ sky, lit, reach, paper, pictures, own: warm });
    }
    return coming;
  }

  /** What is said in the dark waits until the dark is there, and what is said in daylight until the dark has gone from behind it. Says whether a line is still coming. */
  function wait(
    { screen, shy, sunny, first }: Page,
    sky: Sky,
    y0: number,
    calm: boolean,
    dt: number
  ): boolean {
    const { W, H, narrow: s } = screen;
    const size = sky.near * W;
    const shown = (own: Shy, o: number) => {
      const value = smooth(o).toFixed(2);
      if (value === own.was) return;
      own.was = value;
      own.el.style.opacity = value;
    };
    for (const own of shy) {
      const y = own.y - y0;
      if (y > H || y + own.h < 0) continue;
      const day = y + sky.fall * own.x - sky.day;
      const morn = sky.morn - (y + own.h + sky.fall * own.x);
      shown(own, Math.min(day, morn) / (0.09 * size) + 0.75);
    }
    for (const own of sunny) {
      const y = own.y - y0;
      if (y > H || y + own.h < 0) continue;
      const day = sky.day - (y + own.h + sky.fall * (own.x + own.w));
      const morn = y + sky.fall * own.x - sky.morn;
      shown(own, Math.max(day, morn) / (0.03 * size) + 0.9);
    }
    const lines = first?.lines ?? [];
    const [head, foot] = [lines[0], lines[lines.length - 1]];
    if (!first || !head || head.y - y0 > 1.6 * H || foot.y - y0 < -0.2 * H)
      return false;
    const clear = (s ? 0.07 : 0.16) * H;
    const n = lines.findIndex(
      (line) => sky.day - (line.y - y0 + sky.fall * line.x) < 0.9 * clear
    );
    let end = foot.end;
    if (n === 0) end = -first.tall;
    else if (n > 0) end = lines[n - 1].end;
    const at =
      first.at === null || calm
        ? end
        : end + (first.at - end) * Math.exp(-dt / 0.11);
    first.at = Math.abs(end - at) < 0.5 ? end : at;
    const mask =
      n < 0 && first.at === end ? 'none' : shownTo(first.at, first.tall);
    if (mask !== first.was) {
      first.was = mask;
      first.el.style.maskImage = mask;
    }
    return first.at !== end;
  }

  /** What stands over the light: where you are, the way to the price, and what each has behind it. */
  function around(page: Page, sky: Sky, y0: number): void {
    const { W, H, narrow: s } = page.screen;
    const { price, rise, parts } = page;
    const own = hex(mixed(colours.dark, colours.pit, smooth(sky.chill)));
    if (own !== ground) {
      ground = own;
      root.style.setProperty('--ground', own);
    }
    const edge = 0.05 * sky.near * W;
    const lit = (x: number, y: number) => {
      const at = y * H + sky.fall * x * W;
      return at < sky.day - edge || at > sky.morn + edge;
    };
    // It breathes less where there is light behind the words.
    const out = lit(0.5, 0.3) || lit(0.5, 0.7) ? '.985' : '.9';
    if (out !== outward) {
      outward = out;
      canvas?.style.setProperty('--out', out);
    }
    const bar = root.querySelector<HTMLElement>('.bar');
    if (bar) {
      const off =
        y0 < price.open - 0.55 * H ||
        (y0 > price.from - 0.72 * H && y0 < price.to + 0.55 * H) ||
        y0 > price.foot - 0.76 * H;
      const list = bar.querySelector('details');
      if (off && list?.open) list.open = false;
      // On a phone the words run the whole width, so there is always a strip behind it, light or dark. Light only where nearly all of it stands in the light, or it changes to and fro as the edge passes.
      const pale = s && lit(0.85, 0.94) && lit(0.15, 0.94);
      const corner = lit(1, 1) || lit(1, 0.84);
      const has = {
        off,
        noon: s ? pale : lit(0.74, 0.94),
        // There is light behind it: nothing of the dark is laid under it.
        bare: !s && (lit(0, 1) || lit(0, 0.84) || corner),
        half: !s && !corner && !lit(0.42, 0.86),
        white: s ? pale : y0 > rise.y + rise.long + 0.55 * H,
      };
      for (const [name, on] of Object.entries(has))
        bar.toggleAttribute(`data-${name}`, on);
    }
    const part = parts.findLast(([y]) => y <= y0 + 0.5 * H)?.[1] ?? '';
    if (part !== here) {
      here = part;
      at(part);
      // In for four, out for eight, three times over; and again at the next part of the page.
      breath = !breath;
      if (canvas) canvas.dataset.breath = breath ? 'a' : 'b';
    }
  }

  /* ── Going somewhere ── */
  /** Where the page has to be for this part to be read, at rest. */
  function placeOf(el: HTMLElement): number {
    const y = el.getBoundingClientRect().top + scrolled();
    if (!page) return y;
    if (el.classList.contains('soon')) return y + 0.5 * page.screen.H;
    return el.classList.contains('back') ? y + 0.06 * page.rise.long : y;
  }
  function go(el: HTMLElement, at_once = false): void {
    const by = placeOf(el) - scrolled();
    const far =
      at_once || still() || Math.abs(by) > 2.2 * (page?.screen.H ?? 0);
    scrollBy({ top: by, behavior: far ? 'instant' : 'smooth' });
    if (far) now = scrolled();
    wake();
  }
  root.addEventListener(
    'click',
    (e) => {
      const target = e.target as Element;
      const list = root.querySelector<HTMLDetailsElement>('.where');
      if (list?.open && !target.closest('.where summary')) list.open = false;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      const link = target.closest<HTMLAnchorElement>('a[href^="#"]');
      const to =
        link && root.querySelector<HTMLElement>(`#${link.hash.slice(1)}`);
      if (!to) return;
      e.preventDefault();
      go(to);
      // The keyboard and a screen reader go there too.
      to.focus({ preventScroll: true });
    },
    { signal }
  );
  root.addEventListener(
    'keydown',
    (e) => {
      const list = root.querySelector<HTMLDetailsElement>('.where');
      if (e.key !== 'Escape' || !list?.open) return;
      list.open = false;
      list.querySelector('summary')?.focus();
    },
    { signal }
  );

  let begun = false;
  return {
    take(next, how) {
      view =
        how === 'webgl' ? makeGround(next, colours) : makePlain(next, colours);
      if (!view) return false;
      canvas = next;
      sized = outward = '';
      root.dataset.run = '';
      return true;
    },
    measure() {
      measure();
      if (begun || !page) return;
      begun = true;
      const to =
        location.hash.length > 1 &&
        root.querySelector<HTMLElement>(
          `#${CSS.escape(location.hash.slice(1))}`
        );
      if (to) go(to, true);
    },
    frame,
    go(to) {
      go(to);
      return true;
    },
    release() {
      view?.destroy();
      view = null;
      canvas = null;
      if (!signal.aborted) return;
      // The page is left, or has no stages any more: its words stand in it as they did.
      delete root.dataset.run;
      root.style.removeProperty('--ground');
      page?.first?.el.style.removeProperty('mask-image');
      page = null;
    },
  };
}

/** Where the lines of the first words end, on the page and in their own box. */
function firstOf(
  el: HTMLElement,
  letters: (el: Element) => { r: number; t: number; b: number }[]
): First {
  const lines: { x: number; y: number; t: number }[] = [];
  for (const { r, t, b } of letters(el)) {
    const own = lines.find((line) => Math.abs(line.t - t) < 0.5 * (b - t));
    if (own) {
      own.x = Math.max(own.x, r);
      own.y = Math.max(own.y, b);
    } else lines.push({ x: r, y: b, t });
  }
  lines.sort((a, b) => a.t - b.t);
  const css = getComputedStyle(el);
  const tall = Number.parseFloat(css.lineHeight) || 0;
  const over = Number.parseFloat(css.paddingTop) || 0;
  return {
    el,
    lines: lines.map(({ x, y }, i) => ({ x, y, end: over + (i + 1) * tall })),
    tall,
    at: null,
    was: '',
  };
}

/** Which part of a photograph fits its place. The light comes from above, so it is kept from its top; at the turn only its top half, and in the dark only a corner of it, close to. */
export function cutOf(
  { hangs, held, w, h }: Pick<Pic, 'hangs' | 'held' | 'w' | 'h'>,
  { width, height }: Pick<Photograph, 'width' | 'height'>,
  narrow: boolean,
  many: boolean
): Hung['cut'] {
  const lots = many && hangs === 'mid';
  let near = 1;
  if (hangs === 'low') near = 2.3;
  else if (lots && !narrow) near = 1.5;
  const fit = Math.min(width / w, (height * (held ? 0.5 : 1)) / h) / near;
  const [u, v] = [(w * fit) / width, (h * fit) / height];
  if (hangs === 'low') return [0, 1 - v, u, v];
  return [lots ? 0 : (1 - u) / 2, 0, u, v];
}
