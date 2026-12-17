/**
 * The local-first places' data from the org's sets (Codex-4mxee.10.10): the
 * same shape each place's server load handed its page, a missing part a
 * failed read (never an empty one), and how a place reaches the sets (the
 * copy, then the frame's, then the frame's stream, then one read).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({ browser: true }));
vi.mock('$app/environment', () => ({
  get browser() {
    return env.browser;
  },
  dev: false,
}));
const copy = vi.hoisted(() => ({
  held: null as unknown,
  sets: vi.fn(() => copy.held),
  refresh: vi.fn(async () => true),
}));
vi.mock('./org-copy.svelte', () => ({ orgCopy: copy }));

import { placeSets } from './place-sets';
import type { OrgSets } from './sets';
import { portalsPageOf } from './views';

const ORG = { id: 'org-1', slug: 'bones' };
const portal = (i: number) => ({ pageId: `p${i}`, courseId: `c${i}` });
const NONE = { ok: true as const, pieces: [], total: 0, capped: false };
const catalogue = (count = 2) => ({
  kinds: { video: NONE, audio: NONE, written: NONE },
  topics: { ok: true as const, value: [] },
  portals: {
    ok: true as const,
    value: Array.from({ length: count }, (_, i) => portal(i)),
  },
});
const standing = {
  ok: true as const,
  value: {
    team: false,
    tierId: null,
    following: false,
    bought: [],
    membership: null,
  },
};
const activity = {
  underWay: { ok: true as const, value: { items: [], total: 0 } },
  yours: { ok: true as const, value: [{ ...portal(0), path: null }] },
  since: { ok: true as const, value: { from: '2026-12-01', first: false } },
  courses: { ok: true as const, value: [] },
};
const sets = (over: Partial<OrgSets> = {}) =>
  ({ orgId: ORG.id, at: 1, catalogue: catalogue(), ...over }) as OrgSets;

beforeEach(() => {
  vi.clearAllMocks();
  env.browser = true;
  copy.held = null;
});

describe('how a place reaches the sets', () => {
  it('reads the copy first, then the sets the frame brought', () => {
    copy.held = { catalogue: catalogue(1) };
    const read = placeSets(ORG, {
      sets: sets({ standing }),
      setsLater: null,
    });
    expect(read.now('catalogue')?.portals).toEqual(catalogue(1).portals);
    expect(read.now('standing')).toBe(standing);
  });

  it('a streamed set is settled at once when held: a move waits on nothing', async () => {
    copy.held = { catalogue: catalogue(), activity };
    const later = placeSets(ORG, {
      sets: null,
      setsLater: new Promise(() => {}),
    }).later('activity');
    await expect(later).resolves.toBe(activity);
  });

  it('else it lands with the frame’s stream, and only with nothing on its way is it asked for', async () => {
    const streamed = placeSets(ORG, {
      sets: null,
      setsLater: Promise.resolve(sets({ activity })),
    }).later('activity');
    await expect(streamed).resolves.toBe(activity);
    expect(copy.refresh).not.toHaveBeenCalled();

    await placeSets(ORG, { sets: null, setsLater: null }).later('standing');
    expect(copy.refresh).toHaveBeenCalledWith(ORG, ['standing']);
  });

  it('on the server only the frame’s sets are read', () => {
    env.browser = false;
    copy.held = { catalogue: catalogue(5) };
    const read = placeSets(ORG, { sets: sets(), setsLater: null });
    expect(read.now('catalogue')?.portals).toEqual(catalogue().portals);
  });
});

describe('Portals', () => {
  it('draws the org’s portals now, and yours and what opens the cards when they land', async () => {
    copy.held = { catalogue: catalogue(), standing, activity };
    const data = portalsPageOf(placeSets(ORG, { sets: null, setsLater: null }));
    expect(data.portals).toEqual(catalogue().portals);
    expect(data.atCap).toBe(false);
    await expect(data.yours).resolves.toBe(activity.yours);
    await expect(data.access).resolves.toBe(standing);
  });

  it('says "at least" once the read stopped at its cap', () => {
    copy.held = { catalogue: catalogue(48) };
    expect(
      portalsPageOf(placeSets(ORG, { sets: null, setsLater: null })).atCap
    ).toBe(true);
  });

  it('a follow pressed since the standing was read words the cards at once', async () => {
    copy.held = { catalogue: catalogue(), standing, activity };
    const data = portalsPageOf(
      placeSets(ORG, { sets: null, setsLater: null }),
      true
    );
    await expect(data.access).resolves.toMatchObject({
      ok: true,
      value: { following: true },
    });
  });

  it('a part not read is a failed read, never "none"', async () => {
    const data = portalsPageOf(
      placeSets(ORG, {
        sets: sets({ catalogue: { ...catalogue(), portals: { ok: false } } }),
        setsLater: Promise.resolve(sets({ standing: { ok: false } })),
      })
    );
    expect(data.portals).toEqual({ ok: false });
    await expect(data.yours).resolves.toEqual({ ok: false });
    await expect(data.access).resolves.toEqual({ ok: false });
  });
});
