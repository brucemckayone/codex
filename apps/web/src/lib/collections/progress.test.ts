/**
 * Progress Collection Tests
 *
 * Tests for the localStorage-backed progress collection.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearAllProgress,
  clearProgress,
  getProgress,
  getUnsyncedCompletions,
  isPracticeComplete,
  libraryLacksAPlay,
  loadCourseCompletionsFromServer,
  markFinished as markFinishedNow,
  markPracticeComplete,
  mergeServerProgress,
  progressCollection,
  removeFromContinue,
  syncCompletionsToServer,
  syncProgressToServer,
  updateLocalProgress,
} from './progress';

// A synchronous, Map-backed stand-in for the TanStack DB localStorage
// collection: the real one doesn't reflect writes synchronously in jsdom, so
// the codebase mocks `@tanstack/db` in collection tests (see library.test.ts).
// Here `insert`/`update`/`delete` mutate the Map immediately so read-after-write
// assertions on the store logic are deterministic. `vi.hoisted` + hoisted
// `vi.mock` run before the imports above resolve, so the mocks are in place.
const { mockCollection } = vi.hoisted(() => {
  const state = new Map<string, Record<string, unknown>>();
  return {
    mockCollection: {
      state,
      insert: (item: { contentId: string }) => {
        state.set(item.contentId, { ...item });
      },
      update: (
        key: string,
        updater: (draft: Record<string, unknown>) => void
      ) => {
        const current = state.get(key);
        if (!current) return;
        const draft = { ...current };
        updater(draft);
        state.set(key, draft);
      },
      delete: (key: string) => {
        state.delete(key);
      },
    },
  };
});

vi.mock('@tanstack/db', () => ({
  createCollection: () => mockCollection,
  localStorageCollectionOptions: (options: unknown) => options,
}));

vi.mock('$app/environment', () => ({
  browser: true,
  dev: false,
  building: false,
  version: 'test',
}));

const markPracticeCompleted = vi.hoisted(() =>
  vi.fn(
    async (input: { contentId: string }): Promise<unknown> => ({
      contentId: input.contentId,
      completedAt: new Date().toISOString(),
      source: 'manual' as const,
    })
  )
);

// Hoisted so the removal tests can read the order of the two server writes.
const {
  savePlaybackProgress,
  dismissFromContinue,
  restoreToContinue,
  unfinishPlayback,
} = vi.hoisted(() => ({
  savePlaybackProgress: vi.fn(async (_input: { contentId: string }) => ({})),
  dismissFromContinue: vi.fn(async (_contentId: string) => null),
  restoreToContinue: vi.fn(async (_contentId: string) => null),
  unfinishPlayback: vi.fn(async (_input: { contentId: string }) => null),
}));
vi.mock('$lib/remote/library.remote', () => ({
  savePlaybackProgress,
  dismissFromContinue,
  restoreToContinue,
  unfinishPlayback,
  getPlaybackProgress: vi.fn(async () => ({
    positionSeconds: 0,
    durationSeconds: 0,
    completed: false,
    updatedAt: null,
  })),
}));

// The mark-complete command is exercised by its own contract; here the store
// unit test mocks it so the optimistic write is hermetic (no network).
vi.mock('$lib/remote/journeys.remote', () => ({
  markPracticeCompleted,
}));

// The library store is its own collection; here only the call into it is
// checked (library.test.ts covers what it writes).
const {
  markPracticeDone,
  markDismissed,
  markFinished,
  undoLibrary,
  updateProgress,
  libraryRows,
} = vi.hoisted(() => {
  // Each library mark answers its undo; one spy, so a test can see it ran.
  const undoLibrary = vi.fn();
  return {
    markPracticeDone: vi.fn(),
    markDismissed: vi.fn(() => undoLibrary),
    markFinished: vi.fn(() => undoLibrary),
    undoLibrary,
    updateProgress: vi.fn(),
    libraryRows: new Map<string, unknown>(),
  };
});
vi.mock('./library', () => ({
  markPracticeDone,
  markDismissed,
  markFinished,
  updateProgress,
  libraryCollection: { state: libraryRows },
  markLibrarySent: vi.fn(),
  onLibraryRead: vi.fn(),
}));

describe('collections/progress', () => {
  describe('progressCollection', () => {
    it('is defined', () => {
      expect(progressCollection).toBeDefined();
    });

    it('has a state property (TanStack DB collection)', () => {
      expect(progressCollection.state).toBeDefined();
    });

    it('has insert method', () => {
      expect(typeof progressCollection.insert).toBe('function');
    });

    it('has update method', () => {
      expect(typeof progressCollection.update).toBe('function');
    });

    it('has delete method', () => {
      expect(typeof progressCollection.delete).toBe('function');
    });
  });

  describe('updateLocalProgress', () => {
    it('is defined and callable', () => {
      expect(updateLocalProgress).toBeDefined();
      expect(typeof updateLocalProgress).toBe('function');
    });

    it('accepts contentId, positionSeconds, and durationSeconds', () => {
      expect(updateLocalProgress.length).toBe(3);
    });

    it("writes the place on the library's own row too, so Finished has it at the first look", () => {
      updateLocalProgress('played-1', 227.6, 228.1);
      expect(updateProgress).toHaveBeenCalledWith('played-1', 228, 228);
    });
  });

  describe('a play the library has no row for', () => {
    beforeEach(() => {
      mockCollection.state.clear();
      libraryRows.clear();
      savePlaybackProgress.mockClear();
    });

    it('is one the server has not heard of, until it is sent', async () => {
      expect(libraryLacksAPlay()).toBe(false);
      updateLocalProgress('free-1', 15, 15);
      expect(libraryLacksAPlay()).toBe(true);
      await syncProgressToServer();
      expect(libraryLacksAPlay()).toBe(false);
    });

    it('is not one that has its row, nor one that never began', () => {
      libraryRows.set('bought-1', {});
      updateLocalProgress('bought-1', 40, 228);
      updateLocalProgress('opened-1', 0, 2180);
      expect(libraryLacksAPlay()).toBe(false);
    });

    it('is sent once when two ask at the same time, and both wait for the answer', async () => {
      let answer = () => {};
      savePlaybackProgress.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            answer = () => resolve({});
          })
      );
      updateLocalProgress('free-1', 15, 15);
      const leaving = syncProgressToServer();
      let read = false;
      const library = syncProgressToServer().then(() => {
        read = true;
      });
      await Promise.resolve();
      expect(savePlaybackProgress).toHaveBeenCalledTimes(1);
      expect(read).toBe(false);
      answer();
      await Promise.all([leaving, library]);
      expect(savePlaybackProgress).toHaveBeenCalledTimes(1);
    });
  });

  describe('syncProgressToServer', () => {
    it('is defined and callable', () => {
      expect(syncProgressToServer).toBeDefined();
      expect(typeof syncProgressToServer).toBe('function');
    });

    it('returns a Promise', () => {
      // Should return a Promise (async function)
      const result = syncProgressToServer();
      expect(result).toBeInstanceOf(Promise);
    });
  });

  describe('mergeServerProgress', () => {
    it('is defined and callable', () => {
      expect(mergeServerProgress).toBeDefined();
      expect(typeof mergeServerProgress).toBe('function');
    });

    it('accepts contentId', () => {
      expect(mergeServerProgress.length).toBe(1);
    });
  });

  describe('getProgress', () => {
    it('is defined and callable', () => {
      expect(getProgress).toBeDefined();
      expect(typeof getProgress).toBe('function');
    });

    it('accepts contentId', () => {
      expect(getProgress.length).toBe(1);
    });

    it('returns null for non-existent content', () => {
      const result = getProgress('non-existent-id');
      expect(result).toBeNull();
    });
  });

  describe('clearProgress', () => {
    it('is defined and callable', () => {
      expect(clearProgress).toBeDefined();
      expect(typeof clearProgress).toBe('function');
    });

    it('accepts contentId', () => {
      expect(clearProgress.length).toBe(1);
    });
  });

  describe('clearAllProgress', () => {
    it('is defined and callable', () => {
      expect(clearAllProgress).toBeDefined();
      expect(typeof clearAllProgress).toBe('function');
    });

    it('accepts no arguments', () => {
      expect(clearAllProgress.length).toBe(0);
    });
  });

  // ── Course completion (F19 store extension · SPEC §11 / D-E) ───────────────
  describe('course completion', () => {
    const ID = 'aaaaaaaa-0000-4000-8000-000000000001';
    beforeEach(() => clearAllProgress());

    it('markPracticeComplete optimistically writes the completion row', () => {
      markPracticeComplete(ID, 'manual');
      expect(isPracticeComplete(ID)).toBe(true);
      const row = getProgress(ID);
      expect(row?.practiceCompletedAt).toBeTruthy();
      expect(row?.practiceCompletionSource).toBe('manual');
      // Optimistic: not yet confirmed by the server (sync runs async).
      expect(row?.practiceCompletionSyncedAt).toBeNull();
    });

    it('stamps the library row too, so its Continue drops the practice at once (Codex-bvctn)', () => {
      markPracticeDone.mockClear();
      markPracticeComplete(ID, 'manual');
      expect(markPracticeDone).toHaveBeenCalledTimes(1);
      expect(markPracticeDone).toHaveBeenCalledWith(
        ID,
        getProgress(ID)?.practiceCompletedAt
      );
      // Idempotent: a second mark writes nothing anywhere.
      markPracticeComplete(ID, 'manual');
      expect(markPracticeDone).toHaveBeenCalledTimes(1);
    });

    it('records the completion source (auto for media finish)', () => {
      markPracticeComplete(ID, 'auto');
      expect(getProgress(ID)?.practiceCompletionSource).toBe('auto');
    });

    it('is idempotent — a second mark does not overwrite the first', () => {
      markPracticeComplete(ID, 'auto');
      const first = getProgress(ID)?.practiceCompletedAt;
      markPracticeComplete(ID, 'manual');
      const row = getProgress(ID);
      expect(row?.practiceCompletedAt).toBe(first);
      expect(row?.practiceCompletionSource).toBe('auto');
    });

    it('surfaces unsynced completions until they persist', () => {
      markPracticeComplete(ID, 'manual');
      expect(getUnsyncedCompletions().map((e) => e.contentId)).toContain(ID);
    });

    describe('what the server answers', () => {
      const DONE = { courseId: 'c1', title: 'Bone Deep', completedAt: 'x' };
      const answer = (finished?: unknown[]) => ({ contentId: ID, finished });

      it('is the portals it finished, and the row is then sent', async () => {
        markPracticeCompleted.mockResolvedValueOnce(answer([DONE]));
        expect(await markPracticeComplete(ID)).toEqual([DONE]);
        expect(getUnsyncedCompletions()).toHaveLength(0);
      });

      it('is asked for once when the sync wants to send it too, and both hear it', async () => {
        let settle: (tick: unknown) => void = () => {};
        markPracticeCompleted.mockClear();
        markPracticeCompleted.mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              settle = resolve;
            })
        );
        const told = markPracticeComplete(ID);
        const synced = syncCompletionsToServer();
        settle(answer([DONE]));
        await synced;
        expect(await told).toEqual([DONE]);
        expect(markPracticeCompleted).toHaveBeenCalledTimes(1);
      });

      it.each([
        ['an older worker says nothing of it', () => Promise.resolve(answer())],
        ['it could not be reached', () => Promise.reject(new Error('offline'))],
        [
          'it is not open to them',
          () => Promise.reject(Object.assign(new Error('no'), { status: 403 })),
        ],
      ])('is none, and never a rejection, when %s', async (_name, server) => {
        markPracticeCompleted.mockImplementationOnce(server);
        expect(await markPracticeComplete(ID)).toEqual([]);
      });

      it('is none for one already ticked, with nothing sent', async () => {
        await markPracticeComplete(ID);
        markPracticeCompleted.mockClear();
        expect(await markPracticeComplete(ID)).toEqual([]);
        expect(markPracticeCompleted).not.toHaveBeenCalled();
      });

      it('sends it again after a failure, and not after a refusal', async () => {
        markPracticeCompleted.mockRejectedValueOnce(new Error('offline'));
        await markPracticeComplete(ID);
        expect(getUnsyncedCompletions()).toHaveLength(1);
        markPracticeCompleted.mockRejectedValueOnce(
          Object.assign(new Error('no'), { status: 403 })
        );
        await syncCompletionsToServer();
        expect(getUnsyncedCompletions()).toHaveLength(0);
      });
    });

    it('does not treat playback-only progress as a completion', () => {
      updateLocalProgress(ID, 10, 100);
      expect(isPracticeComplete(ID)).toBe(false);
      expect(getUnsyncedCompletions()).toHaveLength(0);
    });

    it('loadCourseCompletionsFromServer hydrates rows as already-synced', () => {
      loadCourseCompletionsFromServer([
        {
          contentId: ID,
          completedAt: '2026-07-01T00:00:00.000Z',
          source: 'auto',
        },
      ]);
      const row = getProgress(ID);
      expect(row?.practiceCompletedAt).toBe('2026-07-01T00:00:00.000Z');
      expect(row?.practiceCompletionSource).toBe('auto');
      expect(row?.practiceCompletionSyncedAt).toBeTruthy();
      // Server-known ⇒ not queued for re-sync.
      expect(getUnsyncedCompletions()).toHaveLength(0);
    });

    it('preserves existing playback fields when hydrating a completion', () => {
      updateLocalProgress(ID, 42, 100);
      loadCourseCompletionsFromServer([
        {
          contentId: ID,
          completedAt: '2026-07-01T00:00:00.000Z',
          source: 'manual',
        },
      ]);
      const row = getProgress(ID);
      expect(row?.positionSeconds).toBe(42);
      expect(row?.practiceCompletedAt).toBe('2026-07-01T00:00:00.000Z');
    });
  });

  // ── Removed from Continue (Codex-4mxee.3.3) ────────────────────────────────
  describe('removeFromContinue', () => {
    const ID = 'aaaaaaaa-0000-4000-8000-000000000002';
    beforeEach(() => {
      clearAllProgress();
      savePlaybackProgress.mockClear();
      dismissFromContinue.mockClear();
      markDismissed.mockClear();
    });

    it("stamps this device's row and the library's, at once", () => {
      updateLocalProgress(ID, 120, 600);
      removeFromContinue(ID);

      const row = getProgress(ID);
      expect(row?.dismissedAt).toEqual(expect.any(String));
      // The play itself is untouched: still under way, at 120 s.
      expect(row?.positionSeconds).toBe(120);
      expect(markDismissed).toHaveBeenCalledWith(ID, row?.dismissedAt);
    });

    it('sends a play not yet sent BEFORE the removal, so it cannot undo it', async () => {
      updateLocalProgress(ID, 120, 600); // unsynced
      removeFromContinue(ID);

      await vi.waitFor(() => expect(dismissFromContinue).toHaveBeenCalled());
      expect(dismissFromContinue).toHaveBeenCalledWith(ID);
      expect(savePlaybackProgress).toHaveBeenCalledWith(
        expect.objectContaining({ contentId: ID, positionSeconds: 120 })
      );
      const saveOrder = savePlaybackProgress.mock.invocationCallOrder[0];
      const dismissOrder = dismissFromContinue.mock.invocationCallOrder[0];
      expect(saveOrder).toBeLessThan(dismissOrder ?? 0);
    });

    it('holds a mark for a piece played only elsewhere, without queueing a save', async () => {
      removeFromContinue(ID);

      const row = getProgress(ID);
      expect(row?.dismissedAt).toEqual(expect.any(String));
      // Already synced: there is no play here to send, only the mark.
      expect(row?.syncedAt).toEqual(expect.any(String));
      await vi.waitFor(() => expect(dismissFromContinue).toHaveBeenCalled());
      expect(savePlaybackProgress).not.toHaveBeenCalled();
    });

    it('a play on this device clears the mark, as the next save does on the server', () => {
      updateLocalProgress(ID, 120, 600);
      removeFromContinue(ID);
      updateLocalProgress(ID, 130, 600);

      expect(getProgress(ID)?.dismissedAt).toBeNull();
    });

    // Codex-4mxee.5.2: For you's Continue menu. Optimistic, and undone when
    // the server refuses, so the piece comes back rather than vanishing here
    // while staying on every other device.
    it('answers its undo once the server holds the removal', async () => {
      updateLocalProgress(ID, 120, 600);

      await expect(removeFromContinue(ID)).resolves.toEqual(
        expect.any(Function)
      );
      expect(getProgress(ID)?.dismissedAt).toEqual(expect.any(String));
      expect(undoLibrary).not.toHaveBeenCalled();
    });

    it('rolls both stores back, and answers false, when the server refuses', async () => {
      undoLibrary.mockClear();
      updateLocalProgress(ID, 120, 600);
      dismissFromContinue.mockRejectedValueOnce(new Error('content-api 500'));

      await expect(removeFromContinue(ID)).resolves.toBeNull();
      expect(getProgress(ID)?.dismissedAt ?? null).toBeNull();
      expect(getProgress(ID)?.positionSeconds).toBe(120);
      expect(undoLibrary).toHaveBeenCalledTimes(1);
    });

    it('a refused removal of a piece played only elsewhere leaves no row behind', async () => {
      dismissFromContinue.mockRejectedValueOnce(new Error('content-api 500'));

      await expect(removeFromContinue(ID)).resolves.toBeNull();
      expect(getProgress(ID)).toBeNull();
    });

    // Codex-4mxee.10.6 (H's Undo): EXACTLY what was there, in both stores,
    // then the server; a refused undo leaves it removed, and says so.
    it('its undo puts the row back as it was, then tells the server', async () => {
      updateLocalProgress(ID, 120, 600);
      await syncProgressToServer();
      const before = getProgress(ID);
      undoLibrary.mockClear();
      restoreToContinue.mockClear();

      const undo = await removeFromContinue(ID);
      await expect(undo?.()).resolves.toBe(true);

      expect(getProgress(ID)).toEqual(before);
      expect(undoLibrary).toHaveBeenCalledTimes(1);
      expect(restoreToContinue).toHaveBeenCalledWith(ID);
    });

    it('a refused undo removes it here again, and answers false', async () => {
      updateLocalProgress(ID, 120, 600);
      const undo = await removeFromContinue(ID);
      markDismissed.mockClear();
      restoreToContinue.mockRejectedValueOnce(new Error('content-api 500'));

      await expect(undo?.()).resolves.toBe(false);

      expect(getProgress(ID)?.dismissedAt).toEqual(expect.any(String));
      expect(getProgress(ID)?.positionSeconds).toBe(120);
      expect(markDismissed).toHaveBeenCalledTimes(1);
    });
  });

  // ── Continue's "Mark as finished" (Codex-4mxee.5.2) ────────────────────────
  describe('markFinished', () => {
    const ID = 'aaaaaaaa-0000-4000-8000-000000000003';
    /** The card's row as the server served it: what an undo puts back there. */
    const WAS = {
      positionSeconds: 120,
      durationSeconds: 600,
      updatedAt: '2026-12-10T09:00:00.000Z',
    };
    beforeEach(() => {
      clearAllProgress();
      savePlaybackProgress.mockClear();
      markFinished.mockClear();
      undoLibrary.mockClear();
    });

    it("writes this device's row and the library's as played to the end, at once", () => {
      updateLocalProgress(ID, 120, 600);
      void markFinishedNow(ID, 600, WAS);

      const row = getProgress(ID);
      expect(row).toMatchObject({
        positionSeconds: 600,
        durationSeconds: 600,
        completed: true,
        percentComplete: 100,
      });
      expect(markFinished).toHaveBeenCalledWith(ID, row?.updatedAt, 600);
    });

    it('saves the end with the server, and answers its undo', async () => {
      updateLocalProgress(ID, 120, 600);

      await expect(markFinishedNow(ID, 600, WAS)).resolves.toEqual(
        expect.any(Function)
      );
      expect(savePlaybackProgress).toHaveBeenCalledWith({
        contentId: ID,
        positionSeconds: 600,
        durationSeconds: 600,
        restarts: 0,
      });
      expect(getProgress(ID)?.completed).toBe(true);
    });

    it('rolls both stores back, and answers false, when the server refuses', async () => {
      updateLocalProgress(ID, 120, 600);
      const before = getProgress(ID);
      savePlaybackProgress.mockRejectedValueOnce(new Error('content-api 500'));

      await expect(markFinishedNow(ID, 600, WAS)).resolves.toBeNull();
      expect(getProgress(ID)).toEqual(before);
      expect(undoLibrary).toHaveBeenCalledTimes(1);
    });

    it('a refused finish of a piece played only elsewhere leaves no row behind', async () => {
      savePlaybackProgress.mockRejectedValueOnce(new Error('content-api 500'));

      await expect(markFinishedNow(ID, 600, WAS)).resolves.toBeNull();
      expect(getProgress(ID)).toBeNull();
    });

    // Codex-4mxee.10.6 (H's Undo): its position in the piece and its place
    // (the card's own time) come back, here and on the server.
    it('its undo puts back the position and the place, here and on the server', async () => {
      updateLocalProgress(ID, 120, 600);
      const before = getProgress(ID);
      undoLibrary.mockClear();
      unfinishPlayback.mockClear();

      const undo = await markFinishedNow(ID, 600, WAS);
      expect(getProgress(ID)?.completed).toBe(true);
      await expect(undo?.()).resolves.toBe(true);

      expect(getProgress(ID)).toEqual(before);
      expect(undoLibrary).toHaveBeenCalledTimes(1);
      expect(unfinishPlayback).toHaveBeenCalledWith({
        contentId: ID,
        positionSeconds: 120,
        durationSeconds: 600,
        updatedAt: WAS.updatedAt,
      });
    });

    it('a refused undo leaves it finished here too, and answers false', async () => {
      updateLocalProgress(ID, 120, 600);
      const undo = await markFinishedNow(ID, 600, WAS);
      unfinishPlayback.mockRejectedValueOnce(new Error('content-api 409'));

      await expect(undo?.()).resolves.toBe(false);

      expect(getProgress(ID)).toMatchObject({
        positionSeconds: 600,
        completed: true,
      });
    });
  });
});
