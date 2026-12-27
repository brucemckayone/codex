/**
 * Portal (journey) public-read cache wiring — the sibling of `public-cache.ts`.
 *
 * WHY THIS EXISTS: the org landing page serves its content, categories, stats
 * and creators from KV cache-aside, but the two PORTAL rails beside them hit
 * Postgres on every render. This module gives the portal reads the same
 * treatment so the whole landing page shares one caching model (Codex-72k55).
 *
 * CONTRACT (identical in shape to `public-cache.ts`): the `id` arg of
 * `cache.get` is ALWAYS `CacheType.COLLECTION_ORG_JOURNEYS(orgId)`, so every
 * read variant for an org shares ONE version key and a single
 * `bumpOrgJourneysVersion` (`@codex/worker-utils`) stales them all in one
 * atomic KV write. The `type`
 * arg carries the per-variant differentiator. Getting this backwards is the bug
 * `public-cache.ts` documents: putting the variant in `id` fragments the version
 * namespace, and the write-side invalidate then never reaches the reader.
 *
 * WHY ITS OWN VERSION KEY (not `COLLECTION_ORG_CONTENT`): a portal card is part
 * page, part course and part content — `stageCount`/`practiceCount` come from
 * `loadPublishedCurriculumCounts`, which counts only practices whose content is
 * PUBLISHED. So a content publish MUST reach these lists. Sharing the content
 * key would achieve that for free, but would also make every portal publish
 * stale every cached content filter combo in the org. `CATEGORIES(orgId)` is the
 * established answer to exactly this trade-off: own key, and the content-side
 * bump helper invalidates it too.
 */

import { CacheType, type VersionedCache } from '@codex/cache';
import { cdnBaseSlot } from './cdn-base-slot';

/**
 * TTL for cached portal discovery lists (seconds).
 *
 * Matched to `PUBLIC_CONTENT_CACHE_TTL` so the rails on one landing page cannot
 * drift apart in age — a portals rail fresher than the catalogue it sits beside
 * is a confusing surface to debug. THE TWO MUST MOVE TOGETHER; raising one alone
 * reintroduces exactly that drift. CDN `Cache-Control` is tighter (60s) to bound
 * edge drift, same as the public content routes.
 *
 * Both raised 300 -> 7200 on 2026-09-07. The measurement and the safety argument
 * live on `PUBLIC_CONTENT_CACHE_TTL` in `public-cache.ts`; the short version is
 * that overnight readers arrived 26–80 min apart (median ~53), so a 5 minute slot
 * never survived to serve the next one and even 30 min would have covered under
 * half the observed gaps.
 */
const PUBLIC_JOURNEYS_CACHE_TTL = 7200;

/*
 * THE CDN `Cache-Control` FOR THE PORTAL READS NO LONGER LIVES HERE.
 *
 * This module used to export `PUBLIC_JOURNEYS_CACHE_CONTROL` (a hand-typed
 * `'public, max-age=60, s-maxage=60'`) plus `isPublicPortalRead` over a
 * `PUBLIC_PORTAL_READ_PATHS` set of two absolute pathnames, which a
 * `app.use('*')` in `journeys.ts` consulted after `await next()`. All three are
 * gone: each route now declares `cache` / `variesBySession` on its own
 * `procedure()` policy and `procedure()` emits `CACHE_PRESETS[…]` centrally.
 *
 * Deleted rather than kept as a re-export, on purpose. The allow-list was a
 * second description of each route's security posture, living in a different
 * file from the route and spelled with the `/api/journeys` mount prefix baked
 * in; the header string was a third copy of a value `@codex/constants` now owns.
 * Two of the three drift silently, and the drift is a data leak — a shared cache
 * keys on URL and NEVER on Cookie. `journeys.ts`'s module comment carries the
 * argument the allow-list docstring made, at the place a route author reads it.
 *
 * What remains here is the KV cache-aside layer (version keys, data slots, the
 * write-side bump). That is a DIFFERENT cache from the CDN header and keeps its
 * own contract — see the module docstring above.
 */

/**
 * The shape of a cached `JourneyCardView`. The slot holds the cards as the
 * service built them, so a field added to the card must move this on, or a
 * slot written before the deploy serves cards without it for the whole TTL.
 * v2: `includedInTierIds` and `categorySlugs` (Codex-4mxee.3.4).
 * v3: `planPrice`.
 */
const PUBLISHED_JOURNEYS_SHAPE_VERSION = 'v3';

/**
 * Builds the per-variant cache `type` suffix for the portal discovery list.
 *
 * `featured` and `limit` both select a strict subset, so each distinct pair must
 * occupy its own data slot under the shared org version key. `featured` is the
 * dimension that matters most: the landing page reads the list TWICE in one
 * render — once `featured: true` for Editor's picks and once unfiltered for the
 * portals rail — so a key omitting it would have the two rails serving each
 * other's rows (the exact latent bug `buildPublicContentCacheType` records for
 * content's `featured`).
 *
 * `cdnBase` is the base the cards' cover URLs are built with. Keyed on it, a
 * fixed binding shows on the next read, not after the TTL (`cdnBaseSlot`,
 * Codex-yjyju). It is required, though it may be undefined: a caller that
 * leaves it out is a compile error, not a slot that freezes the URLs again.
 */
