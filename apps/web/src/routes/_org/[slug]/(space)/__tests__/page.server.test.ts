/**
 * Org landing page server load — shape + wiring tests (WP-11).
 *
 * Locks the redesigned load contract:
 * - `allContent` is the awaited single catalogue fetch (first paint + SEO).
 * - `feedCategories` is derived from `allContent`, sorted by count DESC.
 * - `categories` (taxonomy) and `continueWatching` are STREAMED promises,
 *   each `.catch()`-guarded so a rejection degrades to an empty list rather
 *   than crashing the load.
 * - The PRIVATE (non-shared) cache header is set AFTER the awaited fetch so an
 *   error response can never inherit a public policy (poisoning guard).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks ──────────────────────────────────────────────────────────────────
const {
  getPublicContentMock,
  getPublicCategoriesMock,
  getContinueWatchingMock,
  getPublicCreatorsMock,
  getPublicStatsMock,
  listTiersMock,
  listPublishedJourneysMock,
} = vi.hoisted(() => ({
  getPublicContentMock: vi.fn(),
  getPublicCategoriesMock: vi.fn(),
  getContinueWatchingMock: vi.fn(),
  getPublicCreatorsMock: vi.fn(),
  getPublicStatsMock: vi.fn(),
  listTiersMock: vi.fn(),
  listPublishedJourneysMock: vi.fn(),
}));

vi.mock('$lib/remote/content.remote', () => ({
  getPublicContent: getPublicContentMock,
}));

vi.mock('$lib/remote/categories.remote', () => ({
  getPublicCategories: getPublicCategoriesMock,
}));

vi.mock('$lib/remote/library.remote', () => ({
  getContinueWatching: getContinueWatchingMock,
}));

vi.mock('$lib/remote/org.remote', () => ({
  getPublicCreators: getPublicCreatorsMock,
  getPublicStats: getPublicStatsMock,
}));

vi.mock('$lib/remote/subscription.remote', () => ({
  listTiers: listTiersMock,
}));

// The guided-journeys rail. This mock is not optional decoration: an UNMOCKED
// remote `query()` resolves to SvelteKit's CLIENT implementation under vitest,
// which dereferences `app.hooks.transport` — undefined outside a real client
// runtime — so the load threw before returning and all six tests failed. Every
// remote the load touches must be mocked here.
vi.mock('$lib/remote/journeys.remote', () => ({
  listPublishedJourneys: listPublishedJourneysMock,
}));

// For you's reads (Codex-4mxee.5.1): one module, so "started none of them"
// is one spy. The server API it is handed is a stub; the module is mocked.
const { loadForYouMock, createServerApiMock } = vi.hoisted(() => ({
  loadForYouMock: vi.fn(),
  createServerApiMock: vi.fn(() => ({})),
}));
vi.mock('$lib/server/for-you', () => ({ loadForYou: loadForYouMock }));
vi.mock('$lib/server/api', () => ({ createServerApi: createServerApiMock }));

// Derived from the real shared presets rather than hand-typed. Every one of
// these stubs used to carry a FAKE value ('public, max-age=60' when the real
// preset said 300s), so neither removing a preset nor changing one could fail
// this test. `@codex/constants` has zero imports, so pulling it into the mock
// factory is safe here.
vi.mock('$lib/server/cache', async () => {
  const { CACHE_PRESETS } = await import('@codex/constants');
  return {
    CACHE_HEADERS: {
      PRIVATE: { 'Cache-Control': CACHE_PRESETS.private },
      DYNAMIC_PUBLIC: { 'Cache-Control': CACHE_PRESETS.public },
    },
  };
});

// ─── Fixtures ─────────────────────────────────────────────────────────────
type LoadInput = Parameters<typeof import('../+page.server').load>[0];

const ORG_ID = 'org-1';
const ORG_SLUG = 'bruce-studio';

const baseInput = (inside = false): LoadInput =>
  ({
    params: { slug: ORG_SLUG },
    parent: async () => ({ org: { id: ORG_ID, slug: ORG_SLUG }, inside }),
    setHeaders: vi.fn(),
    depends: vi.fn(),
    locals: { user: inside ? { id: 'user-1' } : null },
    platform: { env: {} },
    cookies: {},
    url: new URL('http://bruce-studio.lvh.me:3000/'),
  }) as unknown as LoadInput;

/**
 * Run the load and narrow it to today's landing: away SvelteKit's `void`
 * return branch (a load may legally return void; ours always returns data),
 * and away For you, which only someone inside gets. Throws otherwise.
 */
