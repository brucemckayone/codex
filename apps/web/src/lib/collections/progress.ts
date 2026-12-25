/**
 * Progress Collection (localStorage-backed)
 *
 * Stores playback progress locally for offline support.
 * Syncs to server in background when online.
 *
 * Benefits:
 * - User closes tab mid-video → progress not lost
 * - Network failure → progress still saved locally
 * - Resume on any device → syncs when online
 * - Instant UI → no network delay for progress bar
 */

import { VIDEO_PROGRESS } from '@codex/constants';
import { createCollection, localStorageCollectionOptions } from '@tanstack/db';
import { browser } from '$app/environment';
import { registerUserScopedReset } from '$lib/client/user-scoped-state';
import type {
  CompletionSource,
  FinishedPortal,
  PracticeCompletionRecord,
} from '$lib/journeys/types';
import { logger } from '$lib/observability';
import { markPracticeCompleted } from '$lib/remote/journeys.remote';
import {
  dismissFromContinue,
  getPlaybackProgress,
  restoreToContinue,
  savePlaybackProgress,
  unfinishPlayback,
} from '$lib/remote/library.remote';
import {
  markDismissed,
  markFinished as markFinishedInLibrary,
  markLibrarySent,
  markPracticeDone,
} from './library';
import { purgeLocalCollection } from './purge-collection';

/**
 * Playback + course-completion progress for one content item.
 *
 * F19 (HARDENING §E): this is the SINGLE progress store — the course dashboard
 * / in-course player extend it rather than forking a parallel store. Two
 * distinct concerns share one row (keyed by `contentId`):
 *
 *   1. PLAYBACK (`positionSeconds`/`completed`/`percentComplete`) — the resume
 *      heartbeat. `completed` flips at the 95% `VIDEO_PROGRESS.COMPLETION_THRESHOLD`
 *      and is a WATCHED/RESUME signal only.
 *   2. COURSE COMPLETION (`practiceCompleted*`) — the `practice_completions`
 *      row, the SOURCE OF TRUTH for course progress (SPEC §11 / D-E). Written
 *      explicitly for `written` practices and auto on genuine 100% finish for
 *      media. NEVER derived from the 95% playback flag.
 *
 * The completion fields are optional so pre-existing localStorage rows (and the
 * playback-only `updateLocalProgress` insert path) remain valid.
 */
export interface PlaybackProgress {
  contentId: string;
  positionSeconds: number;
  durationSeconds: number;
  completed: boolean;
  percentComplete: number;
  updatedAt: string;
  syncedAt: string | null; // null = not yet synced to server
  /**
   * ISO timestamp of the `practice_completions` row (source of truth). Set =
   * this practice is complete; absent/null = not complete. Distinct from the
   * 95% `completed` playback flag.
   */
  practiceCompletedAt?: string | null;
  /** How the completion was recorded — 'manual' (explicit) or 'auto' (finish). */
  practiceCompletionSource?: CompletionSource | null;
  /** null = completion written locally but not yet persisted server-side. */
  practiceCompletionSyncedAt?: string | null;
  /**
   * When this person removed the piece from Continue on this device
   * (`removeFromContinue`), or absent/null. A play here clears it, as the
   * server's next save clears `dismissed_at` (Codex-4mxee.3.3).
   */
  dismissedAt?: string | null;
}

/**
 * Progress Collection
 *
 * localStorage-backed collection for offline playback progress.
 * Automatically persists to localStorage and syncs across tabs.
 *
 * Usage:
 * ```typescript
 * import { progressCollection, updateLocalProgress } from '$lib/collections/progress';
 *
 * // Update progress (writes to localStorage immediately)
 * updateLocalProgress(contentId, currentTime, duration);
 *
 * // Read progress
 * const progress = progressCollection.get(contentId);
 * ```
 */
export const progressCollection = browser
  ? createCollection<PlaybackProgress, string>(
      localStorageCollectionOptions({
        storageKey: 'codex-playback-progress',
        getKey: (item) => item.contentId,
      })
    )
  : undefined;

