/**
 * A picture drawn with WebGL behind a page, from when it is first needed to
 * when it is let go of. One part for every page of the look: a page brings
 * its shader and says what a frame is, and all the rest is here.
 *
 *   it is opened when it comes near, and its shader is read only where it
 *     can be drawn;
 *   a frame is drawn only while it is on the screen, the tab is open and
 *     nothing covers it, and with fewer pixels once the screen falls behind;
 *   with less movement asked for, one finished picture, or none at all;
 *   where it cannot be drawn, or is taken away, the page is told, and shows
 *     the still picture it has had all along;
 *   when they leave, everything is given back.
 *
 * HOW A PAGE USES IT. The page's own file for its drawing (`./world` is the
 * front page's) is read after the page is painted, never with it:
 *
 *   onMount(() =>
 *     oncePainted(async () => {
 *       const { startWater } = await (its own file, imported here);
 *       return startWater(root);          // it answers what startScene does
 *     })
 *   );
 *
 *   export const startWater = (root: HTMLElement) =>
 *     startScene({
 *       canvas,
 *       shader: async () => (await (its file, imported here)).FRAG,
 *       maps: ['u_words'],                // the shader's sampler2D names
 *       async begin({ picture, still, gone, wake }) {
 *         // maps first: picture.map('u_words', 'bytes2', w, h, numbers)
 *         return {
 *           frame({ now, dt, wide, high, scroll }) {
 *             picture.set('u_size', [wide, high]);
 *             return moves;               // false: no more until it is woken
 *           },
 *         };
 *       },
 *       onstill: () => (root.dataset.still = ''),
 *       ondrawn: () => (root.dataset.drawn = ''),
 *     });
 *
 * `begin` listens with `{ signal: gone }`, and then has nothing to undo. The
 * size and the drawing itself are done for it. A map worked out away from the
 * page: `./crew`. Where the words stand, for a drawing that keeps off them:
 * `./lines` and `hushed` in `./crew`.
 */
import { reducedMotion } from '$lib/motion/view-transition';
import { logger } from '$lib/observability';
import { openPicture, type Picture } from './picture';

export interface Moment {
  /** Seconds, on the page's own clock. */
  now: number;
  /** Since the frame before; never more than a twentieth. */
  dt: number;
  /** The canvas, in the page's pixels. */
  wide: number;
  high: number;
  /** How far down the window is. */
  scroll: number;
}
export interface Drawing {
  /** Tells the shader what this frame is. False: nothing moves, so no more of them until it is woken. */
  frame(at: Moment): boolean;
  /** So little moves that every second frame will do. */
  resting?(now: number): boolean;
}

export interface Stage<M extends string = string> {
  picture: Picture<M>;
  /** Less movement was asked for: each thing as it ends. Drawn only when it is woken. */
  still: boolean;
  /** They left: for listeners, and for whatever is still being waited for. */
  gone: AbortSignal;
  wake: () => void;
}

export interface SceneAsk<M extends string = string> {
  canvas: HTMLCanvasElement;
  /** Drawn while this is on the screen; else the canvas. */
  on?: Element;
  shader: () => Promise<string>;
  /** The names of its maps (`sampler2D`). */
  maps?: readonly M[];
  /** Device pixels to one of the page's, at most. */
  most?: { wide: number; phone: number };
  /** Opened once it is this many screens away; at once when it is left out. */
  near?: number;
  /** With less movement: one picture, drawn again as they scroll, or none, and the page's own still one. */
  less?: 'one' | 'none';
  /** What the first frame needs, and then how a frame is drawn. Null: it cannot be drawn after all. */
  begin: (stage: Stage<M>) => Promise<Drawing | null> | Drawing | null;
  /** It cannot be drawn, or was taken away: the page shows its still picture. */
  onstill: () => void;
  /** The first frame is there. */
  ondrawn?: () => void;
}

export interface Scene {
  /** Something it shows has changed. */
  wake(): void;
  /** Something stands over the page: nothing behind it is drawn. */
  cover(covered: boolean): void;
  /** They left: everything it holds is given back. */
  stop(): void;
}

