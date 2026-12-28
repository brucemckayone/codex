/**
 * Library Collection
 *
 * TanStack DB collection for user's content library.
 * localStorage-backed for local-first persistence.
 *
 * Features:
 * - Instant load from localStorage on page refresh (no loading flash)
 * - Reconciled with server on staleness detection or explicit refresh
 * - Optimistic progress updates (visual state only — server sync via progressCollection)
 */

import type { UserLibraryResponse } from '@codex/access';
import { VIDEO_PROGRESS } from '@codex/constants';
import { createCollection, localStorageCollectionOptions } from '@tanstack/db';
import { browser } from '$app/environment';
import {
  registerUserScopedReset,
  stateOwner,
} from '$lib/client/user-scoped-state';
import { tickedAt } from '$lib/library/history';
import {
  LIBRARY_STORAGE_KEY,
  reconcileLibrarySchemaVersion,
} from '$lib/library/schema-version';
import { logger } from '$lib/observability';
import { clearOrgHistory, getUserLibrary } from '$lib/remote/library.remote';
import { purgeLocalCollection } from './purge-collection';

/**
 * Library item type extracted from UserLibraryResponse
 */
export type LibraryItem = UserLibraryResponse['items'][number];

/**
 * Library Collection
 *
 * User's content library (purchased + free content).
 * localStorage-backed: survives page refresh, no loading flash on return visits.
 *
 * Usage:
 * ```svelte
 * <script>
 *   import { useLiveQuery, libraryCollection } from '$lib/collections';
 *
 *   let { data } = $props();  // From +page.server.ts
 *
 *   const library = useLiveQuery(
 *     (q) => q.from({ item: libraryCollection })
 *          .orderBy(({ item }) => item.progress?.updatedAt, 'desc'),
 *     undefined,
 *     { ssrData: data.library?.items }  // SSR fallback
 *   );
 * </script>
 * ```
 */
// Reconcile the persisted payload's schema version BEFORE the collection is
// created. TanStack DB reads localStorage the first time the collection syncs,
// so an incompatible payload must be migrated or discarded first — otherwise a
// future course-grouping schema change strands old rows (risk R-B). This is a
// no-op at the current version; see $lib/library/schema-version.ts.
if (browser) {
  reconcileLibrarySchemaVersion(
    typeof localStorage !== 'undefined' ? localStorage : undefined
  );
}

export const libraryCollection = browser
  ? createCollection<LibraryItem, string>(
      localStorageCollectionOptions({
        storageKey: LIBRARY_STORAGE_KEY,
        getKey: (item) => item.content.id,
      })
    )
  : undefined;

/**
 * Moves when this browser forgets a person: a read begun before that is not
 * kept (`readForWhoIsHere`).
 */
let person = 0;

// Codex-1g5lh.17 — THIS user's owned content. `clearUserScopedState()`
// removes the localStorage key; this drops the in-memory rows, which is
// what readers actually consult. See collections/purge-collection.ts.
registerUserScopedReset(() => {
  person += 1;
  purgeLocalCollection(libraryCollection);
});

/**
 * Largest page the API will serve (`paginationSchema.limit.max`). Asking for
 * more is a validation error, not a bigger page.
 */
const LIBRARY_FETCH_PAGE_SIZE = 100;

/**
 * Hard stop on the paging loop — 100 pages x 100 items. A backstop against a
 * server that keeps reporting `totalPages`, never a limit real users hit.
 */
const LIBRARY_FETCH_PAGE_CAP = 100;

/**
 * Fetch the member's ENTIRE library, following pagination to exhaustion.
 *
 * This collection is a local-first mirror of "everything you own", so a single
 * page is the wrong shape for it in two ways. The obvious one: with the API's
 * default `limit: 20`, a member owning 29 items could only ever see 20, with no
 * way to reach the rest. The subtle and worse one: the reconcile pass below
 * treats any locally-cached key ABSENT from the fetch as revoked and deletes
 * it — so a one-page fetch would actively prune everything past item 20 out of
 * localStorage on every refresh.
 *
 * Caveat worth knowing: when several access arms contribute items, the API's
 * `total` is the sum of per-arm counts while each arm is independently
 * LIMIT/OFFSET-ed, so page boundaries above `LIBRARY_FETCH_PAGE_SIZE` items are
 * approximate. At 100 per page a member needs to own >100 items in one org
 * before that can bite; fixing it properly means merging in SQL rather than
 * in JS, which is a service-layer change.
 */
