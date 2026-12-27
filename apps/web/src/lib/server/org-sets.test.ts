/**
 * The org's sets, read on the server (Codex-4mxee.10.9): the catalogue is
 * each kind's whole list in the public list's own pages (never a read per
 * topic), and the topics; the standing is what opens the cards. A failed
 * read is never an empty one, and only fails its own part. The versions are
 * exactly the keys the workers move.
 *
 * (The kind view's reads, tested here before part 10.9 as `loadKindView`,
 * are now the catalogue's.)
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '$lib/observability';
import { _resetOrgCopyForTest, orgCopy } from '$lib/org-copy/org-copy.svelte';
import { KIND_READ_CAP } from './kind-view';
import { orgVersionKeys, readCatalogue, readOrgSets } from './org-sets';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
// The browser's copy takes what is read here, as it does over the wire.
vi.mock('$app/environment', () => ({ browser: true, dev: false }));
vi.mock('$lib/remote/org-sets.remote', () => ({ readOrgSetsNow: vi.fn() }));

const ORG = { id: '11111111-1111-4111-8111-111111111111', slug: 'org' };
/** The one space that may wear a look (`mayChooseLook`). */
const MAY = { ...ORG, slug: 'of-blood-and-bones' };

function row(i: number, contentType = 'video') {
  return {
    id: `${contentType}${i}`,
    slug: `p${i}`,
    title: `Piece ${i}`,
    contentType,
    thumbnailUrl: null,
    mediaItem: {
      durationSeconds: 600,
      thumbnailUrl: null,
      hlsPreviewUrl: null,
    },
    publishedAt: '2026-12-01T00:00:00.000Z',
    featured: false,
    categorySlugs: ['ritual'],
    organization: { id: ORG.id, name: 'Org', slug: ORG.slug },
    creator: { id: 'c1', name: 'Ada' },
    description: 'A long description the page never needs.',
    isFree: true,
    includedInTierIds: [],
  };
}

type Totals = Partial<Record<'video' | 'audio' | 'written', number>>;

function fakeApi(totals: Totals | number) {
  const totalOf = (type: string | null) =>
    typeof totals === 'number' ? totals : (totals[type as keyof Totals] ?? 0);
  return {
    content: {
      getPublicContent: vi.fn(async (params: URLSearchParams) => {
        const page = Number(params.get('page'));
        const limit = Number(params.get('limit'));
        const type = params.get('contentType');
        const total = totalOf(type);
        const from = (page - 1) * limit;
        const count = Math.max(0, Math.min(limit, total - from));
        return {
          items: Array.from({ length: count }, (_, i) =>
            row(from + i, type ?? 'video')
          ),
          pagination: { total },
        };
      }),
      getPublicCategories: vi.fn(async () => [
        {
          id: 't1',
          name: 'Ritual',
          slug: 'ritual',
          description: null,
          icon: null,
          sortOrder: 0,
          coverImageUrl: null,
          contentCount: 1,
        },
      ]),
    },
    account: {
      getPurchaseHistory: vi.fn(async () => ({ items: [] })),
      recordOrgVisit: vi.fn(async () => ({
        sinceAt: '2026-12-09T00:00:00.000Z',
      })),
    },
    subscription: { getCurrent: vi.fn(async () => null) },
    org: {
      getMyMembership: vi.fn(async () => ({ role: null, status: null })),
      isFollowing: vi.fn(async () => ({ following: true })),
      getPublicCreators: vi.fn(async () => ({
        items: [
          {
            id: 'u1',
            name: 'Ada',
            username: 'ada',
            avatarUrl: null,
            bio: 'Not drawn.',
          },
        ],
      })),
      getPublicStats: vi.fn(async () => ({
        content: { total: 3, video: 0, audio: 2, written: 1 },
      })),
    },
    tiers: { list: vi.fn(async () => [{ id: 'tier-1', priceMonthly: 900 }]) },
    access: {
      listPublishedJourneys: vi.fn(async () => [
        { pageId: 'p1', courseId: 'c1', categorySlugs: ['ritual'] },
      ]),
      getUserLibrary: vi.fn(async () => ({
        items: [
          {
            content: {
              id: 'v1',
              title: 'Piece',
              slug: 'p1',
              organizationSlug: ORG.slug,
              thumbnailUrl: null,
              contentType: 'video',
              durationSeconds: 600,
              categorySlugs: ['ritual'],
            },
            progress: {
              positionSeconds: 60,
              durationSeconds: 600,
              completed: false,
              percentComplete: 10,
              updatedAt: '2026-12-10T00:00:00.000Z',
            },
            accessType: 'free',
          },
        ],
        pagination: { total: 1 },
      })),
      listEnrolledJourneys: vi.fn(async () => []),
      listPiecesOpenedByPortals: vi.fn(async () => ['in-1']),
      listEnrolledCourses: vi.fn(async () => []),
      courseDashboard: vi.fn(async () => null),
    },
  };
}

