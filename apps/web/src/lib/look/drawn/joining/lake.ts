/**
 * The lake behind signing in and joining. It knows three things: where the
 * words are, how much light there is, and where the water was touched. It is
 * never told what was typed, only that something was.
 *
 * About seven seconds after the last touch the water slows and is still, and
 * then nothing is drawn. Opening it, letting go of it, a hidden tab and a slow
 * screen are `../land/scene`, the same for every page.
 */
import { reducedMotion } from '$lib/motion/view-transition';
import MARK_URL from '../art/mark-288.webp?url';
import type { Box } from '../land/boxes';
import { hush } from '../land/hush';
import { landCrew } from '../land/jobs';
import { markMask } from '../land/letters';
import { linesIn } from '../land/lines';
import type { Picture } from '../land/picture';
import { type Scene, type Stage, startScene } from '../land/scene';
import type { Landing } from '../sky/horizon';
import type { Lifted } from './carry';
import type { Water } from './going-in.svelte';
import { RINGS } from './lake-size';

export interface Lake extends Scene, Water {
  /** They are in this field. */
  at(field: HTMLInputElement): void;
  /** Something was written in it. */
  typed(field: HTMLInputElement): void;
  /** The water itself was pressed, in the window. */
  touched(x: number, y: number): void;
  /** How much light there is, 0 to 1. */
  light(to: number): void;
  /** The words are elsewhere, or other words. */
  words(): void;
}

const MAPS = ['u_field', 'u_quiet'] as const;
type MapName = (typeof MAPS)[number];

const WORDS =
  '.vb a, .vb button, .vf a, .vf p, .jn :is(h1, p, li, label, a, button)';
/** The clean paper of a page by day, and of one in the dark. */
const PAPER = [0.957, 0.91, 0.824];
const NIGHT = [0.102, 0.012, 0.016];
/** The same sun, there: how much of its radius is its face, and how far apart its lines are. */
const FACE = 0.985 / 1.09;
const PEN = 13 / 17;
/** And how much larger its mark is on that face, laid over this one. */
const MARK = 1.06;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** One place where the water was touched. */
interface Ring {
  born: number;
  x: number;
  y: number;
  strength: number;
  /** How far out it goes, and in how many seconds. */
  far: number;
  life: number;
  /** A letter's: the first to give up its place. */
  small?: boolean;
  /** It closes in on its place. */
  back?: boolean;
}
/** Something that takes a while, and tells when it is done. */
interface Going {
  began: number;
  ms: number;
  from: number;
  done: () => void;
}

/** Where the horizon is and how large the sun, from the still picture behind it. */
interface Laid {
  wide: number;
  high: number;
  horizon: number;
  x: number;
  radius: number;
  /** How large the pen is here. */
  pen: number;
  phone: boolean;
}

let ruler: CanvasRenderingContext2D | null | undefined;

/** How far what is written in a field reaches. */
function writtenWidth(
  field: HTMLInputElement,
  letters = field.value.length
): number {
  const style = getComputedStyle(field);
  const size = Number.parseFloat(style.fontSize);
  if (field.type === 'password') return letters * size * 0.6;
  ruler ??= document.createElement('canvas').getContext('2d');
  if (!ruler) return letters * size * 0.55;
  ruler.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return ruler.measureText(field.value.slice(0, letters)).width;
}