// Codex-1g5lh.17 — THIS user's playback positions. `clearUserScopedState()`
// removes the localStorage key; this drops the in-memory rows, which is
// what readers actually consult. See collections/purge-collection.ts.
registerUserScopedReset(() => purgeLocalCollection(progressCollection));

/**
 * Update progress (writes to localStorage immediately)
 *
 * This is instant - no network call. Progress is synced to server
 * in background via syncProgressToServer().
 *
 * @param contentId - The content ID
 * @param positionSeconds - Current playback position in seconds
 * @param durationSeconds - Total duration in seconds
 */
export function updateLocalProgress(
  contentId: string,
  positionSeconds: number,
  durationSeconds: number
): void {
  if (!progressCollection) return;
  const now = new Date().toISOString();
  // Round to integers — the server schema requires whole numbers,
  // and video.currentTime / video.duration return floats.
  const pos = Math.round(positionSeconds);
  const dur = Math.round(durationSeconds);
  const completed = dur > 0 && pos / dur >= VIDEO_PROGRESS.COMPLETION_THRESHOLD;
  const percentComplete = dur > 0 ? Math.round((pos / dur) * 100) : 0;

  const existing = progressCollection.state.get(contentId);

  if (existing) {
    progressCollection.update(contentId, (draft) => {
      draft.positionSeconds = pos;
      draft.durationSeconds = dur;
      draft.completed = completed;
      draft.percentComplete = percentComplete;
      draft.updatedAt = now;
      draft.syncedAt = null; // Mark as unsynced
      draft.dismissedAt = null; // A play brings it back to Continue
    });
  } else {
    progressCollection.insert({
      contentId,
      positionSeconds: pos,
      durationSeconds: dur,
      completed,
      percentComplete,
      updatedAt: now,
      syncedAt: null,
    });
  }
}

/**
 * Get all unsynced progress entries
 */
export function getUnsyncedProgress(): PlaybackProgress[] {
  if (!progressCollection) return [];
  const all: PlaybackProgress[] = [];
  progressCollection.state.forEach((value) => {
    if (!value.syncedAt) {
      all.push(value);
    }
  });
  return all;
}

/**
 * Detect a 403 response from the progress save command.
 *
 * The SvelteKit remote `command()` wrapper rethrows server errors;
 * the underlying `ApiError` (from `$lib/server/errors.ts`) carries the
 * upstream status on `.status`, and the generic `Response` branch
 * carries `.status` too. Both surfaces are probed here so the client
 * stops retrying as soon as access is revoked, rather than hammering
 * the endpoint every 2 minutes until the user re-logs.
 *
 * Log-only — progress is an ambient, best-effort heartbeat. A toast on
 * every save would be awful UX, and the user will discover the access
 * change on their next navigation anyway.
 */
function isForbiddenError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const status = (error as { status?: unknown }).status;
  return status === 403;
}

/**
 * Sync unsynced progress to server
 *
 * Call this periodically or on page visibility change.
 * Failed syncs will be retried on next call.
 *
 * 403 handling: the server rejects progress saves from users without
 * active access (see `ContentAccessService.savePlaybackProgress`). When
 * that happens we MUST NOT retry on the next tick — the revocation will
 * persist until the user re-subscribes or is re-granted access, and
 * repeated 403s at 2-minute cadence would amount to a self-inflicted
 * rate-limit attack. Mark the entry synced so it drops out of the
 * unsynced set; a future position update will resurface it as unsynced
 * and retry naturally, giving revocation reversals a clean path forward.
 */
