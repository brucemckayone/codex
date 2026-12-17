/**
 * The Front's load (Codex-4mxee.12.1, 13.1): every read with no session, the
 * structure awaited and the depth streamed, every failure caught and marked.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import budgets from '../perf/budgets.json';

vi.mock('./api', () => ({ createServerApi: vi.fn() }));

import { createServerApi } from './api';
import { loadFront } from './front';

const ORG = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'of-blood-and-bones',
  brandFineTune: {
    tokenOverrides: null,
    darkModeOverrides: null,
    darkTokenOverrides: null,
  },
};

const ROW = {
  id: 'c1',
  slug: 'breath',
  title: 'Breath',
  description: 'A first piece.',
  contentType: 'video',
  thumbnailUrl: null,
  mediaItem: {
    durationSeconds: 600,
    thumbnailUrl: 'https://cdn.test/t/md.webp',
    hlsPreviewUrl: 'https://cdn.test/p.m3u8',
    // Not the Front's: never sent on.
    hlsMasterPlaylistKey: 'secret/key.m3u8',
  },
  readingSeconds: null,
  creator: { id: 'u1', name: 'Sam', email: 'sam@example.com' },
  category: 'Breath',
  publishedAt: '2026-12-01T00:00:00.000Z',
  isFree: true,
  isPurchasable: false,
  priceCents: null,
  isTierGated: false,
  isFollowerGated: false,
  isTeamOnly: false,
  courseOnly: false,
  includedInTierIds: [],
};

function api(over: Partial<Record<string, () => Promise<unknown>>> = {}) {
  const fns = {
    getPublicContent: vi.fn(
      over.getPublicContent ??
        (async () => ({ items: [ROW], pagination: { total: 1 } }))
    ),
    listPublishedJourneys: vi.fn(
      over.listPublishedJourneys ?? (async () => [])
    ),
    getPublicStats: vi.fn(over.getPublicStats ?? (async () => null)),
    list: vi.fn(
      over.list ??
        (async () => [
          { priceMonthly: 1000, priceAnnual: 9600, name: 'Members' },
        ])
    ),
    getPublicCategories: vi.fn(over.getPublicCategories ?? (async () => [])),
    getPublicCreators: vi.fn(
      over.getPublicCreators ?? (async () => ({ items: [] }))
    ),
  };
  vi.mocked(createServerApi).mockReturnValue({
    content: {
      getPublicContent: fns.getPublicContent,
      getPublicCategories: fns.getPublicCategories,
    },
    access: { listPublishedJourneys: fns.listPublishedJourneys },
    org: {
      getPublicStats: fns.getPublicStats,
      getPublicCreators: fns.getPublicCreators,
    },
    tiers: { list: fns.list },
  } as unknown as ReturnType<typeof createServerApi>);
  return fns;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('loadFront', () => {
  it('reads with no session: the same answer for everyone', async () => {
    api();
    const platform = {} as App.Platform;
    await loadFront({ platform, org: ORG });
    expect(createServerApi).toHaveBeenCalledWith(platform);
    expect(vi.mocked(createServerApi).mock.calls[0]).toHaveLength(1);
  });

  it('asks the workers no more than its budget (front.loadCalls)', async () => {
    const fns = api();
    await loadFront({ platform: undefined, org: ORG });
    const calls = Object.values(fns).reduce(
      (sum, fn) => sum + fn.mock.calls.length,
      0
    );
    expect(calls).toBeLessThanOrEqual(budgets.budgets['front.loadCalls'].limit);
  });

  it('sends on only what the Front draws from each piece', async () => {
    api();
    const load = await loadFront({ platform: undefined, org: ORG });
    const [piece] = load.pieces;
    expect(piece?.creator).toEqual({ id: 'u1', name: 'Sam' });
    expect(piece?.mediaItem).toEqual({
      durationSeconds: 600,
      thumbnailUrl: 'https://cdn.test/t/md.webp',
      hlsPreviewUrl: 'https://cdn.test/p.m3u8',
    });
    expect(JSON.stringify(piece)).not.toContain('sam@example.com');
    expect(piece).not.toHaveProperty('includedInTierIds');
  });

  it('sends on the stage names of the lead portal only (H kit/front.js:165, 410)', async () => {
    const row = (pageId: string, featured: boolean, stageNames?: string[]) => ({
      pageId,
      slug: pageId,
      title: pageId,
      kicker: null,
      tagline: null,
      courseId: `c-${pageId}`,
      courseSlug: pageId,
      priceCents: null,
      stageCount: stageNames?.length ?? 0,
      ...(stageNames ? { stageNames } : {}),
      practiceCount: 1,
      featured,
      coverImageUrl: null,
    });
    // The featured one leads, wherever it is in the list; the others keep their
    // count and lose their names, which nothing on the Front draws.
    api({
      listPublishedJourneys: async () => [
        row('first', false, ['Arrive', 'Stay']),
        row('lead', true, ['The near ones', 'The far ones']),
        row('older', false),
      ],
    });
    const load = await loadFront({ platform: undefined, org: ORG });
    const byId = new Map(load.portals.map((p) => [p.pageId, p]));
    expect(byId.get('lead')?.stageNames).toEqual([
      'The near ones',
      'The far ones',
    ]);
    expect(byId.get('first')).not.toHaveProperty('stageNames');
    expect(byId.get('first')?.stageCount).toBe(2);
    expect(byId.get('older')).not.toHaveProperty('stageNames');
  });

  it('awaits the structure and streams the subjects and the people', async () => {
    let release: (rows: unknown[]) => void = () => undefined;
    api({
      getPublicCategories: () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    });
    const load = await loadFront({ platform: undefined, org: ORG });
    expect(load.tiers).toEqual([{ priceMonthly: 1000, priceAnnual: 9600 }]);
    expect(load.leadTopics).toBeNull();
    let landed = false;
    void load.topics.then(() => {
      landed = true;
    });
    await Promise.resolve();
    expect(landed).toBe(false);
    release([
      {
        id: 't1',
        name: 'Breath',
        slug: 'breath',
        description: null,
        icon: null,
        sortOrder: 0,
        coverImageUrl: null,
        contentCount: 3,
      },
    ]);
    expect(await load.topics).toEqual([
      {
        id: 't1',
        name: 'Breath',
        slug: 'breath',
        description: null,
        coverImageUrl: null,
        contentCount: 3,
      },
    ]);
  });

  it('awaits the subjects when the first screen leads with them', async () => {
    api({
      getPublicCategories: async () => [
        {
          id: 't1',
          name: 'Breath',
          slug: 'breath',
          description: null,
          icon: null,
          sortOrder: 0,
          coverImageUrl: null,
        },
      ],
    });
    const load = await loadFront({
      platform: undefined,
      org: {
        ...ORG,
        brandFineTune: {
          ...ORG.brandFineTune,
          tokenOverrides: JSON.stringify({ 'front-lead': 'subjects' }),
        },
      },
    });
    expect(load.leadTopics).toHaveLength(1);
  });

  it('awaits both lead lists for the studio preview, whatever is saved (12.3)', async () => {
    api({
      getPublicCategories: async () => [
        {
          id: 't1',
          name: 'Breath',
          slug: 'breath',
          description: null,
          icon: null,
          sortOrder: 0,
          coverImageUrl: null,
        },
      ],
    });
    const load = await loadFront({
      platform: undefined,
      org: ORG,
      everyLead: true,
    });
    expect(load.leadTopics).toHaveLength(1);
    expect(load.leadPeople).not.toBeNull();
  });

  it('catches every failed read, draws its fallback and marks it', async () => {
    const boom = async () => {
      throw new Error('worker down');
    };
    api({
      getPublicContent: boom,
      listPublishedJourneys: boom,
      getPublicStats: boom,
      list: boom,
      getPublicCategories: boom,
      getPublicCreators: boom,
    });
    const failed: string[] = [];
    const load = await loadFront({
      platform: undefined,
      org: ORG,
      onFail: (part) => failed.push(part),
    });
    expect(load).toMatchObject({
      pieces: [],
      portals: [],
      stats: null,
      tiers: null,
    });
    expect(await load.topics).toBeNull();
    expect(await load.people).toBeNull();
    expect(failed.sort()).toEqual([
      'catalogue',
      'people',
      'portals',
      'stats',
      'tiers',
      'topics',
    ]);
  });
});
