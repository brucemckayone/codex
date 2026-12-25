/**
 * On a phone, a playing film pulled down goes small, along the finger, to
 * where the small player will stand. Let go far enough and they are back
 * where they came from, with it playing on; let go early and it returns.
 * Only for a finger, and only from the top of the page: lower down, a pull is
 * a scroll. Everything it does, Back does too.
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
  const small = document.querySelector<HTMLElement>('.small');
  if (!small) return null;
  small.dataset.show = '';
  const { left: x, top: y, width } = small.getBoundingClientRect();
  delete small.dataset.show;
  return { x, y, width };
}

export function pull(leave: () => void): Attachment<HTMLElement> {
  return (film) => {
    // In a phone's peek the sheet is what is pulled, and the film goes with it.
    if (
      !matchMedia('(hover: none)').matches ||
      film.closest('[data-piece-peek]')
    )
      return;
    let from: DOMRect | null = null;
    let to: Box | null = null;
    let start: { x: number; y: number } | null = null;
    let last = { y: 0, at: 0 };
    let speed = 0;
    let far = 0;
    let gone: ReturnType<typeof setTimeout> | undefined;

    const at = (k: number) => {
      if (!from || !to) return;
      far = k;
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
      const theirs =
        event.target instanceof Element &&
        event.target.closest('input, [role="slider"]');
      if (
        !touch ||
        event.touches.length > 1 ||
        scrollY > 4 ||
        !player.big ||
        !player.started ||
        theirs ||
        document.documentElement.dataset.room
      ) {
        start = null;
        return;
      }
      start = { x: touch.clientX, y: touch.clientY };
      last = { y: touch.clientY, at: event.timeStamp };
      speed = 0;
    }
    function onmove(event: TouchEvent) {
      const touch = event.touches[0];
      if (!start || !touch) return;
      const down = touch.clientY - start.y;
      const across = Math.abs(touch.clientX - start.x);
      if (!from) {
        if (down < -6 || across > 12) start = null;
        if (!start || down < 9 || across > down) return;
        from = film.getBoundingClientRect();
        to = lands();
        film.dataset.pulled = '';
      }
      event.preventDefault();
      speed = (touch.clientY - last.y) / Math.max(1, event.timeStamp - last.at);
      last = { y: touch.clientY, at: event.timeStamp };
      const way = to ? Math.max(180, (to.y - from.top) * 0.82) : 180;
      at(Math.min(1, Math.max(0, down / way)));
    }
    function onend(event: TouchEvent) {
      if (!from) return;
      start = null;
      const goes =
        event.type === 'touchend' &&
        (far > FAR || (speed > FAST && far > 0.08));
      if (goes) {
        // The page goes, and the film with it: it is put right only if it stays.
        glide(1, () => {
          leave();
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