export function buildPublishedJourneysCacheType(
  query: { featured?: boolean | null; limit?: number | null },
  cdnBase: string | undefined
): string {
  return `journeys:published:${PUBLISHED_JOURNEYS_SHAPE_VERSION}:${
    query.featured ? 'featured' : 'all'
  }:${query.limit ?? 'default'}:${cdnBaseSlot(cdnBase)}`;
}

/**
 * Cache-aside wrapper for the public portal discovery list
 * (`GET /api/journeys/published`).
 *
 * The fetcher is handed the `cdnBase` the slot is keyed on, so the URLs it
 * builds and the slot they land in come from one value and cannot disagree.
 */
export async function getCachedPublishedJourneys<T>(
  cache: VersionedCache,
  orgId: string,
  query: { featured?: boolean | null; limit?: number | null },
  cdnBase: string | undefined,
  fetcher: (cdnBase: string | undefined) => Promise<T>,
  opts: { ttl?: number } = {}
): Promise<T> {
  return cache.get(
    CacheType.COLLECTION_ORG_JOURNEYS(orgId),
    buildPublishedJourneysCacheType(query, cdnBase),
    () => fetcher(cdnBase),
    { ttl: opts.ttl ?? PUBLIC_JOURNEYS_CACHE_TTL }
  );
}

/**
 * Cache-aside wrapper for the practices of the published portals, by name
 * (`GET /api/journeys/published/practice-names`). On the portals' own version
 * key: a curriculum save moves it, and so does a practice that is renamed,
 * published or taken down (`bumpOrgContentVersion` carries this key).
 */
export function getCachedPortalPracticeNames<T>(
  cache: VersionedCache,
  orgId: string,
  fetcher: () => Promise<T>
): Promise<T> {
  return cache.get(
    CacheType.COLLECTION_ORG_JOURNEYS(orgId),
    'journeys:practice-names:v1',
    fetcher,
    { ttl: PUBLIC_JOURNEYS_CACHE_TTL }
  );
}

/**
 * Cache-aside wrapper for the published-COURSE card list
 * (`GET /api/journeys/courses`, the /explore portals rail).
 *
 * A different projection of the same rows as `getCachedPublishedJourneys`
 * (`CourseCardSummary` vs `JourneyCardView`), so it takes its own data slot but
 * deliberately shares the org version key — one write-side bump stales the
 * landing rails and the explore rail together. Unifying the two endpoints is a
 * separate concern; sharing the key means they can never disagree about
 * freshness in the meantime.
 *
 * Keyed on `cdnBase`, and hands it to the fetcher, as
 * {@link getCachedPublishedJourneys} does.
 */
export async function getCachedPublishedCourses<T>(
  cache: VersionedCache,
  orgId: string,
  cdnBase: string | undefined,
  fetcher: (cdnBase: string | undefined) => Promise<T>,
  opts: { ttl?: number } = {}
): Promise<T> {
  return cache.get(
    CacheType.COLLECTION_ORG_JOURNEYS(orgId),
    `journeys:courses:published:${cdnBaseSlot(cdnBase)}`,
    () => fetcher(cdnBase),
    { ttl: opts.ttl ?? PUBLIC_JOURNEYS_CACHE_TTL }
  );
}

/**
 * The shape of a cached `JourneyCoursePage`, the sales page's shell. As
 * {@link PUBLISHED_JOURNEYS_SHAPE_VERSION}: a field added to the envelope
 * moves this on, or a slot written before the deploy serves the old shape
 * for the whole TTL.
 */
const COURSE_PAGE_SHAPE_VERSION = 'v1';

/**
 * The cache `type` for one sales page's shell: its org-scoped landing-page
 * slug (`[a-z0-9-]`, so it cannot run into the next segment) and the CDN base
 * its stills were resolved against (`cdnBaseSlot`, Codex-yjyju).
 */
export function buildCoursePageCacheType(
  slug: string,
  cdnBase: string | undefined
): string {
  return `journeys:page:${COURSE_PAGE_SHAPE_VERSION}:${slug}:${cdnBaseSlot(cdnBase)}`;
}

/**
 * Cache-aside wrapper for the PUBLISHED sales page's shell
 * (`GET /api/journeys/pages/by-slug`, Codex-4mxee.10.18).
 *
 * Every viewer's answer: `getCoursePage` takes no user, only the org, the
 * slug and the env-owned CDN base. It shares the org's journeys version key,
 * so each write that changes the shell stales it with one bump: the page
 * save (sections, design, SEO, title, slug, publish and unpublish, and the
 * course fields it carries), the offer, the cover and hero stills, the sell
 * films, the curriculum, a content write (`bumpOrgContentVersion` carries
 * this key), a member leaving, and a stage's file going ready, deleted or
 * restored.
 *
 * A missing page (`null`) is never stored: `VersionedCache` writes no null
 * slot, so an unpublished or unknown slug reads the database each time.
 * The studio's draft preview (`getCoursePagePreview`) never comes here.
 */
export async function getCachedCoursePage<T>(
  cache: VersionedCache,
  orgId: string,
  slug: string,
  cdnBase: string | undefined,
  fetcher: (cdnBase: string | undefined) => Promise<T>,
  opts: { ttl?: number } = {}
): Promise<T> {
  return cache.get(
    CacheType.COLLECTION_ORG_JOURNEYS(orgId),
    buildCoursePageCacheType(slug, cdnBase),
    () => fetcher(cdnBase),
    { ttl: opts.ttl ?? PUBLIC_JOURNEYS_CACHE_TTL }
  );
}
