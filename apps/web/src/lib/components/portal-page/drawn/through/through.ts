/**
 * "Through" while it is open: scrolling is walking. The page scrolls as any
 * page does; this reads where it is, and says how far the walk has come. The
 * words of a room are set on its wall beside the doorway, and keep their place
 * on it as you come to it and pass it. Out in the light the page is an
 * ordinary one again.
 */
import { withBitmap } from '../bitmap';
import { mixed, type Rgb, uncoded } from '../colour';
import { type Drawing, type Life, type Next, type Running, run } from '../run';
import { lightOf, type Rooms } from './colours';
import { makeGround } from './ground';
import { makePlain } from './plain';
import { pathOf, THICK } from './shape';
import type { RoomsView, World } from './view';
import { clamp, comeTo, type Room, type Sight, sightOf, smooth } from './walk';

export interface ThroughOf {
  world: World;
  /** The rooms' colours, from the lights of the cover once they are read. */
  rooms: (lights: readonly Rgb[] | null) => Rooms;
  /** The cover's address, and how its lights are read. */
  cover: () => string | null;
  lights: (cover: string) => Promise<readonly Rgb[]>;
  /** Each stage's picture: it hangs in the doorway beside its own words. */
  pictures: () => readonly (string | null)[];
  /** Told which part of the page is being read, whenever that changes. */
  at: (part: string) => void;
}

interface Wall extends Room {
  el: HTMLElement;
  wall: HTMLElement;
  part: string;
  was: string;
}
interface Pic {
  el: HTMLElement;
  /** Which doorway it hangs in: the one out of this room. */
  room: number;
  src: string;
  /** What it gives off, once it is there; and when it came. */
  tint: Rgb | null;
  since: number;
  /** How much of it is seen. */
  seen: number;
  was: string;
}
interface Page {
  sight: Sight;
  walls: Wall[];
  pics: Pic[];
  /** The parts out in the light, from the top down. */
  parts: { top: number; part: string }[];
  day: number;
  price: { top: number; end: number };
}

/** A picture, and the cover's own colours, are this long in coming, in seconds. */
const COMING = 0.7;
/** The walk in, for whoever asks for it, in seconds. */
const GLIDE = 3.8;
/** A picture is kept this wide at most. */
const LARGE = 1000;
/** At most this many of the screen's own dots are painted. */
const DOTS = 1.5e6;

export function startThrough(root: HTMLElement, of: ThroughOf): Running {
  return run(root, (life) => through(root, of, life));
}

