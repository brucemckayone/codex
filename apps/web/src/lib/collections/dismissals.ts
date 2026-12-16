/**
 * Dismissal Collection
 *
 * Tracks user dismissals of inline / sticky CTAs and banners. Each row is a
 * `{ key, dismissedAt }` tuple stored in localStorage so dismissals survive
 * tab close and page navigations.
 *
 * Dismissals expire automatically via lazy TTL check on read.
 *
 * Keys are caller-defined strings (e.g. `subscribe-cta:${orgId}`). Org-scoped
 * keys are recommended so dismissing a banner on one org doesn't suppress it
 * across the platform.
 */
import { createCollection, localStorageCollectionOptions } from '@tanstack/db';
import { browser } from '$app/environment';
import { registerUserScopedReset } from '$lib/client/user-scoped-state';
import { purgeLocalCollection } from './purge-collection';
import { upsert } from './upsert';

export interface DismissalItem {
  /** Caller-defined key — collection key. */
  key: string;
  /** ISO 8601 timestamp of when the dismissal was recorded. */
  dismissedAt: string;
}

/**
 * Started at once (Codex-vx6dk). A collection syncs, which is what loads its
 * stored rows into `state`, only when something starts it, and the usual
 * starter is a live query. None holds this one: `isDismissed` reads `state`
 * directly. Left idle, every dismissal was written to localStorage and never
 * read back, so `isDismissed` was always false. Nothing ever unsubscribes, so
 * the collection is never collected after this.
 */
export const dismissalCollection = browser
  ? createCollection<DismissalItem, string>(
      localStorageCollectionOptions({
        storageKey: 'codex-dismissals',
        getKey: (item) => item.key,
        startSync: true,
      })
    )
  : undefined;

// Codex-1g5lh.17 — THIS user's dismissed CTAs and banners. `clearUserScopedState()`
// removes the localStorage key; this drops the in-memory rows, which is
// what readers actually consult. See collections/purge-collection.ts.
registerUserScopedReset(() => purgeLocalCollection(dismissalCollection));

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns true if `key` was dismissed within the last `expiryDays` days.
 * Lazily clears expired rows so the localStorage payload stays bounded.
 */
export function isDismissed(key: string, expiryDays = 4): boolean {
  if (!browser || !dismissalCollection) return false;
  const entry = dismissalCollection.state.get(key);
  if (!entry) return false;
  const elapsed = Date.now() - new Date(entry.dismissedAt).getTime();
  if (elapsed >= expiryDays * DAY_MS) {
    dismissalCollection.delete(key);
    return false;
  }
  return true;
}

/** Record a dismissal with the current timestamp. Idempotent. */
export function dismiss(key: string): void {
  if (!browser || !dismissalCollection) return;
  const item: DismissalItem = {
    key,
    dismissedAt: new Date().toISOString(),
  };
  upsert(dismissalCollection, key, item);
}
