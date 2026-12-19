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
import { forYouOf } from '$lib/for-you/for-you-of';
import { picksMemoryIn } from '$lib/for-you/picks';
import type { FrameSets } from '$lib/org-copy/place-sets';
import { cookieIn } from '$lib/org-copy/sets';
import { AT_HOME } from '$lib/portals/inside/address';
import { type Press, peekHref } from './peek';
import type {
  ForYouHeld,
  Held,
  HeldKind,
  InsideHeld,
  PieceHeld,
  SalesHeld,
  WorldGround,
} from './piece-hold.svelte';
import { backWord } from './piece-page';

const KIND_OF: Record<string, HeldKind> = {
  video: 'video',
  article: 'written',
  audio: 'audio',
};

/** A plain press on a desktop's film, article or recording card: its title, picture and boxes, or null. */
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
  const ground = groundOf(link);
  return {
    page: 'inside',
    href: `${to.pathname}${to.search}`,
    title: portal.title,
    done: portal.done,
    total: portal.total,
    home: at === AT_HOME || (!at && finished),
    ...(ground ? { ground } : {}),
    at: now,
  };
}

/**
 * The world the pressed card shows, as its CSS ground (For you's Your
 * portal: `--pf-bg`, `--pf-g1`, `--pf-g2`, which its world writes on it once
 * its palette is read), or null: a link in no such card, or one whose world
 * has not said its colours yet.
 */
export function groundOf(link: Element): WorldGround | null {
  const card = link.closest('.pp');
  if (!(card instanceof HTMLElement)) return null;
  const read = (name: string) => card.style.getPropertyValue(name).trim();
  const bg = read('--pf-bg');
  const g1 = read('--pf-g1');
  const g2 = read('--pf-g2');
  return bg && g1 && g2 ? { bg, g1, g2 } : null;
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

/** The frame's data For you is drawn from: the org, who you are, its sets. */
export interface ForYouFrame extends FrameSets {
  org: { id: string; slug: string; name: string };
  user: { name: string | null } | null;
}

/**
 * A plain press on a link to the org's address, from another place: For
 * you, drawn from the org's sets as the page draws it (`forYouOf`, with the
 * picks memory the browser's cookie carries, as the request does), or null
 * when the copy cannot draw it yet (the catalogue not held): then the move is
 * a plain one, and nothing is guessed. Its box is the place's, as it lies
 * with the page at its top (the router scrolls there when it lands).
 */
export function forYouHoldOf(
  link: Element,
  here: URL,
  press: Press,
  frame: ForYouFrame | null,
  place: Element | null,
  now: number
): ForYouHeld | null {
  if (
    !(link instanceof HTMLAnchorElement) ||
    !plain(press) ||
    !frame ||
    !place
  ) {
    return null;
  }
  const to = new URL(link.href, here);
  if (
    to.origin !== here.origin ||
    to.pathname !== '/' ||
    here.pathname === '/'
  ) {
    return null;
  }
  const view = forYouOf(frame.org, frame, {
    now: new Date().toISOString(),
    picksMemory: picksMemoryIn(cookieIn(document.cookie)),
  });
  if (!view) return null;
  const box = place.getBoundingClientRect();
  return {
    page: 'for-you',
    href: `${to.pathname}${to.search}`,
    view,
    org: frame.org,
    user: frame.user,
    box: { top: box.top + window.scrollY, left: box.left, width: box.width },
    at: now,
  };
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
    /** The frame For you is drawn from, or null outside an org's space. */
    frame: ForYouFrame | null;
    now: number;
  }
): Held | null {
  return (
    (on.wide ? pieceHoldOf(link, here, press, on.place, on.now) : null) ??
    insideHoldOf(link, here, press, on.portals, on.now) ??
    salesHoldOf(link, here, press, on.now) ??
    forYouHoldOf(link, here, press, on.frame, on.place, on.now)
  );
}
