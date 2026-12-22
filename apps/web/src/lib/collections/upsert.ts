/**
 * Write a row whole: insert it if the collection does not hold the key, else
 * change the held row into it (Codex-vx6dk).
 *
 * @tanstack/db 0.5.25 has no upsert, and its `update(key, callback)` keeps
 * only what the callback ASSIGNS to the draft it is handed; a value the
 * callback returns is thrown away (dist/esm/proxy.js, `withChangeTracking`).
 * Four upserts here returned the new row, so a known row never changed: a
 * membership's new tier, a fixed course plan, a library row, a dismissal's
 * time. A census (no-returning-update.test.ts) now fails on that form.
 *
 * A key the new value drops is written as `undefined`, not deleted: the
 * library builds the new row as `{ ...original, ...assigned }`, and a delete on
 * the draft is not an assignment, so the key would come back. `undefined`
 * reads as absent, and JSON leaves it out of the stored payload.
 */

/**
 * The slice of a collection this needs, declared by shape, as
 * `PurgeableCollection` is in ./purge-collection.ts: `Collection`'s generics
 * would reject the differently typed collections that call this.
 */
type UpsertableCollection<
  TItem extends object,
  TKey extends string | number,
> = {
  readonly state: ReadonlyMap<TKey, TItem>;
  insert: (item: TItem) => unknown;
  update: (key: TKey, callback: (draft: TItem) => void) => unknown;
};

export function upsert<TItem extends object, TKey extends string | number>(
  collection: UpsertableCollection<TItem, TKey> | undefined,
  key: TKey,
  item: TItem
): void {
  if (!collection) return;
  if (!collection.state.has(key)) {
    collection.insert(item);
    return;
  }
  collection.update(key, (draft) => {
    const held = draft as Record<string, unknown>;
    const next = item as Record<string, unknown>;
    const names = new Set([...Object.keys(held), ...Object.keys(next)]);
    // Each assignment is a change the library keeps; an equal value is not.
    for (const name of names) held[name] = next[name];
  });
}