const kindCalls = (api: ReturnType<typeof fakeApi>, type: string) =>
  api.content.getPublicContent.mock.calls.filter(
    ([params]) => params.get('contentType') === type
  );

describe('the catalogue', () => {
  it('reads each kind in the public list’s pages: one read for a small kind', async () => {
    const api = fakeApi({ video: 12, audio: 3, written: 1 });
    const catalogue = await readCatalogue(api as never, ORG);
    expect(api.content.getPublicContent).toHaveBeenCalledTimes(3);
    const [params] = kindCalls(api, 'video')[0] ?? [];
    expect(Object.fromEntries(params?.entries() ?? [])).toMatchObject({
      orgId: ORG.id,
      contentType: 'video',
      sort: 'newest',
      limit: '50',
      page: '1',
    });
    expect(catalogue.kinds.video).toMatchObject({
      ok: true,
      total: 12,
      capped: false,
    });
    expect(catalogue.kinds.audio).toMatchObject({ ok: true, total: 3 });
    expect(catalogue.topics).toMatchObject({
      ok: true,
      value: [{ slug: 'ritual' }],
    });
  });

  it('reads 200+ pieces in pages, never one read per topic, and keeps only what a card needs', async () => {
    const api = fakeApi({ video: 210 });
    const catalogue = await readCatalogue(api as never, ORG);
    expect(kindCalls(api, 'video')).toHaveLength(5);
    expect(api.content.getPublicCategories).toHaveBeenCalledTimes(1);
    const video = catalogue.kinds.video;
    expect(video.ok && video.pieces).toHaveLength(210);
    expect(Object.keys((video.ok && video.pieces[0]) || {})).not.toContain(
      'description'
    );
  });

  it('stops each kind at its cap and says so', async () => {
    const api = fakeApi({ audio: KIND_READ_CAP + 40 });
    const { kinds } = await readCatalogue(api as never, ORG);
    expect(kinds.audio.ok && kinds.audio.pieces).toHaveLength(KIND_READ_CAP);
    expect(kinds.audio.ok && kinds.audio.capped).toBe(true);
  });

  it('a failed kind is that kind’s failure alone, never an empty kind', async () => {
    const api = fakeApi({ video: 2, audio: 2 });
    api.content.getPublicContent.mockImplementationOnce(async () => {
      throw new Error('down');
    });
    const { kinds } = await readCatalogue(api as never, ORG);
    expect(Object.values(kinds).filter((k) => !k.ok)).toHaveLength(1);
    expect(Object.values(kinds).filter((k) => k.ok)).toHaveLength(2);
  });
});

describe('the sets', () => {
  it('reads the catalogue and what opens the cards, with the time they were read', async () => {
    const api = fakeApi({ video: 3 });
    const sets = await readOrgSets(api as never, ORG);
    expect(sets).toMatchObject({ orgId: ORG.id, at: expect.any(Number) });
    expect(sets.standing).toEqual({
      ok: true,
      value: {
        team: false,
        tierId: null,
        following: true,
        bought: [],
        inPortals: ['in-1'],
        membership: null,
      },
    });
    expect(sets.catalogue?.kinds.video).toMatchObject({ ok: true, total: 3 });
  });

  it('says nothing of your standing when what your portals open was not read', async () => {
    const api = fakeApi({ video: 3 });
    api.access.listPiecesOpenedByPortals.mockRejectedValueOnce(
      new Error('500')
    );
    const { standing } = await readOrgSets(api as never, ORG, ['standing']);
    expect(standing).toEqual({ ok: false });
  });

  it('reads only the set asked for', async () => {
    const api = fakeApi({ video: 3 });
    const standing = await readOrgSets(api as never, ORG, ['standing']);
    expect(standing.catalogue).toBeUndefined();
    expect(api.content.getPublicContent).not.toHaveBeenCalled();
    const catalogue = await readOrgSets(api as never, ORG, ['catalogue']);
    expect(catalogue.standing).toBeUndefined();
    expect(api.account.getPurchaseHistory).toHaveBeenCalledTimes(1);
  });
});

