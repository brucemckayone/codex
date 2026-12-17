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
import {
  libraryPageOf,
  newSinceOf,
  newSincePageOf,
  portalsPageOf,
  topicPageOf,
  youPageOf,
} from './views';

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

describe('You', () => {
  const piece = (id: string, over: Record<string, unknown>) => ({
    id,
    slug: id,
    title: id,
    contentType: 'video' as const,
    thumbnail: null,
    durationSeconds: null,
    publishedAt: null,
    featured: false,
    categorySlugs: [],
    organizationSlug: 'bones',
    creator: { id: 'c1', name: 'Ada' },
    ...over,
  });
  const youCatalogue = () => ({
    ...catalogue(0),
    kinds: {
      video: {
        ok: true as const,
        pieces: [
          piece('free', { isFree: true }),
          piece('fol', { isFollowerGated: true }),
        ],
        total: 2,
        capped: false,
      },
      audio: {
        ok: true as const,
        pieces: [piece('buy', { isPurchasable: true, priceCents: 1200 })],
        total: 1,
        capped: false,
      },
      written: NONE,
    },
    portals: {
      ok: true as const,
      value: [{ ...portal(0), courseId: 'course-a', priceCents: 4900 }],
    },
    plans: {
      ok: true as const,
      value: [{ priceMonthly: 1500, priceAnnual: 14400 }],
    },
    appIcon: true,
  });
  const member = {
    ok: true as const,
    value: {
      team: false,
      tierId: 't1',
      following: true,
      // The portal bought here counts; a piece bought at another org does not.
      bought: ['course-a', 'elsewhere'],
      membership: {
        tierId: 't1',
        tierName: 'Soul Path',
        status: 'active',
        billingInterval: 'month',
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        priceMonthly: 1500,
        priceAnnual: 14400,
      },
    },
  };
  const read = (over: Record<string, unknown> = {}) =>
    placeSets(ORG, {
      sets: sets({
        catalogue: youCatalogue() as never,
        standing: member as never,
        ...over,
      }),
      setsLater: null,
    });

  it('a member’s place: following, what is free, what they own here, as the old load read it', () => {
    env.browser = false;
    expect(youPageOf(read())).toEqual({
      ownIcon: true,
      place: {
        ok: true,
        value: {
          following: true,
          freeCount: 2,
          owned: 1,
          cheapestCents: 1200,
          member: true,
          standing: 'renews',
          endsOn: null,
          team: false,
          fromMonthlyCents: 1500,
        },
      },
    });
  });

  it('fails the place when the standing is not read, never guessing it', () => {
    env.browser = false;
    expect(youPageOf(read({ standing: { ok: false } })).place).toEqual({
      ok: false,
    });
  });

  it('fails the place when a kind or the portals were not read', () => {
    env.browser = false;
    const failedKind = youCatalogue();
    (failedKind.kinds as Record<string, unknown>).audio = { ok: false };
    expect(youPageOf(read({ catalogue: failedKind })).place).toEqual({
      ok: false,
    });
    expect(
      youPageOf(
        read({ catalogue: { ...youCatalogue(), portals: { ok: false } } })
      ).place
    ).toEqual({ ok: false });
  });

  it('a follow pressed since words it at once', () => {
    env.browser = false;
    const { place } = youPageOf(read(), false);
    expect(place.ok && place.value.following).toBe(false);
  });
});

