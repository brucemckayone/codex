/**
 * For you's picks, as its page works them out in the browser (Org Home part
 * 10.10, Codex-4mxee.10.10): Picked's picks, and the memory that sends them
 * to the foot once they are the same as on an earlier day (round 4b).
 *
 * Its own module, imported by For you alone (its view, `$lib/org-copy/views/
 * for-you`, its page and its load). In `./org`, which the cards' words
 * (`./takes`) import, every place that draws a card downloaded them too: the
 * dashboard's script grew past its cap.
 */
import type { JourneyCardView } from '$lib/page-builder';
import { getDisplayThumbnail } from '$lib/utils/thumbnail';
import type { ForYouPick } from './org';
import type { ForYouPiece } from './types';

/** Never more than six picks, whatever the org flags. */
const PICKS_MAX = 6;
/** The newest top the org's picks up to three. */
const PICKS_TOP_UP_TO = 3;
/**
 * The picks, in the org's order: its featured portals, then its featured
 * pieces; topped up from the newest pieces that have a picture, to three.
 * A top-up is marked New only beside picks of the org's own: with none, the
 * row is simply the newest, under its own heading.
 */
export function picksOf(
  portals: readonly JourneyCardView[],
  newest: readonly ForYouPiece[]
): ForYouPick[] {
  const own: ForYouPick[] = [
    ...portals
      .filter((portal) => portal.featured)
      .map((portal) => ({ kind: 'portal' as const, portal })),
    ...newest
      .filter((piece) => piece.featured)
      .map((piece) => ({ kind: 'piece' as const, piece, topUp: false })),
  ];
  const room = Math.max(0, PICKS_TOP_UP_TO - own.length);
  const topUps: ForYouPick[] = newest
    .filter((piece) => !piece.featured && !!getDisplayThumbnail(piece))
    .slice(0, room)
    .map((piece) => ({ kind: 'piece' as const, piece, topUp: own.length > 0 }));
  return [...own, ...topUps].slice(0, PICKS_MAX);
}

/**
 * The picks' key, for the memory: their ids in order, hashed short (FNV-1a,
 * base 36) so the cookie stays small whatever the ids.
 */
export function picksKey(ids: readonly string[]): string {
  let hash = 2166136261;
  for (const ch of ids.join(',')) {
    hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * "The same as yesterday" (round 4b). The memory is `day.key`: the London day
 * these picks were first seen, and their key. Kept in a cookie, so the server
 * can place Picked in the first HTML (a part that moved after hydration would
 * shift the page): no table, no migration.
 *
 * - No memory, a broken one, or other picks: up top, and remember today.
 * - The same picks, first seen today: up top.
 * - The same picks, first seen on an earlier day: at the foot. The first day
 *   is kept, so they stay there until the org picks again.
 */
export function picksMemory(
  memory: string | undefined,
  key: string,
  today: string
): { foot: boolean; remember: string | null } {
  const match = /^(\d{4}-\d{2}-\d{2})\.([0-9a-z]+)$/.exec(memory ?? '');
  if (!match || match[2] !== key) {
    return { foot: false, remember: `${today}.${key}` };
  }
  return { foot: match[1] < today, remember: null };
}

/**
 * The memory's cookie. Since part 10.10 the browser writes it (For you is
 * drawn there from the org's sets, and the server no longer knows the
 * picks), so it is not httpOnly, under a new name: a page cannot overwrite
 * the httpOnly cookie the server wrote before (`OLD_PICKS_COOKIE`), which is
 * still read until it runs out (30 days).
 */
export const PICKS_COOKIE = 'codex-fy-picked';
export const OLD_PICKS_COOKIE = 'codex-fy-picks';
const PICKS_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

/** The memory a request carries, the browser's cookie first. */
export function picksMemoryIn(
  get: (name: string) => string | undefined
): string | null {
  return get(PICKS_COOKIE) ?? get(OLD_PICKS_COOKIE) ?? null;
}

/** The `document.cookie` line that remembers `value` (`day.key`). */
export function picksCookie(value: string, secure: boolean): string {
  return `${PICKS_COOKIE}=${value}; Path=/; Max-Age=${PICKS_COOKIE_MAX_AGE}; SameSite=Lax${secure ? '; Secure' : ''}`;
}
