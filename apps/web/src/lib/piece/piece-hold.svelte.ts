/**
 * A desktop card opens into its page (Codex-4mxee.10.18 step 2; prototype H,
 * round M1 section 2): the page grows out of the card, and while the piece's
 * page is read from the server its first frame is drawn from what the card
 * already holds, its picture and its title (`PieceHeld.svelte`). The route
 * is the router's, as before: nothing here asks the server anything, and
 * nothing changes where the press goes.
 *
 * A hold is taken at the press (the card's own click, before the router's)
 * and let go once the piece's page is drawn under it, or the move goes
 * elsewhere. The org layout reads it too: a held move neither dims the old
 * place nor fades the new one in, as the held page is its first frame.
 */
import { SPRINGS } from '$lib/motion/springs';
import { type Press, peekHref } from './peek';
import { backWord } from './piece-page';

/** The card kinds whose page's top the held page draws: a film's or an article's picture, or a recording's player (as its skeleton). */
export type HeldKind = 'video' | 'written' | 'audio';

export interface PieceHeld {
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

const KIND_OF: Record<string, HeldKind> = {
  video: 'video',
  article: 'written',
  audio: 'audio',
};

/** What a card press holds, or null: not a plain press on a piece card's link, or a kind not drawn. */
export function holdOf(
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
  if (!href || !card || !kind) return null;
  const box = card.getBoundingClientRect();
  const column = place.getBoundingClientRect();
  const picture = card.querySelector('img.sc__img');
  return {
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

/** Whether a move's destination is the held piece's page. */
export function isHeldMove(
  held: PieceHeld | null,
  to: URL | null | undefined
): boolean {
  return !!held && !!to && `${to.pathname}${to.search}` === held.href;
}

/**
 * How long the page waits for the grow to end before it is drawn: the rest
 * of the travel spring from the press, none under Reduce Motion. So the page
 * always grows out of the card, and a quick read does not cut it short.
 */
export function growLeft(
  held: PieceHeld,
  now: number,
  reduced: boolean
): number {
  return reduced ? 0 : Math.max(0, SPRINGS.travel.duration - (now - held.at));
}

/** The one hold: a page has one place, and one press opens one piece. */
class PieceHold {
  current = $state.raw<PieceHeld | null>(null);
}

export const pieceHold = new PieceHold();
