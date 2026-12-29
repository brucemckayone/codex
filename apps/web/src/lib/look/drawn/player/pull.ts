/**
 * On a phone, a playing film pulled down goes small, along the finger, to
 * where the small player will stand. Let go far enough and they are back
 * where they came from, with it playing on; let go early and it returns.
 * Only for a finger, and only from the top of the page: lower down, a pull is
 * a scroll. Everything it does, Back does too.
 *
 * On the whole screen, a film or a recording follows the finger and is put
 * back on its page: what its button does, and Escape where there is a key.
 */
import type { Attachment } from 'svelte/attachments';
import { player } from '$lib/components/player/global-player.svelte';
import { reducedMotion } from '$lib/motion/view-transition';
import { dock } from './dock-at';

const GLIDE_MS = 260;
/** This much of the way, or this fast (px a millisecond), and it goes. */
const FAR = 0.42;
const FAST = 0.55;

interface Box {
  x: number;
  y: number;
  width: number;
}

/** Where it would stand: the small player's own box, asked while nobody sees it. */
function lands(): Box | null {
  if (player.at === 'dock' && player.frame.docks) {
    const { left, top } = dock();
    return { x: left, y: top - 60, width: 48 };
  }
  const small = document.querySelector<HTMLElement>('.small-player');
  if (!small) return null;
  small.dataset.show = '';
  const { left: x, top: y, width } = small.getBoundingClientRect();
  delete small.dataset.show;
  return { x, y, width };
}

interface Does {
  /** It is small now, and they are to be where they came from. */
  small?: () => void;
  /** Off the whole screen, from where the finger let it go. */
  whole: (from: DOMRect) => void;
}

export function pull({ small, whole }: Does): Attachment<HTMLElement> {
  return (film) => {
    if (!matchMedia('(hover: none)').matches) return;
    /** It fills the screen: nothing under it scrolls. */
    let fills = false;
    /** A phone's peek is a sheet that is pulled itself. */
    const sheet = film.closest('[data-piece-peek]');
    const keep = (event: TouchEvent) => {
      if (fills && sheet) event.stopPropagation();
    };
    let from: DOMRect | null = null;
    let to: Box | null = null;
    let start: { x: number; y: number } | null = null;
    let last = { y: 0, at: 0 };
    let speed = 0;
    let far = 0;
    let gone: ReturnType<typeof setTimeout> | undefined;

    const at = (k: number, down = 0) => {
      far = k;
      if (fills) {
        film.style.transform = k
          ? `translate(0px, ${down.toFixed(1)}px) scale(${(1 - k * 0.14).toFixed(4)})`
          : 'none';
        return;
      }
      if (!from || !to) return;
      const size = 1 + (to.width / from.width - 1) * k;
      film.style.transform = `translate(${((to.x - from.left) * k).toFixed(1)}px, ${((to.y - from.top) * k).toFixed(1)}px) scale(${size.toFixed(4)})`;
    };
    const clear = () => {
      from = to = start = null;
      film.style.transform = film.style.transition = '';
      delete film.dataset.pulled;
    };
    const glide = (k: number, then: () => void) => {
      const ms = reducedMotion() ? 0 : GLIDE_MS;
      if (ms) film.style.transition = `transform ${ms}ms var(--ease)`;
      at(k);
      clearTimeout(gone);
      gone = setTimeout(then, ms);
    };

    function onstart(event: TouchEvent) {
      const touch = event.touches[0];
      const { room } = document.documentElement.dataset;
      fills = room === 'full';
      keep(event);
      const theirs =
        event.target instanceof Element &&
        event.target.closest('input, [role="slider"]');
      if (
        !touch ||
        event.touches.length > 1 ||
        theirs ||
        (!fills &&
          (!small ||
            sheet ||
            room ||
            scrollY > 4 ||
            !player.big ||
            !player.started))
      ) {
        start = null;
        return;
      }
      start = { x: touch.clientX, y: touch.clientY };
      last = { y: touch.clientY, at: event.timeStamp };
      speed = 0;
    }
    function onmove(event: TouchEvent) {
      keep(event);
      const touch = event.touches[0];
      if (!start || !touch) return;
      const down = touch.clientY - start.y;
      const across = Math.abs(touch.clientX - start.x);
      if (!from) {
        if (down < -6 || across > 12) start = null;
        if (!start || down < 9 || across > down) return;
        from = film.getBoundingClientRect();
        to = fills ? null : lands();
        film.dataset.pulled = fills ? 'whole' : '';
      }
      event.preventDefault();
      speed = (touch.clientY - last.y) / Math.max(1, event.timeStamp - last.at);
      last = { y: touch.clientY, at: event.timeStamp };
      const way = fills
        ? innerHeight * 0.45
        : to
          ? (to.y - from.top) * 0.82
          : 0;
      at(Math.min(1, Math.max(0, down / Math.max(180, way))), down);
    }
    function onend(event: TouchEvent) {
      keep(event);
      if (!from) return;
      start = null;
      const goes =
        event.type === 'touchend' &&
        (far > FAR || (speed > FAST && far > 0.08));
      if (goes && fills) {
        const left = film.getBoundingClientRect();
        clear();
        whole(left);
      } else if (goes) {
        // The page goes, and the film with it: it is put right only if it stays.
        glide(1, () => {
          small?.();
          gone = setTimeout(clear, 1200);
        });
      } else glide(0, clear);
    }

    film.addEventListener('touchstart', onstart, { passive: true });
    film.addEventListener('touchmove', onmove, { passive: false });
    film.addEventListener('touchend', onend);
    film.addEventListener('touchcancel', onend);
    return () => {
      clearTimeout(gone);
      film.removeEventListener('touchstart', onstart);
      film.removeEventListener('touchmove', onmove);
      film.removeEventListener('touchend', onend);
      film.removeEventListener('touchcancel', onend);
      clear();
    };
  };
}