async function loadData(input: LoadInput = baseInput()) {
  const { load } = await import('../+page.server');
  const result = await load(input);
  if (!result) throw new Error('landing load returned no data');
  if (result.view !== 'landing') throw new Error('expected the landing');
  return result;
}

// ─── Tests ──────────────────────────────────────────────────────────────────
describe('org landing +page.server.ts — load shape', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPublicContentMock.mockResolvedValue({
      items: [
        { id: 'a', category: 'philosophy', featured: true },
        { id: 'b', category: 'philosophy', featured: false },
        { id: 'c', category: 'ritual', featured: false },
        { id: 'd', category: null, featured: false },
      ],
      pagination: { total: 4 },
    });
    getPublicCategoriesMock.mockResolvedValue([
      { id: 'cat-1', name: 'Philosophy', slug: 'philosophy' },
    ]);
    getContinueWatchingMock.mockResolvedValue([
      { id: 'a', title: 'Resume me' },
    ]);
    getPublicCreatorsMock.mockResolvedValue({
      items: [],
      pagination: { total: 0 },
    });
    getPublicStatsMock.mockResolvedValue({ content: { total: 4 } });
    listTiersMock.mockResolvedValue([]);
    listPublishedJourneysMock.mockResolvedValue([]);
  });

  it('awaits the catalogue fetch and returns it as allContent', async () => {
    const result = await loadData();

    expect(getPublicContentMock).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: ORG_ID, sort: 'newest', limit: 50 })
    );
    expect(result.allContent).toHaveLength(4);
  });

  it('returns the catalogue total from pagination, past the loaded window', async () => {
    getPublicContentMock.mockResolvedValueOnce({
      items: [{ id: 'a', category: null, featured: false }],
      pagination: { total: 137 },
    });

    const result = await loadData();

    // The browse module compares this with what loaded to pick client-side
    // filtering (complete) or the server-backed topic read (truncated).
    expect(result.catalogueTotal).toBe(137);
  });

  it('falls back to the loaded count when the catalogue has no pagination', async () => {
    getPublicContentMock.mockResolvedValueOnce({
      items: [{ id: 'a', category: null, featured: false }],
    });

    expect((await loadData()).catalogueTotal).toBe(1);
  });

  it('a failed catalogue fetch is an empty catalogue of total 0', async () => {
    getPublicContentMock.mockRejectedValueOnce(new Error('content 500'));

    const result = await loadData();

    expect(result.allContent).toEqual([]);
    expect(result.catalogueTotal).toBe(0);
  });

  it('derives feedCategories from allContent, sorted by count DESC', async () => {
    const result = await loadData();

    // philosophy (2) before ritual (1); the null-category item is excluded.
    expect(result.feedCategories).toEqual([
      { name: 'philosophy', count: 2 },
      { name: 'ritual', count: 1 },
    ]);
  });

  it('streams the curated categories (taxonomy) via getPublicCategories', async () => {
    const result = await loadData();

    expect(getPublicCategoriesMock).toHaveBeenCalledWith(ORG_ID);
    await expect(result.categories).resolves.toEqual([
      { id: 'cat-1', name: 'Philosophy', slug: 'philosophy' },
    ]);
  });

  it('streams server-backed continue-watching via getContinueWatching', async () => {
    const result = await loadData();

    // Only this org's pieces on its site (Codex-obf77).
    expect(getContinueWatchingMock).toHaveBeenCalledWith({
      organizationId: ORG_ID,
    });
    await expect(result.continueWatching).resolves.toEqual([
      { id: 'a', title: 'Resume me' },
    ]);
  });

  it('degrades streamed categories + continue-watching to [] on rejection', async () => {
    getPublicCategoriesMock.mockRejectedValueOnce(new Error('categories 500'));
    getContinueWatchingMock.mockRejectedValueOnce(new Error('library 500'));

    const result = await loadData();

    await expect(result.categories).resolves.toEqual([]);
    await expect(result.continueWatching).resolves.toEqual([]);
  });

  it('sets a PRIVATE cache header AFTER the catalogue fetch resolves', async () => {
    const callOrder: string[] = [];
    getPublicContentMock.mockImplementationOnce(async () => {
      callOrder.push('getPublicContent');
      return { items: [], pagination: { total: 0 } };
    });

    const input = baseInput();
    (input.setHeaders as ReturnType<typeof vi.fn>).mockImplementation(() => {
      callOrder.push('setHeaders');
    });

    const { load } = await import('../+page.server');
    await load(input);

    expect(callOrder).toEqual(['getPublicContent', 'setHeaders']);
    expect(input.setHeaders).toHaveBeenCalledWith(
      expect.objectContaining({
        'Cache-Control': expect.stringContaining('private'),
      })
    );
  });
});

