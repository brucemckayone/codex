/**
 * A place asks for what nobody holds while it works out what to draw: opened
 * at the studio, which brings no sets, then the space in the same tab.
 */
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true, dev: false }));
const remote = vi.hoisted(() => ({ readOrgSetsNow: vi.fn() }));
vi.mock('$lib/remote/org-sets.remote', () => remote);

import { _resetOrgCopyForTest } from './org-copy.svelte';
import { type PlaceSets, placeSets } from './place-sets';

const ORG = { id: 'org-1', slug: 'bones' };
const NOTHING = { sets: null, setsLater: null };
const STANDING = {
  ok: true as const,
  value: { team: true, tierId: null, following: false, bought: [] },
};

/** Kit counts the commands under way in state, so asking changes state. */
let underWay = $state(0);

beforeEach(() => {
  _resetOrgCopyForTest();
  underWay = 0;
  remote.readOrgSetsNow.mockReset().mockImplementation(() => {
    underWay++;
    return Promise.resolve({ orgId: ORG.id, at: 1, standing: STANDING });
  });
});

/** As a page has it: its view is worked out in a `$derived`, and drawn. */
function drawn<T>(view: (sets: PlaceSets) => T) {
  const seen: T[] = [];
  const stop = $effect.root(() => {
    const now = $derived(view(placeSets(ORG, NOTHING)));
    $effect(() => {
      seen.push(now);
    });
  });
  return { seen, stop };
}

describe('a set nobody holds and nobody is sending', () => {
  it('can be asked for by a view that is being worked out, and comes', async () => {
    const { seen, stop } = drawn((sets) => sets.later('standing'));
    expect(() => flushSync()).not.toThrow();
    expect(await seen[0]).toEqual(STANDING);
    expect(underWay).toBe(1);
    stop();
  });

  it('is asked for once, however many parts of the page want it', async () => {
    const { seen, stop } = drawn((sets) =>
      Promise.all([sets.later('standing'), sets.later('standing')])
    );
    flushSync();
    expect(await seen[0]).toEqual([STANDING, STANDING]);
    expect(remote.readOrgSetsNow).toHaveBeenCalledTimes(1);
    stop();
  });
});
