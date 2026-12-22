/**
 * A richer move when the world changes (Codex-4mxee.10.18 step 5, idea 4; the
 * owner on its mock, `build/motion-e10o/idea-4`: "Yes, build it as it is").
 *
 *   in   a press into a portal (its inside, its sales page): the card you
 *        pressed opens out into the portal's world on the travel spring while
 *        the page you leave dims into its ground (H round TM1's grow and its
 *        colour handover, no white between them), and the page's words rise
 *        once the world is most of the way (H's inside, `ins-rise`)
 *   out  a press out of one to For you, held: the words go first, the world
 *        closes back into the card for it, and For you comes back up round it
 *
 * Neighbours keep the quiet fade (`place-move.ts`): only these moves change
 * the world. It runs AT THE PRESS, over the held page (`PieceHoldHost`): the
 * held page is the screen it moves to, so it never waits on the server. It
 * is read with the held page (`HeldPage`), so no place carries it.
 *
 * Its edges, as mocked: a press during the move lands it at once, and the
 * next starts from there; a held portal page takes no press but its Back,
 * which goes back where you were (the world closing into its card again);
 * under Reduce Motion, or with no view transitions, nothing moves.
 *
 * Its timing is `world-move.css`, put on the page once with the presses: read
 * as a string, so the script every place shares names no file of it.
 *
 * WHAT IT NAMES, AND WHEN. Its parts are named for this one move and unnamed
 * as it ends (as `topic-move.ts`): a name left behind would carry into the
 * next navigation. The frame's own names (the place, the sidebar) are off
 * while it runs (`HeldPage`'s styles), so the frame is part of the picture.
 */
import { goto } from '$app/navigation';
import type { Held } from '$lib/piece/piece-hold.svelte';
import { pieceHold } from '$lib/piece/piece-hold.svelte';
import WORLD_STYLE from './world-move.css?inline';

export type WorldMoveKind = 'in' | 'out';

/** The view-transition names a move gives its parts (`HeldPage`'s styles time each). */
export const WORLD_NAMES = {
  world: 'portal-world',
  top: 'world-top',
  words: 'world-words',
  more: 'world-more',
  frame: 'world-frame',
} as const;

type Part = keyof typeof WORLD_NAMES;
export type Parts = Partial<Record<Part, Element>>;

/** A portal page drawn by the app (not held): its inside, or its sales page. */
const WORLD_PAGE = 'section.ins:not([inert]), section.spp:not([inert])';
/** A held portal page (step 3): a picture of the page to come. */
const HELD_WORLD = 'section.ins[inert], section.spp[inert]';
/** A card a press into a portal grows from: For you's Your portal, a styled portal card. */
const CARD = '.pp, .sc';

/** Which move a hold makes from the page shown now, or null for none. */
export function worldMoveOf(
  held: Held,
  doc: Document = document
): WorldMoveKind | null {
  if (held.page === 'inside' || held.page === 'sales') return 'in';
  if (held.page === 'for-you' && doc.querySelector(WORLD_PAGE)) return 'out';
  return null;
}

/** Whether an element is drawn and at least partly on the screen. */
function onScreen(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return (
    r.width > 0 &&
    r.height > 0 &&
    r.bottom > 0 &&
    r.right > 0 &&
    r.top < innerHeight &&
    r.left < innerWidth
  );
}

const visible = (root: ParentNode, selector: string): Element | undefined =>
  [...root.querySelectorAll(selector)].find(onScreen);

/** The card a press into a portal grows from: the pressed link's card, else the link. */
export function wayInOf(link: Element): Element | null {
  const from = link.closest(CARD) ?? link;
  return onScreen(from) ? from : null;
}

/**
 * A portal page's parts (drawn or held): its world (the canvas once it has
 * drawn, its CSS ground before), and its words, the bar's and the page's.
 */
