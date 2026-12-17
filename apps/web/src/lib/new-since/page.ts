/**
 * New since you were last here, its own page (Codex-4mxee.10.5; prototype H,
 * kit/app.js `viewOne` and `bodyOne` for `view=new`, kit/newsince.js `nsAll`
 * and `nsHead`, the round 6 decision).
 *
 * The bar's "N new" and For you's "See all N" open it. It lists everything
 * that came in since the last visit (3.1's visit row: "since" moves on after
 * six hours away), newest first, as ONE grid. The row on For you, the bar's
 * count and this page read the same list, so the three always agree: the
 * count is how many came in, and the page shows every one of them.
 */
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import { sinceWords } from '$lib/for-you/yours';
import type { Piece, PieceType } from '$lib/kinds/filters';
import { mixOf, PIECE_TYPES } from '$lib/topics/page';
import * as m from '$paraglide/messages';

/** What came in since the last visit, read whole (up to the read's cap). */
export interface NewSinceList {
  /** ISO: the start of "since". */
  from: string;
  /** No earlier visit to count from: it reads "this week". */
  first: boolean;
  /** Newest first. */
  pieces: Piece[];
  /** How many came in, as the public list counts them. */
  total: number;
  /** More came in than the page reads: it shows the newest. */
  capped: boolean;
}

export interface NewSincePageData {
  /** The heading and the grid are the page. */
  newSince: ForYouRead<NewSinceList>;
  /** What opens the cards, for their lines (Free, Buy, Included). */
  access: ForYouRead<ForYouAccess>;
  /** ISO: the load's time, so "since" reads the same server-side and here. */
  now: string;
}

/** The most the page lists: four of the public list's pages, as its read did. */
export const NEW_SINCE_PAGE_CAP = 200;

/** For you's row holds three in sight on a desktop (H `nsSmall`). */
export const NEW_SINCE_ROW_SHOWN = 3;

/** "See all N" on For you's row: whenever not every one is in sight (H `all > 3`). */
export function newSinceSeeAll(count: number): boolean {
  return count > NEW_SINCE_ROW_SHOWN;
}

/** Since when, as the row's heading and the page's both say it (H `nsHead`). */
export function newSinceTitle(
  since: { from: string; first: boolean },
  now: Date
): string {
  return since.first
    ? m.for_you_new_this_week()
    : m.for_you_new_since({ when: sinceWords(since.from, now) });
}

const COUNT: Record<PieceType, (n: number) => string> = {
  video: (n) =>
    n === 1
      ? m.kind_count_video_one()
      : m.kind_count_video_other({ count: String(n) }),
  audio: (n) =>
    n === 1
      ? m.kind_count_audio_one()
      : m.kind_count_audio_other({ count: String(n) }),
  written: (n) =>
    n === 1
      ? m.kind_count_written_one()
      : m.kind_count_written_other({ count: String(n) }),
};

/** "2 videos, 1 recording": each kind that came in, in H's order. */
export function newSinceMix(pieces: readonly Piece[]): string {
  const mix = mixOf(pieces);
  return PIECE_TYPES.filter((type) => mix[type] > 0)
    .map((type) => COUNT[type](mix[type]))
    .join(', ');
}

/** The heading's line: what came in, newest first; or nothing new. */
export function newSinceLine(pieces: readonly Piece[]): string {
  return pieces.length > 0
    ? m.new_since_line({ mix: newSinceMix(pieces) })
    : m.new_since_line_none();
}

/** The body when nothing came in: since when, and that you have seen it all. */
export function newSinceEmpty(
  since: { from: string; first: boolean },
  now: Date
): string {
  return m.new_since_empty({
    when: since.first ? m.new_since_this_week() : sinceWords(since.from, now),
  });
}
