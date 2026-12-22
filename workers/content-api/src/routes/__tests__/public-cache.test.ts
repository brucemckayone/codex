/**
 * Public Content Cache Helper — Unit Tests
 *
 * Tests the cache wiring for `GET /api/content/public`. This helper is
 * extracted from the route handler so the id/type semantics can be
 * asserted directly rather than through a full worker request.
 *
 * Core contract (the bug this fixes):
 * - `cache.get` must use `CacheType.COLLECTION_ORG_CONTENT(orgId)` as `id`
 *   so every filter combo for an org shares one version key. Publish-side
 *   `cache.invalidate(COLLECTION_ORG_CONTENT(orgId))` then stales ALL
 *   combos in one atomic write.
 * - Prior bug: `id` was set to the filter-combo string, fragmenting the
 *   version namespace so publish's invalidate never reached the reader.
 */

import type { KVNamespace } from '@cloudflare/workers-types';
import {
  BASE_VERSION,
  buildVersionedCacheKey,
  CacheType,
  cacheStatsLabel,
  VersionedCache,
} from '@codex/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildPublicContentCacheType,
  buildPublicTopicsCacheType,
  getCachedPublicContent,
  shouldCachePublicContentQuery,
} from '../public-cache';

// ─────────────────────────────────────────────────────────────────────────────
// Mock KV (mirrors the helper in packages/cache/src/__tests__/versioned-cache.test.ts)
// ─────────────────────────────────────────────────────────────────────────────

function createMockKV(): KVNamespace & {
  _data: Map<string, string>;
  _reset: () => void;
} {
  const data = new Map<string, string>();
  return {
    get: vi.fn(async (key: string, type?: string) => {
      const value = data.get(key);
      if (value === undefined) return null;
      if (type === 'json') {
        try {
          return JSON.parse(value);
        } catch {
          return null;
        }
      }
      return value;
    }),
    put: vi.fn(async (key: string, value: string | ArrayBuffer) => {
      data.set(key, typeof value === 'string' ? value : '');
    }),
    delete: vi.fn(async (key: string) => {
      data.delete(key);
    }),
    list: vi.fn(),
    getWithMetadata: vi.fn(),
    _data: data,
    _reset: () => data.clear(),
  } as unknown as KVNamespace & {
    _data: Map<string, string>;
    _reset: () => void;
  };
}

describe('buildPublicContentCacheType', () => {
  it('produces a deterministic string including every filter param', () => {
    expect(
      buildPublicContentCacheType({
        sort: 'newest',
        limit: 20,
        page: 1,
        contentType: 'video',
      })
    ).toBe('content:public:v5:newest:20:1:video');
  });

  it('uses sensible defaults for missing params', () => {
    expect(buildPublicContentCacheType({})).toBe(
      'content:public:v5:newest:20:1:all'
    );
  });

  it('distinguishes different sort + contentType combos', () => {
    const a = buildPublicContentCacheType({
      sort: 'newest',
      contentType: 'video',
    });
    const b = buildPublicContentCacheType({
      sort: 'newest',
      contentType: 'audio',
    });
    const c = buildPublicContentCacheType({
      sort: 'oldest',
      contentType: 'video',
    });
    expect(a).not.toBe(b);
    expect(a).not.toBe(c);
    expect(b).not.toBe(c);
  });

  it('distinguishes different pages', () => {
    expect(buildPublicContentCacheType({ sort: 'newest', page: 1 })).not.toBe(
      buildPublicContentCacheType({ sort: 'newest', page: 2 })
    );
  });

  it('folds slug into the key so distinct slugs get distinct data slots', () => {
    const withSlug = buildPublicContentCacheType({
      sort: 'newest',
      slug: 'liberty',
    });
    const otherSlug = buildPublicContentCacheType({
      sort: 'newest',
      slug: 'freedom',
    });
    const noSlug = buildPublicContentCacheType({ sort: 'newest' });
    expect(withSlug).toContain(':slug:liberty');
    expect(withSlug).not.toBe(otherSlug);
    expect(withSlug).not.toBe(noSlug);
  });

  it('folds category into the key so distinct topics get distinct data slots', () => {
    const fiction = buildPublicContentCacheType({
      sort: 'newest',
      category: 'fiction',
    });
    const poetry = buildPublicContentCacheType({
      sort: 'newest',
      category: 'poetry',
    });
    const noCategory = buildPublicContentCacheType({ sort: 'newest' });
    expect(fiction).toContain(':cat:fiction');
    // Two different topics MUST NOT share a slot (would serve wrong content).
    expect(fiction).not.toBe(poetry);
    // A filtered read MUST NOT collide with the unfiltered list.
    expect(fiction).not.toBe(noCategory);
  });

  it('folds featured into the key so featured/unfiltered do not collide (regression: featured was omitted)', () => {
    const onlyFeatured = buildPublicContentCacheType({
      sort: 'newest',
      featured: true,
    });
    const excludeFeatured = buildPublicContentCacheType({
      sort: 'newest',
      featured: false,
    });
    const unset = buildPublicContentCacheType({ sort: 'newest' });
    expect(onlyFeatured).toContain(':feat:true');
    // The latent bug: `featured` was a live query param but absent from the
    // key, so Editor's-picks and the all-content list shared one slot.
    expect(onlyFeatured).not.toBe(unset);
    expect(excludeFeatured).not.toBe(unset);
    expect(onlyFeatured).not.toBe(excludeFeatured);
  });

  it('composes category + featured deterministically without disturbing unrelated queries', () => {
    // Full compose is stable + distinct...
    expect(
      buildPublicContentCacheType({
        sort: 'newest',
        category: 'fiction',
        featured: true,
      })
    ).toBe('content:public:v5:newest:20:1:all:cat:fiction:feat:true');
    // ...and a query with neither dimension adds nothing for them to the key.
    expect(
      buildPublicContentCacheType({
        sort: 'newest',
        limit: 20,
        page: 1,
        contentType: 'video',
      })
    ).toBe('content:public:v5:newest:20:1:video');
  });
});

