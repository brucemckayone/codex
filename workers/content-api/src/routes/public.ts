/**
 * Public Content Endpoints
 *
 * Unauthenticated endpoints for browsing published content.
 *
 * Endpoints:
 * - GET /api/content/public - List published content for an organization or a creator (requires orgId, creatorId or slug)
 * - GET /api/content/public/discover - Browse all published content platform-wide (discover page)
 * - GET /api/content/public/share/:kind/:id/:name.jpg - The picture of a shared link
 */

import { CacheType, logCacheStats, VersionedCache } from '@codex/cache';
import {
  discoverContentQuerySchema,
  publicContentQuerySchema,
} from '@codex/content';
import type { HonoEnv } from '@codex/shared-types';
import {
  contentTypeEnum,
  emailLogoParamsSchema,
  orgIdQuerySchema,
  sharePictureParamsSchema,
  z,
} from '@codex/validation';
import {
  cachedRead,
  FileResult,
  PaginatedResult,
  procedure,
} from '@codex/worker-utils';
import { Hono } from 'hono';
import { resolveCategoryCoverUrl } from './category-cover-url';
import { warnOnMissingCdnBase } from './cdn-base-slot';
import {
  buildPublicTopicsCacheType,
  getCachedPublicContent,
  shouldCachePublicContentQuery,
} from './public-cache';
import { resolveR2PublicBases, toPublicItems } from './r2-public-urls';
import { pieceSharePath, sharePathOf } from './share-path';

/**
 * TTL for the public topic-categories list (seconds). Invalidated on category
 * mutation AND content-api's content publish/unpublish/delete, so this is a
 * safety net — which is precisely why it can be long. (admin-api's
 * publish/unpublish/delete overrides do not bump it yet: Codex-stc7a.)
 *
 * Raised 300 -> 7200 on 2026-09-07 alongside the content and portal rails; see
 * `PUBLIC_CONTENT_CACHE_TTL` for the production measurement (overnight readers
 * 26–80 min apart, median ~53, so a 5 minute slot never survived to serve the
 * next one). The topic list is the SLOWEST-changing of the three: it only shifts
 * when a category gains or loses its last published item.
 */
const PUBLIC_CATEGORIES_CACHE_TTL = 7200;

// Lowercased: the id keys the topics cache, which org delete invalidates under
// the lowercase DB id (see orgIdQuerySchema). `contentType` (Codex-4mxee.3.5)
// narrows the topics and their counts to one kind of piece.
const publicCategoriesQuerySchema = z.object({
  orgId: orgIdQuerySchema,
  contentType: contentTypeEnum.optional(),
});

const app = new Hono<HonoEnv>();

/**
 * WHY EVERY ROUTE BELOW DECLARES `cache: 'public'` RATHER THAN THIS ROUTER
 * CARRYING AN `app.use('*')`.
 *
 * There used to be one here, setting `public, max-age=60, s-maxage=60` after
 * `await next()`. It emitted the right bytes and was safe on THIS router (every
 * route is `auth: 'none'`), but it was safe by coincidence of the file's current
 * contents: the next `auth: 'required'` route added to `public.ts` would have
 * been stamped publicly cacheable on the way out, and shared caches key on URL
 * and NEVER on Cookie. `policy.cache` moves the decision onto the route that
 * knows the answer, and `procedure()` emits the header centrally
 * (`resolveCacheControl`), defaulting an undeclared route to `private`. There is
 * no wildcard mount left to mis-scope, and the preset strings live in one place
 * (`CACHE_PRESETS` in `@codex/constants`) instead of being retyped per router.
 *
 * THE 60s IN THAT PRESET IS BOUNDED BY THE INVALIDATION MECHANISM, NOT BY THE
 * HIT RATE — the argument the deleted docstring carried, and it still applies to
 * exactly these routes. Content freshness here is event-driven: a publish bumps
 * one KV version and every `VersionedCache` entry for the org stales at once
 * (`public-cache.ts` holds that contract). No such event can reach a CDN or a
 * browser — an HTTP cache only expires on the clock — so a shared-cache window
 * is a window during which a publish is INVISIBLE, and it must not outlive the
 * mechanism that is supposed to make the publish visible. 60s is the value this
 * router chose on those grounds and the value `CACHE_PRESETS.public` now carries
 * platform-wide.
 */

/**
 * GET /api/content/public
 * List published content for an organization, or for one creator across
 * every org they publish in and their personal space (requires orgId,
 * creatorId or slug). The creator form backs their public profile
 * (Codex-osuqt).
 *
 * Security: Public endpoint, API rate limit. Schema enforces an org, creator
 * or slug scope.
 * Cache: `public` — the body is a PUBLISHED catalogue page, identical
 * for every viewer (no session is read; `auth: 'none'` means none is even
 * resolved), so any shared cache may serve one visitor's copy to the next. 60s
 * browser + CDN, bounded by the KV invalidation window above. A query naming a
 * creator is never KV-cached (`shouldCachePublicContentQuery` skips it), so
 * its 60s CDN window is its only cache, as for /discover, and a publish shows
 * on the profile within 60s. The docstring
 * used to say "5 minute public cache"; the header it sat over has emitted 60s
 * since the KV layer's event-driven invalidation landed, and now says so.
 * @returns {PublicContentListResponse}
 */
