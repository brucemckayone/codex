import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ForYouAccess } from '$lib/for-you/types';
import type { Piece } from '$lib/kinds/filters';
import type { JourneyCardView } from '$lib/page-builder';
import { portalHit, tagOf } from '$lib/search/screen';

const access = vi.hoisted(() => ({
  value: {
    ok: true,
    value: { team: false, tierId: 'tier-1', following: true, bought: [] },
  } as {
    ok: boolean;
    value?: ForYouAccess;
  },
}));

vi.mock('./kind-view', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./kind-view')>()),
  readAccess: vi.fn(async () => access.value),
}));

const { askOf, countsOf, readSearch, readSearchStart } = await import(
  './search'
);
const { readAccess } = await import('./kind-view');

function piece(over: Partial<Piece> & { id: string }): Piece {
  return {
    slug: over.id,
    title: over.id,
    contentType: 'video',
    thumbnail: null,
    durationSeconds: 600,
    publishedAt: null,
    featured: false,
    categorySlugs: [],
    organizationSlug: 'bones',
    creator: { id: 'ada', name: 'Ada' },
    isFree: true,
    ...over,
  };
}

const portal = (
  over: Partial<JourneyCardView> & { pageId: string }
): JourneyCardView => ({
  slug: over.pageId,
  title: over.pageId,
  kicker: null,
  tagline: null,
  courseId: `c-${over.pageId}`,
  courseSlug: over.pageId,
  priceCents: 2000,
  stageCount: 2,
  practiceCount: 4,
  featured: false,
  coverImageUrl: null,
  ...over,
});

const row = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  slug: id,
  title: id,
  description: `about ${id}`,
  contentType: 'video',
  thumbnailUrl: null,
  mediaItem: { durationSeconds: 600, thumbnailUrl: null },
  categorySlugs: ['ritual'],
  creator: { id: 'ada', name: 'Ada' },
  isFree: true,
  ...over,
});

function fakeApi() {
  return {
    content: {
      getPublicContent: vi.fn(async (params: URLSearchParams) => {
        if (params.get('sort') === 'popular')
          return { items: [row('pop')], pagination: { total: 1 } };
        return {
          items: [
            row('a'),
            row('b', { creator: { id: 'tomas', name: 'Tomas' } }),
          ],
          pagination: { total: 2 },
        };
      }),
      getPublicCategories: vi.fn(async () => [
        {
          id: 't1',
          name: 'Ritual',
          slug: 'ritual',
          description: null,
          coverImageUrl: null,
          contentCount: 9,
        },
        {
          id: 't2',
          name: 'Healing',
          slug: 'healing',
          description: null,
          coverImageUrl: null,
          contentCount: 3,
        },
      ]),
    },
    access: {
      listPublishedJourneys: vi.fn(async () => [
        portal({ pageId: 'p1', includedInTierIds: ['tier-1'] }),
      ]),
      listEnrolledCourses: vi.fn(async () => []),
    },
  };
}

type Api = Parameters<typeof readSearch>[0];

beforeEach(() => {
  access.value = {
    ok: true,
    value: { team: false, tierId: 'tier-1', following: true, bought: [] },
  };
});

