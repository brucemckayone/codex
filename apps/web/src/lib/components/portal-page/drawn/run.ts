/**
 * Runs a drawn page's picture, whichever page it is: starts it once, asks for
 * its frames, tells it when the page has changed, and lets everything go. A
 * page hands over a {@link Drawing} and keeps to drawing.
 *
 * - The canvas is made here and taken away here. One that has been let go can
 *   never be painted on again, so every start has its own. A page that draws
 *   on elements of its own has none.
 * - A frame is asked for only while something moves, and nothing is asked for
 *   in a tab nobody sees.
 * - A new size is drawn in the same moment as it is measured: a canvas is
 *   empty once its size is set, and an empty one would be seen.
 * - The graphics card can be taken away at any moment (a phone does it to a
 *   page in the background). The picture is then painted afresh.
 */
import { GO_EVENT } from './props';

/** What comes after a frame. */
export type Next =
  /** Something is on its way to its place: the next frame there is. */
  | 'moving'
  /** Only the air moves: thirty times a second is enough. */
  | 'drifting'
  /** Nothing moves until something happens. */
  | 'resting';

export interface Drawing {
  /**
   * Takes a canvas nobody has painted on. `webgl` first; when that throws or
   * answers false, `flat`, with another canvas. Asked again when the graphics
   * card was taken away: what the reader had done stays with the page.
   * Left out by a page that draws on elements of its own.
   */
  take?(canvas: HTMLCanvasElement, how: 'webgl' | 'flat'): boolean;
  /**
   * Reads where everything on the page is. A frame always follows it.
   * `resized`: nothing is new but the size of the page or of the window.
   */
  measure(resized: boolean): void;
  /** Draws. now: in milliseconds; dt: since the last frame, in seconds. */
  frame(now: number, dt: number): Next;
  /**
   * Brings this part of the page into view, its own way, and nothing else: the
   * keyboard stays where it is. False when it cannot now.
   */
  go(to: HTMLElement): boolean;
  /** Stops what was begun in `take`. The canvas and its context go by themselves. */
  release(): void;
}

/** What a page is told about its own time. */
export interface Life {
  /** Over when the page is left: for its listeners. */
  signal: AbortSignal;
  /** Less motion is asked for, now. */
  still(): boolean;
  /** Something is new: draw it. */
  wake(): void;
  /** Things stand somewhere else now: read the page and draw it, before it can be seen. */
  again(): void;
}

export interface Running {
  /** The words, or a picture, are new: read the page again. What moves goes on from where it is. */
  refresh(): void;
  destroy(): void;
}

/** With the wait for the next frame after it, a drifting picture is drawn every 33 ms. */
const DRIFT = 28;
/** The card is asked for again this many times in one visit; then the page is painted flat. */
const LOSSES = 3;

