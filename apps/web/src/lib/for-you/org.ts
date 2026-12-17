/**
 * For you, the org's half (Org Home epic 5, Codex-4mxee.5.3): the rules its
 * parts draw by, kept pure so the server load, the components and the tests
 * read the same ones. Prototype H: kit/feature.js (`picksOf`), kit/rows.js
 * (Picked on a slider, Explore by topic's tiles), kit/app.js (`feed`).
 *
 * - Picked: the org's own picks (portals first, then pieces, as the org page
 *   has them), topped up with the newest to three and marked New; six at most.
 *   It steps back to the foot of the page once its picks are the same as on
 *   an earlier day (round 4b, decided 2026-11-26).
 * - Explore by topic: topics with something in them, laid out by how many.
 * - Also in the library, Portals to start: what the page does not already show.
 */
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type { JourneyCardView } from '$lib/page-builder';
import { formatDuration } from '$lib/utils/format';
import { getDisplayThumbnail } from '$lib/utils/thumbnail';
import * as m from '$paraglide/messages';
import type { ForYouPiece, ForYouRead } from './types';

/** Never more than six picks, whatever the org flags. */
export const PICKS_MAX = 6;
/** The newest top the org's picks up to three. */
export const PICKS_TOP_UP_TO = 3;
/** Also in the library: one row, eight at most. */
export const LIBRARY_ROW_MAX = 8;

export type ForYouPick =
  | { kind: 'portal'; portal: JourneyCardView }
  /** `topUp`: one of the newest, not the org's own pick: marked New. */
  | { kind: 'piece'; piece: ForYouPiece; topUp: boolean };

/** A pick's id, as the memory and the page's other rows know it. */
export const pickId = (pick: ForYouPick): string =>
  pick.kind === 'portal' ? pick.portal.pageId : pick.piece.id;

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

/** A piece's kind, as the cards name it (a written piece is an article). */
export const pieceKind = (
  piece: Pick<ForYouPiece, 'contentType'>
): 'video' | 'audio' | 'article' =>
  piece.contentType === 'written' ? 'article' : piece.contentType;

/** The kinds' names, the app's own (content_type_*). */
export const kindWord = (kind: 'video' | 'audio' | 'article'): string =>
  ({
    video: m.content_type_video,
    audio: m.content_type_audio,
    article: m.content_type_article,
  })[kind]();

/** A pick's verb, the cards' own words: Watch, Listen, Read, Look inside. */
export function pickCta(pick: ForYouPick): string {
  if (pick.kind === 'portal') return m.card_cta_view_portal();
  // H's words (kit/feature.js `action`): "Watch now", not the cards' "Watch".
  return {
    video: m.for_you_pick_watch,
    audio: m.for_you_pick_listen,
    article: m.for_you_pick_read,
  }[pieceKind(pick.piece)]();
}

/**
 * A pick's kicker, in words: New (a top-up beside the org's own picks), what
 * kind of thing it is, and how long ("New · Video · 12:04", "Portal · 8
 * practices").
 */
export function pickKicker(pick: ForYouPick): string {
  if (pick.kind === 'portal') {
    const count = pick.portal.practiceCount;
    const practices =
      count === 1
        ? m.for_you_pick_practices_one()
        : count > 1
          ? m.for_you_pick_practices_other({ count: String(count) })
          : null;
    return [m.card_kind_portal(), practices].filter(Boolean).join(' · ');
  }
  const kind = pieceKind(pick.piece);
  const length =
    kind === 'article'
      ? ''
      : formatDuration(pick.piece.mediaItem?.durationSeconds ?? null);
  return [pick.topUp ? m.for_you_pick_new() : null, kindWord(kind), length]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Whether any pick is the org's own (the heading says "Picked by"). A pick's
 * own flag decides, not `topUp`: beside no picks of the org's own, the
 * newest are not marked New, and are still not picks.
 */
export const hasOwnPicks = (picks: readonly ForYouPick[]): boolean =>
  picks.some((pick) => pick.kind === 'portal' || pick.piece.featured);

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

/** Topics with something in them (a missing count is not a zero). */
export function liveTopics(topics: readonly TopicItem[]): TopicItem[] {
  return topics.filter((topic) => topic.contentCount !== 0);
}

/**
 * Columns on a desktop, by how many topics, so no row is left with one
 * (kit/rows.js `colsWide`): up to four, one row; five, six and nine, three;
 * the rest, four.
 */
export function topicColumns(count: number): number {
  if (count <= 4) return count;
  return [5, 6, 9].includes(count) ? 3 : 4;
}

/**
 * Picked, less what Continue or Start here already shows above it (owner,
 * 2026-12-13: "Leave repeats out"), so no card is on the page twice. The
 * rest keep the org's order.
 */
export function picksShown(
  picks: readonly ForYouPick[],
  shownAbove: ReadonlySet<string>
): ForYouPick[] {
  return picks.filter((pick) => !shownAbove.has(pickId(pick)));
}

/**
 * What Picked leaves out: what Continue (or Start here) shows above it, and
 * the portals Your portal draws (the owner, 2026-12-13: no card twice on the
 * page). With Your portal unread, only what Continue shows.
 */
export function pickedLeavesOut(
  shownAbove: ReadonlySet<string>,
  yourPortals: ForYouRead<readonly { pageId: string }[]>
): Set<string> {
  const out = new Set(shownAbove);
  if (yourPortals.ok)
    for (const card of yourPortals.value) out.add(card.pageId);
  return out;
}

/**
 * Also in the library: the org's newest pieces that the page does not already
 * show above (Continue, Start here, New since, Picked), eight at most.
 */
export function libraryRow(
  newest: readonly ForYouPiece[],
  shown: ReadonlySet<string>
): ForYouPiece[] {
  return newest
    .filter((piece) => !shown.has(piece.id))
    .slice(0, LIBRARY_ROW_MAX);
}

/** Portals to start: published ones neither yours nor already picked. */
export function portalsToStart(
  portals: readonly JourneyCardView[],
  picked: ReadonlySet<string>,
  yours: ReadonlySet<string>
): JourneyCardView[] {
  return portals.filter(
    (portal) => !picked.has(portal.pageId) && !yours.has(portal.pageId)
  );
}