/**
 * Codex-kgrdp.20 part 3. The slug-keyed reads (`getPublicStats`,
 * `getPublicCreators`) used to be fired ABOVE `await parent()` to overlap with
 * it. On a wildcard subdomain route that meant every probe of a slug that does
 * not exist issued two subrequests and two Neon queries before anything had
 * checked the org existed — and, because neither promise was `.catch()`-guarded
 * at the point of creation, `parent()`'s 404 left two live rejections behind.
 */
describe('org landing +page.server.ts — unknown slug costs nothing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPublicContentMock.mockResolvedValue({
      items: [],
      pagination: { total: 0 },
    });
    getPublicCategoriesMock.mockResolvedValue([]);
    getContinueWatchingMock.mockResolvedValue([]);
    getPublicCreatorsMock.mockResolvedValue({
      items: [],
      pagination: { total: 0 },
    });
    getPublicStatsMock.mockResolvedValue({ content: { total: 0 } });
    listTiersMock.mockResolvedValue([]);
    listPublishedJourneysMock.mockResolvedValue([]);
  });

  it('issues NO remote calls when parent() rejects with the layout 404', async () => {
    const input = baseInput();
    const notFound = Object.assign(new Error('Not found'), { status: 404 });
    (input as { parent: () => Promise<unknown> }).parent = async () => {
      throw notFound;
    };

    const { load } = await import('../+page.server');
    await expect(load(input)).rejects.toBe(notFound);

    // Every fan-out sits below the await, so a miss reaches none of them.
    expect(getPublicStatsMock).not.toHaveBeenCalled();
    expect(getPublicCreatorsMock).not.toHaveBeenCalled();
    expect(getPublicContentMock).not.toHaveBeenCalled();
    expect(listPublishedJourneysMock).not.toHaveBeenCalled();
    expect(listTiersMock).not.toHaveBeenCalled();
    expect(getPublicCategoriesMock).not.toHaveBeenCalled();
    expect(getContinueWatchingMock).not.toHaveBeenCalled();
    expect(input.setHeaders).not.toHaveBeenCalled();
  });

  it('does not regress first paint: stats + creators still overlap the catalogue fetch', async () => {
    const callOrder: string[] = [];
    getPublicStatsMock.mockImplementation(async () => {
      callOrder.push('stats');
      return { content: { total: 0 } };
    });
    getPublicCreatorsMock.mockImplementation(async () => {
      callOrder.push('creators');
      return { items: [], pagination: { total: 0 } };
    });
    // Resolves on a later microtask, so anything issued concurrently with the
    // catalogue fetch has already been recorded by the time it settles.
    getPublicContentMock.mockImplementation(async () => {
      await Promise.resolve();
      callOrder.push('catalogue');
      return { items: [], pagination: { total: 0 } };
    });

    await loadData();

    expect(callOrder.indexOf('stats')).toBeLessThan(
      callOrder.indexOf('catalogue')
    );
    expect(callOrder.indexOf('creators')).toBeLessThan(
      callOrder.indexOf('catalogue')
    );
  });

  it('degrades stats to null and creators to an empty rail on rejection', async () => {
    getPublicStatsMock.mockRejectedValueOnce(new Error('stats 500'));
    getPublicCreatorsMock.mockRejectedValueOnce(new Error('creators 500'));

    const result = await loadData();

    expect(result.stats).toBeNull();
    await expect(result.creators).resolves.toEqual({ items: [], total: 0 });
  });
});

