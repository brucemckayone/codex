/**
 * What a press holds (Codex-4mxee.10.18; `piece-hold.svelte.ts`): read at
 * the press, from what is already on the screen or in the browser's copy,
 * never from the server. Only the held page's own (later) read carries this
 * file, so a place that never holds a press never loads it.
 *
 * A hold is never wrong: it carries only what the press already shows, and
 * the held page draws only what is sure to be where the page draws it.
 */
import type { SidebarPortal } from '$lib/components/layout/SidebarRail/sidebar-lists';
import { AT_HOME } from '$lib/portals/inside/address';
import { type Press, peekHref } from './peek';
import type {
  Held,
  HeldKind,
  InsideHeld,
  PieceHeld,
  SalesHeld,
} from './piece-hold.svelte';
import { backWord } from './piece-page';

const KIND_OF: Record<string, HeldKind> = {
  video: 'video',
  article: 'written',
};

/** A plain press on a desktop's film or article card: its title, picture and boxes, or null. */
export function pieceHoldOf(
  link: Element,
  here: URL,
  press: Press,
  place: Element | null,
  now: number
): PieceHeld | null {
  if (!(link instanceof HTMLAnchorElement) || !place) return null;
  const href = peekHref(link.href, here, press);
  const card = link.closest('article');
  const kind =
    card instanceof HTMLElement ? KIND_OF[card.dataset.kind ?? ''] : undefined;
  if (!href || !card || !kind || !link.classList.contains('sc__link')) {
    return null;
  }
  const box = card.getBoundingClientRect();
  const column = place.getBoundingClientRect();
  const picture = card.querySelector('img.sc__img');
  return {
    page: 'piece',
    href,
    kind,
    image:
      picture instanceof HTMLImageElement ? picture.currentSrc || null : null,
    title: link.textContent?.trim() ?? '',
    back: backWord(here.pathname),
    from: {
      top: box.top,
      left: box.left,
      width: box.width,
      height: box.height,
    },
    place: { left: column.left, width: column.width },
    at: now,
  };
}

/** A portal's inside: `/journeys/<portal>/dashboard`. */
const INSIDE_PATH = /^\/journeys\/([^/]+)\/dashboard\/?$/;

const plain = (press: Press) =>
  press.button === 0 &&
  !press.metaKey &&
  !press.ctrlKey &&
  !press.shiftKey &&
  !press.altKey;

/**
 * A plain press on a link into one of your portals' insides, from anywhere
 * but that inside (whose own moves are its own): its name and how far you
 * are, as your portals list has them (the sidebar's rows), or null.
 *
 * Where it opens decides the main column (`model.ts` landOf): a finished
 * portal, or `at=home`, opens at its home; otherwise it may open at a
 * practice the press knows nothing about, so only the frame is held.
 */
export function insideHoldOf(
  link: Element,
  here: URL,
  press: Press,
  portals: readonly SidebarPortal[],
  now: number
): InsideHeld | null {
  if (!(link instanceof HTMLAnchorElement) || !plain(press)) return null;
  const to = new URL(link.href, here);
  const slug =
    to.origin === here.origin ? INSIDE_PATH.exec(to.pathname)?.[1] : undefined;
  if (!slug || INSIDE_PATH.exec(here.pathname)?.[1] === slug) return null;
  const portal = portals.find((p) => p.slug === decodeURIComponent(slug));
  if (!portal) return null;
  const at = to.searchParams.get('at');
  const finished = portal.total > 0 && portal.done >= portal.total;
  return {
    page: 'inside',
    href: `${to.pathname}${to.search}`,
    title: portal.title,
    done: portal.done,
    total: portal.total,
    home: at === AT_HOME || (!at && finished),
    at: now,
  };
}

/** A portal's sales page: `/journeys/<portal>`. */
const SALES_PATH = /^\/journeys\/([^/]+)\/?$/;

/**
 * A plain press on a link to a portal's sales page, from anywhere but that
 * page: only its ground and Back are held (`SalesHeld`), so nothing about
 * the portal is needed, and nothing drawn can be wrong.
 */
export function salesHoldOf(
  link: Element,
  here: URL,
  press: Press,
  now: number
): SalesHeld | null {
  if (!(link instanceof HTMLAnchorElement) || !plain(press)) return null;
  const to = new URL(link.href, here);
  const slug =
    to.origin === here.origin ? SALES_PATH.exec(to.pathname)?.[1] : undefined;
  if (!slug || SALES_PATH.exec(here.pathname)?.[1] === slug) return null;
  return { page: 'sales', href: `${to.pathname}${to.search}`, at: now };
}

/** What a press on this link holds, or null: a plain move. */
export function holdOf(
  link: Element,
  here: URL,
  press: Press,
  on: {
    place: Element | null;
    /** A desktop: a phone's card opens a peek (PiecePeekHost). */
    wide: boolean;
    portals: readonly SidebarPortal[];
    now: number;
  }
): Held | null {
  return (
    (on.wide ? pieceHoldOf(link, here, press, on.place, on.now) : null) ??
    insideHoldOf(link, here, press, on.portals, on.now) ??
    salesHoldOf(link, here, press, on.now)
  );
}
