/**
 * @vitest-environment happy-dom
 *
 * Over the real library: what it does with a query that is switched off is
 * what this is about.
 */
import {
  createCollection,
  type InitialQueryBuilder,
  localOnlyCollectionOptions,
} from '@tanstack/db';
import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.unmock('@tanstack/svelte-db');
vi.unmock('@tanstack/db');
vi.mock('$app/environment', () => ({ browser: true }));

import { useLiveQuerySSR } from './use-live-query-ssr';

const songs = createCollection(
  localOnlyCollectionOptions<{ id: string }, string>({
    id: 'songs',
    getKey: ({ id }) => id,
    initialData: [{ id: 'bone' }],
  })
);

let stop: (() => void) | undefined;
afterEach(() => stop?.());

/** The query as a component would hold it. */
function asked(on: () => boolean) {
  let query: { data: unknown[] } | undefined;
  stop = $effect.root(() => {
    query = useLiveQuerySSR(
      // As the callers have it: nothing, while it is off.
      ((q: InitialQueryBuilder) =>
        on() ? q.from({ item: songs }) : undefined) as never,
      [on],
      { ssrData: [] }
    ) as unknown as { data: unknown[] };
  });
  flushSync();
  return () => query?.data ?? null;
}

describe('a live query', () => {
  it('that hands back nothing is switched off, and never breaks the page', () => {
    expect(asked(() => false)()).toEqual([]);
  });

  it('is asked again once it has something to ask', () => {
    let on = $state(false);
    const data = asked(() => on);
    expect(data()).toEqual([]);
    on = true;
    flushSync();
    expect(data()).toEqual([{ id: 'bone' }]);
  });
});