describe('shouldCachePublicContentQuery', () => {
  it('caches queries with no search, slug, or creator filter', () => {
    expect(
      shouldCachePublicContentQuery({ orgId: 'org-1', sort: 'newest' })
    ).toBe(true);
  });

  it('bypasses cache when search is present (variant explosion)', () => {
    expect(
      shouldCachePublicContentQuery({ orgId: 'org-1', search: 'hello' })
    ).toBe(false);
  });

  it('caches slug lookups (content-detail path; slug folds into the data-slot key)', () => {
    expect(
      shouldCachePublicContentQuery({ orgId: 'org-1', slug: 'my-content' })
    ).toBe(true);
  });

  it('bypasses cache when creatorId filter is present (lower-volume)', () => {
    expect(
      shouldCachePublicContentQuery({ orgId: 'org-1', creatorId: 'abc123' })
    ).toBe(false);
  });

  // Codex-4mxee.3.5: one value per person (their last visit). The slot type
  // carries no publishedAfter, so a cached read would serve one person's
  // "since" to every reader of the org's list.
  it('bypasses cache when publishedAfter is present (one value per person)', () => {
    expect(
      shouldCachePublicContentQuery({
        orgId: 'org-1',
        publishedAfter: new Date('2026-12-01T09:00:00.000Z'),
      })
    ).toBe(false);
  });
});

// Codex-4mxee.3.5: "a little of what is popular" is its own order, so its
// own slot: sort is already in the key.
describe('buildPublicContentCacheType · popular', () => {
  it('a popular read never shares a slot with the newest read', () => {
    expect(buildPublicContentCacheType({ sort: 'popular' })).not.toBe(
      buildPublicContentCacheType({ sort: 'newest' })
    );
    expect(buildPublicContentCacheType({ sort: 'popular' })).toContain(
      ':popular:'
    );
  });
});

// Codex-4mxee.3.5: the topics read takes a contentType, which selects other
// topics and other counts, so each kind needs its own slot.
describe('buildPublicTopicsCacheType', () => {
  it('keeps the all-kinds slot as it was', () => {
    expect(buildPublicTopicsCacheType()).toBe('public:topics:v3');
    expect(buildPublicTopicsCacheType(undefined)).toBe('public:topics:v3');
  });

  it('gives each kind its own slot, none the all-kinds one', () => {
    const slots = ['video', 'audio', 'written'].map((kind) =>
      buildPublicTopicsCacheType(kind)
    );
    expect(new Set([...slots, buildPublicTopicsCacheType()]).size).toBe(4);
    expect(slots[0]).toBe('public:topics:v3:type:video');
  });
});

