/**
 * `upsert` (Codex-vx6dk), against the REAL @tanstack/db 0.5.25, not a mock.
 *
 * The four upserts this replaces were mocked in their own tests, and the mock
 * applied whatever the callback returned, so a write the library ignores read
 * as a pass for eight months. These tests own the library's behaviour: the
 * last two pin the two facts the helper is shaped around, so an upgrade that
 * changes either one fails here first.
 *
 * `src/tests/mocks.ts` mocks @tanstack/db for every web test, which is how the
 * sites' tests never met the library; this file takes the real one.
 */

import { createCollection, localStorageCollectionOptions } from '@tanstack/db';
import { describe, expect, it, vi } from 'vitest';
import { upsert } from './upsert';

vi.unmock('@tanstack/db');

interface Row {
  id: string;
  name: string;
  note?: string;
  tags: string[];
}

let made = 0;

/**
 * A fresh localStorage-backed collection, on its own storage key, started as
 * a page's live query starts it: an idle collection keeps no row in memory.
 */
function rows() {
  made += 1;
  const storageKey = `codex-upsert-test-${made}`;
  const collection = createCollection<Row, string>(
    localStorageCollectionOptions({
      storageKey,
      getKey: (row) => row.id,
      startSync: true,
    })
  );
  return { collection, storageKey };
}

/** Let a write's transaction commit, so the stored payload is written. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('upsert', () => {
  it('inserts a row the collection does not hold', async () => {
    const { collection } = rows();

    upsert(collection, 'a', { id: 'a', name: 'Breath', tags: [] });
    await settle();

    expect(collection.get('a')).toEqual({ id: 'a', name: 'Breath', tags: [] });
  });

  it('a second write with a changed value changes what the collection holds', async () => {
    const { collection } = rows();
    upsert(collection, 'a', { id: 'a', name: 'Breath', tags: ['one'] });
    await settle();

    upsert(collection, 'a', { id: 'a', name: 'Breathwork', tags: ['two'] });
    await settle();

    expect(collection.get('a')).toEqual({
      id: 'a',
      name: 'Breathwork',
      tags: ['two'],
    });
    expect(collection.size).toBe(1);
  });

  it('a key the new value drops is gone from the row and from storage', async () => {
    const { collection, storageKey } = rows();
    upsert(collection, 'a', { id: 'a', name: 'Breath', note: 'old', tags: [] });
    await settle();

    upsert(collection, 'a', { id: 'a', name: 'Breath', tags: [] });
    await settle();

    expect(collection.get('a')?.note).toBeUndefined();
    expect(JSON.parse(JSON.stringify(collection.get('a')))).toEqual({
      id: 'a',
      name: 'Breath',
      tags: [],
    });
    expect(localStorage.getItem(storageKey)).not.toContain('"note"');
  });

  it('does nothing without a collection (the server, where none is made)', () => {
    expect(() =>
      upsert(undefined, 'a', { id: 'a', name: 'Breath', tags: [] })
    ).not.toThrow();
  });
});

describe('the installed @tanstack/db, as the helper relies on it', () => {
  it("ignores a callback's return value: only a change to the draft counts", async () => {
    const { collection } = rows();
    collection.insert({ id: 'a', name: 'Breath', tags: [] });
    await settle();

    // The banned form (the census in no-returning-update.test.ts).
    collection.update('a', () => ({ id: 'a', name: 'Breathwork', tags: [] }));
    await settle();

    expect(collection.get('a')?.name).toBe('Breath');
  });

  it('drops a delete on the draft, so the helper writes undefined instead', async () => {
    const { collection } = rows();
    collection.insert({ id: 'a', name: 'Breath', note: 'old', tags: [] });
    await settle();

    collection.update('a', (draft) => {
      Reflect.deleteProperty(draft, 'note');
      draft.name = 'Breathwork';
    });
    await settle();

    // The name lands; the deleted key comes back from the original row.
    expect(collection.get('a')?.name).toBe('Breathwork');
    expect(collection.get('a')?.note).toBe('old');
  });
});
