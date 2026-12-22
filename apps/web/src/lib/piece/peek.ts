/**
 * A phone's peek (Codex-4mxee.9.1; prototype H, round 7, the owner's second
 * notes: "it starts off as just this little sneak preview in the sheet… we
 * could scroll this sheet… up into the actual content page"). A card opens
 * its page as a peek; pull it up into the whole page; one pull down from the
 * top brings it back. Its decisions, as pure functions.
 */

/** The keys and button of a press: only a plain one opens a peek. */
export interface Press {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

const PIECE_PATH = /^\/content\/[^/]+\/?$/;

/**
 * The piece address a card's link opens as a peek, or null: another site,
 * another kind of page, or a press asking for a new tab or window.
 */
export function peekHref(href: string, here: URL, press: Press): string | null {
  if (
    press.button !== 0 ||
    press.metaKey ||
    press.ctrlKey ||
    press.shiftKey ||
    press.altKey
  ) {
    return null;
  }
  const to = new URL(href, here);
  if (to.origin !== here.origin || !PIECE_PATH.test(to.pathname)) return null;
  return `${to.pathname}${to.search}`;
}

/**
 * The peek's height: down to the end of its actions (so it shows what you can
 * do), a little past them, never under 42% of the screen nor over 82%.
 */
export function peekHeight(actionsBottom: number, screen: number): number {
  return Math.round(
    Math.min(screen * 0.82, Math.max(screen * 0.42, actionsBottom + 20))
  );
}

export type Snap = 'peek' | 'full';

/**
 * Where a pull lands (H's round 7 drag). A peek: up opens the page, down puts
 * it away. The page, pulled down from its top: back to the peek, or away if
 * pulled far, or if it is playing (it plays on, small). `dy` is how far the
 * finger went (down is positive), `v` its speed at the end (px per ms).
 */
export function snapAfterDrag(d: {
  from: Snap;
  dy: number;
  v: number;
  height: number;
  live?: boolean;
}): Snap | 'closed' {
  const up = d.dy < -50 || d.v < -0.45;
  const down = d.dy > 90 || d.v > 0.55;
  if (d.from === 'peek') return up ? 'full' : down ? 'closed' : 'peek';
  if (!down) return 'full';
  return d.live || d.dy > d.height * 0.45 ? 'closed' : 'peek';
}
