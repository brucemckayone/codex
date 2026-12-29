/**
 * WHERE A PAGE LANDS. The one owner of the page's scroll as people move, for
 * every page of the app (the root layout calls `landsInItsPlace`):
 *
 *   a new page       at its top, in the frame it is first drawn in
 *   Back, Forward    where they were, also when the page grows late
 *   a filter, a tab  stays (`noScroll`)
 *   a part (`#…`)    that part, with no stop at the top
 *
 * Kit scrolls too, to the same places, but only once all of the new page has
 * settled: by then it can have been painted at the old page's depth. And it
 * asks once. A page put back while its last parts were still coming was too
 * short, so people landed above where they had been (1588 became 882).
 *
 * Kit's scroll follows the root's `scroll-behavior`, which `base.css` makes
 * smooth while a link to a part of the page is under the pointer. After a move
 * the pointer lies wherever it was, and nobody chose the link that is there
 * now: in Safari the new page glided up from the old one's depth. So the root
 * does not glide from a move until the next press; a press on such a link
 * glides as ever.
 */
import type { OnNavigate } from '@sveltejs/kit';
import { onNavigate } from '$app/navigation';

interface Place {
  x: number;
  y: number;
}

/** A navigation as `onNavigate` hands it: the load is in, the old page still stands. */
export type Move = Pick<OnNavigate, 'type' | 'to'> & { event?: Event };

/** A page that is put back may grow for this long, and they are still brought to their place. */
const GROWS_MS = 2000;
/** Browsers round what they are asked. */
const NEAR = 1;
/** What says that somebody moves by themselves, or is about to. */
const THEIRS = ['touchstart', 'wheel', 'keydown', 'pointerdown'] as const;
const TOP: Place = { x: 0, y: 0 };
/**
 * What gets taller as the page does: the parts of a layout, `<main>` among
 * them. Never `<body>`, nor always the layout: they stay as high as the window
 * and the page hangs out of them (`body { height: 100% }`, `global.css`).
 */
const PARTS = 'body > div > *, body > div > * > *';

/** The pressed links that keep the place, read as they were pressed, as Kit reads them: the press may change what they say. */
const pressed = new WeakMap<Event, boolean>();
function notePress(event: Event): void {
  const from = event.target instanceof Element ? event.target : null;
  if (!from?.closest('a')) return;
  const says = from
    .closest('[data-sveltekit-noscroll]')
    ?.getAttribute('data-sveltekit-noscroll');
  pressed.set(event, says === '' || says === 'true');
}

/** Where it goes, as far as can be known before Kit goes there; null where only Kit knows (a `goto`, a form, a part). */
export function placeOf({ type, to, event }: Move): Place | null {
  if (type === 'popstate') return to?.scroll ?? null;
  if (type !== 'link' || !to || to.url.hash) return null;
  return event && pressed.get(event) === false ? TOP : null;
}

const go = ({ x, y }: Place) =>
  window.scrollTo({ left: x, top: y, behavior: 'instant' });

/**
 * For as long as the page is still being put together they are brought back to
 * `place`, unless they move. It was measured on the whole page: what comes in
 * over it, or late under it, was there then. Returns how to stop.
 */
export function untilItIsThere(place: Place): () => void {
  const root = document.documentElement;
  const over = new AbortController();
  let tall = root.scrollHeight;
  let at = window.scrollY;
  const parts = new Set<Element>();
  const grown = new ResizeObserver(() => {
    watch();
    tall = root.scrollHeight;
    if (Math.abs(window.scrollY - place.y) > NEAR) go(place);
    at = window.scrollY;
  });
  // Again at each growth: the next page can bring a layout of its own.
  const watch = () => {
    for (const part of document.querySelectorAll(PARTS)) {
      if (parts.has(part)) continue;
      parts.add(part);
      grown.observe(part);
    }
  };
  const end = () => {
    over.abort();
    grown.disconnect();
    clearTimeout(timer);
  };
  const timer = setTimeout(end, GROWS_MS);
  const heard = { capture: true, passive: true, signal: over.signal };
  for (const name of THEIRS) window.addEventListener(name, end, heard);
  // The bar at the side is dragged with none of these. The page moved, and it
  // was neither us nor its own growing.
  const moved = () => {
    const byItself = root.scrollHeight !== tall;
    if (!byItself && Math.abs(window.scrollY - at) > NEAR) end();
  };
  window.addEventListener('scroll', moved, heard);
  watch();
  return end;
}

/** The root does not glide until the next press. */
function noGlide(): void {
  const { style } = document.documentElement;
  if (style.scrollBehavior) return;
  style.scrollBehavior = 'auto';
  const over = new AbortController();
  const again = () => {
    over.abort();
    style.scrollBehavior = '';
  };
  const heard = { capture: true, passive: true, signal: over.signal };
  for (const name of ['pointerdown', 'keydown'])
    window.addEventListener(name, again, heard);
}

/** One move after the other. */
export function landing() {
  let next: { place: Place; back: boolean } | null = null;
  let stop: (() => void) | null = null;
  return {
    /** The next page is in, and the old one still stands. */
    leaves(move: Move): void {
      stop?.();
      stop = null;
      noGlide();
      const place = placeOf(move);
      next = place && { place, back: move.type === 'popstate' };
    },
    /** The next page is drawn, and not painted yet. */
    drawn(): void {
      if (!next) return;
      const { place, back } = next;
      next = null;
      go(place);
      if (back) stop = untilItIsThere(place);
    },
  };
}

/** Once, in the root layout. `url` is the page's: it changes as the page does. */
export function landsInItsPlace(url: () => URL): void {
  const { leaves, drawn } = landing();
  $effect(() => {
    window.addEventListener('click', notePress, { capture: true });
    return () =>
      window.removeEventListener('click', notePress, { capture: true });
  });
  onNavigate((move) => leaves(move));
  $effect.pre(() => {
    void url();
    drawn();
  });
}
