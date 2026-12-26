/**
 * The frame draws in as the page is scrolled: the phone's top bar leaves, the
 * dock comes down to a bubble and Search, and on a computer the bar at the
 * foot draws in to the part they are in. All of it follows one number, `--p`,
 * written on the few elements that move and never on the page's root: a
 * custom property there would restyle everything on every frame.
 *
 * Module state, as the bar's tools (`bar-tools.svelte.ts`): the frame is drawn
 * once and in two places (before the page and after it). Only the browser
 * writes it, so the server's copy stays open.
 */
import type { Attachment } from 'svelte/attachments';
import { reducedMotion } from '$lib/motion/view-transition';
import { drawnTo, goneWith, isBack, restAt, spring } from './draw-in';

/** Past this much scrolling the phone's top bar stands on its own paper. */
const LIFTED = 12;
/** Let go, and it settles after this long. */
const REST_MS = 110;

let small = $state(false);
let lifted = $state(false);
let back = $state(false);

const moved = new Set<HTMLElement>();
let p = 0;
let y = 0;
let direction = 1;
let frame = 0;
let timer = 0;
let touching = false;
let heldUntil = 0;
/** What is drawn in is part of the page until it comes back over it. */
let inPage = false;

/** A sheet or Search lies over the page and holds it: what scrolls then is not them. */
const covered = (): boolean =>
  document.body.hasAttribute('data-melt-scroll-lock') ||
  document.documentElement.hasAttribute('data-search-open');

function paint(next: number): void {
  p = next;
  back = isBack(p, y);
  for (const el of moved) el.style.setProperty('--p', next.toFixed(3));
  small = next > 0.5;
}

function settle(): void {
  if (touching || p === 0 || p === 1 || (inPage && !back)) return;
  const to = restAt(p, direction, window.scrollY);
  if (reducedMotion()) {
    paint(to);
    return;
  }
  let v = 0;
  let last = performance.now();
  const step = (now: number) => {
    const next = spring(p, v, to, Math.min(0.032, (now - last) / 1000));
    last = now;
    v = next.v;
    paint(next.x);
    if (!next.done) frame = requestAnimationFrame(step);
  };
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(step);
}

function rest(): void {
  clearTimeout(timer);
  timer = window.setTimeout(settle, REST_MS);
}

export const drawIn = {
  /** Drawn in, more than half way. */
  get small() {
    return small;
  },
  /** The page has been scrolled away from its top. */
  get lifted() {
    return lifted;
  },
  /** It stands over the page, and not where the page would have it. */
  get back() {
    return back;
  },
  /** An element whose styles follow `--p`. */
  follow: ((el: HTMLElement) => {
    moved.add(el);
    el.style.setProperty('--p', p.toFixed(3));
    return () => {
      moved.delete(el);
    };
  }) satisfies Attachment<HTMLElement>,
  /** Open it at once: a new page, or the keyboard has come into it. */
  open(): void {
    cancelAnimationFrame(frame);
    y = window.scrollY;
    lifted = y > LIFTED;
    paint(0);
  },
  /** The keyboard has come into a part of the frame: it is there to be seen. */
  onfocusin(event: FocusEvent): void {
    if (
      event.target instanceof Element &&
      event.target.matches(':focus-visible')
    )
      drawIn.open();
  },
  /** Open it where they can see it: the bubble was pressed. */
  unfold(): void {
    cancelAnimationFrame(frame);
    if (reducedMotion()) {
      paint(0);
      return;
    }
    const step = () => {
      const next = p * 0.78;
      paint(next < 0.02 ? 0 : next);
      if (p) frame = requestAnimationFrame(step);
    };
    step();
  },
  /** The page is about to move by itself, to a part they pressed: stay as it is. */
  hold(ms: number): void {
    heldUntil = performance.now() + ms;
  },
  /**
   * Listen, while the frame is drawn. `can`: whether it may draw in here.
   * `inPage`: a visitor's bar, which goes with the page and comes back over it.
   */
  listen(can: () => boolean, own: { inPage?: boolean } = {}): () => void {
    y = window.scrollY;
    lifted = y > LIFTED;
    if (own.inPage) {
      inPage = true;
      paint(goneWith(y));
    }
    const root = document.documentElement;
    const onScroll = () => {
      if (covered()) return;
      const now = window.scrollY;
      const dy = now - y;
      y = now;
      lifted = now > LIFTED;
      if (!dy || !can() || performance.now() < heldUntil) return;
      // Past either end of the page (a phone's page springs there) nothing moves.
      if (now < 0 || now > root.scrollHeight - window.innerHeight + 1) return;
      direction = Math.sign(dy);
      cancelAnimationFrame(frame);
      const next = drawnTo({ p, y: now, dy, still: reducedMotion() });
      if (next !== p) paint(next);
      else back = isBack(p, y);
      rest();
    };
    const onEnd = () => {
      if (!heldUntil) return;
      heldUntil = 0;
      y = window.scrollY;
      if (p && y < 40) drawIn.unfold();
    };
    const onDown = () => {
      touching = true;
      cancelAnimationFrame(frame);
    };
    const onUp = () => {
      touching = false;
      rest();
    };
    const passive = { passive: true } as const;
    window.addEventListener('scroll', onScroll, passive);
    window.addEventListener('scrollend', onEnd, passive);
    window.addEventListener('touchstart', onDown, passive);
    window.addEventListener('touchend', onUp, passive);
    window.addEventListener('touchcancel', onUp, passive);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('scrollend', onEnd);
      window.removeEventListener('touchstart', onDown);
      window.removeEventListener('touchend', onUp);
      window.removeEventListener('touchcancel', onUp);
      if (own.inPage) inPage = false;
      paint(0);
      back = false;
    };
  },
};
