/**
 * Saved store (Codex-4mxee.3.2): optimistic writes, the server write after,
 * a refused write settled from the server, and the reconcile that keeps the
 * store the server's on every device.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

// A synchronous, Map-backed stand-in for the TanStack DB localStorage
// collection, as in progress.test.ts.
const { mockCollection } = vi.hoisted(() => {
  const state = new Map<string, Record<string, unknown>>();
  return {
    mockCollection: {
      state,
      insert: (item: { content: { id: string } }) => {
        state.set(item.content.id, structuredClone(item));
      },
      update: (
        key: string,
        updater: (draft: Record<string, unknown>) => void
      ) => {
        const current = state.get(key);
        if (!current) return;
        const draft = structuredClone(current);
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

const { getSavedItems, saveItem, unsaveItem } = vi.hoisted(() => ({
  getSavedItems: vi.fn(),
  saveItem: vi.fn(async (_id: string) => null),
  unsaveItem: vi.fn(async (_id: string) => null),
}));
vi.mock('$lib/remote/library.remote', () => ({
  getSavedItems,
  saveItem,
  unsaveItem,
}));

import { USER_SCOPED_LOCAL_KEYS } from '$lib/client/user-scoped-state';
import {
  loadSavedFromServer,
  SAVED_STORAGE_KEY,
  savePiece,
  unsavePiece,
} from './saved';

const piece = (id: string) => ({
  id,
  slug: id,
  title: `Title ${id}`,
  description: '',
  thumbnailUrl: null,
  contentType: 'video',
  durationSeconds: 300,
  organizationId: 'org-1',
  organizationSlug: 'studio-alpha',
});
const saved = (id: string, savedAt = '2026-12-11T09:00:00.000Z') => ({
  savedAt,
  content: piece(id),
});
const pageOf = (items: unknown[]) => ({
  items,
  pagination: { page: 1, limit: 100, total: items.length, totalPages: 1 },
});

beforeEach(() => {
  mockCollection.state.clear();
  vi.clearAllMocks();
  getSavedItems.mockResolvedValue(pageOf([]));
});

describe('collections/saved', () => {
  it("is this user's state, cleared on an identity change", () => {
    expect(USER_SCOPED_LOCAL_KEYS).toContain(SAVED_STORAGE_KEY);
  });

  it('savePiece shows it at once, then saves it on the server', async () => {
    savePiece(piece('a'));

    expect(mockCollection.state.has('a')).toBe(true);
    expect(mockCollection.state.get('a')?.savedAt).toEqual(expect.any(String));
    await vi.waitFor(() => expect(saveItem).toHaveBeenCalledWith('a'));
  });

  it('saving one already saved writes nothing', () => {
    mockCollection.insert(saved('a'));

    savePiece(piece('a'));

    expect(saveItem).not.toHaveBeenCalled();
  });

  it('unsavePiece removes it at once, then on the server', async () => {
    mockCollection.insert(saved('a'));

    unsavePiece('a');

    expect(mockCollection.state.has('a')).toBe(false);
    await vi.waitFor(() => expect(unsaveItem).toHaveBeenCalledWith('a'));
  });

  it('a save the server refuses is settled from the server', async () => {
    saveItem.mockRejectedValueOnce(
      Object.assign(new Error('nf'), { status: 404 })
    );

    savePiece(piece('hidden'));

    await vi.waitFor(() => expect(getSavedItems).toHaveBeenCalled());
    await vi.waitFor(() =>
      expect(mockCollection.state.has('hidden')).toBe(false)
    );
  });

  it("loadSavedFromServer makes the store the server's: adds, updates, drops", async () => {
    mockCollection.insert(saved('kept', '2026-12-01T00:00:00.000Z'));
    mockCollection.insert(saved('removed-elsewhere'));
    getSavedItems.mockResolvedValue(
      pageOf([saved('new'), saved('kept', '2026-12-10T00:00:00.000Z')])
    );

    await loadSavedFromServer();

    expect([...mockCollection.state.keys()].sort()).toEqual(['kept', 'new']);
    expect(mockCollection.state.get('kept')?.savedAt).toBe(
      '2026-12-10T00:00:00.000Z'
    );
  });

  it('says whether Saved was read, keeping the store as it was when it was not (Your library)', async () => {
    mockCollection.insert(saved('kept'));
    getSavedItems.mockResolvedValueOnce(pageOf([saved('kept')]));
    expect(await loadSavedFromServer()).toBe(true);

    getSavedItems.mockRejectedValueOnce(new Error('down'));
    expect(await loadSavedFromServer()).toBe(false);
    expect([...mockCollection.state.keys()]).toEqual(['kept']);
  });

  it('pages through the whole Saved, so nothing past page 1 is pruned', async () => {
    const first = Array.from({ length: 100 }, (_, i) => saved(`p1-${i}`));
    getSavedItems
      .mockResolvedValueOnce({
        items: first,
        pagination: { page: 1, limit: 100, total: 101, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        items: [saved('p2-0')],
        pagination: { page: 2, limit: 100, total: 101, totalPages: 2 },
      });

    await loadSavedFromServer();

    expect(getSavedItems).toHaveBeenCalledTimes(2);
    expect(getSavedItems).toHaveBeenLastCalledWith({ page: 2, limit: 100 });
    expect(mockCollection.state.size).toBe(101);
  });
});