describe('New since', () => {
  const NOW = new Date('2026-12-15T12:00:00.000Z');
  const SINCE = '2026-12-08T09:00:00.000Z';
  const at = (id: string, publishedAt: string | null, type = 'video') => ({
    id,
    slug: id,
    title: id,
    contentType: type as 'video',
    thumbnail: null,
    durationSeconds: null,
    publishedAt,
    featured: false,
    categorySlugs: [],
    organizationSlug: 'bones',
    creator: { id: 'c1', name: 'Ada' },
  });
  const kinds = (video: unknown[], audio: unknown[] = []) => ({
    ...catalogue(0),
    kinds: {
      video: {
        ok: true as const,
        pieces: video,
        total: video.length,
        capped: false,
      },
      audio: {
        ok: true as const,
        pieces: audio,
        total: audio.length,
        capped: false,
      },
      written: NONE,
    },
  });
  const read = (over: Record<string, unknown> = {}) =>
    placeSets(ORG, {
      sets: sets({
        catalogue: kinds(
          [
            at('old', '2026-12-01T00:00:00.000Z'),
            at('v2', '2026-12-12T00:00:00.000Z'),
          ],
          [
            at('a1', '2026-12-14T00:00:00.000Z', 'audio'),
            at('edge', SINCE, 'audio'),
          ]
        ) as never,
        standing,
        activity: {
          ...activity,
          since: { ok: true, value: { from: SINCE, first: false } },
        },
        ...over,
      }),
      setsLater: null,
    });

  it('counts from the visit’s since, strictly after it, newest first, every kind', () => {
    env.browser = false;
    const data = newSincePageOf(read(), NOW);
    expect(data.now).toBe(NOW.toISOString());
    expect(data.access).toBe(standing);
    expect(data.newSince).toEqual({
      ok: true,
      value: {
        from: SINCE,
        first: false,
        pieces: [
          expect.objectContaining({ id: 'a1' }),
          expect.objectContaining({ id: 'v2' }),
        ],
        total: 2,
        capped: false,
      },
    });
  });

  it('shows the newest when more came in than the page lists, and says so', () => {
    const many = Array.from({ length: 205 }, (_, i) =>
      at(`p${i}`, `2026-12-14T00:00:${String(i % 60).padStart(2, '0')}.000Z`)
    );
    const list = newSinceOf(many as never, { from: SINCE, first: false });
    expect(list.pieces).toHaveLength(200);
    expect(list).toMatchObject({ total: 205, capped: true });
  });

  it('says it did not load, never "nothing new", when the visit or a kind was not read', () => {
    env.browser = false;
    expect(
      newSincePageOf(
        read({ activity: { ...activity, since: { ok: false } } }),
        NOW
      ).newSince
    ).toEqual({ ok: false });
    const failedKind = kinds([]);
    (failedKind.kinds as Record<string, unknown>).written = { ok: false };
    expect(
      newSincePageOf(read({ catalogue: failedKind }), NOW).newSince
    ).toEqual({
      ok: false,
    });
  });
});

