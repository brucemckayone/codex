/**
 * History's one rule (Codex-4mxee.7.2), for Your library's History part and
 * the sidebar's History, so the two never disagree about what was finished.
 *
 * Finished: a practice marked done, or a piece played to its end (then "when"
 * is when it was last played; the end flag stays once set). In History: that,
 * and after the person last pressed "Clear your history" at the piece's org
 * (`historyClearedAt`, carried on every item of that org). Clearing deletes
 * nothing, so a piece finished after it shows again. A finished piece opened
 * again after a clear is "last played" after it, so it shows again too: the
 * app keeps no record of a second finish apart from a second look.
 */
import type { UserLibraryResponse } from '@codex/access';

type HistoryItem = Pick<
  UserLibraryResponse['items'][number],
  'progress' | 'practiceCompletedAt' | 'historyClearedAt'
>;

/**
 * When the practice was marked done (ISO), or null. On the row itself: one
 * ticked and never played has no progress. A row stored before it was there
 * has it in its progress only.
 */
export function tickedAt(
  item: Pick<HistoryItem, 'progress' | 'practiceCompletedAt'>
): string | null {
  return item.practiceCompletedAt ?? item.progress?.practiceCompletedAt ?? null;
}

/** When the piece was finished (ISO), or null: the clear aside. */
export function finishedAt(item: HistoryItem): string | null {
  const ticked = tickedAt(item);
  if (ticked) return ticked;
  return item.progress?.completed ? item.progress.updatedAt : null;
}

/** When the piece counts in History (ISO), or null when it does not. */
export function historyFinishedAt(item: HistoryItem): string | null {
  const at = finishedAt(item);
  if (!at) return null;
  const cleared = item.historyClearedAt;
  if (cleared && Date.parse(at) <= Date.parse(cleared)) return null;
  return at;
}