describe('getCachedPublicContent', () => {
  let mockKV: ReturnType<typeof createMockKV>;
  let cache: VersionedCache;
  let dateNowSpy: ReturnType<typeof vi.spyOn>;
  let nowCounter: number;

  beforeEach(() => {
    mockKV = createMockKV();
    cache = new VersionedCache({ kv: mockKV });
    nowCounter = 1_000_000;
    // Ensure each version bump produces a distinct timestamp. In production
    // network latency guarantees this; tests are too fast otherwise.
    dateNowSpy = vi.spyOn(Date, 'now').mockImplementation(() => ++nowCounter);
  });

  afterEach(() => {
    dateNowSpy.mockRestore();
    mockKV._reset();
  });

  // KV refuses a key over 512 bytes, so a slug long enough to push the key past
  // it made every such read a KV error and an error-level log (Codex-osuqt).
  it('skips KV for a slug too long to key, and still serves it', async () => {
    const fetcher = vi.fn().mockResolvedValue({ items: [] });

    const result = await getCachedPublicContent(
      cache,
      'org-1',
      { orgId: 'org-1', slug: 'a'.repeat(450) },
      fetcher
    );

    expect(result).toEqual({ items: [] });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(mockKV.get).not.toHaveBeenCalled();
    expect(mockKV.put).not.toHaveBeenCalled();
  });

  // The budget is in BYTES, as KV counts them: 230 Cyrillic letters are 230
  // characters but 460 bytes, so a character count would let this key through.
  it('counts the key in bytes, not characters', async () => {
    const fetcher = vi.fn().mockResolvedValue({ items: [] });

    await getCachedPublicContent(
      cache,
      'org-1',
      { orgId: 'org-1', slug: 'ж'.repeat(230) },
      fetcher
    );

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(mockKV.put).not.toHaveBeenCalled();
  });

  it('still caches an ordinary slug read', async () => {
    const fetcher = vi.fn().mockResolvedValue({ items: [] });

    await getCachedPublicContent(
      cache,
      'org-1',
      { orgId: 'org-1', slug: 'a'.repeat(100) },
      fetcher
    );

    expect(mockKV.put).toHaveBeenCalled();
  });

  it('uses COLLECTION_ORG_CONTENT(orgId) as the cache id (regression guard for id/type swap)', async () => {
    const orgId = 'org-1';
    const fetcher = vi.fn().mockResolvedValue({ items: [], pagination: {} });

    await getCachedPublicContent(
      cache,
      orgId,
      { orgId, sort: 'newest', limit: 20, page: 1, contentType: 'all' },
      fetcher
    );

    // The data slot MUST be namespaced by COLLECTION_ORG_CONTENT(orgId) in the
    // `id` position, with the filter combo in the `type` position. A regression
    // that swaps them produces `cache:org:org-1:content:content:public:...:v0`
    // and fails this exact-string comparison.
    const dataKey = buildVersionedCacheKey(
      'cache',
      // `orgId` is deliberately absent: it lives in the `id` half of the key,
      // never in the `type` half — which is the separation under test.
      buildPublicContentCacheType({
        sort: 'newest',
        limit: 20,
        page: 1,
        contentType: 'all',
      }),
      CacheType.COLLECTION_ORG_CONTENT(orgId),
      BASE_VERSION
    );
    expect([...mockKV._data.keys()]).toEqual([dataKey]);

    // A READ mints NO version key (Codex-kgrdp.5). `id` here is derived from a
    // caller-supplied orgId on a public no-auth route, so a version write on
    // the read path spent one of the account-wide 1,000 KV writes/day per
    // novel id. A missing version key now resolves to BASE_VERSION instead.
    const versionKeys = [...mockKV._data.keys()].filter((k) =>
      k.startsWith('cache:version:')
    );
    expect(versionKeys).toEqual([]);
  });

  it('returns cached result on repeat call with same filter combo', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue({ items: [{ id: '1' }], pagination: { total: 1 } });

    await getCachedPublicContent(
      cache,
      'org-1',
      { orgId: 'org-1', sort: 'newest' },
      fetcher
    );
    await getCachedPublicContent(
      cache,
      'org-1',
      { orgId: 'org-1', sort: 'newest' },
      fetcher
    );

    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('different filter combos for the same org share one version key', async () => {
    const fA = vi.fn().mockResolvedValue({ items: ['A'] });
    const fB = vi.fn().mockResolvedValue({ items: ['B'] });
    const fC = vi.fn().mockResolvedValue({ items: ['C'] });

    await getCachedPublicContent(
      cache,
      'org-1',
      { orgId: 'org-1', sort: 'newest' },
      fA
    );
    await getCachedPublicContent(
      cache,
      'org-1',
      { orgId: 'org-1', sort: 'oldest' },
      fB
    );
    await getCachedPublicContent(
      cache,
      'org-1',
      { orgId: 'org-1', sort: 'newest', contentType: 'video' },
      fC
    );

    // Every filter combo is namespaced under the SAME id, so the single
    // publish-side bump of that id reaches all of them (proved end-to-end by
    // the CHAIN LOCK case below). Reads mint no version key at all
    // (Codex-kgrdp.5), so the shared namespace is asserted on the data keys:
    // each is `cache:<combo>:<id>:v<BASE_VERSION>` with one id across all three.
    const suffix = `:${CacheType.COLLECTION_ORG_CONTENT('org-1')}:v${BASE_VERSION}`;
    const dataKeys = [...mockKV._data.keys()];
    expect(dataKeys).toHaveLength(3);
    for (const key of dataKeys) {
      expect(key.endsWith(suffix)).toBe(true);
    }
    expect(new Set(dataKeys).size).toBe(3);

    expect(dataKeys.filter((k) => k.startsWith('cache:version:'))).toEqual([]);
  });

  it('CHAIN LOCK: invalidate(COLLECTION_ORG_CONTENT(orgId)) stales every cached filter combo', async () => {
    const orgId = 'org-1';
    const fA = vi.fn().mockResolvedValue({ items: ['A1'] });
    const fB = vi.fn().mockResolvedValue({ items: ['B1'] });

    // Prime two combos
    await getCachedPublicContent(cache, orgId, { orgId, sort: 'newest' }, fA);
    await getCachedPublicContent(cache, orgId, { orgId, sort: 'oldest' }, fB);
    expect(fA).toHaveBeenCalledTimes(1);
    expect(fB).toHaveBeenCalledTimes(1);

    // Both should hit cache on repeat
    await getCachedPublicContent(cache, orgId, { orgId, sort: 'newest' }, fA);
    await getCachedPublicContent(cache, orgId, { orgId, sort: 'oldest' }, fB);
    expect(fA).toHaveBeenCalledTimes(1);
    expect(fB).toHaveBeenCalledTimes(1);

    // The publish-side invalidation (as content.ts:75 performs it)
    await cache.invalidate(CacheType.COLLECTION_ORG_CONTENT(orgId));

    // Both combos must now re-fetch
    await getCachedPublicContent(cache, orgId, { orgId, sort: 'newest' }, fA);
    await getCachedPublicContent(cache, orgId, { orgId, sort: 'oldest' }, fB);
    expect(fA).toHaveBeenCalledTimes(2);
    expect(fB).toHaveBeenCalledTimes(2);
  });

  it('ORG ISOLATION: invalidate for one org does not stale another', async () => {
    const fA = vi.fn().mockResolvedValue({ items: ['A'] });
    const fB = vi.fn().mockResolvedValue({ items: ['B'] });

    await getCachedPublicContent(cache, 'org-1', { orgId: 'org-1' }, fA);
    await getCachedPublicContent(cache, 'org-2', { orgId: 'org-2' }, fB);
    expect(fA).toHaveBeenCalledTimes(1);
    expect(fB).toHaveBeenCalledTimes(1);

    await cache.invalidate(CacheType.COLLECTION_ORG_CONTENT('org-1'));

    // org-1 re-fetches, org-2 still hits cache
    await getCachedPublicContent(cache, 'org-1', { orgId: 'org-1' }, fA);
    await getCachedPublicContent(cache, 'org-2', { orgId: 'org-2' }, fB);
    expect(fA).toHaveBeenCalledTimes(2);
    expect(fB).toHaveBeenCalledTimes(1);
  });

  it('SLUG PATH: caches a slug lookup and re-fetches after org invalidate', async () => {
    // Content-detail SSR fetches by slug. This proves the slug slot both
    // caches AND is invalidated by the same org version bump that
    // publish/update/unpublish/delete/thumbnail fire — so a cached detail
    // page never outlives a content mutation (the invalidation contract).
    const orgId = 'org-1';
    const fetcher = vi
      .fn()
      .mockResolvedValue({ items: [{ id: '1' }], pagination: { total: 1 } });
    const slugQuery = { orgId, slug: 'liberty', limit: 1 };

    await getCachedPublicContent(cache, orgId, slugQuery, fetcher);
    await getCachedPublicContent(cache, orgId, slugQuery, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1); // second call served from cache

    await cache.invalidate(CacheType.COLLECTION_ORG_CONTENT(orgId));

    await getCachedPublicContent(cache, orgId, slugQuery, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2); // org bump reached the slug slot
  });

  it('uses the 7200s default TTL', async () => {
    const fetcher = vi.fn().mockResolvedValue({ items: [] });
    await getCachedPublicContent(cache, 'org-1', { orgId: 'org-1' }, fetcher);

    const dataPut = (mockKV.put as ReturnType<typeof vi.fn>).mock.calls.find(
      (call) => (call[0] as string).startsWith('cache:content:public:')
    );
    expect(dataPut?.[2]).toMatchObject({ expirationTtl: 7200 });
  });

  it('accepts a custom ttl override', async () => {
    const fetcher = vi.fn().mockResolvedValue({ items: [] });
    await getCachedPublicContent(cache, 'org-1', { orgId: 'org-1' }, fetcher, {
      ttl: 60,
    });

    const dataPut = (mockKV.put as ReturnType<typeof vi.fn>).mock.calls.find(
      (call) => (call[0] as string).startsWith('cache:content:public:')
    );
    expect(dataPut?.[2]).toMatchObject({ expirationTtl: 60 });
  });
});

describe('cache type vs telemetry label', () => {
  // The composer output is deliberately high-cardinality — that is what keeps
  // `?featured=true` from colliding with the unfiltered list. It is ALSO the
  // `statsByType` key, which `logCacheStats` turns into a Cloudflare log FIELD,
  // so `cacheStatsLabel` collapses it. This test runs the REAL composer rather
  // than hand-written strings: a corpus copied out of production goes stale the
  // moment someone adds a filter dimension here, and the label rule would then
  // pass its own unit tests while leaking a new field per value.
  it('collapses composed variants onto bounded labels', () => {
    const variants = [
      { sort: 'newest', limit: 5, page: 1 },
      { sort: 'newest', limit: 50, page: 3 },
      { sort: 'oldest', limit: 12, page: 1, contentType: 'video' },
      {
        sort: 'newest',
        limit: 1,
        page: 1,
        slug: 'hail-mary-prayer-in-aramaic',
      },
      { sort: 'newest', limit: 1, page: 1, slug: 'embodiement-meditation' },
      { sort: 'newest', limit: 20, page: 1, category: 'meditation' },
      { sort: 'newest', limit: 20, page: 1, featured: true },
    ];

    const types = variants.map(buildPublicContentCacheType);
    const labels = new Set(types.map(cacheStatsLabel));

    // 7 distinct data slots (the cache contract) -> 2 log fields (the fix).
    //
    // TWO, not one, and that is the contract rather than a shortfall: `sort` is
    // a BOUNDED dimension, so keeping it is the entire value of a per-type
    // split — an operator can see that `oldest` reads miss more than `newest`
    // ones. What must never survive is an UNBOUNDED dimension: page, limit and
    // slug all grow without limit and are dropped. Asserting "collapses to one"
    // would be asserting that the split is useless.
    expect(new Set(types).size).toBe(7);
    expect([...labels].sort()).toEqual([
      'content:public:v5:newest',
      'content:public:v5:oldest',
    ]);
  });

  it('never leaks a slug or a page size into the label', () => {
    const label = cacheStatsLabel(
      buildPublicContentCacheType({
        sort: 'newest',
        limit: 50,
        page: 7,
        slug: 'some-very-long-content-slug-here',
      })
    );

    expect(label).not.toContain('slug');
    expect(label).not.toContain('50');
    expect(label).not.toContain('7');
  });
});