/**
 * Codex-4mxee.5.1 (decision 3): the org's address picks the page from who you
 * are. Someone inside (follows, bought or a member: the layout's `inside`)
 * gets For you; everyone else keeps today's landing, unchanged, until the
 * Front (epic 12). The branch comes BEFORE any read, so a visitor's load pays
 * for none of For you's, and For you pays for none of the landing's.
 */
describe('org address +page.server.ts — For you or the landing', () => {
  const FOR_YOU = { yours: 'stub' };

  beforeEach(() => {
    vi.clearAllMocks();
    loadForYouMock.mockResolvedValue(FOR_YOU);
    getPublicContentMock.mockResolvedValue({
      items: [],
      pagination: { total: 0 },
    });
    getPublicCategoriesMock.mockResolvedValue([]);
    getContinueWatchingMock.mockResolvedValue([]);
    getPublicCreatorsMock.mockResolvedValue({
      items: [],
      pagination: { total: 0 },
    });
    getPublicStatsMock.mockResolvedValue({ content: { total: 0 } });
    listTiersMock.mockResolvedValue([]);
    listPublishedJourneysMock.mockResolvedValue([]);
  });

  it('serves For you to someone inside', async () => {
    const { load } = await import('../+page.server');
    const result = await load(baseInput(true));

    expect(result).toMatchObject({ view: 'for-you', ...FOR_YOU });
    expect(loadForYouMock).toHaveBeenCalledTimes(1);
    expect(loadForYouMock).toHaveBeenCalledWith(
      expect.objectContaining({ org: { id: ORG_ID, slug: ORG_SLUG } })
    );
  });

  it('starts none of the landing’s reads for someone inside', async () => {
    const { load } = await import('../+page.server');
    await load(baseInput(true));

    expect(getPublicStatsMock).not.toHaveBeenCalled();
    expect(getPublicCreatorsMock).not.toHaveBeenCalled();
    expect(getPublicContentMock).not.toHaveBeenCalled();
    expect(listPublishedJourneysMock).not.toHaveBeenCalled();
    expect(listTiersMock).not.toHaveBeenCalled();
    expect(getPublicCategoriesMock).not.toHaveBeenCalled();
    expect(getContinueWatchingMock).not.toHaveBeenCalled();
  });

  it('keeps For you private: its body is this person’s own', async () => {
    const input = baseInput(true);
    const { load } = await import('../+page.server');
    await load(input);

    expect(input.setHeaders).toHaveBeenCalledWith(
      expect.objectContaining({
        'Cache-Control': expect.stringContaining('private'),
      })
    );
  });

  it('serves today’s landing to everyone else, and starts none of For you’s reads', async () => {
    const result = await loadData(baseInput(false));

    expect(result.view).toBe('landing');
    expect(result.allContent).toEqual([]);
    // The api is made for everyone now (the org is read from the request,
    // Codex-4mxee.10.8); none of For you's reads is.
    expect(loadForYouMock).not.toHaveBeenCalled();
  });
});