export async function syncProgressToServer(): Promise<void> {
  if (!browser || !progressCollection) return;

  const unsynced = getUnsyncedProgress();

  for (const progress of unsynced) {
    try {
      await savePlaybackProgress({
        contentId: progress.contentId,
        positionSeconds: progress.positionSeconds,
        durationSeconds: progress.durationSeconds,
      });

      // Mark as synced
      progressCollection.update(progress.contentId, (draft) => {
        draft.syncedAt = new Date().toISOString();
      });
      // Your library's In progress reads the server's record of it.
      markLibrarySent();
    } catch (error) {
      if (isForbiddenError(error)) {
        // Access was revoked (cancellation, refund, etc.). Stop retrying
        // this entry — mark it "synced" so the unsynced loop doesn't keep
        // POSTing. Local progress is preserved; the user still sees their
        // position, we just can't persist it server-side anymore.
        logger.info('Progress save forbidden — access revoked, dropping', {
          contentId: progress.contentId,
        });
        progressCollection.update(progress.contentId, (draft) => {
          draft.syncedAt = new Date().toISOString();
        });
        continue;
      }

      logger.error('Failed to sync progress', {
        error: error instanceof Error ? error.message : String(error),
      });
      // Will retry next sync
    }
  }
}

/**
 * Write one row now, and answer the undo (Codex-4mxee.5.2): the row as it
 * was, or no row when there was none. The undo stands down if something has
 * written the row since (a play, say): that write is newer than the action
 * being undone.
 */