describe('readSearch: the gate before any read', () => {
  it('below the floor, nothing is read', async () => {
    const api = fakeApi();
    expect(
      await readSearch(api as unknown as Api, { orgId: 'o', q: ' ab ' })
    ).toEqual({
      q: '',
      pieces: [],
      portals: [],
    });
    expect(api.content.getPublicContent).not.toHaveBeenCalled();
    expect(api.access.listPublishedJourneys).not.toHaveBeenCalled();
  });

  it("reads the public list's search and the portals' q, with the trimmed words", async () => {
    const api = fakeApi();
    const out = await readSearch(api as unknown as Api, {
      orgId: 'o',
      q: '  smoke ',
    });
    expect(api.content.getPublicContent.mock.calls[0]?.[0].get('search')).toBe(
      'smoke'
    );
    expect(api.access.listPublishedJourneys).toHaveBeenCalledWith('o', {
      q: 'smoke',
      limit: 20,
    });
    expect(out.pieces.map((p) => [p.piece.id, p.description])).toEqual([
      ['a', 'about a'],
      ['b', 'about b'],
    ]);
    expect(out.portals).toHaveLength(1);
  });

  it('with no words, a pick lists what is in it; a maker holds no portal', async () => {
    const api = fakeApi();
    await readSearch(api as unknown as Api, {
      orgId: 'o',
      q: '',
      maker: 'ada',
      topic: 'ritual',
    });
    const params = api.content.getPublicContent.mock.calls[0]?.[0];
    expect(params?.get('creatorId')).toBe('ada');
    expect(params?.get('category')).toBe('ritual');
    expect(params?.has('search')).toBe(false);
    expect(api.access.listPublishedJourneys).not.toHaveBeenCalled();

    const portals = fakeApi();
    await readSearch(portals as unknown as Api, {
      orgId: 'o',
      q: '',
      kind: 'portal',
    });
    expect(portals.content.getPublicContent).not.toHaveBeenCalled();
    expect(portals.access.listPublishedJourneys).toHaveBeenCalledWith('o', {
      limit: 20,
    });
  });

  it('a failed read throws: the screen says so, never "no results"', async () => {
    const api = fakeApi();
    api.access.listPublishedJourneys.mockRejectedValueOnce(new Error('down'));
    await expect(
      readSearch(api as unknown as Api, { orgId: 'o', q: 'smoke' })
    ).rejects.toThrow('down');
  });
});

describe('readSearchStart: where you are, a part at a time', () => {
  it("narrows to the place's kind and topic, and counts its topics and makers there", async () => {
    const api = fakeApi();
    const out = await readSearchStart(api as unknown as Api, {
      orgId: 'o',
      kind: 'video',
      topic: 'ritual',
    });
    const first = api.content.getPublicContent.mock.calls[0]?.[0];
    expect(first?.get('contentType')).toBe('video');
    expect(first?.get('category')).toBe('ritual');
    expect(out.topics).toEqual({
      ok: true,
      value: [
        { slug: 'ritual', name: 'Ritual', coverImageUrl: null, count: 2 },
      ],
    });
    expect(out.makers).toEqual({
      ok: true,
      value: [
        { id: 'ada', name: 'Ada', count: 1 },
        { id: 'tomas', name: 'Tomas', count: 1 },
      ],
    });
    expect(out.popular.ok && out.popular.value.map((p) => p.id)).toEqual([
      'pop',
    ]);
    expect(out.names).toEqual([
      { slug: 'ritual', name: 'Ritual' },
      { slug: 'healing', name: 'Healing' },
    ]);
  });

  it('a part that fails says so and the others stay', async () => {
    const api = fakeApi();
    api.content.getPublicCategories.mockRejectedValueOnce(new Error('down'));
    const out = await readSearchStart(api as unknown as Api, { orgId: 'o' });
    expect(out.topics).toEqual({ ok: false });
    expect(out.makers).toEqual({ ok: false });
    expect(out.popular.ok).toBe(true);
  });

  it('a member is shown a portal their plan opens that they are not in', async () => {
    const out = await readSearchStart(fakeApi() as unknown as Api, {
      orgId: 'o',
    });
    expect(out.ask).toEqual({ kind: 'included', title: 'p1', slug: 'p1' });
  });

  it('who can play it is read over everything here, and is unknown while the access is', async () => {
    expect(
      (await readSearchStart(fakeApi() as unknown as Api, { orgId: 'o' })).who
    ).toEqual([]);
    const api = fakeApi();
    api.content.getPublicContent.mockImplementation(
      async (params: URLSearchParams) =>
        params.get('sort') === 'popular'
          ? { items: [row('pop')], pagination: { total: 1 } }
          : {
              items: [row('a'), row('c', { isFree: false, priceCents: 900 })],
              pagination: { total: 2 },
            }
    );
    expect(
      (await readSearchStart(api as unknown as Api, { orgId: 'o' })).who
    ).toEqual(['open', 'buy']);
    access.value = { ok: false } as never;
    expect(
      (await readSearchStart(fakeApi() as unknown as Api, { orgId: 'o' })).who
    ).toBeNull();
  });

  it('asks nobody what a visitor holds, and says what is free once they join and what a membership opens', async () => {
    const api = fakeApi();
    api.content.getPublicContent.mockImplementation(
      async (params: URLSearchParams) => ({
        items:
          params.get('sort') === 'popular'
            ? [row('pop')]
            : [
                row('a', { isFree: false, isFollowerGated: true }),
                row('b', { isFree: false, isTierGated: true }),
                row('c', { isFree: false, isTierGated: true }),
              ],
        pagination: { total: 3 },
      })
    );
    vi.mocked(readAccess).mockClear();
    const out = await readSearchStart(api as unknown as Api, {
      orgId: 'o',
      visitor: true,
    });
    expect(readAccess).not.toHaveBeenCalled();
    expect(api.access.listEnrolledCourses).not.toHaveBeenCalled();
    expect(out.access).toEqual({
      ok: true,
      value: { team: false, tierId: null, following: false, bought: [] },
    });
    expect(out.yours).toEqual([]);
    expect(out.who).toEqual(['open', 'member', 'buy']);
    expect(out.ask).toEqual({ kind: 'members', count: 2 });
  });

  it.each([
    'listEnrolledCourses',
    'listPublishedJourneys',
  ] as const)('what is theirs was not read (%s): nothing is given a price, and nothing offered', async (read) => {
    const api = fakeApi();
    api.access[read].mockRejectedValueOnce(new Error('down'));
    const out = await readSearchStart(api as unknown as Api, { orgId: 'o' });
    expect(out).toMatchObject({
      access: { ok: false },
      who: null,
      ask: null,
      yours: [],
    });
    // A portal found by its words says nothing of how it is had, and is there.
    const found = portalHit(portal({ pageId: 'p1' }));
    const ctx = {
      access: out.access,
      library: new Set<string>(),
      yours: new Set(out.yours),
    };
    expect(tagOf(found, ctx)).toBeNull();
    expect(found.portal?.slug).toBe('p1');
    expect(out.popular.ok).toBe(true);
  });

  it('and a visitor, of whom nothing was asked, keeps the prices', async () => {
    const api = fakeApi();
    api.access.listPublishedJourneys.mockRejectedValueOnce(new Error('down'));
    const out = await readSearchStart(api as unknown as Api, {
      orgId: 'o',
      visitor: true,
    });
    expect(out.access.ok).toBe(true);
    expect(api.access.listEnrolledCourses).not.toHaveBeenCalled();
  });

  it('a portal you are in is yours, and is not offered', async () => {
    const api = fakeApi();
    api.access.listEnrolledCourses.mockResolvedValueOnce([
      { course: { id: 'c-p1' } },
    ] as never);
    const out = await readSearchStart(api as unknown as Api, { orgId: 'o' });
    expect(out.yours).toEqual(['p1']);
    expect(out.ask).toBeNull();
  });
});

