/**
 * A press held open into the page it opens (Codex-4mxee.10.18; prototype H,
 * round M1 section 2): while the router reads the page from the server, its
 * first frame is drawn from what the press already holds (`HeldPage.svelte`).
 * The route is the router's, as before: nothing here asks the server
 * anything, and nothing changes where the press goes.
 *
 * - step 2, a desktop card opens into its page: the page grows out of the
 *   card with the card's picture and title in it;
 * - step 3, a portal's inside: its frame is there at the press, on its own
 *   ground, with the portal's name and how far you are; a portal's sales
 *   page: its dark ground and Back;
 * - step 4, For you: itself, drawn from the org's sets as the page draws it.
 *
 * A hold is taken at the press (the link's own click, before the router's)
 * and let go once the page is drawn under it, or the move goes elsewhere.
 * The org layout reads it too: a held move neither dims the old place nor
 * fades the new one in, as the held page is its first frame.
 *
 * What a press holds is read in `hold-of.ts`, which only the held page's
 * own (later) read carries.
 */
import type { ForYouPage } from '$lib/for-you/for-you-of';
import { SPRINGS } from '$lib/motion/springs';

/** The card kinds whose page's top the held page draws: a film's or an article's picture, or a recording's player (as its skeleton). */
export type HeldKind = 'video' | 'written' | 'audio';

/** A desktop card's piece page, growing out of the card (step 2). */
export interface PieceHeld {
  page: 'piece';
  /** The piece's path and query, where the press goes. */
  href: string;
  kind: HeldKind;
  /** The card's picture as the browser already shows it, or null. */
  image: string | null;
  title: string;
  /** Where the page's Back will go, in words, read at the press ("Back to Watch"). */
  back: string;
  /** The card's box on the screen, where the page grows from. */
  from: { top: number; left: number; width: number; height: number };
  /** The place's box (the page's own column), where it grows to. */
  place: { left: number; width: number };
  /** `performance.now()` at the press: the grow runs from here. */
  at: number;
}

/** A portal's inside, its frame there at the press (step 3). */
export interface InsideHeld {
  page: 'inside';
  /** The inside's path and query, where the press goes. */
  href: string;
  title: string;
  /** Practices done, of its total, as the browser's copy of your portals has them. */
  done: number;
  total: number;
  /** Whether it surely opens at its home (finished, or `at=home`): only then is the home's head drawn. */
  home: boolean;
  /**
   * The pressed card's world, as the card itself shows it (step 5; idea 4):
   * its CSS ground's colours (For you's Your portal, `--pf-bg`, `--pf-g1`,
   * `--pf-g2`), the inside's own ground's colours (`--pp-*`) from the same
   * palette. None from a link that shows no world: the dark ground.
   */
  ground?: WorldGround;
  at: number;
}

/** A world's CSS ground: its base and its two lights, as CSS colours. */
export interface WorldGround {
  bg: string;
  g1: string;
  g2: string;
}

/** A portal's sales page: its dark ground and Back there at the press (step 3), its words when read. */
export interface SalesHeld {
  page: 'sales';
  /** The sales page's path and query, where the press goes. */
  href: string;
  at: number;
}

/**
 * For you, drawn at the press (step 4) from the org's sets, as the page
 * draws it, while the router reads the page (it reads only the org).
 */
export interface ForYouHeld {
  page: 'for-you';
  /** The org's address, where the press goes. */
  href: string;
  /** For you, as the page will draw it from the same copy (`forYouOf`). */
  view: ForYouPage;
  org: { id: string; slug: string; name: string };
  user: { name: string | null } | null;
  /** The place's box with the page at its top: where For you is drawn. */
  box: { top: number; left: number; width: number };
  at: number;
}

export type Held = PieceHeld | InsideHeld | SalesHeld | ForYouHeld;

/** Whether a move's destination is the held page. */
export function isHeldMove(
  held: Held | null,
  to: URL | null | undefined
): boolean {
  return !!held && !!to && `${to.pathname}${to.search}` === held.href;
}

/**
 * How long the page waits before it is drawn: for a card growing into its
 * page, the rest of the travel spring from the press, none under Reduce
 * Motion, so a quick read does not cut the grow short. Nothing else grows.
 */
export function growLeft(held: Held, now: number, reduced: boolean): number {
  if (held.page !== 'piece' || reduced) return 0;
  return Math.max(0, SPRINGS.travel.duration - (now - held.at));
}

/** The one hold: a page has one place, and one press opens one page. */
class PieceHold {
  current = $state.raw<Held | null>(null);
  /** A move into or out of a portal's world is drawing the held page (step 5): it is let go after. */
  moving = $state(false);
}

export const pieceHold = new PieceHold();
