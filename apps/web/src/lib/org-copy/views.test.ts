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
  forYouPageOf,
  forYouPieceOf,
  forYouStandingOf,
  newestOf,
} from './views/for-you';
import { libraryPageOf } from './views/library';
import { newSincePageOf } from './views/new-since';
import { portalsPageOf } from './views/portals';
import { newSinceOf } from './views/since';
import { topicPageOf } from './views/topic';
import { youPageOf } from './views/you';

const ORG = { id: 'org-1', slug: 'bones' };
const portal = (i: number) => ({ pageId: `p${i}`, courseId: `c${i}` });
const NONE = { ok: true as const, pieces: [], total: 0, capped: false };
const FAILED = { ok: false as const };
const catalogue = (count = 2) => ({
  kinds: { video: NONE, audio: NONE, written: NONE },
  topics: { ok: true as const, value: [] },
  portals: {
    ok: true as const,
    // A card's ids are all these places read of it.
    value: Array.from({ length: count }, (_, i) => portal(i)) as never,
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
  underWayIds: { ok: true as const, value: {} },
  yours: { ok: true as const, value: [{ ...portal(0), path: null }] as never },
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

  // Part 10.10's follow-up: the frame brings the parts a place draws, so a
  // set may be held in part.
  it('a part the copy lacks is the frame’s; a part it holds is its own', () => {
    const held = catalogue(1);
    copy.held = { catalogue: { topics: held.topics, portals: held.portals } };
    const frame = catalogue(3);
    const read = placeSets(ORG, { sets: sets(), setsLater: null });
    expect(read.now('catalogue')?.portals).toBe(held.portals);
    expect(read.now('catalogue')?.kinds).toEqual(frame.kinds);
  });

  it('a set drawn in part is whole for `later` once the rest of it lands', async () => {
    const { kinds, portals, topics } = catalogue();
    const read = placeSets(ORG, {
      sets: { orgId: ORG.id, at: 1, catalogue: { kinds, startHere: null } },
      setsLater: Promise.resolve({
        orgId: ORG.id,
        at: 1,
        catalogue: {
          portals,
          topics,
          people: FAILED,
          plans: FAILED,
          appIcon: false,
        },
      }),
    });
    await expect(read.later('catalogue')).resolves.toMatchObject({
      kinds,
      startHere: null,
      portals,
      topics,
    });
    expect(copy.refresh).not.toHaveBeenCalled();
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
    const underWay = data?.underWay as { ok: true; value: object[] };
    expect('topics' in (underWay.value[0] ?? {})).toBe(false);
    expect(data?.yours).toBe(activity.yours);
    // Held, they draw at once: no ids are needed for their box.
    expect(data?.underWayIds).toEqual([]);
  });

  // The owner, 2026-12-17: "Stream it too". A topic streams this person's own
  // rows as it streams its portals (its frame data stays at 24 kB for a
  // member too): Carry on keeps its box from the ids of what is under way
  // here, and the rows and the portals you are in land after.
  it('your own rows not brought yet: on their way, and the ids of what is under way here now', async () => {
    env.browser = false;
    const { underWay, yours, ...rest } = topicActivity;
    const data = topicPageOf(
      placeSets(ORG, {
        sets: sets({
          catalogue: topicCatalogue() as never,
          standing,
          activity: {
            ...rest,
            underWayIds: {
              ok: true,
              value: { healing: ['a', 'c'], grief: ['b'] },
            },
          } as never,
        }),
        setsLater: Promise.resolve({
          orgId: ORG.id,
          at: 1,
          activity: { underWay, yours } as never,
        }),
      }),
      'healing'
    );
    expect(data?.underWayIds).toEqual(['a', 'c']);
    expect(data?.underWay).toBeInstanceOf(Promise);
    expect(data?.yours).toBeInstanceOf(Promise);
    await expect(data?.underWay).resolves.toEqual({
      ok: true,
      value: [
        expect.objectContaining({ id: 'a' }),
        expect.objectContaining({ id: 'c' }),
      ],
    });
    await expect(data?.yours).resolves.toBe(yours);
  });

  it('a part that never comes (a late failure) lands as nothing, so its box stays', async () => {
    env.browser = false;
    const { portals: _, ...catalogueNow } = topicCatalogue();
    const { underWay: __, yours: ___, ...activityNow } = topicActivity;
    const data = topicPageOf(
      placeSets(ORG, {
        sets: sets({
          catalogue: {
            ...catalogueNow,
            portalCounts: { ok: true, value: { healing: 24 } },
          } as never,
          standing,
          activity: {
            ...activityNow,
            underWayIds: { ok: true, value: { healing: ['a'] } },
          } as never,
        }),
        setsLater: Promise.resolve(null),
      }),
      'healing'
    );
    await expect(data?.portals).resolves.toBeUndefined();
    await expect(data?.underWay).resolves.toBeUndefined();
    await expect(data?.yours).resolves.toBeUndefined();
  });

  it('is null for a topic the org does not have', () => {
    env.browser = false;
    expect(topicPageOf(read(), 'nope')).toBeNull();
  });

  // The owner, 2026-12-17: a topic streams its portals (its frame data stays
  // at 24 kB). Go deeper keeps its box from their count; the rows land after.
  it('its portals not brought yet: on their way, and their count now', async () => {
    env.browser = false;
    const { portals, ...rest } = topicCatalogue();
    const data = topicPageOf(
      placeSets(ORG, {
        sets: sets({
          catalogue: {
            ...rest,
            portalCounts: { ok: true, value: { healing: 24, grief: 1 } },
          } as never,
          standing,
          activity: topicActivity as never,
        }),
        setsLater: Promise.resolve({
          orgId: ORG.id,
          at: 1,
          catalogue: { portals } as never,
        }),
      }),
      'healing'
    );
    expect(data?.portalCount).toBe(24);
    expect(data?.portals).toBeInstanceOf(Promise);
    // The org's first 24, as the page's own read took them.
    await expect(data?.portals).resolves.toHaveLength(24);
  });

  it('its portals held: drawn at once, and counted from them', () => {
    env.browser = false;
    const data = topicPageOf(read(), 'healing');
    expect(Array.isArray(data?.portals)).toBe(true);
    expect(data?.portalCount).toBe(24);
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

describe('For you (its load reads nothing since part 10.10)', () => {
  const NOW = '2026-12-13T12:00:00.000Z';
  const piece = (
    id: string,
    publishedAt: string,
    over: Record<string, unknown> = {}
  ) => ({
    id,
    slug: id,
    title: id,
    contentType: 'video' as const,
    thumbnail: `${id}.jpg`,
    durationSeconds: 600,
    publishedAt,
    featured: false,
    categorySlugs: [],
    organizationSlug: 'bones',
    creator: { id: 'c1', name: 'Ada' },
    isFree: false,
    isPurchasable: true,
    priceCents: 500,
    isTierGated: false,
    isFollowerGated: false,
    isTeamOnly: false,
    includedInTierIds: [],
    ...over,
  });
  const read = (pieces: unknown[]) => ({
    ok: true as const,
    pieces,
    total: pieces.length,
    capped: false,
  });
  const free = { isFree: true, isPurchasable: false, priceCents: 0 };
  const forYouCatalogue = (over: Record<string, unknown> = {}) => ({
    kinds: {
      video: read([
        piece('v-old', '2026-12-01T00:00:00.000Z', free),
        piece('v-new', '2026-12-12T00:00:00.000Z', { featured: true }),
      ]),
      audio: read([
        piece('a-1', '2026-12-10T00:00:00.000Z', {
          contentType: 'audio',
          durationSeconds: 300,
        }),
      ]),
      written: read([
        piece('w-1', '2026-12-11T00:00:00.000Z', {
          contentType: 'written',
          durationSeconds: 240,
        }),
      ]),
    },
    topics: { ok: true as const, value: [{ slug: 'ritual', name: 'Ritual' }] },
    portals: {
      ok: true as const,
      value: Array.from({ length: 30 }, (_, i) => ({
        ...portal(i),
        featured: i === 0,
        coverImageUrl: `p${i}.jpg`,
      })),
    },
    plans: {
      ok: true as const,
      value: [
        { id: 't2', name: 'Pro', priceMonthly: 2000, priceAnnual: 20000 },
        { id: 't1', name: 'Circle', priceMonthly: 1000, priceAnnual: 9600 },
      ],
    },
    startHere: { id: 'v-old', description: 'Begin here.' },
    ...over,
  });
  const forYou = (
    over: Partial<OrgSets> = {},
    input: { picksMemory?: string | null; following?: boolean } = {}
  ) =>
    forYouPageOf(
      placeSets(ORG, {
        sets: sets({
          catalogue: forYouCatalogue() as never,
          standing,
          activity,
          ...over,
        }),
        setsLater: null,
      }),
      { now: NOW, picksMemory: null, ...input }
    );

  it('is null until the catalogue is held: the page waits for it', () => {
    env.browser = false;
    expect(
      forYouPageOf(placeSets(ORG, { sets: null, setsLater: null }), {
        now: NOW,
        picksMemory: null,
      })
    ).toBeNull();
  });

  it('the org’s half: the newest of every kind, the first 24 portals, featured picks first', () => {
    const view = forYou();
    if (!view) throw new Error('no view');
    const { fromOrg } = view.data;
    // The featured portal and film, topped up to three with the newest.
    expect(
      fromOrg.picks.map((pick) =>
        pick.kind === 'portal' ? pick.portal.pageId : pick.piece.id
      )
    ).toEqual(['p0', 'v-new', 'w-1']);
    expect(fromOrg.newest.map((p) => p.id)).toEqual(['a-1', 'v-old']);
    expect(fromOrg.portals).toHaveLength(24);
    expect(fromOrg.portalsAtCap).toBe(true);
    expect(view.data.now).toBe(NOW);
  });

  it('a piece as For you reads it: the same picture, length, address and price', () => {
    const film = forYouPieceOf(piece('v', NOW) as never);
    expect(film).toMatchObject({
      thumbnailUrl: 'v.jpg',
      mediaItem: { durationSeconds: 600 },
      readingSeconds: null,
      organization: { slug: 'bones' },
      priceCents: 500,
    });
    const text = forYouPieceOf(
      piece('w', NOW, { contentType: 'written', durationSeconds: 240 }) as never
    );
    expect(text).toMatchObject({ mediaItem: null, readingSeconds: 240 });
  });

  it('Start here: the newest free piece, with the description the catalogue keeps for it', () => {
    expect(forYou()?.data.startPick).toMatchObject({
      id: 'v-old',
      description: 'Begin here.',
    });
    const none = forYou({
      catalogue: forYouCatalogue({
        kinds: { video: NONE, audio: NONE, written: NONE },
        startHere: null,
      }) as never,
    });
    expect(none?.data.startPick).toBeNull();
  });

  it('a first sight of the picks keeps Picked up top, and remembers today', () => {
    const view = forYou();
    expect(view?.data.fromOrg.pickedAtFoot).toBe(false);
    expect(view?.remember).toMatch(/^2026-12-13\.[0-9a-z]+$/);
  });

  it('says which of the org’s two lists was not read, and keeps no picks made without one', () => {
    expect(forYou()?.data.fromOrg.unread).toEqual({
      pieces: false,
      portals: false,
    });
    const noPortals = forYou({
      catalogue: forYouCatalogue({ portals: { ok: false } }) as never,
    });
    expect(noPortals?.data.fromOrg.unread).toEqual({
      pieces: false,
      portals: true,
    });
    expect(noPortals?.remember).toBeNull();
    const noFilms = forYou({
      catalogue: forYouCatalogue({
        kinds: { video: { ok: false }, audio: NONE, written: NONE },
      }) as never,
    });
    expect(noFilms?.data.fromOrg.unread.pieces).toBe(true);
    expect(noFilms?.remember).toBeNull();
  });

  it('the same picks first seen on an earlier day go to the foot, and nothing is written', () => {
    const key = forYou()?.remember?.split('.')[1];
    const earlier = forYou({}, { picksMemory: `2026-12-10.${key}` });
    expect(earlier?.data.fromOrg.pickedAtFoot).toBe(true);
    expect(earlier?.remember).toBeNull();
    const today = forYou({}, { picksMemory: `2026-12-13.${key}` });
    expect(today?.data.fromOrg.pickedAtFoot).toBe(false);
    expect(today?.remember).toBeNull();
  });

  it('the welcome’s standing: a member’s plan, its renewal and the year’s saving', async () => {
    const member = (membership: Record<string, unknown>) =>
      forYou({
        standing: {
          ok: true,
          value: {
            ...standing.value,
            tierId: 't1',
            membership: {
              tierId: 't1',
              tierName: 'Circle',
              status: 'active',
              billingInterval: 'month',
              currentPeriodEnd: '2027-01-01T00:00:00.000Z',
              cancelAtPeriodEnd: false,
              priceMonthly: 1000,
              priceAnnual: 9600,
              ...membership,
            },
          },
        },
      })?.data.yours.standing;
    expect(await member({})).toEqual({
      ok: true,
      value: {
        kind: 'member',
        tierName: 'Circle',
        periodEnd: '2027-01-01T00:00:00.000Z',
        ending: false,
        due: false,
        yearly: false,
        saving: expect.objectContaining({}),
      },
    });
    expect(await member({ status: 'past_due' })).toMatchObject({
      value: { due: true },
    });
    expect(await member({ billingInterval: 'year' })).toMatchObject({
      value: { yearly: true, saving: null },
    });
  });

  it('the team; anyone else with whether they follow and the cheapest plan; a failed standing fails', async () => {
    const team = forYou({
      standing: { ok: true, value: { ...standing.value, team: true } },
    });
    expect(await team?.data.yours.standing).toEqual({
      ok: true,
      value: { kind: 'team' },
    });
    const other = await forYou({}, { following: true })?.data.yours.standing;
    expect(other).toMatchObject({
      ok: true,
      value: {
        kind: 'other',
        following: true,
        offer: { tierName: 'Circle', monthlyCents: 1000 },
      },
    });
    const failed = forYou({ standing: { ok: false } });
    expect(await failed?.data.yours.standing).toEqual({ ok: false });
    expect(await failed?.data.yours.access).toEqual({ ok: false });
  });

  it('Continue: the twenty newest played, with the count; Your portals; a failure fails alone', async () => {
    const item = (i: number) => ({ id: `u${i}`, topics: ['ritual'] });
    const view = forYou({
      activity: {
        ...activity,
        underWay: {
          ok: true,
          value: {
            items: Array.from({ length: 25 }, (_, i) => item(i)) as never,
            total: 31,
          },
        },
      },
    });
    const cont = await view?.data.yours.continue;
    expect(cont?.ok && cont.value.items).toHaveLength(20);
    expect(cont?.ok && cont.value.items[0]).toEqual({ id: 'u0' });
    expect(cont?.ok && cont.value.total).toBe(31);
    expect(await view?.data.yours.portals).toEqual(activity.yours);
    const failed = forYou({
      activity: { ...activity, underWay: { ok: false } },
    });
    expect(await failed?.data.yours.continue).toEqual({ ok: false });
    expect(await failed?.data.yours.portals).toEqual(activity.yours);
  });

  it('New since: strictly after the visit, newest first, twelve at most, with the count', async () => {
    const many = Array.from({ length: 14 }, (_, i) =>
      piece(`n${i}`, `2026-12-12T${String(i).padStart(2, '0')}:00:00.000Z`)
    );
    const view = forYou({
      catalogue: forYouCatalogue({
        kinds: {
          video: read([piece('edge', '2026-12-12T00:00:00.000Z'), ...many]),
          audio: NONE,
          written: NONE,
        },
      }) as never,
      activity: {
        ...activity,
        since: {
          ok: true,
          value: { from: '2026-12-12T00:00:00.000Z', first: false },
        },
      },
    });
    const since = await view?.data.yours.newSince;
    expect(since?.ok && since.value.items).toHaveLength(12);
    expect(since?.ok && since.value.items[0]?.id).toBe('n13');
    expect(since?.ok && since.value.total).toBe(13);
    const failed = forYou({ activity: { ...activity, since: { ok: false } } });
    expect(await failed?.data.yours.newSince).toEqual({ ok: false });
  });

  it('the topics are the catalogue’s, and a follow pressed since words the cards at once', async () => {
    const view = forYou({}, { following: true });
    expect(await view?.data.fromOrg.topics).toEqual(forYouCatalogue().topics);
    expect(await view?.data.yours.access).toMatchObject({
      ok: true,
      value: { following: true },
    });
  });
});

// The lead's step 5 (2026-12-17): the browser sorts the catalogue's pieces as
// the public list does, publishedAt descending, then id. The seed publishes
// 11 of the show org's 29 pieces at one instant, across the three kinds.
describe('ties on the date break by id, as the public list does', () => {
  const AT = '2026-09-19T10:50:07.000Z';
  const ids = [
    'e9',
    '0b',
    'c4',
    '7a',
    '3f',
    'a1',
    '5d',
    'f2',
    '18',
    '96',
    'b7',
  ].map((head) => `${head}000000-0000-4000-8000-000000000000`);
  const TYPES = ['video', 'audio', 'written'] as const;
  const tiedPiece = (id: string, i: number) => ({
    id,
    slug: id,
    title: id,
    contentType: TYPES[i % 3],
    thumbnail: null,
    durationSeconds: 60,
    publishedAt: AT,
    featured: false,
    categorySlugs: ['healing'],
    creator: { id: 'c1', name: 'Ada' },
  });
  const pieces = ids.map(tiedPiece);
  const read = (type: (typeof TYPES)[number]) => {
    const of = pieces.filter((p) => p.contentType === type);
    return { ok: true as const, pieces: of, total: of.length, capped: false };
  };
  const tied = {
    kinds: {
      video: read('video'),
      audio: read('audio'),
      written: read('written'),
    },
    topics: {
      ok: true as const,
      value: [{ id: 't', slug: 'healing', name: 'Healing' }] as never,
    },
    portals: { ok: true as const, value: [] },
    people: { ok: true as const, value: [] },
  };
  const byId = [...ids].sort();

  it('For you’s newest, across the kinds', () => {
    expect(newestOf(tied as never, 50)?.map((p) => p.id)).toEqual(byId);
  });

  it('New since', () => {
    const list = newSinceOf(pieces as never, {
      from: '2026-09-01T00:00:00.000Z',
      first: false,
    });
    expect(list.pieces.map((p) => p.id)).toEqual(byId);
  });

  it('a topic', () => {
    const view = topicPageOf(
      placeSets(ORG, {
        sets: { orgId: ORG.id, at: 1, catalogue: tied as never, standing },
        setsLater: null,
      }),
      'healing'
    );
    expect(view?.read.ok ? view.read.pieces.map((p) => p.id) : null).toEqual(
      byId
    );
  });
});

describe('when a membership renews, as For you says it', () => {
  const membership = {
    tierId: 't1',
    tierName: 'Soul Path',
    status: 'active',
    billingInterval: 'month',
    currentPeriodEnd: '2031-01-14T10:00:00.000Z',
    cancelAtPeriodEnd: false,
    priceMonthly: 1500,
    priceAnnual: 14400,
  };
  const said = (over: object = {}) =>
    forYouStandingOf(
      {
        team: false,
        tierId: 't1',
        following: true,
        bought: [],
        membership: { ...membership, ...over },
      },
      []
    );

  it('has its day and the year to move to; a copy kept from before too', () => {
    for (const over of [{}, { unsettled: false }]) {
      expect(said(over)).toMatchObject({
        periodEnd: membership.currentPeriodEnd,
        saving: { percent: 20 },
      });
    }
  });

  it('has neither while a payment is in dispute or a move to another plan waits', () => {
    expect(said({ unsettled: true })).toMatchObject({
      periodEnd: null,
      saving: null,
    });
  });

  it('still says when a cancelled one ends', () => {
    expect(said({ unsettled: true, cancelAtPeriodEnd: true })).toMatchObject({
      ending: true,
      periodEnd: membership.currentPeriodEnd,
    });
  });
});
