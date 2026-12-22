/**
 * Portal (journey) public-read cache wiring — unit tests (Codex-72k55).
 *
 * Mirrors `public-cache.test.ts`, and locks the two things that are easy to
 * regress silently:
 *
 * 1. THE ID/TYPE CONTRACT. `cache.get` must use
 *    `CacheType.COLLECTION_ORG_JOURNEYS(orgId)` as `id` so every read variant
 *    for an org shares ONE version key, and the per-variant differentiator rides
 *    `type`. Swapping them fragments the version namespace so the write-side
 *    invalidate never reaches the reader — a bug that shipped once already on the
 *    content side and is invisible in production (the cache looks healthy and
 *    just serves stale rows until TTL).
 *
 * 2. (RETIRED) THE CDN ALLOW-LIST. This file used to assert `isPublicPortalRead`
 *    directly, because a path allow-list deciding which routes may carry
 *    `public, max-age=...` is a security boundary and shared caches key by URL
 *    and NOT by Cookie. That function no longer exists: cacheability is declared
 *    per route as `policy.cache` / `policy.variesBySession` and emitted by
 *    `procedure()`. The equivalent guard is therefore now an assertion on the
 *    EMITTED HEADER, which is strictly stronger — it covers the whole path from
 *    declaration to wire, where the allow-list test could only prove the
 *    predicate agreed with itself. It lives in `journeys-routes.test.ts`
 *    ("Cache-Control per route"), including the two CACHE POISONING GUARD cases
 *    that were already there.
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
  buildPublishedJourneysCacheType,
  getCachedPublishedCourses,
  getCachedPublishedJourneys,
} from '../journeys-cache';
import { getCachedPublicContent } from '../public-cache';

// ─────────────────────────────────────────────────────────────────────────────
// Mock KV (same helper shape as public-cache.test.ts)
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

describe('buildPublishedJourneysCacheType', () => {
  it('is deterministic and includes both variant dimensions', () => {
    expect(
      buildPublishedJourneysCacheType({ featured: true, limit: 4 }, undefined)
    ).toBe('journeys:published:v2:featured:4:cdn:none');
  });

  it('names the absent case explicitly rather than emitting an empty segment', () => {
    expect(buildPublishedJourneysCacheType({}, undefined)).toBe(
      'journeys:published:v2:all:default:cdn:none'
    );
  });

  // Codex-4mxee.3.4: the slot holds the cards as built, so the cards'
  // `includedInTierIds` and `categorySlugs` moved the shape on. A slot written
  // before the deploy must not serve cards without them for the whole TTL.
  it('carries the card shape version, so a slot of an older shape is never read', () => {
    expect(
      buildPublishedJourneysCacheType({ featured: true, limit: 4 }, undefined)
    ).not.toBe('journeys:published:featured:4:cdn:none');
    expect(buildPublishedJourneysCacheType({}, undefined)).toMatch(
      /^journeys:published:v2:/
    );
  });

  it('keys the slot on the CDN base the covers are built with (Codex-yjyju)', () => {
    const query = { featured: true, limit: 4 };
    const prod = 'https://cdn-assets.revelations.studio';
    const fixed = buildPublishedJourneysCacheType(query, prod);

    expect(fixed).not.toBe(buildPublishedJourneysCacheType(query, undefined));
    expect(fixed).not.toBe(
      buildPublishedJourneysCacheType(
        query,
        'https://cdn-assets.revelations.studi'
      )
    );
    expect(fixed).toBe(buildPublishedJourneysCacheType(query, prod));
  });

  it('SLOT SPLIT: featured and unfiltered reads do not share a data slot', () => {
    // The landing page calls the endpoint TWICE in one render — featured picks
    // and the full rail. A key omitting `featured` would have the two serving
    // each other's rows (the exact latent bug the content key once had).
    const featured = buildPublishedJourneysCacheType(
      {
        featured: true,
        limit: 4,
      },
      undefined
    );
    const rail = buildPublishedJourneysCacheType({ limit: 12 }, undefined);
    expect(featured).not.toBe(rail);
  });

  it('SLOT SPLIT: featured:false is the same read as unfiltered, not a third slot', () => {
    // The route coerces `featured === 'true'`, so false and absent are the SAME
    // query. They must share a slot or the rail caches twice under two keys and
    // one of them never gets a hit.
    expect(
      buildPublishedJourneysCacheType({ featured: false, limit: 12 }, undefined)
    ).toBe(buildPublishedJourneysCacheType({ limit: 12 }, undefined));
  });

  it('SLOT SPLIT: different limits do not share a data slot', () => {
    // A limit-4 read must never satisfy a limit-12 read — it would silently
    // truncate the rail to the featured carousel's length.
    expect(buildPublishedJourneysCacheType({ limit: 4 }, undefined)).not.toBe(
      buildPublishedJourneysCacheType({ limit: 12 }, undefined)
    );
  });
});

describe('portal discovery cache-aside', () => {
  let mockKV: ReturnType<typeof createMockKV>;
  let cache: VersionedCache;
  let dateNowSpy: ReturnType<typeof vi.spyOn>;
  let nowCounter: number;

  beforeEach(() => {
    mockKV = createMockKV();
    cache = new VersionedCache({ kv: mockKV });
    nowCounter = 1_000_000;
    // Each version bump needs a distinct timestamp; tests are faster than the
    // clock's resolution (same reason as public-cache.test.ts).
    dateNowSpy = vi.spyOn(Date, 'now').mockImplementation(() => ++nowCounter);
  });

  afterEach(() => {
    dateNowSpy.mockRestore();
    mockKV._reset();
  });

  it('uses COLLECTION_ORG_JOURNEYS(orgId) as the cache id (regression guard for id/type swap)', async () => {
    const orgId = 'org-1';
    const fetcher = vi.fn().mockResolvedValue([]);

    await getCachedPublishedJourneys(
      cache,
      orgId,
      { featured: true, limit: 4 },
      undefined,
      fetcher
    );

    // The data slot MUST carry COLLECTION_ORG_JOURNEYS(orgId) in the `id`
    // position and the variant in the `type` position. A regression passing
    // the variant as `id` swaps the two halves of this exact string.
    const dataKey = buildVersionedCacheKey(
      'cache',
      buildPublishedJourneysCacheType({ featured: true, limit: 4 }, undefined),
      CacheType.COLLECTION_ORG_JOURNEYS(orgId),
      BASE_VERSION
    );
    expect([...mockKV._data.keys()]).toEqual([dataKey]);

    // A READ mints NO version key (Codex-kgrdp.5) — `id` is derived from a
    // caller-supplied orgId on a public route, so a version write here spent
    // one account-wide KV write per novel id. Absent resolves to BASE_VERSION.
    const versionKeys = [...mockKV._data.keys()].filter((k) =>
      k.startsWith('cache:version:')
    );
    expect(versionKeys).toEqual([]);
  });

  it('serves a repeat read of the same variant from cache', async () => {
    const fetcher = vi.fn().mockResolvedValue([{ pageId: 'p1' }]);

    await getCachedPublishedJourneys(
      cache,
      'org-1',
      { limit: 12 },
      undefined,
      fetcher
    );
    await getCachedPublishedJourneys(
      cache,
      'org-1',
      { limit: 12 },
      undefined,
      fetcher
    );

    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('featured and rail reads are independent slots under ONE version key', async () => {
    const featured = vi.fn().mockResolvedValue([{ pageId: 'featured' }]);
    const rail = vi.fn().mockResolvedValue([{ pageId: 'rail' }]);

    const featuredRows = await getCachedPublishedJourneys(
      cache,
      'org-1',
      { featured: true, limit: 4 },
      undefined,
      featured
    );
    const railRows = await getCachedPublishedJourneys(
      cache,
      'org-1',
      { limit: 12 },
      undefined,
      rail
    );

    // Neither read was satisfied by the other's slot.
    expect(featuredRows).toEqual([{ pageId: 'featured' }]);
    expect(railRows).toEqual([{ pageId: 'rail' }]);
    expect(featured).toHaveBeenCalledTimes(1);
    expect(rail).toHaveBeenCalledTimes(1);

    // ...but both slots are namespaced under ONE id, so a single bump of that
    // id reaches both (proved end-to-end by the CHAIN LOCK case below). Reads
    // mint no version key (Codex-kgrdp.5), so the shared namespace is asserted
    // on the data keys: `cache:<variant>:<id>:v<BASE_VERSION>`.
    const suffix = `:${CacheType.COLLECTION_ORG_JOURNEYS('org-1')}:v${BASE_VERSION}`;
    const dataKeys = [...mockKV._data.keys()];
    expect(dataKeys).toHaveLength(2);
    for (const key of dataKeys) {
      expect(key.endsWith(suffix)).toBe(true);
    }
    expect(new Set(dataKeys).size).toBe(2);

    expect(dataKeys.filter((k) => k.startsWith('cache:version:'))).toEqual([]);
  });

  it('CHAIN LOCK: invalidate(COLLECTION_ORG_JOURNEYS) stales every variant AND the courses rail', async () => {
    const orgId = 'org-1';
    const featured = vi.fn().mockResolvedValue(['f']);
    const rail = vi.fn().mockResolvedValue(['r']);
    const courses = vi.fn().mockResolvedValue(['c']);

    // Prime all three reads the write-side bump has to reach.
    await getCachedPublishedJourneys(
      cache,
      orgId,
      { featured: true, limit: 4 },
      undefined,
      featured
    );
    await getCachedPublishedJourneys(
      cache,
      orgId,
      { limit: 12 },
      undefined,
      rail
    );
    await getCachedPublishedCourses(cache, orgId, undefined, courses);

    // All three hit cache on repeat.
    await getCachedPublishedJourneys(
      cache,
      orgId,
      { featured: true, limit: 4 },
      undefined,
      featured
    );
    await getCachedPublishedJourneys(
      cache,
      orgId,
      { limit: 12 },
      undefined,
      rail
    );
    await getCachedPublishedCourses(cache, orgId, undefined, courses);
    expect(featured).toHaveBeenCalledTimes(1);
    expect(rail).toHaveBeenCalledTimes(1);
    expect(courses).toHaveBeenCalledTimes(1);

    // The write-side invalidation, exactly as `bumpOrgJourneysVersion` performs
    // it (portal save / offer / featured / cover / curriculum) and as
    // `bumpOrgContentVersion` performs it on content publish.
    await cache.invalidate(CacheType.COLLECTION_ORG_JOURNEYS(orgId));

    await getCachedPublishedJourneys(
      cache,
      orgId,
      { featured: true, limit: 4 },
      undefined,
      featured
    );
    await getCachedPublishedJourneys(
      cache,
      orgId,
      { limit: 12 },
      undefined,
      rail
    );
    await getCachedPublishedCourses(cache, orgId, undefined, courses);
    expect(featured).toHaveBeenCalledTimes(2);
    expect(rail).toHaveBeenCalledTimes(2);
    expect(courses).toHaveBeenCalledTimes(2);
  });

  it('ORG ISOLATION: invalidating one org does not stale another', async () => {
    const a = vi.fn().mockResolvedValue(['a']);
    const b = vi.fn().mockResolvedValue(['b']);

    await getCachedPublishedJourneys(
      cache,
      'org-1',
      { limit: 12 },
      undefined,
      a
    );
    await getCachedPublishedJourneys(
      cache,
      'org-2',
      { limit: 12 },
      undefined,
      b
    );
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);

    await cache.invalidate(CacheType.COLLECTION_ORG_JOURNEYS('org-1'));

    await getCachedPublishedJourneys(
      cache,
      'org-1',
      { limit: 12 },
      undefined,
      a
    );
    await getCachedPublishedJourneys(
      cache,
      'org-2',
      { limit: 12 },
      undefined,
      b
    );
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('KEY SEPARATION: the portal key is distinct from the content key', async () => {
    // The whole reason for a separate version key: a portal publish must NOT
    // stale every cached content filter combo. This asserts the two keys are
    // independent — which is also why `bumpOrgContentVersion` has to invalidate
    // the portal key EXPLICITLY (content publish changes `practiceCount`).
    const orgId = 'org-1';
    const portals = vi.fn().mockResolvedValue(['p']);

    await getCachedPublishedJourneys(
      cache,
      orgId,
      { limit: 12 },
      undefined,
      portals
    );
    expect(portals).toHaveBeenCalledTimes(1);

    // Bumping ONLY the content key leaves the portal slot warm...
    await cache.invalidate(CacheType.COLLECTION_ORG_CONTENT(orgId));
    await getCachedPublishedJourneys(
      cache,
      orgId,
      { limit: 12 },
      undefined,
      portals
    );
    expect(portals).toHaveBeenCalledTimes(1);

    // ...so reaching it requires the portal key, as content.ts now does.
    await cache.invalidate(CacheType.COLLECTION_ORG_JOURNEYS(orgId));
    await getCachedPublishedJourneys(
      cache,
      orgId,
      { limit: 12 },
      undefined,
      portals
    );
    expect(portals).toHaveBeenCalledTimes(2);
  });

  it('uses the 7200s default TTL, matching the public content reads', async () => {
    const fetcher = vi.fn().mockResolvedValue([]);
    await getCachedPublishedJourneys(
      cache,
      'org-1',
      { limit: 12 },
      undefined,
      fetcher
    );

    const dataPut = (mockKV.put as ReturnType<typeof vi.fn>).mock.calls.find(
      (call) => (call[0] as string).startsWith('cache:journeys:published:')
    );
    expect(dataPut?.[2]).toMatchObject({ expirationTtl: 7200 });
  });

  it('accepts a ttl override', async () => {
    const fetcher = vi.fn().mockResolvedValue([]);
    await getCachedPublishedJourneys(
      cache,
      'org-1',
      { limit: 12 },
      undefined,
      fetcher,
      {
        ttl: 60,
      }
    );

    const dataPut = (mockKV.put as ReturnType<typeof vi.fn>).mock.calls.find(
      (call) => (call[0] as string).startsWith('cache:journeys:published:')
    );
    expect(dataPut?.[2]).toMatchObject({ expirationTtl: 60 });
  });

  it('courses rail takes its own data slot (different projection, same rows)', async () => {
    const journeys = vi.fn().mockResolvedValue(['journey-shape']);
    const courses = vi.fn().mockResolvedValue(['course-shape']);

    const a = await getCachedPublishedJourneys(
      cache,
      'org-1',
      { limit: 12 },
      undefined,
      journeys
    );
    const b = await getCachedPublishedCourses(
      cache,
      'org-1',
      undefined,
      courses
    );

    // `JourneyCardView` and `CourseCardSummary` must never satisfy each other.
    expect(a).toEqual(['journey-shape']);
    expect(b).toEqual(['course-shape']);
    expect(journeys).toHaveBeenCalledTimes(1);
    expect(courses).toHaveBeenCalledTimes(1);
  });

  // Codex-yjyju: a slot built with no base (or a wrong one) used to serve its
  // null covers for the whole TTL after the binding was fixed.
  it('reads the courses rail afresh once the CDN base changes, and serves it from cache after', async () => {
    const before = vi.fn().mockResolvedValue(['no-cover']);
    const after = vi.fn().mockResolvedValue(['cover']);
    const cdnBase = 'https://cdn-assets.revelations.studio';

    await getCachedPublishedCourses(cache, 'org-1', undefined, before);
    const fixed = await getCachedPublishedCourses(
      cache,
      'org-1',
      cdnBase,
      after
    );
    await getCachedPublishedCourses(cache, 'org-1', cdnBase, after);

    expect(fixed).toEqual(['cover']);
    expect(before).toHaveBeenCalledTimes(1);
    expect(after).toHaveBeenCalledTimes(1);
    // The fetcher builds its URLs with the base the slot is keyed on.
    expect(after).toHaveBeenCalledWith(cdnBase);
  });
});

describe('TTL coupling with the public content list', () => {
  // `PUBLIC_JOURNEYS_CACHE_TTL` is documented as "MUST stay equal to
  // PUBLIC_CONTENT_CACHE_TTL", because the portals rail and the catalogue sit
  // side by side on one landing page and a rail fresher than the catalogue
  // beside it is a confusing surface to debug. Both were raised 300 -> 7200 on
  // 2026-09-07 together.
  //
  // A comment cannot hold that. Nothing stopped the next person raising one and
  // not the other, and the drift would be invisible — both caches would look
  // perfectly healthy. This asserts the DEFAULTS the two wrappers actually pass
  // to `cache.get`, not the constants, so it also catches a wrapper that stops
  // forwarding its default at all. `PUBLIC_CONTENT_CACHE_TTL` stays unexported.
  it('both rails default to the SAME ttl', async () => {
    const cache = new VersionedCache({ kv: createMockKV() });
    const spy = vi.spyOn(cache, 'get');

    await getCachedPublishedJourneys(
      cache,
      'org-1',
      { limit: 12 },
      undefined,
      async () => ['rail']
    );
    await getCachedPublicContent(
      cache,
      'org-1',
      { orgId: 'org-1' },
      async () => ['catalogue']
    );

    const ttls = spy.mock.calls.map(
      (call) => (call[3] as { ttl?: number } | undefined)?.ttl
    );

    expect(ttls).toHaveLength(2);
    expect(ttls[0]).toBeDefined();
    expect(ttls[0]).toBe(ttls[1]);
    // Pinned absolutely as well: equal-but-both-wrong would otherwise pass.
    expect(ttls[0]).toBe(7200);
  });

  it('the courses rail shares that ttl too', async () => {
    const cache = new VersionedCache({ kv: createMockKV() });
    const spy = vi.spyOn(cache, 'get');

    await getCachedPublishedCourses(cache, 'org-1', undefined, async () => [
      'courses',
    ]);

    expect((spy.mock.calls[0]?.[3] as { ttl?: number } | undefined)?.ttl).toBe(
      7200
    );
  });
});

describe('cache type vs telemetry label', () => {
  // `buildPublishedJourneysCacheType` folds `featured` and `limit` in, so its
  // output is one data slot per variant and — before the label — one Cloudflare
  // log field per variant too. Driven off the real composer so a new dimension
  // added there fails HERE rather than quietly widening the log schema.
  it('drops limit but keeps featured — bounded dimensions survive', () => {
    const types = [
      buildPublishedJourneysCacheType({ limit: 12 }, undefined),
      buildPublishedJourneysCacheType({ limit: 50 }, undefined),
      buildPublishedJourneysCacheType({ featured: true, limit: 12 }, undefined),
      buildPublishedJourneysCacheType({ featured: false, limit: 6 }, undefined),
      buildPublishedJourneysCacheType({}, undefined),
    ];

    // `featured` survives (bounded: all | featured) and is worth keeping. `limit`
    // does not, INCLUDING its `default` placeholder — `{limit: 12}` and `{}`
    // are the same logical read and must not be two log fields.
    expect(new Set(types).size).toBeGreaterThan(1);
    expect([...new Set(types.map(cacheStatsLabel))].sort()).toEqual([
      'journeys:published:v2:all',
      'journeys:published:v2:featured',
    ]);
  });

  it('leaves the courses type intact — only its CDN-base suffix drops', () => {
    // The one composer with no variant of its own. If the label rule ever
    // truncated a legitimate three-segment name this is what would break.
    expect(cacheStatsLabel('journeys:courses:published:cdn:3f1d2a9c')).toBe(
      'journeys:courses:published'
    );
  });
});