app.get(
  '/',
  procedure({
    policy: { auth: 'none', rateLimit: 'api', cache: 'public' },
    input: { query: publicContentQuerySchema },
    handler: async (ctx) => {
      const { orgId } = ctx.input.query;

      // Returns a PLAIN `{ items, pagination }`, NOT a PaginatedResult.
      //
      // Codex-e32xz: this fetcher used to build the `PaginatedResult` itself and
      // hand it straight to `cache.get`, which round-trips it through
      // JSON.stringify/parse. A cache HIT therefore returned a plain object,
      // `procedure()`'s `result instanceof PaginatedResult` check failed, and
      // the list envelope silently degraded to `{ data: { items, pagination } }`
      // — breaking every client of this endpoint. It was invisible only because
      // the data slot never landed, so there was never a hit. Cache the plain
      // shape and re-wrap AFTER the cache, exactly as
      // `organization-api /public/:slug/creators` already does.
      //
      // The cache holds the narrowed ROWS, and the wire items are built after
      // it: a URL built inside the fetcher froze a missing CDN base into the
      // slot as a null poster for its whole TTL, warned about only on a miss.
      const fetchContent = async () => {
        const result = await ctx.services.content.listPublic(ctx.input.query);
        return { items: result.items, pagination: result.pagination };
      };
      // One piece by its slug is its own page's read, and says which picture a
      // link to it shows. A list does not: nothing shares from one.
      const toWire = (rows: Awaited<ReturnType<typeof fetchContent>>) => {
        const bases = resolveR2PublicBases(ctx.env);
        const items = toPublicItems(rows.items, bases, ctx.obs);
        return new PaginatedResult(
          ctx.input.query.slug
            ? items.map((item, i) => ({
                ...item,
                sharePath: rows.items[i]
                  ? pieceSharePath(rows.items[i], bases.assets)
                  : null,
              }))
            : items,
          rows.pagination
        );
      };

      // KV cache-aside for org-scoped browse queries only.
      // getCachedPublicContent keys every filter combo under a shared
      // version (COLLECTION_ORG_CONTENT(orgId)) so one publish-side
      // invalidate stales them all. See public-cache.ts.
      if (
        orgId &&
        shouldCachePublicContentQuery(ctx.input.query) &&
        ctx.env.CACHE_KV
      ) {
        // `waitUntil` is REQUIRED on a read path (Codex-e32xz) — without it the
        // data-slot put is cancelled when the response returns.
        //
        // This site keeps its own construction rather than moving to
        // `cachedRead`: `getCachedPublicContent` takes a CACHE deliberately, so
        // that its id/type contract can be asserted directly in
        // public-cache.test.ts, and that contract is the fix for a real
        // fragmentation bug (see the module comment there). Re-shaping it around
        // a ctx would rewrite those assertions to prove less. So `obs` is passed
        // here and the stats emitted after the read instead.
        const cache = new VersionedCache({
          kv: ctx.env.CACHE_KV,
          waitUntil: (p) => ctx.executionCtx.waitUntil(p),
          obs: ctx.obs,
        });
        const cached = await getCachedPublicContent(
          cache,
          orgId,
          ctx.input.query,
          fetchContent
        );
        if (ctx.obs) {
          logCacheStats(cache, ctx.obs, { cacheType: 'public:content' });
        }
        return toWire(cached);
      }

      return toWire(await fetchContent());
    },
  })
);

/**
 * GET /api/content/public/categories?orgId=&contentType=
 * List an org's published topic categories for the landing "Browse by topic".
 *
 * Returns ORG-space categories that have ≥1 published content item, ordered by
 * the curator's `sortOrder`, each with its published `contentCount`. Raw R2
 * cover keys are never exposed — the md variant is resolved to a CDN URL.
 *
 * Security: Public endpoint, API rate limit. Requires orgId.
 * Cache: KV cache-aside under CATEGORIES(orgId) — invalidated on category
 * mutation, on content-api's content publish/unpublish/delete/edit, AND on a
 * course curriculum save, which flips `courseOnly` (all change the
 * ≥1-published set and the counts). admin-api's publish/unpublish/delete
 * overrides do not bump it yet (Codex-stc7a). The slot holds each category's
 * cover KEY
 * and the URL is built after the read, as the content list does (`toWire`), so
 * a fixed CDN base shows on the next request instead of after the TTL
 * (Codex-yjyju). CDN `Cache-Control` is `cache: 'public'` on the policy — the
 * taxonomy is org chrome, identical for every viewer.
 *
 * The slot's version suffix is the shape of the cached value. `v2` holds keys
 * instead of `public:topics`'s finished URLs; `v3` adds `contentCount`, so a
 * 2h-old `v2` row with no counts is never read; `v4` adds `leadIn`, likewise. Bump the SLOT, not
 * `CacheType.CATEGORIES`: the slot is part of the data key only, while every
 * invalidation (here, organization-api's org delete, worker-utils' member
 * departure) bumps the version under the CATEGORIES id. The workers deploy one
 * at a time, so renaming that id would leave a not-yet-deployed worker bumping
 * a version this route no longer reads.
 */
