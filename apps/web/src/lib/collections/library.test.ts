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

  describe('updateProgress', () => {
    it('is defined and callable', async () => {
      const { updateProgress } = await import('./library');

      expect(updateProgress).toBeDefined();
      expect(typeof updateProgress).toBe('function');
    });

    it('accepts contentId, positionSeconds, and durationSeconds', async () => {
      const { updateProgress } = await import('./library');
      // Function signature check - it should accept 3 parameters
      expect(updateProgress.length).toBe(3);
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

    it('leaves a row with no progress, or no row, alone', async () => {
      const { markPracticeDone } = await import('./library');
      mockCollection.state.set(ID, { content: { id: ID }, progress: null });

      markPracticeDone(ID, AT);
      markPracticeDone('aaaaaaaa-0000-4000-8000-000000000003', AT);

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
});