// The frame's data back under its 24 kB (the lead's step 3, 2026-12-17): the
// catalogue sends what the places draw, once. devalue (Kit's wire) sends a
// value it meets twice once, so one creator object a creator is one; an org's
// own catalogue never needs the org's slug on each piece (every reader falls
// back to the page's org); a portal carries its card's fields alone.
describe('the catalogue sends what the places draw, once', () => {
  const piecesOf = (catalogue: Awaited<ReturnType<typeof readCatalogue>>) =>
    Object.values(catalogue.kinds ?? {}).flatMap((read) =>
      read.ok ? read.pieces : []
    );

  it('one creator object for each creator, and one list for each same list of topics or plans', async () => {
    const api = fakeApi({ video: 3, audio: 2 });
    const pieces = piecesOf(await readCatalogue(api as never, ORG));
    expect(pieces).toHaveLength(5);
    expect(new Set(pieces.map((piece) => piece.creator)).size).toBe(1);
    expect(new Set(pieces.map((piece) => piece.categorySlugs)).size).toBe(1);
    expect(new Set(pieces.map((piece) => piece.includedInTierIds)).size).toBe(
      1
    );
    expect(pieces[0]?.creator).toEqual({ id: 'c1', name: 'Ada' });
  });

  it('no piece of the org’s own carries the org’s slug; one of another org’s keeps its own', async () => {
    const api = fakeApi({ video: 2 });
    const read = api.content.getPublicContent.getMockImplementation();
    api.content.getPublicContent.mockImplementation(async (params) => {
      const page = await read?.(params);
      const [first, ...rest] = page?.items ?? [];
      return first && params.get('contentType') === 'video'
        ? {
            ...page,
            items: [
              {
                ...first,
                organization: { id: 'o2', name: 'Other', slug: 'other' },
              },
              ...rest,
            ],
          }
        : page;
    });
    const pieces = piecesOf(await readCatalogue(api as never, ORG));
    expect(pieces.map((piece) => piece.organizationSlug)).toEqual([
      'other',
      undefined,
    ]);
    expect(pieces[1]).not.toHaveProperty('organizationSlug');
  });

  it('a portal carries only the fields its cards draw', async () => {
    const api = fakeApi({});
    const card = {
      pageId: 'p1',
      slug: 'deep',
      title: 'Deep',
      kicker: null,
      tagline: 'Down',
      courseId: 'c1',
      courseSlug: 'deep',
      priceCents: null,
      stageCount: 3,
      practiceCount: 4,
      featured: true,
      coverImageUrl: null,
      includedInTierIds: ['t1'],
      world: null,
      lettered: false,
      categorySlugs: ['ritual'],
    };
    api.access.listPublishedJourneys.mockResolvedValue([
      // Whatever a worker adds next is not drawn here, nor its stages' names.
      { ...card, stageNames: ['One', 'Two', 'Three'], addedLater: 1 },
    ] as never);
    const { portals } = await readCatalogue(api as never, ORG);
    expect(portals).toEqual({ ok: true, value: [card] });
  });
});