app.get(
  '/categories',
  procedure({
    policy: { auth: 'none', rateLimit: 'api', cache: 'public' },
    input: { query: publicCategoriesQuerySchema },
    handler: async (ctx) => {
      const { orgId, contentType } = ctx.input.query;

      const fetchCategories = async () => {
        const rows = await ctx.services.categories.listPublicForOrg(orgId, {
          contentType,
        });
        return rows.map((row) => ({
          id: row.id,
          name: row.name,
          slug: row.slug,
          description: row.description,
          leadIn: row.leadIn,
          icon: row.icon,
          sortOrder: row.sortOrder,
          coverImageKey: row.coverImageKey,
          contentCount: row.contentCount,
        }));
      };

      const categories = await cachedRead(
        ctx,
        CacheType.CATEGORIES(orgId),
        buildPublicTopicsCacheType(contentType),
        fetchCategories,
        { ttl: PUBLIC_CATEGORIES_CACHE_TTL }
      );

      // ASSETS base only, deliberately: a category cover is an uploaded image
      // in the public assets bucket, never a media-bucket key. Nothing here
      // needs `resolveR2PublicBases`.
      const r2Base = ctx.env.R2_PUBLIC_URL_BASE;
      if (categories.some((category) => category.coverImageKey)) {
        warnOnMissingCdnBase(r2Base, ctx.obs, 'public:topics');
      }
      // Never expose the raw R2 key — resolve the md variant to a CDN URL.
      return categories.map(({ coverImageKey, ...category }) => ({
        ...category,
        coverImageUrl: resolveCategoryCoverUrl(coverImageKey, r2Base),
        sharePath: sharePathOf('topic', category.id, coverImageKey),
      }));
    },
  })
);

/**
 * GET /api/content/public/discover
 * Browse all published content platform-wide (discover page)
 *
 * Security: Public endpoint, API rate limit. No org scoping — intentionally platform-wide.
 * Cache: `public` — platform-wide published content, no viewer input of any
 * kind, so the body is shared by construction. NOT KV-cached (unlike `/` above,
 * which keys on orgId): the 60s CDN window is this route's only cache, and it
 * is the same 60s bound for the same reason.
 * @returns {PublicContentListResponse}
 */
app.get(
  '/discover',
  procedure({
    policy: { auth: 'none', rateLimit: 'api', cache: 'public' },
    input: { query: discoverContentQuerySchema },
    handler: async (ctx) => {
      const result = await ctx.services.content.listPublic(ctx.input.query);
      return new PaginatedResult(
        toPublicItems(result.items, resolveR2PublicBases(ctx.env), ctx.obs),
        result.pagination
      );
    },
  })
);

/**
 * GET /api/content/public/share/:kind/:id/:name.jpg
 * The picture a link to a piece, a portal or a topic shows, as a JPEG.
 *
 * Asked for by the readers of chat and social apps, which not all read WebP,
 * and once by our own share drawer, so that it is made before the link is sent.
 * Made on the first asking and kept beside the picture
 * (`ImageProcessingService.sharePicture`).
 *
 * Security: Public endpoint, API rate limit, by address: it is asked for here
 * and not through the space's own site, where a worker cannot tell who asks.
 * What is public goes by the thing's own page; anything else is a 404.
 * Cache: a year where the address names the picture (`FileResult`'s `keep`), an
 * hour where it cannot. The policy declares no shared preset on purpose: one
 * would read the row over the cached database connection, and a picture changed
 * a moment ago would be a 404 at its new address.
 */
app.get(
  '/share/:kind/:id/:file',
  procedure({
    policy: { auth: 'none', rateLimit: 'api' },
    input: { params: sharePictureParamsSchema },
    handler: async (ctx) => {
      const { kind, id, file } = ctx.input.params;
      const { body, lasting } = await ctx.services.imageProcessing.sharePicture(
        kind,
        id,
        file
      );
      return new FileResult(body, {
        contentType: 'image/jpeg',
        keep: lasting ? 'year' : 'hour',
      });
    },
  })
);

/**
 * GET /api/content/public/email-logo/:id/:version.png
 * A space's logo as its emails show it: a small PNG, whatever was uploaded.
 * Asked for by mail programs and the services that fetch pictures for them.
 *
 * It goes by the space's id and nothing else: no address is taken. The version
 * makes a new logo a new address (`emailLogoPath`) and is not read. Whatever it
 * says, the answer is the logo the space has now, so it is kept for an hour.
 *
 * Security: Public endpoint, API rate limit. A space without a logo, and one
 * whose logo no small copy can be made of, is a 404.
 */
app.get(
  '/email-logo/:id/:file',
  procedure({
    policy: { auth: 'none', rateLimit: 'api' },
    input: { params: emailLogoParamsSchema },
    handler: async (ctx) =>
      new FileResult(
        await ctx.services.imageProcessing.emailLogo(ctx.input.params.id),
        { contentType: 'image/png', keep: 'hour' }
      ),
  })
);

export default app;
