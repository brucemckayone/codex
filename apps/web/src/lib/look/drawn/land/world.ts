/**
 * The moving picture behind the front page, from its first frame to when it
 * is let go of. One canvas as wide as the page and a little higher than the
 * screen goes down the page with it, and one shader draws whatever part of
 * the land is there: the words stand over it, and it is laid out from them.
 *
 * WHAT IT COSTS IS KEPT DOWN. Nothing is read before the page is painted. A
 * part is worked out, in a worker, only as it comes near. A frame is drawn
 * only while the page is seen and nothing covers it, at half the pace when
 * nothing moves, and with fewer pixels when the screen falls behind. With
 * less movement asked for each part is as it ends, and is drawn only when the
 * page is scrolled.
 *
 * WHERE IT CANNOT BE DRAWN the page keeps its still pictures
 * (`data-still`, `styles/front.css`).
 */
import { reducedMotion } from '$lib/motion/view-transition';
import { logger } from '$lib/observability';
import MARK_URL from '../art/mark-288.webp?url';
import { beginButton } from './begin';
import { BOX } from './body';
import { clamp } from './ease';
import { crew } from './jobs';
import { type Layout, layOut, scenesNear } from './layout';
import { markMask } from './letters';
import { measurer } from './measure';
import { openPicture, type Picture } from './picture';
import { createScenes, navelOf, type Scenes } from './scenes';
import {
  breathAt,
  chestAt,
  type Going,
  goOn,
  NOWHERE,
  OPENING,
  openingAt,
} from './scroll';
import { WINS } from './shader-size';
import { tailOf } from './tail';

export interface Land {
  /** Something covers the page: nothing behind it is drawn. */
  cover(covered: boolean): void;
  /** They left: everything it holds is let go of. */
  stop(): void;
}

/** Device pixels to one of the page's, at most. */
const MOST = 1.5;
const MOST_ON_A_PHONE = 2;
/** Nothing has moved for this long, in milliseconds: half the frames do. */
const RESTING = 2500;
/** How much of the screen the canvas goes over it at the top (it is 124lvh high). */
const OVER = 0.12;

/** The opening runs once a visit. */
const SEEN = 'fp-opened';
const opened = {
  is(): boolean {
    try {
      return sessionStorage.getItem(SEEN + location.pathname) === '1';
    } catch {
      return false;
    }
  },
  mark(): void {
    try {
      sessionStorage.setItem(SEEN + location.pathname, '1');
    } catch {
      // It runs again next time.
    }
  },
};

/** Paper that is stirred by the pointer: five places, each with how hard. */
function stirred(still: boolean) {
  const places = Array.from({ length: 5 }, () => [0, -1e5, 0, 0]);
  let i = 0;
  let last: [number, number] | null = null;
  return {
    lift: () => {
      last = null;
    },
    by(x: number, y: number) {
      if (last && !still) {
        const dx = clamp(x - last[0], -60, 60);
        const dy = clamp(y - last[1], -60, 60);
        if (Math.hypot(x - places[i][0], y - places[i][1]) > 46) {
          i = (i + 1) % places.length;
          places[i] = [x, y, 0, 0];
        }
        const [, , a, b] = places[i];
        places[i] = [
          x,
          y,
          clamp(a + dx * 0.5, -70, 70),
          clamp(b + dy * 0.5, -70, 70),
        ];
      }
      last = [x, y];
    },
    settle(dt: number): number[] {
      for (const place of places) {
        place[2] *= 1 - dt * 2.6;
        place[3] *= 1 - dt * 2.6;
      }
      return places.flat();
    },
  };
}

