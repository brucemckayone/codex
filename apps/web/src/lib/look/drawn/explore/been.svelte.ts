/**
 * What this person has begun and finished in a space, live, for a list that is
 * handed nothing of it: from what the browser holds already (the space's own
 * copy, and the rows of this browser). Nothing is asked for it.
 *
 * Call it while the component is made.
 */
import { browser } from '$app/environment';
import {
  type PlaybackProgress,
  progressCollection,
  useLiveQuery,
} from '$lib/collections';
import { orgCopy } from '$lib/org-copy/org-copy.svelte';
import { type Where, whereOf } from './been';

/** @param org - The space, for what the server knows; none, for this browser's rows alone. */
export function been(org: () => string | null | undefined = () => null): {
  readonly where: Where;
} {
  const rows = useLiveQuery(
    (q) => q.from({ item: progressCollection }),
    undefined,
    { ssrData: [] as PlaybackProgress[] }
  );
  const served = $derived.by(() => {
    const id = org();
    const read =
      browser && id ? orgCopy.sets(id)?.activity?.underWay : undefined;
    return read?.ok ? read.value.items : [];
  });
  const where = $derived(
    whereOf(served, (rows.data ?? []) as PlaybackProgress[])
  );
  return {
    get where() {
      return where;
    },
  };
}
