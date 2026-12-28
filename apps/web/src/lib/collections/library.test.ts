/**
 * Library Collection Tests
 *
 * Tests for the library collection and optimistic update helpers.
 * Note: We mock TanStack DB to avoid localStorage/queryClient initialization issues.
 */

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Create mock collection with required methods
const mockCollection = {
  state: new Map(),
  insert: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
};

// Mock $app/environment so browser = true (enables libraryCollection creation).
// Include `dev`, `building`, and `version` because sibling modules (e.g.
// `$lib/observability` via collection dependencies) read them at module load.
vi.mock('$app/environment', () => ({
  browser: true,
  dev: false,
  building: false,
  version: 'test',
}));

// Mock TanStack DB before importing
vi.mock('@tanstack/db', () => ({
  createCollection: vi.fn(() => mockCollection),
  localStorageCollectionOptions: vi.fn((options) => options),
}));

// Mock remote functions
vi.mock('$lib/remote/library.remote', () => ({
  getUserLibrary: vi.fn(),
  clearOrgHistory: vi.fn(),
}));

describe('collections/library', () => {
  // Pre-warm dynamic imports (slow on first load)
  beforeAll(async () => {
    await import('./library');
  }, 30_000);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('libraryCollection', () => {
    it('is defined with required methods', async () => {
      const { libraryCollection } = await import('./library');

      expect(libraryCollection).toBeDefined();
      expect(libraryCollection.state).toBeDefined();
      expect(typeof libraryCollection.insert).toBe('function');
      expect(typeof libraryCollection.update).toBe('function');
      expect(typeof libraryCollection.delete).toBe('function');
    });
  });

  // Codex-4mxee.10.10: a move to Your library asks nothing once the store
  // can be trusted.
  describe('libraryNeedsRead', () => {
    it('until this browser holds a library, then only after it sent playback', async () => {
      const { libraryNeedsRead, loadLibraryFromServer, markLibrarySent } =
        await import('./library');
      const { getUserLibrary } = await import('$lib/remote/library.remote');
      mockCollection.state.clear();
      expect(libraryNeedsRead()).toBe(true);

      mockCollection.state.set('c1', { content: { id: 'c1' } });
      expect(libraryNeedsRead()).toBe(false);

      markLibrarySent();
      expect(libraryNeedsRead()).toBe(true);

      // A read that lands makes the store trusted again; one that fails does not.
      const page = { items: [], pagination: { totalPages: 1 } };
      vi.mocked(getUserLibrary).mockReturnValue(
        Object.assign(Promise.resolve(page), {
          ready: false,
          loading: true,
          error: undefined,
          refresh: vi.fn(),
        }) as never
      );
      mockCollection.state.set('c1', { content: { id: 'c1' } });
      await loadLibraryFromServer();
      mockCollection.state.set('c1', { content: { id: 'c1' } });
      expect(libraryNeedsRead()).toBe(false);

      vi.mocked(getUserLibrary).mockImplementation(() => {
        throw new Error('down');
      });
      await loadLibraryFromServer();
      expect(libraryNeedsRead()).toBe(true);
      mockCollection.state.clear();
    });
  });

  // The server's own rule for a save (`savePlaybackProgress`): the place only
  // goes forward, and what was finished stays finished.
  describe('updateProgress', () => {
    const ID = 'aaaaaaaa-0000-4000-8000-000000000009';
    const played = async (progress: object | null, at: number) => {
      const { updateProgress } = await import('./library');
      mockCollection.state.set(ID, { content: { id: ID }, progress });
      updateProgress(ID, at, 228);
      return mockCollection.state.get(ID).progress;
    };

    beforeEach(() => {
      mockCollection.state.clear();
      mockCollection.update.mockClear();
      mockCollection.update.mockImplementation(
        (key: string, updater: (draft: Record<string, unknown>) => void) => {
          const draft = structuredClone(mockCollection.state.get(key));
          updater(draft);
          mockCollection.state.set(key, draft);
        }
      );
    });

    it('a piece bought and never played is finished once it has played to its end', async () => {
      const progress = await played(null, 228);
      expect(progress).toMatchObject({
        positionSeconds: 228,
        completed: true,
        percentComplete: 100,
      });
    });

    it('a finished piece played again stays finished, and its place never goes back', async () => {
      const done = await played(null, 228);
      const again = await played(done, 12);
      expect(again).toMatchObject({
        positionSeconds: 228,
        completed: true,
        percentComplete: 100,
      });
    });

    it('makes up no row for a piece the library does not hold', async () => {
      const { updateProgress } = await import('./library');
      updateProgress(ID, 228, 228);
      expect(mockCollection.update).not.toHaveBeenCalled();
      expect(mockCollection.state.has(ID)).toBe(false);
    });
  });

  describe('markAsCompleted', () => {
    it('is defined and callable', async () => {
      const { markAsCompleted } = await import('./library');

      expect(markAsCompleted).toBeDefined();
      expect(typeof markAsCompleted).toBe('function');
    });

    it('accepts contentId and durationSeconds', async () => {
      const { markAsCompleted } = await import('./library');
      // Function signature check - it should accept 2 parameters
      expect(markAsCompleted.length).toBe(2);
    });
  });

  describe('markPracticeDone (Codex-bvctn)', () => {
    const ID = 'aaaaaaaa-0000-4000-8000-000000000002';
    const AT = '2026-12-11T10:00:00.000Z';

    beforeEach(() => {
      mockCollection.state.clear();
      mockCollection.update.mockImplementation(
        (key: string, updater: (draft: Record<string, unknown>) => void) => {
          const draft = structuredClone(mockCollection.state.get(key));
          updater(draft);
          mockCollection.state.set(key, draft);
        }
      );
    });

    it("stamps the practice's completion on its library row", async () => {
      const { markPracticeDone } = await import('./library');
      mockCollection.state.set(ID, {
        content: { id: ID },
        progress: {
          positionSeconds: 120,
          durationSeconds: 600,
          completed: false,
          percentComplete: 20,
          updatedAt: AT,
          practiceCompletedAt: null,
        },
      });

      markPracticeDone(ID, AT);

      expect(mockCollection.state.get(ID).progress.practiceCompletedAt).toBe(
        AT
      );
      expect(mockCollection.state.get(ID).progress.positionSeconds).toBe(120);
    });

    it('stamps one never played, and makes up no place for it', async () => {
      const { markPracticeDone } = await import('./library');
      mockCollection.state.set(ID, { content: { id: ID }, progress: null });

      markPracticeDone(ID, AT);

      expect(mockCollection.state.get(ID)).toEqual({
        content: { id: ID },
        practiceCompletedAt: AT,
        progress: null,
      });
    });

    it('leaves the library alone when it has no such row', async () => {
      const { markPracticeDone } = await import('./library');
      markPracticeDone('aaaaaaaa-0000-4000-8000-000000000003', AT);
      expect(mockCollection.update).not.toHaveBeenCalled();
    });
  });

  describe('markDismissed (Codex-4mxee.3.3)', () => {
    const ID = 'aaaaaaaa-0000-4000-8000-000000000004';
    const PLAYED = '2026-12-11T10:00:00.000Z';
    const REMOVED = '2026-12-11T11:00:00.000Z';
    const underWay = () => ({
      content: { id: ID },
      progress: {
        positionSeconds: 120,
        durationSeconds: 600,
        completed: false,
        percentComplete: 20,
        updatedAt: PLAYED,
        practiceCompletedAt: null,
        dismissedAt: null,
      },
    });

    beforeEach(() => {
      mockCollection.state.clear();
      mockCollection.update.mockClear();
      mockCollection.update.mockImplementation(
        (key: string, updater: (draft: Record<string, unknown>) => void) => {
          const draft = structuredClone(mockCollection.state.get(key));
          updater(draft);
          mockCollection.state.set(key, draft);
        }
      );
    });

    it('stamps the removal on the library row and leaves the play alone', async () => {
      const { markDismissed } = await import('./library');
      mockCollection.state.set(ID, underWay());

      markDismissed(ID, REMOVED);

      const progress = mockCollection.state.get(ID).progress;
      expect(progress.dismissedAt).toBe(REMOVED);
      // `updatedAt` still means last played.
      expect(progress.updatedAt).toBe(PLAYED);
      expect(progress.positionSeconds).toBe(120);
    });

    it('leaves a row with no progress, or no row, alone', async () => {
      const { markDismissed } = await import('./library');
      mockCollection.state.set(ID, { content: { id: ID }, progress: null });

      markDismissed(ID, REMOVED);
      markDismissed('aaaaaaaa-0000-4000-8000-000000000005', REMOVED);

      expect(mockCollection.update).not.toHaveBeenCalled();
    });

    it('a play written to the row clears the removal', async () => {
      const { markDismissed, updateProgress } = await import('./library');
      mockCollection.state.set(ID, underWay());

      markDismissed(ID, REMOVED);
      updateProgress(ID, 130, 600);

      expect(mockCollection.state.get(ID).progress.dismissedAt).toBeNull();
    });

    it('answers an undo that puts the row back as it was (Codex-4mxee.5.2)', async () => {
      const { markDismissed } = await import('./library');
      mockCollection.state.set(ID, underWay());

      const undo = markDismissed(ID, REMOVED);
      undo();

      expect(mockCollection.state.get(ID).progress).toEqual(
        underWay().progress
      );
    });

    it('an undo leaves a play written after the removal alone', async () => {
      const { markDismissed, updateProgress } = await import('./library');
      mockCollection.state.set(ID, underWay());

      const undo = markDismissed(ID, REMOVED);
      updateProgress(ID, 130, 600);
      undo();

      expect(mockCollection.state.get(ID).progress.positionSeconds).toBe(130);
    });
  });

  // ── Continue's "Mark as finished" (Codex-4mxee.5.2) ─────────────────────────
  describe('markFinished', () => {
    const ID = 'aaaaaaaa-0000-4000-8000-000000000006';
    const PLAYED = '2026-12-11T10:00:00.000Z';
    const FINISHED = '2026-12-11T11:00:00.000Z';
    const underWay = () => ({
      content: { id: ID },
      progress: {
        positionSeconds: 120,
        durationSeconds: 600,
        completed: false,
        percentComplete: 20,
        updatedAt: PLAYED,
        practiceCompletedAt: null,
        dismissedAt: null,
      },
    });

    beforeEach(() => {
      mockCollection.state.clear();
      mockCollection.update.mockClear();
      mockCollection.update.mockImplementation(
        (key: string, updater: (draft: Record<string, unknown>) => void) => {
          const draft = structuredClone(mockCollection.state.get(key));
          updater(draft);
          mockCollection.state.set(key, draft);
        }
      );
    });

    it('writes the piece as played to its end, so the library’s Continue drops it', async () => {
      const { markFinished } = await import('./library');
      mockCollection.state.set(ID, underWay());

      markFinished(ID, FINISHED, 600);

      expect(mockCollection.state.get(ID).progress).toMatchObject({
        positionSeconds: 600,
        durationSeconds: 600,
        completed: true,
        percentComplete: 100,
        updatedAt: FINISHED,
      });
    });

    it('answers an undo that puts the row back as it was', async () => {
      const { markFinished } = await import('./library');
      mockCollection.state.set(ID, underWay());

      const undo = markFinished(ID, FINISHED, 600);
      undo();

      expect(mockCollection.state.get(ID).progress).toEqual(
        underWay().progress
      );
    });

    it('leaves a row with no progress alone', async () => {
      const { markFinished } = await import('./library');
      mockCollection.state.set(ID, { content: { id: ID }, progress: null });

      markFinished(ID, FINISHED, 600)();

      expect(mockCollection.update).not.toHaveBeenCalled();
    });
  });

  describe('resetProgress', () => {
    it('is defined and callable', async () => {
      const { resetProgress } = await import('./library');

      expect(resetProgress).toBeDefined();
      expect(typeof resetProgress).toBe('function');
    });

    it('accepts contentId', async () => {
      const { resetProgress } = await import('./library');
      // Function signature check - it should accept 1 parameter
      expect(resetProgress.length).toBe(1);
    });
  });

  // The sidebar's History reads the library once when this browser holds
  // none (Codex-4mxee.4): it must tell a failed read from an empty library.
  describe('loadLibraryFromServer', () => {
    it('says the read landed', async () => {
      const { getUserLibrary } = await import('$lib/remote/library.remote');
      vi.mocked(getUserLibrary).mockResolvedValueOnce({
        items: [],
        pagination: { page: 1, limit: 100, total: 0, totalPages: 1 },
      } as never);
      const { loadLibraryFromServer } = await import('./library');

      await expect(loadLibraryFromServer()).resolves.toBe(true);
    });

    it('says the read failed, never an empty library', async () => {
      const { getUserLibrary } = await import('$lib/remote/library.remote');
      vi.mocked(getUserLibrary).mockRejectedValueOnce(new Error('down'));
      const { loadLibraryFromServer } = await import('./library');

      await expect(loadLibraryFromServer()).resolves.toBe(false);
    });

    // Kit keeps a query while something on the page uses it (the sidebar's
    // History, the page's own mount read) and answers a second call from that
    // copy. Clear your history came back from such a held, pre-clear answer
    // (Codex-4mxee.7.2), so a read from the server reads a settled one again.
    const libraryPage = (title: string) => ({
      items: [{ content: { id: 'held-1', title } }],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
    function heldQuery(settled: boolean) {
      let value = libraryPage('held');
      return {
        ready: settled,
        loading: false,
        error: undefined,
        refresh: vi.fn(async () => {
          value = libraryPage('fresh');
        }),
        // biome-ignore lint/suspicious/noThenProperty: Kit's Query is a thenable; its stand-in must be too.
        then: (
          resolve: (v: unknown) => unknown,
          reject: (e: unknown) => unknown
        ) => Promise.resolve(value).then(resolve, reject),
      };
    }

    it('reads a query the page already holds again, never its held answer', async () => {
      const { getUserLibrary } = await import('$lib/remote/library.remote');
      const held = heldQuery(true);
      vi.mocked(getUserLibrary).mockReturnValueOnce(held as never);
      mockCollection.state.clear();
      const { loadLibraryFromServer } = await import('./library');

      await expect(loadLibraryFromServer()).resolves.toBe(true);

      expect(held.refresh).toHaveBeenCalledTimes(1);
      expect(mockCollection.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          content: expect.objectContaining({ title: 'fresh' }),
        })
      );
    });

    it('a query still on its first read is awaited, not read twice', async () => {
      const { getUserLibrary } = await import('$lib/remote/library.remote');
      const first = heldQuery(false);
      vi.mocked(getUserLibrary).mockReturnValueOnce(first as never);
      mockCollection.state.clear();
      const { loadLibraryFromServer } = await import('./library');

      await expect(loadLibraryFromServer()).resolves.toBe(true);

      expect(first.refresh).not.toHaveBeenCalled();
    });
  });

  describe('Clear your history (Codex-4mxee.7.2)', () => {
    const ORG = 'org-cleared';
    const ELSEWHERE = 'org-elsewhere';
    const CLEARED = '2026-12-14T16:00:00.000Z';
    const row = (
      id: string,
      organizationId: string,
      historyClearedAt?: string | null
    ) => ({
      content: { id, organizationId },
      progress: null,
      ...(historyClearedAt === undefined ? {} : { historyClearedAt }),
    });

    beforeEach(() => {
      mockCollection.state.clear();
      mockCollection.update.mockClear();
      // One key, or many in one transaction (TanStack DB's array form).
      mockCollection.update.mockImplementation(
        (
          key: string | string[],
          updater: (
            draft: Record<string, unknown> | Record<string, unknown>[]
          ) => void
        ) => {
          const keys = Array.isArray(key) ? key : [key];
          const drafts = keys.map((k) =>
            structuredClone(mockCollection.state.get(k))
          );
          updater(Array.isArray(key) ? drafts : drafts[0]);
          for (const [i, k] of keys.entries()) {
            mockCollection.state.set(k, drafts[i]);
          }
        }
      );
      mockCollection.state.set('a', row('a', ORG));
      mockCollection.state.set('b', row('b', ORG, '2026-12-01T00:00:00.000Z'));
      mockCollection.state.set('c', row('c', ELSEWHERE));
    });

    it('stamps every row in one write, so the page re-draws once', async () => {
      const { markHistoryCleared } = await import('./library');

      markHistoryCleared(ORG, CLEARED);

      expect(mockCollection.update).toHaveBeenCalledTimes(1);
      expect(mockCollection.update.mock.calls[0]?.[0]).toEqual(['a', 'b']);
    });

    it("stamps the clear on every row of the org, and only the org's", async () => {
      const { markHistoryCleared } = await import('./library');

      markHistoryCleared(ORG, CLEARED);

      expect(mockCollection.state.get('a').historyClearedAt).toBe(CLEARED);
      expect(mockCollection.state.get('b').historyClearedAt).toBe(CLEARED);
      expect(mockCollection.state.get('c').historyClearedAt).toBeUndefined();
    });

    it('answers an undo that puts each date back, unless stamped since', async () => {
      const { markHistoryCleared } = await import('./library');

      const undo = markHistoryCleared(ORG, CLEARED);
      // A read from the server lands on one row in between: it stands.
      mockCollection.state.set('a', row('a', ORG, '2026-12-14T16:00:01.000Z'));
      undo();

      expect(mockCollection.state.get('a').historyClearedAt).toBe(
        '2026-12-14T16:00:01.000Z'
      );
      expect(mockCollection.state.get('b').historyClearedAt).toBe(
        '2026-12-01T00:00:00.000Z'
      );
    });

    it('clears at once, writes it for the org, then reads the library again', async () => {
      const remote = await import('$lib/remote/library.remote');
      const { clearHistory } = await import('./library');
      vi.mocked(remote.clearOrgHistory).mockResolvedValue({
        historyClearedAt: CLEARED,
      } as never);

      const done = clearHistory(ORG);
      // Before the write answers, both lists have already dropped the rows.
      expect(typeof mockCollection.state.get('a').historyClearedAt).toBe(
        'string'
      );

      await expect(done).resolves.toBe(true);
      expect(remote.clearOrgHistory).toHaveBeenCalledWith({
        organizationId: ORG,
      });
      expect(remote.getUserLibrary).toHaveBeenCalled();
    });

    it('a refused clear puts every row back as it was', async () => {
      const remote = await import('$lib/remote/library.remote');
      const { clearHistory } = await import('./library');
      vi.mocked(remote.clearOrgHistory).mockRejectedValue(new Error('refused'));

      await expect(clearHistory(ORG)).resolves.toBe(false);

      expect(mockCollection.state.get('a').historyClearedAt).toBeNull();
      expect(mockCollection.state.get('b').historyClearedAt).toBe(
        '2026-12-01T00:00:00.000Z'
      );
      expect(remote.getUserLibrary).not.toHaveBeenCalled();
    });
  });
});