export function startLand(root: HTMLElement): Land {
  const leaving = new AbortController();
  const gone = leaving.signal;
  const still = reducedMotion();
  const look = measurer(root);
  const canvas = root.querySelector<HTMLCanvasElement>('.fp-world');

  let picture: Picture | null = null;
  let scenes: Scenes | null = null;
  let layout: Layout | null = null;
  /** The page's own top, in the document. */
  let top = 0;
  let going: Going = NOWHERE;
  let covered = false;
  let seen = true;
  let moved = 0;

  // ── The loop ──
  let frame = 0;
  let last = 0;
  let frames = 0;
  let late = 0;
  let draw: ((now: number, dt: number) => boolean) | null = null;

  function wake() {
    if (frame || !draw || !seen || covered || document.hidden || gone.aborted)
      return;
    frame = requestAnimationFrame(run);
  }
  function run(time: number) {
    frame = 0;
    const dt = Math.min(0.05, (time - last) / 1000 || 0.016);
    last = time;
    if (dt > 0.021 && dt < 0.05) late++;
    if (++frames === 90) {
      // Behind for more than half of them: something is given up.
      if (late > 45 && picture)
        picture.scale = Math.max(0.5, picture.scale * 0.8);
      late = 0;
      frames = 0;
    }
    if (draw?.(time / 1000, dt) && !still) wake();
  }
  const stirs = () => {
    moved = performance.now();
    wake();
  };

  function keepStill() {
    cancelAnimationFrame(frame);
    frame = 0;
    draw = null;
    root.dataset.still = '';
    const { dataset } = root;
    delete dataset.drawn;
    delete dataset.settled;
    delete dataset.pressed;
    delete dataset.grown;
    look.one('.fp-shot')?.removeAttribute('data-printed');
  }

  function lay(): boolean {
    const page = look.page();
    if (!page) return false;
    layout = layOut(page);
    top = look.top();
    return true;
  }

  async function open(canvas: HTMLCanvasElement) {
    const work = crew(gone);
    const phone = matchMedia('(max-width: 43.75rem)').matches;
    const [opened_, mask] = await Promise.all([
      openPicture(canvas, async () => (await import('./shader')).FRAG, {
        most: phone ? MOST_ON_A_PHONE : MOST,
        gone,
        onlost: keepStill,
      }),
      markMask(MARK_URL),
    ]);
    if (gone.aborted) return opened_?.end();
    picture = opened_;
    const mark = picture && mask && (await work('field', mask));
    if (gone.aborted) return;
    if (!picture || !mark || !lay()) return keepStill();
    picture.map('u_field', 'fine4', mark.n, mark.n, mark.out);
    // Nothing is quiet until it is known where the words are.
    picture.set('u_page', [1, 1]);
    scenes = createScenes({
      root,
      look,
      picture,
      work,
      mark,
      tail: tailOf(mark),
      layout: () => layout as Layout,
      wake,
      gone,
    });
    // The first frame already keeps away from the words.
    await scenes.quiet();
    if (gone.aborted || picture.lost) return;
    draw = drawing(canvas, picture, scenes, mark.eye);
    watch(scenes);
    wake();
  }

  /** Everything that wakes it, each let go of with it. */
  function watch(scenes: Scenes) {
    let again: ReturnType<typeof setTimeout> | undefined;
    const laid = () => {
      if (lay()) wake();
      clearTimeout(again);
      again = setTimeout(() => scenes.again(), 400);
    };
    const size = new ResizeObserver(laid);
    size.observe(root);
    const sight = new IntersectionObserver((entries) => {
      seen = entries[entries.length - 1]?.isIntersecting ?? true;
      wake();
    });
    sight.observe(root);
    gone.addEventListener(
      'abort',
      () => {
        clearTimeout(again);
        size.disconnect();
        sight.disconnect();
      },
      { once: true }
    );
    const on = { signal: gone, passive: true };
    window.addEventListener('resize', laid, on);
    document.addEventListener(
      'visibilitychange',
      () => {
        last = performance.now();
        wake();
      },
      on
    );
  }

  function drawing(
    canvas: HTMLCanvasElement,
    picture: Picture,
    scenes: Scenes,
    eye: [number, number]
  ) {
    const on = { signal: gone, passive: true };
    const { ready } = scenes;
    const set = picture.set;

    // ── The opening ──
    let began: number | null = null;
    let skipped = 0;
    let over = still || opened.is();
    const settled = (now: number) =>
      over || (began !== null && now - began + skipped > OPENING + 1);
    // The space's own name, pressed on its own page: once more from the start.
    document.querySelector('.vb .dr-me')?.addEventListener(
      'click',
      () => {
        if (still) return;
        over = false;
        began = null;
        skipped = 0;
        stirs();
      },
      on
    );

    // ── The pointer ──
    const paper = stirred(still);
    let pointer: [number, number] = [0, 0];
    let mouse: { x: number; y: number; when: number } | null = null;
    let lamp: [number, number] | null = null;
    window.addEventListener(
      'pointermove',
      (event) => {
        const { clientX: x, clientY: y } = event;
        if (event.pointerType === 'mouse')
          mouse = { x, y, when: performance.now() };
        pointer = [(x / innerWidth) * 2 - 1, (y / innerHeight) * 2 - 1];
        paper.by(x, y + window.scrollY - top);
        if (!still) stirs();
      },
      on
    );
    window.addEventListener(
      'scroll',
      () => {
        paper.lift();
        stirs();
      },
      on
    );

    // ── The picture to try, printed into the paper ──
    const shot = look.one('.fp-shot');
    const photograph = shot?.querySelector('img');
    let shape = 0;
    let shown = 0;
    let wanted = 0;
    const print = () => {
      if (!photograph?.naturalWidth || shape || picture.lost) return;
      try {
        picture.photograph(photograph);
      } catch {
        // Not lent to a drawing by whoever keeps it: it stays as it is.
        return;
      }
      shape = photograph.naturalWidth / photograph.naturalHeight;
      wake();
    };
    if (photograph?.complete) print();
    photograph?.addEventListener('load', print, on);

    const part = look.one('.fp-begin');
    const begin =
      part &&
      beginButton(part, {
        gone,
        still,
        corner: () => {
          const { left, top } = root.getBoundingClientRect();
          return { x: left, y: top };
        },
        wake: stirs,
        drawn: () => !picture.lost,
      });

    let skip = false;
    let first = true;
    /** One frame; false when there is nothing to go on with. */
    return (now: number, dt: number): boolean => {
      const l = layout;
      if (!l || picture.lost || covered) return false;
      const { vh, vw, k } = l;
      const sy = window.scrollY - top;
      began ??= now;
      if (!still && performance.now() - moved > RESTING && settled(now)) {
        skip = !skip;
        if (skip) return true;
      }
      scenes.need(scenesNear(l, sy));

      // Scrolling hurries the opening on.
      if (!over && now - began + skipped < OPENING && sy > 40)
        skipped += dt * 5;
      const t = over ? 99 : now - began + skipped;
      if (t > OPENING && !over) opened.mark();
      const alive = !still && (over || t > OPENING);

      const wide = canvas.clientWidth;
      const high = canvas.clientHeight;
      const from = Math.round(sy - vh * OVER);
      picture.size(wide, high);
      canvas.style.transform = `translate3d(0,${from}px,0)`;
      set('u_css', [wide, high]);
      set('u_dpr', picture.dpr);
      set('u_top', from);
      set('u_time', still ? 12 : now % 3600);
      set('u_vh', vh);
      set('u_scroll', sy);
      set('u_k', k);
      set('u_eye', eye);
      set('u_ptr', pointer);
      set('u_tr[0]', paper.settle(dt), true);

      const S = l.mark.w / 0.76;
      const lies = (at: { x: number; y: number }, s: number) => [
        at.x + (eye[0] - 0.5) * s,
        at.y - (eye[1] - 0.5) * s,
      ];
      set('u_mk', [...lies(l.mark, S), S, (l.fig.H * 0.078) / 0.76]);
      const opening = openingAt(t, over);
      set('u_front', opening.front);
      set('u_ring', opening.ring);
      const breath = breathAt(now, alive);
      set('u_pulse', breath.pulse);
      set('u_wave', breath.wave);
      set('u_run', breath.run);

      // The lamp: carried by the pointer, a moment behind it. With no pointer
      // it wanders a little along the top of the name.
      const { name } = l;
      const by =
        !still && mouse && performance.now() - mouse.when < 9000 ? mouse : null;
      const to: [number, number] = by
        ? [by.x, by.y + sy]
        : still
          ? [vw * 0.3, name.y - name.h * 0.35]
          : [
              vw * (0.5 + 0.4 * Math.sin(now * 0.21 + 3.6)),
              name.y + name.h * (-0.3 + 0.22 * Math.sin(now * 0.13 + 1)),
            ];
      lamp ??= to;
      const q = Math.min(1, dt * (by ? 2.4 : 0.8));
      lamp = [lamp[0] + (to[0] - lamp[0]) * q, lamp[1] + (to[1] - lamp[1]) * q];
      set('u_lamp', lamp);
      set('u_nm', ready.name);

      going = goOn(going, { sy, dt, t, quick: over, still }, l);
      set('u_heat', l.heat);
      set('u_dawn', l.dawn);
      set('u_wat', l.water);
      set('u_ln', l.land);
      set('u_see', going.see ?? 0);
      set('u_draw', going.draw * 1.62);
      set('u_lit', going.lit);
      set('u_eve', going.eve);
      const { sun } = l;
      set('u_sun', [
        ...lies({ x: sun.x, y: sun.y + going.sink }, l.sunS),
        sun.R,
        l.sunS,
      ]);
      set('u_sk', [going.sink, still ? 0 : 1, l.dawn[1], sun.y - sun.R * 1.15]);
      set('u_fall', [l.lip, l.pool, l.gapW, 0]);
      set('u_lb', ready.land);
      set('u_th', ready.river);
      set('u_nb', [ready.roots[0], ready.roots[1], l.inn, l.inn]);

      set('u_fed', going.fed);
      set('u_down', going.down);
      set('u_fb', BOX);
      set('u_eb', ready.end);
      if (ready.word) set('u_wb', ready.word);
      const pressed = begin?.(l.begin, dt);
      if (pressed) {
        set('u_btn', pressed.button);
        set('u_hit', pressed.ring);
      }
      const chest = chestAt(now, still);
      set('u_inh', chest.breath);
      set('u_beat', chest.beat);
      set('u_per', [...navelOf(l), l.fig.H, l.fig.y]);

      // A photograph is in its own colours, and opens as it comes up.
      const windows = new Float32Array(WINS * 4);
      const how = new Float32Array(WINS * 4);
      if (shot && shape && l.shot) {
        const { x, y, w, h } = l.shot;
        const near = y < sy + vh * 1.12 && y + h > sy - vh * OVER;
        if (near && y + h * 0.18 < sy + vh) wanted = 1;
        shown = still ? 1 : shown + (wanted - shown) * Math.min(1, dt * 2.6);
        if (near) {
          windows.set([x, y, w, h]);
          how.set([1, 99, shown, 1]);
          if (wanted || still) shot.dataset.printed = '';
        }
      }
      set('u_filmA', shape);
      set('u_win[0]', windows, true);
      set('u_wi[0]', how, true);

      picture.draw();
      if (first) {
        first = false;
        root.dataset.drawn = '';
        // The plain dark ground goes once the drawing has come up over it.
        const timer = setTimeout(() => {
          root.dataset.settled = '';
        }, 900);
        gone.addEventListener('abort', () => clearTimeout(timer), {
          once: true,
        });
      }
      return true;
    };
  }

  if (canvas)
    open(canvas).catch((error: unknown) => {
      logger.warn('land.not_opened', { error: String(error) });
      if (!gone.aborted) keepStill();
    });
  else keepStill();

  return {
    cover(next) {
      covered = next;
      if (!next) stirs();
    },
    stop() {
      leaving.abort();
      cancelAnimationFrame(frame);
      draw = null;
      picture?.end();
      picture = null;
    },
  };
}