async function fetchEntireLibrary(): Promise<LibraryItem[]> {
  const collected: LibraryItem[] = [];

  for (let page = 1; page <= LIBRARY_FETCH_PAGE_CAP; page++) {
    const query = getUserLibrary({ page, limit: LIBRARY_FETCH_PAGE_SIZE });
    // Kit keeps a query while something on the page uses it (the sidebar's
    // History, the page's own mount read) and answers this call from that
    // copy. This is a read FROM the server, so a settled one is read again;
    // one still on its first read is awaited. One request either way. A held
    // answer is how a cleared History came back (Codex-4mxee.7.2).
    const settled = query.ready || query.error !== undefined;
    if (settled && !query.loading) await query.refresh();
    const result = await query;
    const items = result?.items ?? [];
    collected.push(...items);

    // Stop on a short/empty page as well as on the reported last page — a
    // server that under-reports `totalPages` must not spin the loop to the cap.
    const totalPages = result?.pagination?.totalPages ?? 1;
    if (items.length < LIBRARY_FETCH_PAGE_SIZE || page >= totalPages) break;
  }

  return collected;
}

/**
 * Whether this device has sent playback since the library was last read
 * (Codex-4mxee.10.10): the store has the play itself at once
 * (`updateProgress`), and this is how the server's word on it follows. A
 * dismissal is written into the store as it is made, too; a purchase or a
 * plan reads the store again. A
 * change made elsewhere moves the library's version, which the org's frame
 * checks on arrival, on a return to the tab and on a move after five
 * minutes.
 */
let sentSinceRead = false;

/** This device sent playback to the server: Your library reads its store again. */
export function markLibrarySent(): void {
  sentSinceRead = true;
}

/**
 * Whether Your library must read its store before it can be trusted: this
 * browser holds none yet, or has sent playback since the last read. Else a
 * move to it draws from the store and asks nothing.
 */
export function libraryNeedsRead(): boolean {
  return (libraryCollection?.state.size ?? 0) === 0 || sentSinceRead;
}

/**
 * One whole read, for the person who is here when it lands. Null: there is
 * nobody to keep it for.
 *
 * Signing in moves on with no new document: the page asks for the library as
 * it mounts, and only then does the root layout see who came and empty this
 * browser (`reconcileStateOwner`). What was asked for before that is never
 * kept, as it may be somebody else's. It is asked for anew, once, if somebody
 * is here now; after a sign-out nobody is.
 */
async function readForWhoIsHere(): Promise<LibraryRead | null> {
  for (let ask = 0; ask < 2; ask++) {
    // Cleared before the read: playback sent while it is on its way may not
    // be in its answer, so it marks the store again.
    sentSinceRead = false;
    const startedAt = Date.now();
    const readFor = person;
    const items = await fetchEntireLibrary();
    if (readFor === person) return { items, startedAt };
    if (stateOwner() === null) return null;
  }
  return null;
}

/**
 * Fetch library from server and reconcile with localStorage collection.
 *
 * Called by invalidateCollection('library') when the server-side version
 * bumps (e.g. a purchase completes on another device), by the sidebar's
 * History when this browser holds no library yet, and by Your library when
 * `libraryNeedsRead`.
 *
 * Resolves `true` when the read landed and `false` when it failed (it is
 * logged, never thrown) or nobody is here to keep it for, so a caller can
 * tell a failed read from an empty library.
 */