function writeRowUndoably(
  contentId: string,
  write: (draft: PlaybackProgress) => void,
  fresh: PlaybackProgress
): () => void {
  if (!progressCollection) return () => {};
  const collection = progressCollection;
  const found = collection.state.get(contentId);
  const before = found ? { ...found } : null;
  if (before) collection.update(contentId, write);
  else collection.insert(fresh);
  const mark = { ...(collection.state.get(contentId) ?? fresh) };
  return () => {
    const now = collection.state.get(contentId);
    const untouched =
      !!now &&
      now.updatedAt === mark.updatedAt &&
      now.dismissedAt === mark.dismissedAt;
    if (!untouched) return;
    if (!before) {
      collection.delete(contentId);
      return;
    }
    collection.update(contentId, (draft) => {
      Object.assign(draft, before);
      // A mark this row never had goes with the undo.
      if (before.dismissedAt === undefined) draft.dismissedAt = undefined;
    });
  };
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Undo a Continue action (Codex-4mxee.10.6; prototype H's Undo, kit/app.js
 * `data-ct-undo`): both stores are put back now, exactly as they were, then
 * the server is asked. Answers whether the server took it back; when it
 * refuses, the action stands here again, as it still does there.
 */
export type ContinueUndo = () => Promise<boolean>;

/**
 * The card's row as the server served it (For you's Continue): what an undo
 * of "Mark as finished" puts back there, its position and its place.
 */
export interface ContinueWas {
  positionSeconds: number;
  durationSeconds: number;
  /** The row's own time: it orders Continue, so it is the card's place. */
  updatedAt: string;
}

/**
 * Remove a piece from Continue (Codex-4mxee.3.3, D1 decision 3: with the
 * account, so on every device). Optimistic: this store and the library's row
 * are stamped now, so both rails drop it at once (`withoutDismissed`,
 * `isInProgress`); then the server write. If the server refuses, both are
 * put back and this answers null (For you's Continue menu, Codex-4mxee.5.2):
 * the piece returns here rather than staying gone on this device alone. Once
 * the server holds it, this answers its undo (Codex-4mxee.10.6).
 *
 * Any play this device has not sent yet goes first: the server's next save
 * clears a removal, so a pending heartbeat landing after it would undo it.
 * A row is inserted when this device holds none (the piece was played
 * elsewhere), already synced: there is no play to send, only the mark.
 */
export async function removeFromContinue(
  contentId: string
): Promise<ContinueUndo | null> {
  if (!progressCollection) return null;
  const now = new Date().toISOString();

  /** Stamp both stores; answers how to put them back. */
  const apply = () => {
    const undoRow = writeRowUndoably(
      contentId,
      (draft) => {
        draft.dismissedAt = now;
      },
      {
        contentId,
        positionSeconds: 0,
        durationSeconds: 0,
        completed: false,
        percentComplete: 0,
        updatedAt: now,
        syncedAt: now,
        dismissedAt: now,
      }
    );
    // The library's own row too: its Continue reads that store, not this one.
    const undoLibrary = markDismissed(contentId, now);
    return () => {
      undoRow();
      undoLibrary();
    };
  };
  let putBack = apply();

  try {
    await syncProgressToServer();
    await dismissFromContinue(contentId);
  } catch (error) {
    putBack();
    logger.error('Failed to remove from Continue', {
      contentId,
      error: errorText(error),
    });
    return null;
  }

  return async () => {
    putBack();
    try {
      await restoreToContinue(contentId);
      return true;
    } catch (error) {
      putBack = apply();
      logger.error('Failed to undo a removal from Continue', {
        contentId,
        error: errorText(error),
      });
      return false;
    }
  };
}

/**
 * Mark a piece as finished, from For you's Continue menu (Codex-4mxee.5.2):
 * played to its end, so it leaves Continue on every device. Optimistic, as
 * `removeFromContinue` is: this store and the library's row are written now,
 * then the end is saved with the server (which marks it completed at 95%,
 * `VIDEO_PROGRESS.COMPLETION_THRESHOLD`). If the server refuses, both are put
 * back and this answers null. Once the server holds it, this answers its undo
 * (Codex-4mxee.10.6), which puts the server's row back as `was` says.
 *
 * @param durationSeconds - The piece's length; an article's is its reading
 *   time, as the reader saves it. Never under one second, so the end is 100%.
 * @param was - The card's row as the server served it.
 */
export async function markFinished(
  contentId: string,
  durationSeconds: number,
  was: ContinueWas
): Promise<ContinueUndo | null> {
  if (!progressCollection) return null;
  const now = new Date().toISOString();
  const end = Math.max(1, Math.round(durationSeconds));
  const finished = (draft: PlaybackProgress) => {
    draft.positionSeconds = end;
    draft.durationSeconds = end;
    draft.completed = true;
    draft.percentComplete = 100;
    draft.updatedAt = now;
    // This action sends the end itself; the periodic sync need not.
    draft.syncedAt = now;
  };

  /** Write both stores as finished; answers how to put them back. */
  const apply = () => {
    const undoRow = writeRowUndoably(contentId, finished, {
      contentId,
      positionSeconds: end,
      durationSeconds: end,
      completed: true,
      percentComplete: 100,
      updatedAt: now,
      syncedAt: now,
    });
    const undoLibrary = markFinishedInLibrary(contentId, now, end);
    return () => {
      undoRow();
      undoLibrary();
    };
  };
  let putBack = apply();

  try {
    await savePlaybackProgress({
      contentId,
      positionSeconds: end,
      durationSeconds: end,
    });
  } catch (error) {
    putBack();
    logger.error('Failed to mark as finished', {
      contentId,
      error: errorText(error),
    });
    return null;
  }

  return async () => {
    putBack();
    try {
      await unfinishPlayback({
        contentId,
        positionSeconds: Math.max(0, Math.round(was.positionSeconds)),
        durationSeconds: Math.max(1, Math.round(was.durationSeconds || end)),
        updatedAt: was.updatedAt,
      });
      return true;
    } catch (error) {
      putBack = apply();
      logger.error('Failed to undo a finish', {
        contentId,
        error: errorText(error),
      });
      return false;
    }
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Course completion (practice_completions — SPEC §11 / D-E)
//
// The completion ROW is the source of truth for course progress, kept in the
// same store as playback (F19). Completion is a once-per-user event: an explicit
// "Mark complete" for written practices, an auto-write on genuine 100% finish
// for media. Optimistic: mutate locally now, persist via the mark-complete
// command; `syncCompletionsToServer` retries the ones that didn't land.
// ─────────────────────────────────────────────────────────────────────────────

/** Whether this content has a completion row (locally or synced). */
export function isPracticeComplete(contentId: string): boolean {
  return Boolean(progressCollection?.state.get(contentId)?.practiceCompletedAt);
}

/**
 * Mark a practice complete (optimistic). Idempotent — completion is
 * once-per-user, so a second call for an already-complete practice is a no-op
 * (mirrors the `uq_practice_completion_user_content` unique index). Writes the
 * store immediately, then sends the server write; failures are retried by
 * `syncCompletionsToServer`. The write has been made when this returns; what it
 * answers comes later, and never rejects: the portals this was the last
 * practice of. None when it was ticked before, or has not reached the server.
 *
 * @param source 'manual' for an explicit action, 'auto' for a media finish.
 */
export function markPracticeComplete(
  contentId: string,
  source: CompletionSource = 'manual'
): Promise<FinishedPortal[]> {
  if (!progressCollection) return Promise.resolve([]);
  const now = new Date().toISOString();
  const existing = progressCollection.state.get(contentId);

  if (existing) {
    // already complete — idempotent
    if (existing.practiceCompletedAt) return Promise.resolve([]);
    progressCollection.update(contentId, (draft) => {
      draft.practiceCompletedAt = now;
      draft.practiceCompletionSource = source;
      draft.practiceCompletionSyncedAt = null;
    });
  } else {
    progressCollection.insert({
      contentId,
      positionSeconds: 0,
      durationSeconds: 0,
      completed: false,
      percentComplete: 0,
      updatedAt: now,
      syncedAt: null,
      practiceCompletedAt: now,
      practiceCompletionSource: source,
      practiceCompletionSyncedAt: null,
    });
  }

  // The library's own row too: its Continue reads that store, not this one.
  markPracticeDone(contentId, now);

  // Its own write first, then any that didn't land before it.
  const sent = sendCompletion(contentId, source);
  void syncCompletionsToServer();
  return sent;
}

/**
 * The completions on their way to the server. The periodic sync and the tick
 * itself can want to send the same one at once; the server answers only the
 * first with what it finished, so there is one request and both hear it.
 */
const sending = new Map<string, Promise<FinishedPortal[]>>();

/** Send one completion: the portals it finished. Never rejects. */
function sendCompletion(
  contentId: string,
  source: CompletionSource
): Promise<FinishedPortal[]> {
  const held = sending.get(contentId);
  if (held) return held;
  const sent = persistCompletion(contentId, source).finally(() =>
    sending.delete(contentId)
  );
  sending.set(contentId, sent);
  return sent;
}

/**
 * On a 403 (access revoked) the entry is marked synced, so we stop hammering
 * the endpoint: the local completion is preserved, and the person learns of
 * the change on their next navigation. Any other failure leaves it unsynced,
 * for the next sync.
 */
async function persistCompletion(
  contentId: string,
  source: CompletionSource
): Promise<FinishedPortal[]> {
  if (!progressCollection) return [];
  const settle = () =>
    progressCollection.update(contentId, (draft) => {
      draft.practiceCompletionSyncedAt = new Date().toISOString();
    });
  try {
    const tick = await markPracticeCompleted({ contentId, source });
    settle();
    return tick?.finished ?? [];
  } catch (error) {
    if (isForbiddenError(error)) {
      logger.info('Completion save forbidden — access revoked, dropping', {
        contentId,
      });
      settle();
      return [];
    }
    logger.error('Failed to sync completion', { error: errorText(error) });
    return [];
  }
}

/** Completion entries written locally but not yet persisted server-side. */
export function getUnsyncedCompletions(): PlaybackProgress[] {
  if (!progressCollection) return [];
  const all: PlaybackProgress[] = [];
  progressCollection.state.forEach((value) => {
    if (value.practiceCompletedAt && !value.practiceCompletionSyncedAt) {
      all.push(value);
    }
  });
  return all;
}

/** Persist the locally-marked completions that have not reached the server. */
export async function syncCompletionsToServer(): Promise<void> {
  if (!browser || !progressCollection) return;

  for (const entry of getUnsyncedCompletions()) {
    await sendCompletion(
      entry.contentId,
      entry.practiceCompletionSource ?? 'manual'
    );
  }
}

/**
 * Hydrate the store with the server's known completions (the
 * `practice_completions` rows). Reconciles into the single store so live
 * queries over the dashboard / player reflect server truth on first paint.
 * Server rows are authoritative and land as already-synced; local unsynced
 * completions (never seen by the server yet) are left untouched.
 */
export function loadCourseCompletionsFromServer(
  completions: readonly PracticeCompletionRecord[]
): void {
  if (!progressCollection) return;
  const now = new Date().toISOString();

  for (const record of completions) {
    const existing = progressCollection.state.get(record.contentId);
    if (existing) {
      progressCollection.update(record.contentId, (draft) => {
        draft.practiceCompletedAt = record.completedAt;
        draft.practiceCompletionSource = record.source;
        draft.practiceCompletionSyncedAt = now;
      });
    } else {
      progressCollection.insert({
        contentId: record.contentId,
        positionSeconds: 0,
        durationSeconds: 0,
        completed: false,
        percentComplete: 0,
        updatedAt: record.completedAt,
        syncedAt: now,
        practiceCompletedAt: record.completedAt,
        practiceCompletionSource: record.source,
        practiceCompletionSyncedAt: now,
      });
    }
  }
}

/**
 * Merge server progress with local on page load
 *
 * Conflict resolution: Newer timestamp wins.
 *
 * @param contentId - The content ID to merge
 * @returns The merged progress (local or server, whichever is newer)
 */
export async function mergeServerProgress(
  contentId: string
): Promise<PlaybackProgress | null> {
  if (!progressCollection) return null;
  const local = progressCollection.state.get(contentId) ?? null;

  try {
    const server = await getPlaybackProgress(contentId);

    if (server.positionSeconds === 0 && !server.updatedAt) {
      // No meaningful server progress, keep local
      return local;
    }

    if (!local) {
      // No local progress, use server
      const progress: PlaybackProgress = {
        contentId,
        positionSeconds: server.positionSeconds,
        durationSeconds: server.durationSeconds,
        completed: server.completed,
        percentComplete:
          server.durationSeconds > 0
            ? Math.round(
                (server.positionSeconds / server.durationSeconds) * 100
              )
            : 0,
        updatedAt: server.updatedAt ?? new Date().toISOString(),
        syncedAt: new Date().toISOString(),
      };
      progressCollection.insert(progress);
      return progress;
    }

    // Both exist - prefer local if it has unsynced changes
    if (!local.syncedAt) {
      // Local has unsaved changes, keep local (will sync later)
      return local;
    }

    // Local is synced, server might have updates from another device
    // Use server values if position is further
    if (server.positionSeconds > local.positionSeconds) {
      progressCollection.update(contentId, (draft) => {
        draft.positionSeconds = server.positionSeconds;
        draft.durationSeconds = server.durationSeconds;
        draft.completed = server.completed;
        draft.percentComplete =
          server.durationSeconds > 0
            ? Math.round(
                (server.positionSeconds / server.durationSeconds) * 100
              )
            : 0;
        draft.updatedAt = server.updatedAt ?? new Date().toISOString();
        draft.syncedAt = new Date().toISOString();
      });
      return progressCollection.state.get(contentId) ?? null;
    }

    return local;
  } catch {
    // Offline - return local
    return local;
  }
}

/**
 * Get progress for a content item
 *
 * @param contentId - The content ID
 * @returns The progress or null if not found
 */
export function getProgress(contentId: string): PlaybackProgress | null {
  if (!progressCollection) return null;
  return progressCollection.state.get(contentId) ?? null;
}

/**
 * Clear progress for a content item
 *
 * @param contentId - The content ID to clear
 */
export function clearProgress(contentId: string): void {
  if (!progressCollection) return;
  progressCollection.delete(contentId);
}

/**
 * Clear all local progress
 */
export function clearAllProgress(): void {
  if (!progressCollection) return;
  progressCollection.state.forEach((_, key) => {
    progressCollection.delete(key);
  });
}