describe('a topic', () => {
  const p = (id: string, categorySlugs: string[], publishedAt: string) => ({
    id,
    slug: id,
    title: id,
    contentType: 'video' as const,
    thumbnail: null,
    durationSeconds: null,
    publishedAt,
    featured: false,
    categorySlugs,
    organizationSlug: 'bones',
    creator: { id: 'c1', name: 'Ada' },
  });
  const item = (id: string, topics: string[]) => ({
    id,
    title: id,
    slug: id,
    organizationSlug: 'bones',
    thumbnail: null,
    contentType: 'audio' as const,
    duration: 600,
    progress: {} as never,
    accessType: 'free' as never,
    purchaseDisputedAt: null,
    topics,
  });
  const healing = { id: 't1', slug: 'healing', name: 'Healing' };
  const topicCatalogue = () => ({
    ...catalogue(0),
    topics: {
      ok: true as const,
      value: [healing, { id: 't2', slug: 'grief', name: 'Grief' }],
    },
    kinds: {
      video: {
        ok: true as const,
        pieces: [
          p('v1', ['healing'], '2026-12-01T00:00:00Z'),
          p('v2', ['grief'], '2026-12-05T00:00:00Z'),
        ],
        total: 2,
        capped: false,
      },
      audio: {
        ok: true as const,
        pieces: [p('a1', ['healing', 'grief'], '2026-12-09T00:00:00Z')],
        total: 1,
        capped: false,
      },
      written: NONE,
    },
    portals: {
      ok: true as const,
      value: Array.from({ length: 30 }, (_, i) => ({
        ...portal(i),
        categorySlugs: ['healing'],
      })),
    },
    people: {
      ok: true as const,
      value: [{ id: 'u1', name: 'Ada', username: 'ada', avatarUrl: null }],
    },
  });
  const topicActivity = {
    ...activity,
    underWay: {
      ok: true as const,
      value: {
        items: [
          item('a', ['healing']),
          item('b', ['grief']),
          item('c', ['healing']),
          item('d', ['healing']),
        ],
        total: 4,
      },
    },
  };
  const read = (over: Record<string, unknown> = {}) =>
    placeSets(ORG, {
      sets: sets({
        catalogue: topicCatalogue() as never,
        standing,
        activity: topicActivity as never,
        ...over,
      }),
      setsLater: null,
    });

  it('reads the topic’s pieces filtered to it (every kind, newest first), its portals, the people and what opens the cards', () => {
    env.browser = false;
    const data = topicPageOf(read(), 'healing');
    expect(data?.topic).toEqual(healing);
    expect(data?.topics).toHaveLength(2);
    expect(data?.read).toMatchObject({ ok: true, total: 2, capped: false });
    expect(data?.read.ok && data.read.pieces.map((x) => x.id)).toEqual([
      'a1',
      'v1',
    ]);
    // The org's first 24 portals, as the page's own read took them.
    expect(data?.portals).toHaveLength(24);
    expect(data?.people).toEqual([
      { id: 'u1', name: 'Ada', username: 'ada', avatarUrl: null },
    ]);
    expect(data?.access).toBe(standing);
  });

  it('what is under way here: two, newest played first, as Carry on reads them; and the portals you are in', () => {
    env.browser = false;
    const data = topicPageOf(read(), 'healing');
    expect(data?.underWay).toEqual({
      ok: true,
      value: [
        expect.objectContaining({ id: 'a' }),
        expect.objectContaining({ id: 'c' }),
      ],
    });
    expect(
      data?.underWay.ok && 'topics' in (data.underWay.value[0] ?? {})
    ).toBe(false);
    expect(data?.yours).toBe(activity.yours);
  });

  it('is null for a topic the org does not have', () => {
    env.browser = false;
    expect(topicPageOf(read(), 'nope')).toBeNull();
  });

  it('a failed kind is a failed read of its pieces, not an empty topic; the page still draws', () => {
    env.browser = false;
    const failed = topicCatalogue();
    (failed.kinds as Record<string, unknown>).written = { ok: false };
    const data = topicPageOf(
      read({
        catalogue: { ...failed, portals: { ok: false }, people: { ok: false } },
        activity: {
          ...topicActivity,
          underWay: { ok: false },
          yours: { ok: false },
        },
      }),
      'healing'
    );
    expect(data?.read).toEqual({ ok: false });
    expect(data?.portals).toEqual([]);
    expect(data?.people).toEqual([]);
    expect(data?.underWay).toEqual({ ok: false });
    expect(data?.yours).toEqual({ ok: false });
  });
});

describe('Your library', () => {
  it('your portals from your activity, and the topics by name in the curator’s order', () => {
    env.browser = false;
    const courses = { ok: true as const, value: [{ course: { id: 'c1' } }] };
    const data = libraryPageOf(
      placeSets(ORG, {
        sets: sets({
          catalogue: {
            ...catalogue(),
            topics: {
              ok: true,
              value: [
                {
                  id: 't1',
                  slug: 'healing',
                  name: 'Healing',
                  contentCount: 3,
                } as never,
                { id: 't2', slug: 'grief', name: 'Grief' } as never,
              ],
            },
          },
          activity: { ...activity, courses: courses as never },
        }),
        setsLater: null,
      })
    );
    expect(data.portals).toBe(courses);
    expect(data.topics).toEqual([
      { slug: 'healing', name: 'Healing' },
      { slug: 'grief', name: 'Grief' },
    ]);
  });

  it('a portals read that failed says so, never "No portals yet"; no topics leaves the filter unnamed', () => {
    env.browser = false;
    const data = libraryPageOf(
      placeSets(ORG, {
        sets: sets({
          catalogue: { ...catalogue(), topics: { ok: false } },
          activity: { ...activity, courses: { ok: false } },
        }),
        setsLater: null,
      })
    );
    expect(data.portals).toEqual({ ok: false });
    expect(data.topics).toEqual([]);
  });
});
