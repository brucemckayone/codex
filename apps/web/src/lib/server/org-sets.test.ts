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
import { describe, expect, it, vi } from 'vitest';
import { KIND_READ_CAP } from './kind-view';
import { orgVersionKeys, readCatalogue, readOrgSets } from './org-sets';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const ORG = { id: '11111111-1111-4111-8111-111111111111', slug: 'org' };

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
    account: { getPurchaseHistory: vi.fn(async () => ({ items: [] })) },
    subscription: { getCurrent: vi.fn(async () => null) },
    org: {
      getMyMembership: vi.fn(async () => ({ role: null, status: null })),
      isFollowing: vi.fn(async () => ({ following: true })),
      getPublicStats: vi.fn(async () => ({
        content: { total: 3, video: 0, audio: 2, written: 1 },
      })),
    },
    tiers: { list: vi.fn(async () => []) },
  };
}

const kindCalls = (api: ReturnType<typeof fakeApi>, type: string) =>
  api.content.getPublicContent.mock.calls.filter(
    ([params]) => params.get('contentType') === type
  );

describe('the catalogue', () => {
  it('reads each kind in the public list’s pages: one read for a small kind', async () => {
    const api = fakeApi({ video: 12, audio: 3, written: 1 });
    const catalogue = await readCatalogue(api as never, ORG.id);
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
    const catalogue = await readCatalogue(api as never, ORG.id);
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
    const { kinds } = await readCatalogue(api as never, ORG.id);
    expect(kinds.audio.ok && kinds.audio.pieces).toHaveLength(KIND_READ_CAP);
    expect(kinds.audio.ok && kinds.audio.capped).toBe(true);
  });

  it('a failed kind is that kind’s failure alone, never an empty kind', async () => {
    const api = fakeApi({ video: 2, audio: 2 });
    api.content.getPublicContent.mockImplementationOnce(async () => {
      throw new Error('down');
    });
    const { kinds } = await readCatalogue(api as never, ORG.id);
    expect(Object.values(kinds).filter((k) => !k.ok)).toHaveLength(1);
    expect(Object.values(kinds).filter((k) => k.ok)).toHaveLength(2);
  });
});

describe('the sets', () => {
  it('reads the catalogue and what opens the cards, with the time they were read', async () => {
    const api = fakeApi({ video: 3 });
    const sets = await readOrgSets(api as never, ORG.id);
    expect(sets).toMatchObject({ orgId: ORG.id, at: expect.any(Number) });
    expect(sets.standing).toEqual({
      ok: true,
      value: { team: false, tierId: null, following: true, bought: [] },
    });
    expect(sets.catalogue?.kinds.video).toMatchObject({ ok: true, total: 3 });
  });

  it('reads only the set asked for', async () => {
    const api = fakeApi({ video: 3 });
    const standing = await readOrgSets(api as never, ORG.id, ['standing']);
    expect(standing.catalogue).toBeUndefined();
    expect(api.content.getPublicContent).not.toHaveBeenCalled();
    const catalogue = await readOrgSets(api as never, ORG.id, ['catalogue']);
    expect(catalogue.standing).toBeUndefined();
    expect(api.account.getPurchaseHistory).toHaveBeenCalledTimes(1);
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