// A look names a portal's stages on its card, and finds by them. Whether this
// space has it is a read of its own on a refresh, and can fail.
describe('a portal’s stages by name, where the look draws them', () => {
  const card = { pageId: 'p1', courseId: 'c1', title: 'Deep' };
  const named = { ...card, stageNames: ['One', 'Two', 'Three'] };
  const yes = async () => true;
  const no = async () => false;
  const down = vi.fn(async (): Promise<boolean> => {
    throw new Error('worker down');
  });
  function names(org: typeof ORG, namesStages?: () => Promise<boolean>) {
    const api = fakeApi({});
    api.access.listPublishedJourneys.mockResolvedValue([named] as never);
    return readOrgSets(api as never, org, ['catalogue'], { namesStages });
  }
  const without = { ok: true, value: [card] };
  beforeEach(() => {
    vi.clearAllMocks();
    _resetOrgCopyForTest();
  });

  it('are sent with the look on, and not with it off', async () => {
    expect((await names(MAY, yes)).catalogue?.portals).toEqual({
      ok: true,
      value: [named],
    });
    expect((await names(MAY, no)).catalogue?.portals).toEqual(without);
    expect((await names(MAY)).catalogue?.portals).toEqual(without);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('not known, the portals are not read: said in the log, and nothing else is lost', async () => {
    const { catalogue } = await names(MAY, down);
    expect(catalogue?.portals).toEqual({ ok: false });
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      'Org sets: whether the look names a portal’s stages was not read',
      expect.objectContaining({ orgId: MAY.id, error: 'worker down' })
    );
    // The counts name nothing, and every other part answers for itself.
    expect(catalogue?.portalCounts).toEqual({ ok: true, value: {} });
    for (const part of ['topics', 'people', 'plans'] as const) {
      expect(catalogue?.[part]?.ok).toBe(true);
    }
  });

  it('a good copy in the browser keeps its names, and the next good read is taken', async () => {
    const held = () => orgCopy.sets(MAY.id)?.catalogue?.portals;
    const taken = async (at: number, read: () => Promise<boolean>) =>
      orgCopy.take({ ...(await names(MAY, read)), at });
    await taken(1, yes);
    await taken(2, down);
    expect(held()).toEqual({ ok: true, value: [named] });
    await taken(3, no);
    expect(held()).toEqual(without);
  });

  it('no other space is asked, waits for it or loses its portals with it', async () => {
    const never = vi.fn(() => new Promise<boolean>(() => {}));
    expect((await names(ORG, down)).catalogue?.portals).toEqual(without);
    expect((await names(ORG, never)).catalogue?.portals).toEqual(without);
    expect(down).not.toHaveBeenCalled();
    expect(never).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });
});

// A topic streams its portals (the owner, 2026-12-17: its frame data stays
// at 24 kB): its first page draws Go deeper's box and the facts' count from
// each topic's number of portals, a part of its own, and the rows land after.
describe('the portals’ counts, a topic’s first page', () => {
  it('each topic’s number of the org’s first 24 portals', async () => {
    const api = fakeApi({});
    api.access.listPublishedJourneys.mockResolvedValueOnce([
      ...Array.from({ length: 30 }, (_, i) => ({
        pageId: `p${i}`,
        courseId: `c${i}`,
        categorySlugs: i < 2 ? ['ritual', 'grief'] : ['ritual'],
      })),
    ] as never);
    const sets = await readOrgSets(api as never, ORG, ['portalCounts']);
    expect(Object.keys(sets.catalogue ?? {})).toEqual(['portalCounts']);
    expect(sets.catalogue?.portalCounts).toEqual({
      ok: true,
      value: { ritual: 24, grief: 2 },
    });
  });

  it('the counts awaited and the rows streamed are one read of the portals', async () => {
    const api = fakeApi({});
    const context = {};
    const [now, later] = await Promise.all([
      readOrgSets(api as never, ORG, ['portalCounts'], context),
      readOrgSets(api as never, ORG, ['portals'], context),
    ]);
    expect(now.catalogue?.portalCounts).toEqual({
      ok: true,
      value: { ritual: 1 },
    });
    expect(later.catalogue?.portals?.ok).toBe(true);
    expect(api.access.listPublishedJourneys).toHaveBeenCalledTimes(1);
  });

  it('a failed read of the portals fails their counts too: never "none here"', async () => {
    const api = fakeApi({});
    api.access.listPublishedJourneys.mockRejectedValueOnce(new Error('down'));
    const sets = await readOrgSets(api as never, ORG, ['portalCounts']);
    expect(sets.catalogue?.portalCounts).toEqual({ ok: false });
  });
});

// A topic streams the member's own rows (the owner, 2026-12-17: "Stream it
// too", so its frame data stays at 24 kB for a member as well): its first
// page draws its Carry on box, and leaves those pieces out of the parts below
// it, from each topic's first pieces under way by id, a part of its own; the
// rows land after, from the same read.
describe('the ids of what is under way, a topic’s first page', () => {
  /** A library row under way: its topics, and when it was last played. */
  const underWay = (id: string, topics: string[], updatedAt: string) => ({
    content: {
      id,
      title: id,
      slug: id,
      organizationSlug: ORG.slug,
      thumbnailUrl: null,
      contentType: 'video',
      durationSeconds: 600,
      categorySlugs: topics,
    },
    progress: {
      positionSeconds: 60,
      durationSeconds: 600,
      completed: false,
      percentComplete: 10,
      updatedAt,
    },
    accessType: 'free',
  });

  it('each topic’s first two pieces under way, newest played first', async () => {
    const api = fakeApi({});
    api.access.getUserLibrary.mockResolvedValueOnce({
      items: [
        underWay('a', ['ritual'], '2026-12-10T00:00:00.000Z'),
        underWay('b', ['ritual', 'grief'], '2026-12-12T00:00:00.000Z'),
        underWay('c', ['ritual'], '2026-12-11T00:00:00.000Z'),
      ],
      pagination: { total: 3 },
    } as never);
    const sets = await readOrgSets(api as never, ORG, ['underWayIds']);
    expect(Object.keys(sets.activity ?? {})).toEqual(['underWayIds']);
    expect(sets.activity?.underWayIds).toEqual({
      ok: true,
      value: { ritual: ['b', 'c'], grief: ['b'] },
    });
  });

  it('the ids awaited and the rows streamed are one read of the library', async () => {
    const api = fakeApi({});
    const context = {};
    const [now, later] = await Promise.all([
      readOrgSets(api as never, ORG, ['underWayIds'], context),
      readOrgSets(api as never, ORG, ['underWay', 'yours'], context),
    ]);
    expect(now.activity?.underWayIds).toEqual({
      ok: true,
      value: { ritual: ['v1'] },
    });
    expect(later.activity?.underWay?.ok).toBe(true);
    expect(later.activity?.yours?.ok).toBe(true);
    expect(api.access.getUserLibrary).toHaveBeenCalledTimes(1);
  });

  it('a failed read of what is under way fails its ids too: never "nothing under way"', async () => {
    const api = fakeApi({});
    api.access.getUserLibrary.mockRejectedValueOnce(new Error('down'));
    const sets = await readOrgSets(api as never, ORG, ['underWayIds']);
    expect(sets.activity?.underWayIds).toEqual({ ok: false });
  });
});

// The frame waits for the PARTS a place draws, never whole sets (part 10.10's
// follow-up, the lead's step 2, 2026-12-17): Your library's first answer
// waited on every kind and every portal's path it never draws (+62%).
describe('only the parts asked for', () => {
  // The frame's data is on every page of a space, and has a limit in kB.
  it('no topic says what a link to it shows: only its own page does', async () => {
    const api = fakeApi({});
    const [topic] = await api.content.getPublicCategories();
    const url = 'https://content-api.test/share/topic/t1/a.jpg';
    api.content.getPublicCategories.mockResolvedValueOnce([
      {
        ...topic,
        share: { url, width: 1200, height: 675, alt: 'Ritual' },
      } as never,
    ]);
    const sets = await readOrgSets(api as never, ORG, ['topics']);
    expect(sets.catalogue?.topics).toMatchObject({
      ok: true,
      value: [{ slug: 'ritual' }],
    });
    expect(JSON.stringify(sets)).not.toContain('share');
  });

  it('Your library’s topics and your portals read nothing else', async () => {
    const api = fakeApi({ video: 3 });
    const sets = await readOrgSets(api as never, ORG, ['topics', 'courses']);
    expect(Object.keys(sets.catalogue ?? {})).toEqual(['topics']);
    expect(Object.keys(sets.activity ?? {})).toEqual(['courses']);
    expect(sets.standing).toBeUndefined();
    expect(api.content.getPublicCategories).toHaveBeenCalledTimes(1);
    expect(api.access.listEnrolledCourses).toHaveBeenCalledTimes(1);
    for (const unread of [
      api.content.getPublicContent,
      api.access.listPublishedJourneys,
      api.org.getPublicCreators,
      api.tiers.list,
      api.access.getUserLibrary,
      api.access.listEnrolledJourneys,
      api.account.recordOrgVisit,
      api.account.getPurchaseHistory,
    ]) {
      expect(unread).not.toHaveBeenCalled();
    }
  });

  it('Start here rides with the kinds: read with them, never without them', async () => {
    const api = fakeApi({ video: 3 });
    const kinds = await readOrgSets(api as never, ORG, ['kinds']);
    expect(Object.keys(kinds.catalogue ?? {}).sort()).toEqual([
      'kinds',
      'startHere',
    ]);
    const kindReads = api.content.getPublicContent.mock.calls.length;
    const portals = await readOrgSets(api as never, ORG, ['portals']);
    expect(Object.keys(portals.catalogue ?? {})).toEqual(['portals']);
    // The portals alone read no kind.
    expect(api.content.getPublicContent).toHaveBeenCalledTimes(kindReads);
  });

  it('a set asked by its name is every part of it, as a refresh asks', async () => {
    const api = fakeApi({ video: 1 });
    const sets = await readOrgSets(api as never, ORG, [
      'catalogue',
      'activity',
    ]);
    expect(Object.keys(sets.catalogue ?? {}).sort()).toEqual([
      'appIcon',
      'kinds',
      'people',
      'plans',
      'portalCounts',
      'portals',
      'startHere',
      'topics',
    ]);
    expect(Object.keys(sets.activity ?? {}).sort()).toEqual([
      'courses',
      'since',
      'underWay',
      'underWayIds',
      'yours',
    ]);
  });
});

describe('the parts part 10.10 adds (Codex-4mxee.10.10)', () => {
  it('the catalogue carries the portals, the people and the plans, each read once', async () => {
    const api = fakeApi({ video: 1 });
    const catalogue = await readCatalogue(api as never, ORG, {
      appIcon: async () => true,
    });
    expect(api.access.listPublishedJourneys).toHaveBeenCalledWith(ORG.id, {
      limit: 48,
    });
    expect(catalogue.portals).toMatchObject({
      ok: true,
      value: [{ pageId: 'p1', categorySlugs: ['ritual'] }],
    });
    expect(api.org.getPublicCreators).toHaveBeenCalledWith(
      ORG.slug,
      expect.any(URLSearchParams)
    );
    // Only what a maker's face draws.
    expect(catalogue.people).toEqual({
      ok: true,
      value: [{ id: 'u1', name: 'Ada', username: 'ada', avatarUrl: null }],
    });
    expect(catalogue.plans).toMatchObject({
      ok: true,
      value: [{ id: 'tier-1' }],
    });
    expect(catalogue.appIcon).toBe(true);
  });

  it('names For you’s Start here and keeps its description alone, no piece’s', async () => {
    const api = fakeApi({ video: 2, written: 1 });
    const catalogue = await readCatalogue(api as never, ORG);
    // The newest free film of five minutes or more (every row here is one).
    expect(catalogue.startHere).toEqual({
      id: 'video0',
      description: 'A long description the page never needs.',
    });
    const kept = catalogue.kinds.video.ok ? catalogue.kinds.video.pieces : [];
    expect(kept[0]).not.toHaveProperty('description');
  });

  it('a failed portals, people or plans read fails that part alone', async () => {
    const api = fakeApi({ video: 1 });
    api.access.listPublishedJourneys.mockRejectedValueOnce(new Error('down'));
    api.org.getPublicCreators.mockRejectedValueOnce(new Error('down'));
    const catalogue = await readCatalogue(api as never, ORG);
    expect(catalogue.portals).toEqual({ ok: false });
    expect(catalogue.people).toEqual({ ok: false });
    expect(catalogue.plans?.ok).toBe(true);
    expect(catalogue.kinds.video.ok).toBe(true);
    expect(catalogue.appIcon).toBe(false);
  });

  it('the standing carries the membership behind the plan', async () => {
    const api = fakeApi({});
    api.subscription.getCurrent.mockResolvedValueOnce({
      status: 'active',
      billingInterval: 'month',
      currentPeriodEnd: '2026-12-20T00:00:00.000Z',
      cancelAtPeriodEnd: false,
      tier: {
        id: 'tier-1',
        name: 'Circle',
        priceMonthly: 900,
        priceAnnual: 9000,
      },
    } as never);
    const sets = await readOrgSets(api as never, ORG, ['standing']);
    expect(sets.standing).toMatchObject({
      ok: true,
      value: {
        tierId: 'tier-1',
        membership: {
          tierId: 'tier-1',
          tierName: 'Circle',
          status: 'active',
          billingInterval: 'month',
          currentPeriodEnd: '2026-12-20T00:00:00.000Z',
          cancelAtPeriodEnd: false,
          priceMonthly: 900,
          priceAnnual: 9000,
        },
      },
    });
  });

  it.each([
    [
      'a payment for it is in dispute',
      { disputedAt: '2026-12-10T00:00:00.000Z' },
      true,
    ],
    [
      'a move to another plan waits',
      { pendingTierChange: { kind: 'plan' } },
      true,
    ],
    ['neither', { disputedAt: null, pendingTierChange: null }, false],
  ])('the standing says that its renewal is not as it was: %s', async (_, over, unsettled) => {
    const api = fakeApi({});
    api.subscription.getCurrent.mockResolvedValueOnce({
      status: 'active',
      tier: { id: 'tier-1', name: 'Circle', priceMonthly: 900 },
      ...over,
    } as never);
    const sets = await readOrgSets(api as never, ORG, ['standing']);
    expect(sets.standing).toMatchObject({
      ok: true,
      value: { membership: { unsettled } },
    });
  });

  it('a failed follow read fails the standing: the follow store never takes a guess', async () => {
    const api = fakeApi({});
    api.org.isFollowing.mockRejectedValueOnce(new Error('down'));
    const sets = await readOrgSets(api as never, ORG, ['standing']);
    expect(sets.standing).toEqual({ ok: false });
  });

  it('the activity: what is under way with its topics, your portals, the visit, your courses', async () => {
    const api = fakeApi({});
    const sets = await readOrgSets(api as never, ORG, ['activity'], {
      now: new Date('2026-12-17T00:00:00.000Z'),
    });
    expect(sets.catalogue).toBeUndefined();
    expect(sets.activity?.underWay).toMatchObject({
      ok: true,
      value: { total: 1, items: [{ id: 'v1', topics: ['ritual'] }] },
    });
    // The visit is recorded once, by the activity's read.
    expect(api.account.recordOrgVisit).toHaveBeenCalledTimes(1);
    expect(sets.activity?.since).toEqual({
      ok: true,
      value: { from: '2026-12-09T00:00:00.000Z', first: false },
    });
    expect(sets.activity?.yours).toEqual({ ok: true, value: [] });
    expect(sets.activity?.courses).toEqual({ ok: true, value: [] });
  });

  it('a failed activity part fails alone', async () => {
    const api = fakeApi({});
    api.access.getUserLibrary.mockRejectedValueOnce(new Error('down'));
    const sets = await readOrgSets(api as never, ORG, ['activity']);
    expect(sets.activity?.underWay).toEqual({ ok: false });
    expect(sets.activity?.since.ok).toBe(true);
  });
});

describe('the versions the copy is checked against', () => {
  it('are exactly the keys the workers move, the people and the config by slug', () => {
    expect(orgVersionKeys(ORG, 'u-1')).toEqual({
      pieces: `org:${ORG.id}:content`,
      topics: `categories:org:${ORG.id}`,
      portals: `org:${ORG.id}:journeys`,
      people: 'org:org:creators',
      plans: `org:${ORG.id}:tiers`,
      config: 'org',
      library: 'user:u-1:library',
      subscription: `user:u-1:subscription:${ORG.id}`,
    });
    expect(Object.keys(orgVersionKeys(ORG))).not.toContain('library');
  });
});