export function run(root: HTMLElement, make: (life: Life) => Drawing): Running {
  const life = new AbortController();
  const { signal } = life;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const quiet = { signal, passive: true };

  let canvas: HTMLCanvasElement | null = null;
  let how: 'webgl' | 'flat' = 'webgl';
  let losses = 0;
  let raf = 0;
  let wait: ReturnType<typeof setTimeout> | undefined;
  let was = 0;
  let size = '';

  const drawing = make({
    signal,
    still: () => calm.matches,
    wake,
    again: () => again(),
  });
  /** There is something to draw on. */
  const ready = () => canvas !== null || !drawing.take;

  /* ── The canvas ── */
  function begin(): void {
    if (canvas || signal.aborted) return;
    if (!drawing.take) {
      again();
      return;
    }
    if (!(how === 'webgl' && taken()) && !signal.aborted) {
      how = 'flat';
      if (!taken()) return;
    }
    again();
  }
  function taken(): boolean {
    const next = document.createElement('canvas');
    next.className = 'view';
    next.setAttribute('aria-hidden', 'true');
    root.insertBefore(next, root.firstChild);
    canvas = next;
    let fine = false;
    try {
      fine = drawing.take?.(next, how) ?? false;
    } catch {
      // Its shaders would not compile here.
    }
    if (!fine) {
      drop();
      return false;
    }
    next.addEventListener(
      'webglcontextlost',
      () => {
        // One that was let go says so too, a little later.
        if (canvas !== next) return;
        drawing.release();
        drop();
        if (++losses >= LOSSES) how = 'flat';
        // In a tab nobody sees it would only be taken away again.
        if (!document.hidden) begin();
      },
      { signal }
    );
    return true;
  }
  /** A browser keeps only a few contexts alive: hand it back now, not when the garbage is collected. */
  function drop(): void {
    const old = canvas;
    canvas = null;
    cancelAnimationFrame(raf);
    clearTimeout(wait);
    raf = was = 0;
    delete root.dataset.painted;
    old?.remove();
    if (how === 'webgl')
      old
        ?.getContext('webgl2')
        ?.getExtension('WEBGL_lose_context')
        ?.loseContext();
  }

  /* ── Its frames ── */
  function wake(): void {
    if (raf || !ready() || document.hidden) return;
    clearTimeout(wait);
    raf = requestAnimationFrame((now) => {
      raf = 0;
      step(now);
    });
  }
  function step(now: number): void {
    // A frame's own time can be a little before the moment it follows.
    const dt = was ? Math.min(0.04, Math.max(0, now - was) / 1000) : 1 / 60;
    const next = drawing.frame(now, dt);
    // From here on there is light behind the words (`[data-painted]`).
    root.dataset.painted = '';
    was = next === 'resting' ? 0 : now;
    if (next === 'moving') wake();
    else if (next === 'drifting' && !raf) {
      clearTimeout(wait);
      wait = setTimeout(wake, DRIFT);
    }
  }
  /** Reads the page and draws it, in one go. */
  function again(resized = false): void {
    if (!ready() || signal.aborted || !root.isConnected) return;
    size = sizeNow();
    drawing.measure(resized);
    cancelAnimationFrame(raf);
    raf = 0;
    step(performance.now());
  }
  const sizeNow = () =>
    `${innerWidth}x${innerHeight}x${devicePixelRatio}x${root.offsetWidth}x${root.offsetHeight}`;

  /* ── What can happen ── */
  addEventListener('scroll', wake, quiet);
  calm.addEventListener('change', wake, quiet);
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        was = 0;
        return;
      }
      if (ready()) wake();
      else begin();
    },
    quiet
  );
  const watch = new ResizeObserver(() => {
    if (sizeNow() !== size) again(true);
  });
  watch.observe(root);
  // Looked at again in its own turn, after the page is laid out and before it is painted.
  // Let go first: what is watched already is not told of again, and a page can be as long as it was in a lower window.
  addEventListener(
    'resize',
    () => {
      watch.unobserve(root);
      watch.observe(root);
    },
    quiet
  );
  // The portal maker asks for the part that somebody writes beside the page.
  (root.closest('.dp') ?? root).addEventListener(
    GO_EVENT,
    (e) => {
      const { part } = (e as CustomEvent<{ part?: string }>).detail ?? {};
      if (!part || !ready()) return;
      const own = root.querySelector<HTMLElement>(
        `[data-part="${CSS.escape(part)}"]`
      );
      // Of the price, the ways to pay: they are what is being set.
      const to =
        (part === 'price' && own?.querySelector<HTMLElement>('#ways')) || own;
      if (to && drawing.go(to)) e.preventDefault();
    },
    { signal }
  );
  // Letters that were here already have been read.
  if (document.fonts.status !== 'loaded')
    document.fonts.ready.then(() => again());

  begin();

  return {
    refresh: () => again(),
    destroy() {
      if (signal.aborted) return;
      life.abort();
      watch.disconnect();
      if (ready()) drawing.release();
      drop();
    },
  };
}
