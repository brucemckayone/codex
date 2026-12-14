/**
 * Saved Collection (Codex-4mxee.3.2, D1 decision 3)
 *
 * The person's Saved, mirrored in localStorage beside the library's store, so a
 * return visit draws it at once. The server holds it (`saved_items`), so it is
 * the same on every device: each save or removal bumps the person's library
 * version, and `invalidateCollection('library')` (the layouts' staleness
 * check) reloads this store with the library.
 *
 * Keyed by content id. Optimistic: `savePiece` / `unsavePiece` write the store
 * now and the server after; a write the server refuses (a piece the person may
 * not see, or an error) is settled by reloading the store from the server.
 */

import type { SavedItem } from '@codex/access';
import { createCollection, localStorageCollectionOptions } from '@tanstack/db';
import { browser } from '$app/environment';
import { registerUserScopedReset } from '$lib/client/user-scoped-state';
import { logger } from '$lib/observability';
import {
  getSavedItems,
  saveItem,
  unsaveItem,
} from '$lib/remote/library.remote';
import { purgeLocalCollection } from './purge-collection';

/** localStorage key; also listed in `USER_SCOPED_LOCAL_KEYS`. */
export const SAVED_STORAGE_KEY = 'codex-saved';

export const savedCollection = browser
  ? createCollection<SavedItem, string>(
      localStorageCollectionOptions({
        storageKey: SAVED_STORAGE_KEY,
        getKey: (item) => item.content.id,
      })
    )
  : undefined;

// THIS user's Saved. `clearUserScopedState()` removes the localStorage key;
// this drops the in-memory rows, which readers consult.
registerUserScopedReset(() => purgeLocalCollection(savedCollection));

/** The API's largest page (`paginationSchema.limit.max`). */
const SAVED_FETCH_PAGE_SIZE = 100;

/** Backstop on the paging loop, never a limit a real person reaches. */
const SAVED_FETCH_PAGE_CAP = 50;

/**
 * Fetch the person's whole Saved. Whole, not a page: the reconcile below
 * treats a key absent from the fetch as removed, so one page would prune
 * everything past it (as `fetchEntireLibrary` explains).
 */
async function fetchAllSaved(): Promise<SavedItem[]> {
  const collected: SavedItem[] = [];
  for (let page = 1; page <= SAVED_FETCH_PAGE_CAP; page++) {
    const result = await getSavedItems({ page, limit: SAVED_FETCH_PAGE_SIZE });
    const items = result?.items ?? [];
    collected.push(...items);
    const totalPages = result?.pagination?.totalPages ?? 1;
    if (items.length < SAVED_FETCH_PAGE_SIZE || page >= totalPages) break;
  }
  return collected;
}

/**
 * Reload the store from the server and reconcile: upsert what the server has,
 * delete what it no longer lists (removed elsewhere, or a piece since gone).
 * Resolves whether it was read, as `loadLibraryFromServer` does, so Your
 * library can say a failed read rather than draw an empty Saved.
 */
export async function loadSavedFromServer(): Promise<boolean> {
  if (!savedCollection) return false;
  try {
    const fresh = await fetchAllSaved();
    const stale = new Set<string>(savedCollection.state.keys());

    for (const item of fresh) {
      const key = item.content.id;
      if (stale.has(key)) {
        // Mutate the draft: TanStack DB discards an updater's return value.
        savedCollection.update(key, (draft) => {
          Object.assign(draft, item);
        });
      } else {
        savedCollection.insert(item);
      }
      stale.delete(key);
    }
    for (const key of stale) savedCollection.delete(key);
    return true;
  } catch (error) {
    logger.error('Failed to refresh Saved from server', {
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

/** Whether this piece is in the person's Saved on this device. */
export function isSaved(contentId: string): boolean {
  return savedCollection?.state.has(contentId) ?? false;
}

/** A refused or failed write: the server's Saved is the truth. */
function settleFromServer(action: string, contentId: string, error: unknown) {
  logger.error(`Failed to ${action} Saved`, {
    contentId,
    error: error instanceof Error ? error.message : String(error),
  });
  void loadSavedFromServer();
}

/**
 * Save a piece: in the store at once (newest first), then on the server.
 * Takes the card fields the caller already holds. Saving one already saved
 * changes nothing.
 */
export function savePiece(piece: SavedItem['content']): void {
  if (!savedCollection || savedCollection.state.has(piece.id)) return;
  savedCollection.insert({ savedAt: new Date().toISOString(), content: piece });
  void saveItem(piece.id).catch((error: unknown) =>
    settleFromServer('save to', piece.id, error)
  );
}

/** Remove a piece from Saved: from the store at once, then on the server. */
export function unsavePiece(contentId: string): void {
  if (!savedCollection) return;
  if (savedCollection.state.has(contentId)) savedCollection.delete(contentId);
  void unsaveItem(contentId).catch((error: unknown) =>
    settleFromServer('remove from', contentId, error)
  );
}
