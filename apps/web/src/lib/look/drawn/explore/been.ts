/**
 * What this person has begun and finished, from the two places that know:
 * what the server has under way for them, and this browser's own rows, which
 * are written first. Pure.
 *
 * A piece they finished in another browser is among this one's rows once the
 * library has been read, which the frame does the first time (`learnFinish`).
 */
import type { PlaybackProgress } from '$lib/collections';
import { continueShown } from '$lib/for-you/yours';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import { type Far, farOf, type Kind, whatIsLeft } from '../say';
import type { Been } from './order';

export interface Where extends Been {
  /** What is left of each begun one, in words ("12 min left"). */
  left: ReadonlyMap<string, string>;
}

type Row = Pick<
  PlaybackProgress,
  | 'contentId'
  | 'positionSeconds'
  | 'durationSeconds'
  | 'completed'
  | 'updatedAt'
  | 'practiceCompletedAt'
  | 'dismissedAt'
>;

const time = (iso: string | null | undefined): number =>
  (iso && Date.parse(iso)) || 0;

/**
 * How far they are in one piece, for its card or its line: what is said under
 * the title (what it is, or what is left of it), the line, and the tick. One
 * rule for every list: `{...cardOf(piece)} {...saidOf(where, cardOf(piece))}`.
 */
export function saidOf(
  where: Where,
  { id, kind, what }: { id: string; kind: Kind; what: string }
): { what: string; at: number | null; finished: boolean } {
  const left = where.left.get(id);
  return {
    what: left ? whatIsLeft(kind, left) : what,
    at: where.begun.get(id) ?? null,
    finished: where.finished.has(id),
  };
}

/**
 * @param waiting - What is under way here, by id, the last played first,
 *   while its rows are on their way: each has its place now, and how far
 *   comes when they land.
 */
export function whereOf(
  served: readonly ContinueWatchingItem[],
  local: readonly Row[],
  waiting: readonly string[] = []
): Where {
  const begun = new Map<string, { at: number; far: Far }>();
  for (const item of continueShown(served, local)) {
    begun.set(item.id, {
      at: time(item.progress.updatedAt),
      far: farOf(item.progress, item.duration || null),
    });
  }
  const done: { id: string; at: number }[] = [];
  for (const row of local) {
    const at = time(row.updatedAt);
    const known = begun.get(row.contentId);
    if (row.completed || row.practiceCompletedAt) {
      // Played again since, and that play is under way.
      if (!known) {
        done.push({
          id: row.contentId,
          at: Math.max(at, time(row.practiceCompletedAt)),
        });
      }
      continue;
    }
    // Taken off Carry on: it is not offered as the place they are.
    if (row.dismissedAt || row.positionSeconds <= 0) continue;
    if (known && known.at > at) continue;
    begun.set(row.contentId, { at, far: farOf(row, null) });
  }
  const known = new Set(local.map((row) => row.contentId));
  waiting.forEach((id, i) => {
    if (begun.has(id) || known.has(id)) return;
    begun.set(id, { at: -i, far: { at: 0, left: '' } });
  });
  const latest = [...begun].sort(([, a], [, b]) => b.at - a.at);
  return {
    begun: new Map(latest.map(([id, { far }]) => [id, far.at])),
    left: new Map(latest.map(([id, { far }]) => [id, far.left])),
    finished: new Set(done.sort((a, b) => b.at - a.at).map(({ id }) => id)),
  };
}