export function worldPartsOf(page: Element): Parts {
  const parts: Parts = {};
  if (page.matches('.ins')) {
    parts.world =
      (page.hasAttribute('data-canvas') && page.querySelector('.ins-light')) ||
      page.querySelector('.ins-glow') ||
      undefined;
    parts.top = page.querySelector('.ins-top') ?? undefined;
    parts.words = page.querySelector('.ins-body') ?? undefined;
  } else {
    parts.world =
      (page.hasAttribute('data-canvas') && page.querySelector('.pp-light')) ||
      page.querySelector('.pp-glow') ||
      undefined;
    parts.top = page.querySelector('.pp-top') ?? undefined;
    parts.words = page.querySelector('.pp-scroll') ?? undefined;
    parts.more = page.querySelector('.pp-cta') ?? undefined;
  }
  return parts;
}

/** A link's path, as the router reads it (no trailing slash). */
const pathOf = (href: string): string =>
  new URL(href, location.href).pathname.replace(/\/$/, '');

/** The way back into the portal being left, on the held For you: its card for that page, if on the screen. */
export function wayBackOf(
  leaving: string,
  doc: Document = document
): Element | null {
  const held = doc.querySelector('.fy-held');
  if (!held) return null;
  for (const a of held.querySelectorAll('a[href]')) {
    if (pathOf(a.getAttribute('href') ?? '') !== pathOf(leaving)) continue;
    const card = a.closest(CARD) ?? a;
    if (onScreen(card)) return card;
  }
  return null;
}

function name(parts: Parts): void {
  for (const [part, el] of Object.entries(parts) as [
    Part,
    Element | undefined,
  ][]) {
    if (el instanceof HTMLElement || el instanceof SVGElement)
      el.style.viewTransitionName = WORLD_NAMES[part];
  }
}

function unname(parts: Parts): void {
  for (const el of Object.values(parts)) {
    if (el instanceof HTMLElement || el instanceof SVGElement)
      el.style.viewTransitionName = '';
  }
}