function through(
  root: HTMLElement,
  { world, rooms, cover: coverNow, lights, pictures, at }: ThroughOf,
  { signal, still, wake }: Life
): Drawing {
  const one = (query: string): HTMLElement => {
    const found = root.querySelector<HTMLElement>(query);
    if (!found) throw new Error(`"Through" has no ${query}`);
    return found;
  };
  const hall = one('.views');
  let view: RoomsView | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let flat = false;
  let page: Page | null = null;
  let sized = '';

  const scrolled = () => -root.getBoundingClientRect().top;

  /* ── The colours, and the pictures in the doorways ── */
  let brand = rooms(null);
  let cover: { lights: readonly Rgb[]; rooms: Rooms; since: number } | null =
    null;
  let shown: string | null = null;
  /** A cover can be chosen after the page has started, or be another one: while a portal is being made it often is. */
  function readCover(): void {
    const src = coverNow();
    // As many rooms as there are stages now.
    if (cover) cover.rooms = rooms(cover.lights);
    if (src === shown) return;
    shown = src;
    cover = null;
    if (!src) return;
    lights(src).then(
      (read) => {
        if (signal.aborted || src !== shown) return;
        const own = read.map(uncoded);
        cover = { lights: own, rooms: rooms(own), since: 0 };
        wake();
      },
      () => {
        // The brand's own lights are there without it.
      }
    );
  }
  const hung = new Map<string, Pic>();
  function picsNow(): Pic[] {
    const all = pictures().flatMap((src, i) => {
      if (!src) return [];
      // The first room is the opening: its doorway shows all the others.
      const room = i + 1;
      const key = `${room} ${src}`;
      const had = hung.get(key);
      if (had) return [had];
      const el = document.createElement('div');
      el.className = 'seen';
      const pic: Pic = {
        el,
        room,
        src,
        tint: null,
        since: 0,
        seen: 0,
        was: '',
      };
      hung.set(key, pic);
      return [pic];
    });
    for (const [key, pic] of hung)
      if (!all.includes(pic)) {
        pic.el.remove();
        hung.delete(key);
      }
    for (const { el } of all) if (!el.isConnected) hall.appendChild(el);
    return all;
  }
  const asked = new Set<Pic>();
  function ask(pic: Pic): void {
    if (asked.has(pic)) return;
    asked.add(pic);
    withBitmap(pic.src, signal, (image) => {
      const own = document.createElement('canvas');
      const share = Math.min(1, LARGE / image.width);
      own.width = Math.round(image.width * share);
      own.height = Math.round(image.height * share);
      own.getContext('2d')?.drawImage(image, 0, 0, own.width, own.height);
      pic.el.replaceChildren(own);
      pic.tint = lightOf(averageOf(image));
    }).then(wake, () => {
      // The way is open without it.
    });
  }

  /* ── Reading the page ── */
  function measure(): void {
    if (!view) return;
    const walking = !still();
    root.toggleAttribute('data-walk', walking);
    const from = root.getBoundingClientRect().top;
    const top = (el: Element) => el.getBoundingClientRect().top - from;
    const H = one('.probe').offsetHeight;
    const full = canvas?.offsetHeight || H;
    const sight = sightOf(root.clientWidth, H, full);
    const walls = [...root.querySelectorAll<HTMLElement>('.room')].map(
      (el): Wall => {
        const wall = el.firstElementChild as HTMLElement;
        const high = wall.offsetHeight;
        // It is held by its foot when it is taller than the screen.
        wall.style.setProperty('--h', `${high}px`);
        return {
          el,
          wall,
          high,
          top: 0,
          walk: 0,
          part: el.dataset.part ?? '',
          was: '',
        };
      }
    );
    for (const wall of walls) {
      wall.top = top(wall.el);
      wall.walk = (wall.el.lastElementChild as HTMLElement).offsetHeight;
    }
    const day = one('.day');
    const price = one('#price');
    page = {
      sight,
      walls,
      pics: picsNow(),
      parts: [...day.querySelectorAll<HTMLElement>('[data-part]')].map(
        (el) => ({ top: top(el), part: el.dataset.part ?? '' })
      ),
      day: top(day),
      price: { top: top(price), end: top(price) + price.offsetHeight },
    };
    for (const pic of page.pics) {
      const [half, below, above] = sight.door;
      const { style } = pic.el;
      style.width = `${(2 * half * H).toFixed(1)}px`;
      style.height = `${((below + above) * H).toFixed(1)}px`;
      style.clipPath = `path('${pathOf(sight.door, pic.room + 1, H, half * H, above * H)}')`;
      pic.was = '';
    }
    brand = rooms(null);
    readCover();
    if (!walking)
      for (const { wall } of walls)
        wall.style.cssText = `--h: ${wall.offsetHeight}px`;
    size();
    here = '';
    painted = null;
  }
  /** As sharp as the screen, up to so many dots; and less so on a card that cannot keep up. */
  let share = 1;
  function size(): void {
    if (!page || !view) return;
    const { W, full, phone } = page.sight;
    const most = Math.sqrt(DOTS / (W * full));
    const sharp =
      Math.min(devicePixelRatio || 1, phone ? 1.6 : 1.25, most) * share;
    const now = `${W}x${full}x${sharp.toFixed(3)}`;
    if (now === sized) return;
    sized = now;
    view.size(W, full, sharp);
  }
  let slow = 0;
  function tune(dt: number): void {
    slow = slow * 0.94 + dt * 60;
    if (slow < 23 || share <= 0.5) return;
    share = Math.max(0.5, share * 0.82);
    slow = 14;
    size();
  }

  /* ── The walk ── */
  let cam = 0;
  let speed = 0;
  let clock = 0;
  let here = '';
  let painted: number | null = null;
  const sway: [number, number] = [0, 0];
  let swayTo: [number, number] = [0, 0];
  let glide: { from: number; to: number; t: number } | null = null;

  function frame(_: number, dt: number): Next {
    if (!page || !view) return 'resting';
    const calm = still();
    if (calm === root.hasAttribute('data-walk')) measure();
    const { sight, walls } = page;
    const n = walls.length;
    if (glide) {
      glide.t = Math.min(1, glide.t + dt / GLIDE);
      const { from, to, t } = glide;
      const e = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      scrollBy({
        top: from + (to - from) * e - scrolled(),
        behavior: 'instant',
      });
      if (t === 1) glide = null;
    }
    const y = scrolled();
    // It follows the scroll on a spring that never overshoots: a wheel's steps become a walk.
    const to = comeTo(walls, y, sight.H, calm);
    if (calm || painted === null || Math.abs(to - cam) > 3) {
      cam = to;
      speed = 0;
    } else {
      const k = 13;
      const x = cam - to;
      const a = (speed + k * x) * dt;
      const e = Math.exp(-k * dt);
      cam = to + (x + a) * e;
      speed = (speed - k * a) * e;
      if (Math.abs(cam - to) < 0.0004) {
        cam = to;
        speed = 0;
      }
    }
    for (const i of [0, 1] as const)
      sway[i] += (swayTo[i] - sway[i]) * Math.min(1, dt * 4);
    const outside = cam >= n - 0.002;
    root.toggleAttribute('data-out', outside);

    const dim = words(page, y, calm);
    let coming = look(page, dim, dt, calm);
    if (cover && cover.since < COMING) {
      cover.since = calm ? COMING : cover.since + dt;
      coming = true;
    }
    where(page, y);
    const moving =
      glide !== null ||
      coming ||
      cam !== to ||
      Math.abs(sway[0] - swayTo[0]) > 0.0004 ||
      Math.abs(sway[1] - swayTo[1]) > 0.0004;
    if (!calm) clock += dt;
    if (!outside || painted === null) {
      view.draw({
        sight,
        cam,
        time: clock,
        dim,
        sway,
        drop: drop(sight),
        rooms: litNow(page),
      });
      painted = cam;
    }
    if (moving) {
      if (!flat) tune(dt);
      return 'moving';
    }
    // The water and the mist go on by themselves. Outside there is nothing of them to see.
    return calm || flat || outside ? 'resting' : 'drifting';
  }
  /** Depths: each room lies this far below the one before it, as a share of the screen. */
  const drop = ({ door }: Sight) => (world === 'depths' ? door[2] * 0.3 : 0);

  /** The rooms' colours now, a picture's own light standing in for that of the room it covers. */
  function litNow({ pics }: Page): Rooms {
    const k = cover ? smooth(0, COMING, cover.since) : 0;
    const to = cover?.rooms;
    const both = (a: readonly Rgb[], b: readonly Rgb[] | undefined) =>
      a.map((colour, i) => (b?.[i] ? mixed(colour, b[i], k) : colour));
    const glow = both(brand.glow, to?.glow);
    for (const { room, tint, seen } of pics)
      if (tint && seen > 0.01)
        glow[room + 1] = mixed(glow[room + 1], tint, seen);
    return { wall: both(brand.wall, to?.wall), glow, day: brand.day };
  }

  /** The words keep their place on the wall as you walk toward it, past it, and up to the next. Says how much of the doorway they cover. */
  function words({ sight, walls }: Page, y: number, calm: boolean): number {
    const { W, H, phone } = sight;
    const now = clamp(Math.round(cam), 0, walls.length - 1);
    let dim = 0;
    walls.forEach((own, i) => {
      const d = i + 1 - cam;
      if (!calm) {
        const near = d > -0.1 && d < 2.05;
        // Whole and near their full size, or not there at all: nobody can stop on half a word.
        const told = d > 0.925 && d < (phone ? 1.14 : 1.05);
        let style = 'visibility: hidden';
        if (near) {
          const k = 1 / Math.max(d, 0.3);
          const pin = Math.min(0, y - own.top);
          const top = Math.max(own.top - y, Math.min(0, H - own.high)) + pin;
          const moved =
            Math.abs(k - 1) < 0.0008 && !pin
              ? 'none'
              : `translate3d(0, ${pin.toFixed(1)}px, 0) scale(${k.toFixed(4)})`;
          style = `visibility: visible; opacity: ${told ? 1 : 0}; pointer-events: ${told ? 'auto' : 'none'}; transform-origin: ${(sight.x * W).toFixed(1)}px ${(sight.y * H - top).toFixed(1)}px; transform: ${moved}`;
        }
        if (style !== own.was) {
          own.was = style;
          own.wall.style.cssText = `--h: ${own.high}px; ${style}`;
        }
      }
      if (i === now && phone)
        dim =
          0.86 *
          smooth(0.04, 0.4, (y - own.top) / H) *
          (d > 1 ? 1 : smooth(0.7, 0.98, d));
      own.el.toggleAttribute('data-here', i === now);
    });
    return dim;
  }

  /** The pictures, seen through the doorway ahead. Says whether one is still coming. */
  function look(
    { sight, pics }: Page,
    dim: number,
    dt: number,
    calm: boolean
  ): boolean {
    const { W, H, door } = sight;
    let coming = false;
    for (const pic of pics) {
      const d = pic.room + 1 - cam;
      const k = 1 / (d + THICK);
      if (Math.abs(d - 1) < 1.6) ask(pic);
      if (pic.tint && pic.since < COMING) {
        pic.since = calm ? COMING : pic.since + dt;
        coming = true;
      }
      const shown = d > 0.4 && d < 1.7 && pic.tint;
      pic.seen = shown
        ? (d > 1 ? 1 - smooth(1.12, 1.6, d) : smooth(0.5, 0.86, d)) *
          (1 - dim) *
          smooth(0, COMING, pic.since)
        : 0;
      let style = 'hidden';
      if (pic.seen > 0.004) {
        // The back of the wall, moved by the pointer exactly as the room is.
        const x =
          sight.x * W - door[0] * H * k - sway[0] * (1 - d - THICK) * H * k;
        const y =
          sight.y * H -
          door[2] * H * k +
          (sway[1] * (1 - d - THICK) + Math.max(d - 1, 0) * drop(sight)) *
            H *
            k;
        style = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${k.toFixed(4)})`;
      }
      const all = `${style} ${pic.seen.toFixed(3)}`;
      if (all === pic.was) continue;
      pic.was = all;
      const own = pic.el.style;
      own.visibility = style === 'hidden' ? 'hidden' : 'visible';
      own.opacity = pic.seen.toFixed(3);
      if (style !== 'hidden') own.transform = style;
    }
    return coming;
  }

  /** Where you are, and whether the way to the price is wanted. */
  function where({ sight, walls, day, price, parts }: Page, y: number): void {
    const { H } = sight;
    // Once the last doorway has opened it is light already.
    const light =
      day - y < 0.75 * H ||
      (root.hasAttribute('data-walk') && cam > walls.length - 0.3);
    const bar = root.querySelector<HTMLElement>('.bar');
    if (bar) {
      const away =
        y < 0.55 * H || (price.top - y < 0.8 * H && price.end - y > 0.35 * H);
      const list = bar.querySelector('details');
      if (away && list?.open) list.open = false;
      bar.toggleAttribute('data-off', away);
      bar.toggleAttribute('data-day', light);
    }
    const out = light
      ? (parts.findLast(({ top }) => top - y < 0.5 * H)?.part ?? 'out')
      : walls[clamp(Math.round(cam), 0, walls.length - 1)].part;
    if (out === here) return;
    here = out;
    at(out);
  }

  /* ── Going somewhere ── */
  function go(el: HTMLElement, how: 'walk' | 'glide' | 'at once'): void {
    const by = el.getBoundingClientRect().top;
    if (how === 'glide' && !still()) {
      const from = scrolled();
      glide = { from, to: from + by, t: 0 };
      wake();
      return;
    }
    const far = Math.abs(by) > 4 * (page?.sight.H ?? 0);
    scrollBy({
      top: by,
      behavior: how === 'at once' || far || still() ? 'instant' : 'smooth',
    });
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
      go(to, link.matches('.walk-in') ? 'glide' : 'walk');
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
  const quiet = { signal, passive: true };
  // The walk in is given up the moment somebody scrolls themselves.
  for (const own of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
    addEventListener(
      own,
      () => {
        glide = null;
      },
      quiet
    );
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' || still()) return;
      swayTo = [
        (e.clientX / innerWidth - 0.5) * 0.07,
        (0.5 - e.clientY / innerHeight) * 0.025,
      ];
      wake();
    },
    quiet
  );
  // Reached with the keyboard, a thing is brought to where it can be seen.
  root.addEventListener(
    'focusin',
    (e) => {
      const target = e.target as Element;
      const own = page?.walls.find(({ el }) => el.contains(target));
      if (!own || own.el === target || still()) return;
      if (target.matches(':focus-visible') && !own.el.hasAttribute('data-here'))
        go(own.el, 'at once');
    },
    quiet
  );

  let begun = false;
  return {
    take(next, how) {
      flat = how === 'flat';
      view = flat ? makePlain(next, world) : makeGround(next, world);
      if (!view) return false;
      canvas = next;
      sized = '';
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
      if (to) go(to, 'at once');
    },
    frame,
    go(to) {
      go(to, 'walk');
      return true;
    },
    release() {
      view?.destroy();
      view = null;
      canvas = null;
      if (!signal.aborted) return;
      // The page is left: its words stand in it as they did.
      root.removeAttribute('data-walk');
      root.removeAttribute('data-out');
      hall.replaceChildren();
      for (const { wall } of page?.walls ?? []) wall.removeAttribute('style');
      page = null;
    },
  };
}

/** A picture's average colour, what is bright in it counting for more. In linear light. */
function averageOf(image: ImageBitmap): Rgb {
  const small = document.createElement('canvas');
  small.width = small.height = 12;
  const g = small.getContext('2d', { willReadFrequently: true });
  if (!g) return [0.2, 0.2, 0.2];
  g.drawImage(image, 0, 0, 12, 12);
  const { data } = g.getImageData(0, 0, 12, 12);
  const sum = [0, 0, 0];
  let all = 0;
  for (let i = 0; i < data.length; i += 4) {
    const k = Math.max(data[i], data[i + 1], data[i + 2]) + 8;
    for (const c of [0, 1, 2]) sum[c] += data[i + c] * k;
    all += k;
  }
  const [r, g_, b] = sum.map((v) => v / all / 255);
  return uncoded([r, g_, b]);
}
