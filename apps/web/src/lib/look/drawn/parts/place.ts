/**
 * Where this person is in one piece, asked in a press: from everything the
 * browser holds already. What the server knew is under way here (the space's
 * copy), their library's own row, and this browser's rows, which are written
 * first; the later one counts.
 */
import { libraryCollection, progressCollection } from '$lib/collections';
import { tickedAt } from '$lib/library/history';
import { orgCopy } from '$lib/org-copy/org-copy.svelte';
import { selectContinueWatching } from '$lib/utils/continue-watching';
import { whereOf } from '../explore/been';

export interface Place {
  /** It is under way: Carry on has it. */
  begun: boolean;
  finished: boolean;
  /** How far they have been, also in one they took off Carry on: what an Undo puts back. */
  was: {
    positionSeconds: number;
    durationSeconds: number;
    updatedAt: string;
  } | null;
  /**
   * What is under way elsewhere has been read. Until it has, "not begun" is
   * only what this browser knows, and an Undo made from that could throw away
   * the place they have on another device.
   */
  known: boolean;
}

const time = (one: { updatedAt: string }) => Date.parse(one.updatedAt) || 0;

export function placeOf(id: string, orgId: string | null): Place {
  const own = progressCollection?.state.get(id);
  const kept = libraryCollection?.state.get(id);
  const read = orgId ? orgCopy.sets(orgId)?.activity?.underWay : undefined;
  const served = read?.ok
    ? read.value.items.filter((item) => item.id === id)
    : [];
  const [last] = [
    ...served,
    ...(kept ? selectContinueWatching([kept]) : []),
  ].sort((a, b) => time(b.progress) - time(a.progress));

  const where = whereOf(last ? [last] : [], own ? [own] : []);
  const begun = where.begun.has(id);
  const [was] = [own, kept?.progress, ...served.map(({ progress }) => progress)]
    .flatMap((at) =>
      at && at.positionSeconds > 0 && !at.completed ? [at] : []
    )
    .sort((a, b) => time(b) - time(a));
  return {
    begun,
    finished:
      !begun &&
      (where.finished.has(id) ||
        (!!kept &&
          (kept.progress?.completed === true || tickedAt(kept) !== null))),
    was: was
      ? {
          positionSeconds: was.positionSeconds,
          durationSeconds: was.durationSeconds,
          updatedAt: was.updatedAt,
        }
      : null,
    known: read?.ok === true,
  };
}
