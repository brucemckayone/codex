/**
 * What came in since your visit (New since, Codex-4mxee.10.5, and For you's
 * row of it), from the catalogue's pieces: see `./common`. Its own module,
 * apart from New since's page (`./new-since`), whose words For you does not
 * draw: what For you imports, it downloads.
 */
import type { Piece } from '$lib/kinds/filters';
import type { NewSinceList } from '$lib/new-since/page';
import { time } from './common';

/** The most the page lists: four of the public list's pages, as its read did. */
const NEW_SINCE_PAGE_CAP = 200;

/**
 * What came in since `from`, newest first: every kind's pieces published
 * strictly after it, as the public list's `publishedAfter` read gave them,
 * up to the page's cap (it then shows the newest and says so).
 */
export function newSinceOf(
  pieces: readonly Piece[],
  since: { from: string; first: boolean }
): NewSinceList {
  const from = time(since.from);
  const after = pieces
    .filter((piece) => time(piece.publishedAt) > from)
    .sort((a, b) => time(b.publishedAt) - time(a.publishedAt));
  return {
    ...since,
    pieces: after.slice(0, NEW_SINCE_PAGE_CAP),
    total: after.length,
    capped: after.length > NEW_SINCE_PAGE_CAP,
  };
}