export async function loadLibraryFromServer(): Promise<boolean> {
  if (!libraryCollection) return false;
  try {
    const read = await readForWhoIsHere();
    if (!read) return false;
    const freshItems = read.items;

    // Track existing keys to detect removals (access revoked, etc.)
    const existingKeys = new Set<string>();
    for (const key of libraryCollection.state.keys()) existingKeys.add(key);

    // Upsert all fresh items.
    //
    // TanStack DB's `update(key, callback)` signature expects the callback to
    // MUTATE the draft — the callback's return value is discarded, and if the
    // draft is never touched the update is a silent no-op (see
    // `withChangeTracking` in @tanstack/db/collection/mutations.js).
    //
    // Previously this loop was `update(key, () => item)` which looked like it
    // replaced the record but actually wrote nothing: the server's fresh
    // accessType / purchase / progress never made it into localStorage, so
    // items kept whatever stale shape they'd been inserted with, and the
    // client-side `accessType === 'subscription'` filter on the library page
    // saw the stale tag instead of the current one — e.g. a subscription item
    // that had previously been inserted with a different tag stayed hidden
    // under the Subscription tab forever.
    //
    // Copying each top-level field onto the draft records each as a change,
    // which IS what TanStack DB's proxy tracks. `LibraryItem` has a stable
    // shape (content / accessType / purchase / progress / journeys), so
    // `Object.assign` is sufficient — no stale keys to prune. Shape changes
    // must bump `LIBRARY_SCHEMA_VERSION` so cached rows are migrated first.
    for (const item of freshItems) {
      const key = item.content.id;
      if (existingKeys.has(key)) {
        libraryCollection.update(key, (draft) => {
          Object.assign(draft, item);
        });
      } else {
        libraryCollection.insert(item);
      }
      existingKeys.delete(key);
    }

    // Remove items no longer in library
    for (const key of existingKeys) {
      libraryCollection.delete(key);
    }
    tellProgress?.(read);
    return true;
  } catch (error) {
    sentSinceRead = true;
    logger.error('Failed to refresh library from server', {
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

/**
 * Write a play on the piece's library row as it is made, so Carry on and
 * Finished have it at the first look, before the server has heard of it.
 * Called by the progress store's `updateLocalProgress`, which also sends it.
 *
 * It keeps the server's rule for a save (`savePlaybackProgress`): the place
 * only goes forward, and what was finished stays finished. Starting again is
 * `markStartedAgain`. A piece with no row is left alone: only the server can
 * say how it is had (`libraryLacksAPlay`).
 *
 * @param contentId - The content ID
 * @param positionSeconds - Current playback position in seconds
 * @param durationSeconds - Total duration in seconds
 */
export function updateProgress(
  contentId: string,
  positionSeconds: number,
  durationSeconds: number
): void {
  // Opened and not played is not a play.
  if (positionSeconds <= 0) return;
  if (!libraryCollection?.state.has(contentId)) return;

  libraryCollection.update(contentId, (draft) => {
    const before = draft.progress;
    const place = Math.max(before?.positionSeconds ?? 0, positionSeconds);
    const share = durationSeconds > 0 ? place / durationSeconds : 0;
    draft.progress = {
      positionSeconds: place,
      durationSeconds,
      completed:
        before?.completed === true ||
        share >= VIDEO_PROGRESS.COMPLETION_THRESHOLD,
      percentComplete: Math.min(100, Math.round(share * 100)),
      updatedAt: new Date().toISOString(),
      // A practice marked done stays done: playback never unmarks it.
      practiceCompletedAt: tickedAt(draft),
      // A play brings it back to Continue, as the server's save does.
      dismissedAt: null,
    };
  });
}

/**
 * Mark content as completed
 *
 * @param contentId - The content ID to mark as completed
 * @param durationSeconds - Total duration (for calculating position)
 */
export function markAsCompleted(
  contentId: string,
  durationSeconds: number
): void {
  if (!libraryCollection) return;
  libraryCollection.update(contentId, (draft) => {
    draft.progress = {
      positionSeconds: durationSeconds,
      durationSeconds,
      completed: true,
      percentComplete: 100,
      updatedAt: new Date().toISOString(),
      practiceCompletedAt: tickedAt(draft),
      dismissedAt: null,
    };
  });
}

/**
 * Stamp a practice marked done on its library row, so the library's Continue
 * drops it and Finished has it at once, before the library next refetches
 * (Codex-bvctn). Called by the progress store's `markPracticeComplete`. One
 * never played has no progress, and none is made for it.
 */
export function markPracticeDone(contentId: string, completedAt: string): void {
  if (!libraryCollection?.state.has(contentId)) return;
  libraryCollection.update(contentId, (draft) => {
    setTick(draft, completedAt);
  });
}

/** A tick's date on a library row: on the row, and on its progress if any. */
function setTick(row: LibraryItem, at: string | null): void {
  row.practiceCompletedAt = at;
  if (row.progress) row.progress.practiceCompletedAt = at;
}

/** One whole read of the library, and when this browser asked for it (ms). */
export interface LibraryRead {
  items: readonly LibraryItem[];
  startedAt: number;
}

let tellProgress: ((read: LibraryRead) => void) | null = null;

/**
 * The progress store hears each whole read, so that what another device
 * undid is undone here too. It registers itself: it imports this module, so
 * this one can't import it.
 */
export function onLibraryRead(listener: (read: LibraryRead) => void): void {
  tellProgress = listener;
}

/** Puts a library row's progress back as a mark found it (see below). */
export type UndoLibraryMark = () => void;

const NOTHING_TO_UNDO: UndoLibraryMark = () => {};

/**
 * The undo for a mark on one row's progress (Codex-4mxee.5.2): puts the
 * progress back as it was, unless something has written the row since (a
 * play, say), which then stands. For you's Continue menu marks optimistically
 * and calls this when the server refuses, so both rails agree with the server.
 */
function undoFor(
  contentId: string,
  before: NonNullable<LibraryItem['progress']>
): UndoLibraryMark {
  const mark = libraryCollection?.state.get(contentId)?.progress;
  return () => {
    if (!libraryCollection) return;
    const now = libraryCollection.state.get(contentId)?.progress;
    const untouched =
      !!now &&
      now.updatedAt === mark?.updatedAt &&
      now.dismissedAt === mark?.dismissedAt;
    if (!untouched) return;
    libraryCollection.update(contentId, (draft) => {
      draft.progress = { ...before };
    });
  };
}

/**
 * Stamp a removal from Continue on its library row, so the library's Continue
 * drops it at once, before the library next refetches (Codex-4mxee.3.3).
 * Called by the progress store's `removeFromContinue`. A row with no progress
 * was never in Continue, so it is left alone. Answers its undo.
 */
export function markDismissed(
  contentId: string,
  dismissedAt: string
): UndoLibraryMark {
  const found = libraryCollection?.state.get(contentId)?.progress;
  if (!libraryCollection || !found) return NOTHING_TO_UNDO;
  const before = { ...found };
  libraryCollection.update(contentId, (draft) => {
    if (draft.progress) draft.progress.dismissedAt = dismissedAt;
  });
  return undoFor(contentId, before);
}

/**
 * Write a piece as played to its end on its library row, so the library's
 * Continue drops it at once (For you's "Mark as finished", Codex-4mxee.5.2).
 * Called by the progress store's `markFinished`. A row with no progress was
 * never in Continue, so it is left alone. Answers its undo.
 */
export function markFinished(
  contentId: string,
  finishedAt: string,
  durationSeconds: number
): UndoLibraryMark {
  const found = libraryCollection?.state.get(contentId)?.progress;
  if (!libraryCollection || !found) return NOTHING_TO_UNDO;
  const before = { ...found };
  libraryCollection.update(contentId, (draft) => {
    if (!draft.progress) return;
    draft.progress.positionSeconds = durationSeconds;
    draft.progress.durationSeconds = durationSeconds;
    draft.progress.completed = true;
    draft.progress.percentComplete = 100;
    draft.progress.updatedAt = finishedAt;
  });
  return undoFor(contentId, before);
}

/**
 * Take a practice's tick off its library row, so Finished and History drop it
 * at once. Called by the progress store's `takeBackPractice`. Its undo puts
 * the day back and nothing else, so a play since then stands, and so does
 * another tick.
 */
export function markPracticeTakenBack(contentId: string): UndoLibraryMark {
  const found = libraryCollection?.state.get(contentId);
  const at = found && tickedAt(found);
  if (!libraryCollection || !at) return NOTHING_TO_UNDO;
  libraryCollection.update(contentId, (draft) => {
    setTick(draft, null);
  });
  return () => {
    const now = libraryCollection?.state.get(contentId);
    if (!libraryCollection || !now || tickedAt(now)) return;
    libraryCollection.update(contentId, (draft) => {
      setTick(draft, at);
    });
  };
}

/**
 * Put a piece's place back to the start on its library row, so Continue drops
 * it at once. A finished one stays finished, on its day. Called by the
 * progress store's `startAgain`. Answers its undo.
 */
export function markStartedAgain(contentId: string): UndoLibraryMark {
  const found = libraryCollection?.state.get(contentId)?.progress;
  if (!libraryCollection || !found) return NOTHING_TO_UNDO;
  const before = { ...found };
  libraryCollection.update(contentId, (draft) => {
    if (!draft.progress) return;
    draft.progress.positionSeconds = 0;
    draft.progress.percentComplete = 0;
  });
  return undoFor(contentId, before);
}

/**
 * Stamp "Clear your history" on every library row of an org (Codex-4mxee.7.2),
 * so Your library's History and the sidebar's drop what was finished before it
 * at once, before the library is read again. Answers its undo: each row's date
 * put back, unless something has stamped the row since (a read from the
 * server, say), which then stands.
 */
export function markHistoryCleared(
  organizationId: string,
  clearedAt: string
): UndoLibraryMark {
  if (!libraryCollection) return NOTHING_TO_UNDO;
  const before = new Map<string, string | null>();
  for (const [key, item] of libraryCollection.state) {
    if (item.content.organizationId !== organizationId) continue;
    before.set(key, item.historyClearedAt ?? null);
  }
  // One write for every row (TanStack DB's array form): the store is
  // persisted, and the page and the sidebar re-drawn, once, not per row.
  if (before.size === 0) return NOTHING_TO_UNDO;
  libraryCollection.update([...before.keys()], (drafts) => {
    for (const draft of drafts) draft.historyClearedAt = clearedAt;
  });
  return () => {
    const collection = libraryCollection;
    if (!collection) return;
    const untouched = [...before.keys()].filter(
      (key) => collection.state.get(key)?.historyClearedAt === clearedAt
    );
    if (untouched.length === 0) return;
    collection.update(untouched, (drafts) => {
      for (const draft of drafts) {
        draft.historyClearedAt = before.get(draft.content.id) ?? null;
      }
    });
  };
}

/**
 * "Clear your history" at an org, on every device (Codex-4mxee.7.2): stamped
 * on this device's rows at once, then written; a refused write is undone.
 * Then the library is read again, so the rows carry the server's own date
 * (the server has moved the library's version on for the person's other
 * devices). Answers whether it was cleared; a failed read again still was.
 */
export async function clearHistory(organizationId: string): Promise<boolean> {
  if (!libraryCollection) return false;
  const undo = markHistoryCleared(organizationId, new Date().toISOString());
  try {
    await clearOrgHistory({ organizationId });
  } catch (error) {
    undo();
    logger.error('Failed to clear history', {
      organizationId,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
  await loadLibraryFromServer();
  return true;
}

/**
 * Reset progress for content
 *
 * @param contentId - The content ID to reset
 */
export function resetProgress(contentId: string): void {
  if (!libraryCollection) return;
  libraryCollection.update(contentId, (draft) => {
    draft.progress = {
      positionSeconds: 0,
      durationSeconds: draft.progress?.durationSeconds ?? 0,
      completed: false,
      percentComplete: 0,
      updatedAt: new Date().toISOString(),
      practiceCompletedAt: tickedAt(draft),
      dismissedAt: null,
    };
  });
}
