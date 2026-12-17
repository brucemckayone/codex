/** New since (Codex-4mxee.10.5), from the org's sets: see `./common`. */
import type { Piece } from '$lib/kinds/filters';
import {
  NEW_SINCE_PAGE_CAP,
  type NewSinceList,
  type NewSincePageData,
} from '$lib/new-since/page';
import type { PlaceSets } from '../place-sets';
import { accessOf, FAILED, piecesOf, time } from './common';

/**
 * New since (Codex-4mxee.10.5): what came in since your last visit, from the
 * catalogue and the visit your activity holds (recorded once per arrival),
 * and what opens the cards. A missing visit or kind is a failed read, never
 * "nothing new".
 */
export function newSincePageOf(
  sets: PlaceSets,
  now: Date,
  following?: boolean
): NewSincePageData {
  const since = sets.now('activity')?.since;
  const pieces = piecesOf(sets.now('catalogue'));
  return {
    newSince:
      since?.ok && pieces
        ? { ok: true, value: newSinceOf(pieces, since.value) }
        : FAILED,
    access: accessOf(sets.now('standing'), following),
    now: now.toISOString(),
  };
}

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
