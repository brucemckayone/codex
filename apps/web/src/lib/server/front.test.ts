/**
 * The Front's load (Codex-4mxee.12.1, 13.1): every read with no session, the
 * structure awaited and the depth streamed, every failure caught and marked.
 */
import { LOOK_KEY } from '@codex/validation/pure';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { engravingOf } from '$lib/front/front-data';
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

  it('sends on only what the Front draws from each piece: one picture, a preview flag', async () => {
    api();
    const load = await loadFront({ platform: undefined, org: ORG });
    expect(load.pieces).toEqual([
      {
        id: 'c1',
        slug: 'breath',
        title: 'Breath',
        kind: 'video',
        image: { src: 'https://cdn.test/t/md.webp', w: 1600, h: 900 },
        seconds: 600,
        by: 'Sam',
        topic: 'Breath',
        access: 'free',
        priceCents: null,
        preview: true,
        publishedAt: '2026-12-01T00:00:00.000Z',
        desc: 'A first piece.',
      },
    ]);
    const sent = JSON.stringify(load.pieces);
    expect(sent).not.toContain('sam@example.com');
    expect(sent).not.toContain('.m3u8');
  });

  it('sends only the pieces it draws; the counts and the offer read every piece (front.pageDataKb)', async () => {
    const at = (day: number) =>
      `2026-11-${String(day).padStart(2, '0')}T00:00:00.000Z`;
    const rows = [
      ...Array.from({ length: 12 }, (_, i) => ({
        ...ROW,
        id: `free-${i}`,
        slug: `free-${i}`,
        publishedAt: at(28 - i),
      })),
      { ...ROW, id: 'audio', contentType: 'audio', publishedAt: at(1) },
      ...[900, 600].map((priceCents, i) => ({
        ...ROW,
        id: `paid-${i}`,
        isFree: false,
        isPurchasable: true,
        priceCents,
        publishedAt: at(29),
      })),
      { ...ROW, id: 'followers', isFree: false, isFollowerGated: true },
    ];
    api({
      getPublicContent: async () => ({
        items: rows,
        pagination: { total: 16 },
      }),
    });
    const load = await loadFront({ platform: undefined, org: ORG });
    // The taste's four, the one after, the lead: nothing paid, nothing older.
    expect(load.pieces.map((p) => p.id)).toEqual([
      'free-0',
      'free-1',
      'free-2',
      'free-3',
      'free-4',
    ]);
    expect(load.catalogue).toEqual({ joinCount: 14, cheapestCents: 600 });
    // No public counts read: the catalogue's own, from every piece read.
    expect(load.counts).toMatchObject({ pieces: 16, films: 15, recordings: 1 });
    expect(load).not.toHaveProperty('stats');

    // The studio's preview draws any focus before it is saved: a listening
    // org's lead piece, the old recording, comes too.
    const preview = await loadFront({
      platform: undefined,
      org: ORG,
      everyLead: true,
    });
    expect(preview.pieces.map((p) => p.id)).toContain('audio');
  });

  it("sends the public counts as the Front's counts, not the counts read", async () => {
    api({
      getPublicStats: async () => ({
        content: { total: 29, video: 7, audio: 7, written: 15 },
        totalDurationSeconds: 18480,
        creators: 1,
        totalViews: 16635,
        categories: [{ name: 'Somatics', count: 8 }],
      }),
    });
    const load = await loadFront({ platform: undefined, org: ORG });
    expect(load.counts).toEqual({
      pieces: 29,
      films: 7,
      recordings: 7,
      essays: 15,
      portals: 0,
      people: 1,
      hours: 5,
    });
    expect(JSON.stringify(load)).not.toContain('totalViews');
  });

  it('sends on the stage names of the lead portal only (H kit/front.js:165, 410)', async () => {
    const at = 'https://cdn.test/courses/c/cover/1400x933-0a1b2c3d';
    const drawn = {
      paper: `${at}/ink1-9f3a2b1c-paper.webp`,
      dark: `${at}/ink1-9f3a2b1c-dark.webp`,
      inks: 'ink1',
    };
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
      coverImageUrl: pageId === 'older' ? null : `${at}/md.webp`,
      // One without a cover it leads back to is not sent.
      coverEngraving: pageId === 'first' ? null : drawn,
      // No card draws these: never sent on.
      includedInTierIds: ['t1'],
      categorySlugs: ['breath'],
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
    for (const p of load.portals) {
      // Its engraving is one word, which the page turns back into the two
      // addresses, and nothing is said when there is none.
      expect(JSON.stringify(p)).not.toContain('-paper.webp');
      expect(engravingOf(p)).toEqual(p.pageId === 'lead' ? drawn : null);
      expect('engraving' in p).toBe(p.pageId === 'lead');
      for (const field of [
        'courseId',
        'courseSlug',
        'includedInTierIds',
        'categorySlugs',
      ]) {
        expect(p).not.toHaveProperty(field);
      }
    }
  });

  it('says that a plan includes a portal only where one does and it has no price', async () => {
    api({
      listPublishedJourneys: async () => [
        { pageId: 'planned', priceCents: null, includedInTierIds: ['t1'] },
        { pageId: 'nobodys', priceCents: null, includedInTierIds: [] },
        { pageId: 'priced', priceCents: 3000, includedInTierIds: ['t1'] },
      ],
    });
    const load = await loadFront({ platform: undefined, org: ORG });
    const said = load.portals.filter((p) => 'onPlan' in p);
    expect(said.map((p) => [p.pageId, p.onPlan])).toEqual([['planned', true]]);
  });

  it('sends a portal’s course only to a front page the look draws', async () => {
    api({
      listPublishedJourneys: async () => [{ pageId: 'p1', courseId: 'c1' }],
    });
    const sent = async (slug: string, look: string) => {
      const tokenOverrides = JSON.stringify({ [LOOK_KEY]: look });
      const load = await loadFront({
        platform: undefined,
        org: {
          ...ORG,
          slug,
          brandFineTune: { ...ORG.brandFineTune, tokenOverrides },
        },
      });
      return load.portals[0];
    };
    expect(await sent(ORG.slug, 'drawn')).toMatchObject({ courseId: 'c1' });
    expect(await sent(ORG.slug, 'today')).not.toHaveProperty('courseId');
    // A space that may not choose its look has none, whatever is stored.
    expect(await sent('plain-org', 'drawn')).not.toHaveProperty('courseId');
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

  it('tells no portals from portals that could not be read', async () => {
    api({ listPublishedJourneys: async () => [] });
    const none = await loadFront({ platform: undefined, org: ORG });
    expect(none.portals).toEqual([]);
    expect(none.failed).toEqual([]);

    api({
      listPublishedJourneys: async () => {
        throw new Error('worker down');
      },
    });
    const unread = await loadFront({ platform: undefined, org: ORG });
    expect(unread.portals).toEqual([]);
    expect(unread.failed).toEqual(['portals']);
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
    // The page is told of the four it waits for; the other two are null.
    expect([...load.failed].sort()).toEqual([
      'catalogue',
      'portals',
      'stats',
      'tiers',
    ]);
    expect(load).toMatchObject({
      pieces: [],
      catalogue: { joinCount: 0, cheapestCents: null },
      counts: { pieces: 0, portals: 0, people: 0, hours: 1 },
      portals: [],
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