describe('countsOf and askOf', () => {
  it('topics in the curator order, makers by how much they made', () => {
    const out = countsOf(
      [
        piece({ id: 'a', categorySlugs: ['healing'] }),
        piece({
          id: 'b',
          categorySlugs: ['healing', 'ritual'],
          creator: { id: 't', name: 'Tomas' },
        }),
        piece({ id: 'c', creator: { id: 't', name: 'Tomas' } }),
      ],
      [
        { slug: 'ritual', name: 'Ritual', coverImageUrl: null },
        { slug: 'healing', name: 'Healing', coverImageUrl: null },
        { slug: 'empty', name: 'Empty', coverImageUrl: null },
      ]
    );
    expect(out.topics.map((t) => [t.slug, t.count])).toEqual([
      ['ritual', 1],
      ['healing', 2],
    ]);
    expect(out.makers.map((m) => [m.id, m.count])).toEqual([
      ['t', 2],
      ['ada', 1],
    ]);
  });

  it('someone without a plan is told how many more a membership plays; the team is asked nothing', () => {
    const gated = [
      piece({ id: 'a', isFree: false, isTierGated: true }),
      piece({ id: 'b' }),
    ];
    const follower: ForYouAccess = {
      team: false,
      tierId: null,
      following: true,
      bought: [],
    };
    expect(askOf(gated, [], follower, new Set())).toEqual({
      kind: 'members',
      count: 1,
    });
    expect(askOf(gated, [], { ...follower, team: true }, new Set())).toBeNull();
    expect(askOf([piece({ id: 'b' })], [], follower, new Set())).toBeNull();
  });
});
