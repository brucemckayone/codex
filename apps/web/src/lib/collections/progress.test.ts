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
  loadCourseCompletionsFromServer,
  markPracticeComplete,
  mergeServerProgress,
  progressCollection,
  removeFromContinue,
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

// Hoisted so the removal tests can read the order of the two server writes.
const { savePlaybackProgress, dismissFromContinue } = vi.hoisted(() => ({
  savePlaybackProgress: vi.fn(async (_input: { contentId: string }) => ({})),
  dismissFromContinue: vi.fn(async (_contentId: string) => null),
}));
vi.mock('$lib/remote/library.remote', () => ({
  savePlaybackProgress,
  dismissFromContinue,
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
  markPracticeCompleted: vi.fn(async (input: { contentId: string }) => ({
    contentId: input.contentId,
    completedAt: new Date().toISOString(),
    source: 'manual' as const,
  })),
}));

// The library store is its own collection; here only the call into it is
// checked (library.test.ts covers what it writes).
const { markPracticeDone, markDismissed } = vi.hoisted(() => ({
  markPracticeDone: vi.fn(),
  markDismissed: vi.fn(),
}));
vi.mock('./library', () => ({ markPracticeDone, markDismissed }));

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
  });
});