const MOST = { wide: 1.5, phone: 2 };
const PHONE = '(max-width: 43.75rem)';
/** Its pace is looked at this often, in frames. */
const COUNTED = 90;

export function startScene<M extends string = string>(ask: SceneAsk<M>): Scene {
  const { canvas, on = canvas, most = MOST } = ask;
  const leaving = new AbortController();
  const gone = leaving.signal;
  const still = reducedMotion();

  let picture: Picture<M> | null = null;
  let draw: Drawing | null = null;
  let drawn = false;
  let wide = 0;
  let high = 0;

  // ── The loop ──
  let frame = 0;
  let last = 0;
  let frames = 0;
  let late = 0;
  let covered = false;
  let seen = true;
  let skip = false;

  const wake = () => {
    if (frame || !draw || !seen || covered || document.hidden) return;
    frame = requestAnimationFrame(run);
  };
  const halt = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  function run(time: number) {
    frame = 0;
    if (!picture || !draw || picture.lost) return;
    const dt = Math.min(0.05, (time - last) / 1000 || 0.016);
    last = time;
    const now = time / 1000;
    keepPace(dt, picture);
    skip = !still && !skip && drawn && (draw.resting?.(now) ?? false);
    if (skip) return wake();
    picture.size(wide, high);
    const goesOn = draw.frame({
      now,
      dt,
      wide,
      high,
      scroll: window.scrollY,
    });
    picture.draw();
    if (!drawn) {
      drawn = true;
      ask.ondrawn?.();
    }
    if (goesOn && !still) wake();
  }

  /** Behind for more than half of them: some of its pixels are given up. */
  function keepPace(dt: number, picture: Picture<M>) {
    if (dt > 0.021 && dt < 0.05) late++;
    if (++frames < COUNTED) return;
    if (late > COUNTED / 2) picture.scale = Math.max(0.5, picture.scale * 0.8);
    frames = 0;
    late = 0;
  }

  function keepStill() {
    halt();
    draw = null;
    if (!gone.aborted) ask.onstill();
  }

  // ── Opening ──
  async function open() {
    const { matches: phone } = matchMedia(PHONE);
    picture = await openPicture<M>(canvas, ask.shader, {
      maps: ask.maps ?? [],
      most: phone ? most.phone : most.wide,
      gone,
      onlost: keepStill,
    });
    // Left while it was opened: it was not there yet to be given back.
    if (gone.aborted) return picture?.end();
    if (!picture) return keepStill();
    const begun = await ask.begin({ picture, still, gone, wake });
    if (gone.aborted || picture.lost) return;
    if (!begun) return keepStill();
    draw = begun;
    wide = canvas.clientWidth;
    high = canvas.clientHeight;
    watch();
    wake();
  }

  function watch() {
    const size = new ResizeObserver(() => {
      wide = canvas.clientWidth;
      high = canvas.clientHeight;
      wake();
    });
    size.observe(canvas);
    const sight = new IntersectionObserver((entries) => {
      seen = entries[entries.length - 1]?.isIntersecting ?? true;
      if (seen) wake();
      else halt();
    });
    sight.observe(on);
    gone.addEventListener(
      'abort',
      () => {
        size.disconnect();
        sight.disconnect();
      },
      { once: true }
    );
    const quietly = { signal: gone, passive: true };
    window.addEventListener('scroll', wake, quietly);
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) return halt();
        last = performance.now();
        wake();
      },
      quietly
    );
  }

  const begin = () =>
    open().catch((error: unknown) => {
      logger.warn('scene.not_opened', { error: String(error) });
      keepStill();
    });
  if (still && ask.less === 'none') keepStill();
  else if (ask.near === undefined) void begin();
  else {
    const coming = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        coming.disconnect();
        void begin();
      },
      { rootMargin: `${ask.near * 100}% 0px` }
    );
    coming.observe(on);
    gone.addEventListener('abort', () => coming.disconnect(), { once: true });
  }

  return {
    wake,
    cover(next) {
      covered = next;
      if (next) halt();
      else wake();
    },
    stop() {
      leaving.abort();
      halt();
      draw = null;
      picture?.end();
      picture = null;
    },
  };
}