/** The page's own moving: none under Reduce Motion, or with no view transitions. */
function canMove(): boolean {
  return (
    typeof document.startViewTransition === 'function' &&
    !(
      typeof matchMedia === 'function' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
  );
}

/** The move under way, and the card each held portal page opened from (for its Back). */
let live: ViewTransition | null = null;
const openedFrom = new WeakMap<Held, Element>();

/**
 * The held page shown or not, as a move asks (`HeldPage`): hidden until the
 * old screen's picture is taken; shown once all of it is drawn (For you's
 * parts come in a moment after it, from what it already holds).
 */
export interface HeldGate {
  hide(): void;
  show(): Promise<void>;
}

/**
 * One move, for a hold just made at a press: the old parts named now, the
 * held page shown (and its parts named) inside the transition, once the old
 * screen's picture is taken.
 */
export function startWorldMove(
  held: Held,
  link: Element,
  gate: HeldGate
): void {
  const kind = canMove() ? worldMoveOf(held) : null;
  if (!kind) return;
  // A move during a move: the first lands at once, the next starts from there.
  live?.skipTransition();
  const leaving = location.pathname;
  const old: Parts = {};
  if (kind === 'in') {
    const card = wayInOf(link);
    if (!card) return;
    openedFrom.set(held, card);
    old.world = card;
    // What floats over the card (the bar, the dock) is not the card's: it goes with the page.
    old.frame = visible(document, '.action-bar, .dock') ?? undefined;
  } else {
    const page = document.querySelector(WORLD_PAGE);
    if (!page) return;
    Object.assign(old, worldPartsOf(page));
  }
  if (!old.world) return;
  gate.hide();
  name(old);
  const html = document.documentElement;
  html.dataset.worldMove = kind;
  let landed: Parts = {};
  let vt: ViewTransition;
  try {
    vt = document.startViewTransition(async () => {
      unname(old);
      await gate.show();
      // Let go of already (another press, a redirect): there is nothing to move into.
      if (pieceHold.current !== held) return;
      if (kind === 'in') {
        const page = document.querySelector(HELD_WORLD);
        landed = page ? worldPartsOf(page) : {};
      } else {
        const card = wayBackOf(leaving);
        landed = card ? { world: card } : {};
      }
      name(landed);
    });
  } catch {
    // The browser refused it: no move, the held page as at the press.
    unname(old);
    void gate.show();
    delete html.dataset.worldMove;
    return;
  }
  live = vt;
  // The hold let go mid-move (the press went elsewhere): the move lands at once.
  const watch = () => {
    if (live !== vt) return;
    if (pieceHold.current !== held) vt.skipTransition();
    else requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  vt.ready.catch(() => {});
  vt.finished
    .catch(() => {})
    .finally(() => {
      unname(old);
      unname(landed);
      if (live !== vt) return;
      live = null;
      delete html.dataset.worldMove;
    });
}

/**
 * The end of the move under way, or nothing: the page the router reads waits
 * for it before it is drawn (`HeldPage`'s `onNavigate`), so the held page is
 * there for the whole move and is let go as the page lands, as any hold.
 */
export function moveLeft(): Promise<void> | undefined {
  return live?.finished.then(
    () => {},
    () => {}
  );
}

/**
 * A held portal page's Back: back where you were. The press's navigation is
 * dropped (the page you are on is asked for again, which it already holds),
 * and the world closes into the card it opened from, if that is on the screen.
 */
function goBackFrom(held: Held, page: Element, flush: () => void): void {
  live?.skipTransition();
  const release = () => {
    pieceHold.current = null;
    void goto(location.href, {
      replaceState: true,
      noScroll: true,
      keepFocus: true,
    });
  };
  const card = openedFrom.get(held);
  if (!canMove() || !card || !onScreen(card)) {
    release();
    return;
  }
  const old = worldPartsOf(page);
  if (!old.world) {
    release();
    return;
  }
  name(old);
  const html = document.documentElement;
  html.dataset.worldMove = 'out';
  let vt: ViewTransition;
  try {
    vt = document.startViewTransition(() => {
      unname(old);
      release();
      flush();
      name({ world: card });
    });
  } catch {
    unname(old);
    delete html.dataset.worldMove;
    release();
    return;
  }
  live = vt;
  vt.ready.catch(() => {});
  vt.finished
    .catch(() => {})
    .finally(() => {
      unname(old);
      unname({ world: card });
      if (live !== vt) return;
      live = null;
      delete html.dataset.worldMove;
    });
}

const within = (el: Element, e: MouseEvent) => {
  const r = el.getBoundingClientRect();
  return (
    e.clientX >= r.left &&
    e.clientX <= r.right &&
    e.clientY >= r.top &&
    e.clientY <= r.bottom
  );
};

let listening = false;

/**
 * The presses a move and a held portal page take (once, with the held page):
 * a press during a move lands it at once (on the pointer's way down, so the
 * press itself lands on what is there after); a press on a held portal page
 * goes nowhere (it is a picture: what is under it is the page you are
 * leaving), but its Back, which goes back where you were. In the capture
 * phase on the window, before the held page's own press (`PieceHoldHost`).
 */
export function listenForPresses(flush: () => void): void {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  const style = document.createElement('style');
  style.textContent = WORLD_STYLE;
  document.head.appendChild(style);
  window.addEventListener('pointerdown', () => live?.skipTransition(), true);
  window.addEventListener(
    'click',
    (e) => {
      const held = pieceHold.current;
      if (held?.page !== 'inside' && held?.page !== 'sales') return;
      const page = document.querySelector(HELD_WORLD);
      if (!page) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      // Its Back: a link out of it (its own home's link goes where it already goes).
      const back = [...page.querySelectorAll('a[href]')].find(
        (a) =>
          pathOf(a.getAttribute('href') ?? '') !== pathOf(held.href) &&
          onScreen(a) &&
          within(a, e)
      );
      if (back) goBackFrom(held, page, flush);
    },
    true
  );
}