export function startLake(
  root: HTMLElement,
  ondrawn: () => void,
  onstill: () => void
): Lake | undefined {
  const canvas = root.querySelector<HTMLCanvasElement>('.jn-scene canvas');
  const place = canvas?.parentElement;
  const sun = root.querySelector<HTMLElement>('.jn-sun');
  if (!canvas || !place || !sun) return undefined;

  const still = reducedMotion();
  const { every, linesOf } = linesIn(place, '.dr-btn, .dr-burger');
  const rings: (Ring | null)[] = Array.from({ length: RINGS }, () => null);

  let picture: Picture<MapName> | null = null;
  let laid: Laid | null = null;
  let light = 0;
  let wanted = 0;
  let quiet = 1;
  let quieter = 1;
  let rising: Going | null = null;
  let opening: Going | null = null;
  let meeting: (Going & { to: Landing }) | null = null;
  /** Lifted from its page: how far down that was. */
  let down: number | null = null;
  let over: HTMLElement | null = null;
  let time = 12;
  let stir = 1;
  let touchedAt = performance.now();
  let stale = true;

  const scene = startScene<MapName>({
    canvas,
    shader: async () => (await import('./lake.frag')).FRAG,
    maps: MAPS,
    most: { wide: 1.5, phone: 1.5 },
    begin,
    ondrawn,
    onstill() {
      settle();
      over?.remove();
      onstill();
    },
  });
  const wake = () => {
    touchedAt = performance.now();
    scene.wake();
  };
  /** Nobody waits for a picture that will not come. */
  function settle() {
    rising?.done();
    opening?.done();
    meeting?.done();
    rising = null;
    opening = null;
    meeting = null;
  }

  async function begin(stage: Stage<MapName>) {
    const mask = await markMask(MARK_URL);
    const mark = mask && (await landCrew(stage.gone)('mark', mask));
    if (stage.gone.aborted || !mark) return null;
    picture = stage.picture;
    picture.map('u_field', 'fine4', mark.n, mark.n, mark.out);
    picture.set('u_eye', mark.eye);
    const listening = { signal: stage.gone, passive: true };
    const again = () => {
      stale = true;
      stage.wake();
    };
    const size = new ResizeObserver(again);
    size.observe(place as HTMLElement);
    window.addEventListener('resize', again, listening);
    window.addEventListener('pointermove', wake, listening);
    document.fonts?.addEventListener('loadingdone', again, listening);
    stage.gone.addEventListener(
      'abort',
      () => {
        size.disconnect();
        settle();
      },
      { once: true }
    );
    return { frame: ({ dt }: { dt: number }) => frame(dt) };
  }

  /** The words, and in a field only the letters, so the light can lie in the rest of it. */
  function wordsNow(): Box[] {
    const corner = (place as HTMLElement).getBoundingClientRect();
    const seen = (el: HTMLElement) => el.offsetParent !== null;
    const written = every('.jn input:not([type=hidden])', root)
      .filter(seen)
      .flatMap((el): Box[] => {
        const field = el as HTMLInputElement;
        if (!field.value) return [];
        const box = field.getBoundingClientRect();
        return [
          [
            box.x - corner.x,
            box.y - corner.y,
            Math.min(box.width, writtenWidth(field) + 16),
            box.height - 10,
          ],
        ];
      });
    return [...every(WORDS, root).filter(seen).flatMap(linesOf), ...written];
  }

  function lay(to: Picture<MapName>, from: HTMLElement, mark: HTMLElement) {
    const { offsetWidth: wide, offsetHeight: high } = from;
    const phone = wide < 901;
    laid = {
      wide,
      high,
      horizon: mark.offsetHeight,
      x: mark.offsetLeft + mark.offsetWidth / 2,
      radius: mark.offsetWidth / 2.2,
      pen: wide < 700 ? 0.72 : Math.min(1.15, Math.max(0.8, wide / 1440)),
      phone,
    };
    const map = hush({
      small: wordsNow(),
      big: [],
      W: wide,
      H: high,
      pad: phone ? 6 : 12,
      wide: phone ? 3 : 4,
    });
    to.map('u_quiet', 'bytes2', map.w, map.h, map.out);
    to.set('u_page', [wide, high]);
  }

  /** From under the horizon to just over it; the last half of the light is the sun itself. */
  function sunNow({ x, horizon, radius, wide, phone }: Laid): number[] {
    const day = inOut(clamp((light - 0.5) * 2));
    const up = light < 0.5 ? mix(-0.64, 0.04, light * 2) : mix(0.04, 1.02, day);
    return [
      x - (phone ? 0 : wide * 0.145) * day,
      horizon - up * radius,
      radius,
      (2 * radius) / 0.76,
    ];
  }

  function ringsNow(now: number): Float32Array {
    const out = new Float32Array(RINGS * 4);
    rings.forEach((ring, i) => {
      if (!ring) return;
      const t = (now - ring.born) / 1000 / ring.life;
      if (t >= 1) {
        rings[i] = null;
        return;
      }
      if (t < 0) return;
      const reach = ring.back ? 1 - inOut(t) : 1 - (1 - t) ** 1.7;
      const strength = ring.back
        ? Math.min(1, t * 4) * (1 - t ** 6)
        : Math.min(1, t * 9) * (1 - t) ** 1.15;
      out.set(
        [
          ring.x,
          ring.y,
          Math.max(1, reach * ring.far),
          ring.strength * strength,
        ],
        i * 4
      );
    });
    return out;
  }

  function frame(dt: number): boolean {
    if (!picture) return false;
    // Lifted, it has no page to measure any more.
    if (stale && down === null) {
      stale = false;
      lay(picture, place as HTMLElement, sun as HTMLElement);
    }
    if (!laid) return false;
    const now = performance.now();

    let opened = 0;
    if (rising) {
      const t = clamp((now - rising.began) / rising.ms);
      light = mix(rising.from, 1, 0.75 * t + 0.25 * inOut(t));
      if (t === 1) {
        const { done } = rising;
        rising = null;
        wanted = 1;
        done();
      }
    } else light = still ? wanted : mix(light, wanted, 1 - Math.exp(-dt / 0.9));
    if (opening) {
      opened = clamp((now - opening.began) / opening.ms);
      if (opened === 1) opening.done();
    }
    const there = meeting
      ? inOut(clamp((now - meeting.began) / meeting.ms))
      : 0;
    if (meeting && there === 1) meeting.done();
    quiet = still ? quieter : mix(quiet, quieter, Math.min(1, dt * 7));

    const moves =
      !!rising ||
      (!!opening && opened < 1) ||
      (!!meeting && there < 1) ||
      rings.some(Boolean) ||
      Math.abs(wanted - light) > 0.002 ||
      Math.abs(quieter - quiet) > 0.01;
    const awake = moves || now - touchedAt < 7000 ? 1 : 0;
    stir = mix(stir, awake, Math.min(1, dt * 0.9));
    if (!still) time += dt * stir;

    const { set } = picture;
    set('u_css', [laid.wide, laid.high]);
    set('u_dpr', picture.dpr);
    set('u_time', time);
    set('u_vh', window.innerHeight);
    set('u_l', light);
    set('u_qk', quiet);
    set('u_pulse', -9);
    set('u_wide', laid.wide < 700 ? 0.42 : 0.05);
    set('u_rg[0]', ringsNow(now), true);
    set('u_open', opened);
    view(picture, laid, there);
    return moves || stir > 0.02;
  }

  /** Where the horizon and the sun are: here, or `t` along to where For you has them. */
  function view({ set }: Picture<MapName>, from: Laid, t: number) {
    const sun = sunNow(from);
    set('u_mute', t);
    if (!meeting) {
      set('u_h', from.horizon);
      set('u_k', from.pen);
      set('u_sun', sun);
      set('u_far', [0, 1, 0, 0]);
      return;
    }
    const { to } = meeting;
    const top = down ?? 0;
    const [x = 0, y = 0, radius = 0] = sun;
    const r = mix(radius, to.sun.r * FACE, t);
    set('u_h', mix(from.horizon, top + to.horizon, t));
    set('u_k', mix(from.pen, to.pen * PEN, t));
    set('u_sun', [
      mix(x, to.sun.x, t),
      mix(y, top + to.sun.y, t),
      r,
      ((2 * r) / 0.76) * mix(1, MARK, t),
    ]);
    set('u_far', [to.left, to.deep, to.dark ? 1 : 0, t]);
    const [left, high, w, h] = to.words;
    set('u_say', [left, top + high, w, h]);
  }

  function add(ring: Omit<Ring, 'born'>) {
    if (still || !laid) return;
    let i = rings.indexOf(null);
    if (i < 0) {
      // A letter's gives way first, the oldest of them.
      i = 0;
      for (const [j, one] of rings.entries()) {
        const than = rings[i];
        if (one?.small && (!than?.small || one.born < than.born)) i = j;
      }
    }
    rings[i] = {
      ...ring,
      born: performance.now(),
      y: Math.max(ring.y, laid.horizon + 6),
    };
    wake();
  }
  /** The line a field is written on, `along` it, from the corner of the picture. */
  function under(field: Element, along: number): { x: number; y: number } {
    const box = field.getBoundingClientRect();
    const corner = (place as HTMLElement).getBoundingClientRect();
    return { x: box.x - corner.x + along, y: box.bottom - corner.y - 4 };
  }
  const middle = (field: Element) => field.getBoundingClientRect().width / 2;
  const across = () => Math.max(laid?.wide ?? 0, 700) * 0.95;
  const takes = (ms: number, begin: (going: Going) => void) =>
    new Promise<void>((done) => {
      if (still || !picture) return done();
      begin({ began: performance.now(), ms, from: light, done });
      wake();
    });

  function open(ms: number) {
    const dark = document.documentElement.dataset.theme === 'dark';
    picture?.set('u_to', dark ? NIGHT : PAPER);
    return takes(ms, (going) => {
      opening = going;
    });
  }

  /** Out of its page, to where it stands in the window, and over whatever comes. */
  const lift = (): Lifted | null => {
    if (still || !picture || !laid || down !== null) return null;
    const { left, top } = place.getBoundingClientRect();
    down = -top;
    const hangs = document.createElement('div');
    hangs.setAttribute('aria-hidden', 'true');
    // Said here and not in a sheet: the sheets of its page go with the page.
    // Over everything: the app's own bar draws its line above all else.
    hangs.style.cssText =
      'position:fixed;inset:0;overflow:hidden;z-index:calc(var(--z-toast) + 1)';
    canvas.style.cssText = `position:absolute;left:${left}px;top:${top}px;width:${laid.wide}px;height:${laid.high}px;max-width:none;opacity:1;transition:none`;
    hangs.appendChild(canvas);
    document.body.appendChild(hangs);
    over = hangs;
    scene.wake();
    return {
      over: hangs,
      open,
      meet(ms, to) {
        picture?.set('u_to', to.dark ? NIGHT : PAPER);
        return takes(ms, (going) => {
          meeting = { ...going, to };
        });
      },
      drop() {
        hangs.remove();
        scene.stop();
        // Its page still stands: there it is the still picture again.
        if (root.isConnected) onstill();
      },
    };
  };

  return {
    ...scene,
    // Lifted, it outlives its page: who lifted it lets go of it.
    stop() {
      if (down === null) scene.stop();
    },
    lift,
    at(field) {
      add({
        ...under(field, middle(field)),
        strength: 0.85,
        far: across(),
        life: 6,
      });
    },
    typed(field) {
      const end = field.getBoundingClientRect().width - 8;
      const at = field.selectionStart ?? field.value.length;
      add({
        ...under(field, Math.min(writtenWidth(field, at), end)),
        strength: 0.62,
        far: 150 * (laid?.pen ?? 1),
        life: 1.7,
        small: true,
      });
      stale = true;
      wake();
    },
    touched(x, y) {
      const corner = place.getBoundingClientRect();
      add({
        x: x - corner.x,
        y: y - corner.y,
        strength: 0.6,
        far: across(),
        life: 6,
      });
    },
    back(field) {
      add({
        ...under(field, middle(field)),
        strength: 0.95,
        far: 520 * (laid?.pen ?? 1),
        life: 1.5,
        back: true,
      });
    },
    light(to) {
      if (rising) return;
      wanted = to;
      wake();
    },
    words() {
      quiet = still ? 1 : 0;
      quieter = 1;
      stale = true;
      wake();
    },
    hush(to) {
      quieter = to;
      wake();
    },
    rise: (ms) =>
      takes(ms, (going) => {
        rising = going;
      }),
    open,
  };
}
