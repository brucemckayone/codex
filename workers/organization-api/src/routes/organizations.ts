/**
 * Organization Management Endpoints
 *
 * RESTful API for managing organizations.
 * All routes require authentication (except public branding and members endpoints).
 *
 * Endpoints:
 * - POST   /api/organizations           - Create organization
 * - GET    /api/organizations/:id       - Get by ID
 * - GET    /api/organizations/slug/:slug - Get by slug
 * - GET    /api/organizations/public/:slug - Get public branding (no auth)
 * - GET    /api/organizations/public/:slug/pricing-questions - Get a space's own pricing questions (no auth)
 * - GET    /api/organizations/public/:slug/creators - Get public creators (no auth)
 * - GET    /api/organizations/public/:slug/members - Get public members (no auth)
 * - PATCH  /api/organizations/:id       - Update organization
 * - GET    /api/organizations           - List with filters
 * - DELETE /api/organizations/:id       - Soft delete
 * - GET    /api/organizations/check-slug/:slug - Check slug availability
 */

import {
  resolveIntroFilm,
  resolveR2PublicBases,
  toPublicIntroFilm,
} from '@codex/access';
import {
  CacheType,
  invalidateOrgPublicCaches,
  VersionedCache,
} from '@codex/cache';
import { BRAND_COLORS, CACHE_TTL } from '@codex/constants';
import { createDbClient, toIso } from '@codex/database';
import type { ObservabilityClient } from '@codex/observability';
import type {
  CreateOrganizationResponse,
  OrganizationBySlugResponse,
  OrganizationResponse,
  UpdateOrganizationResponse,
} from '@codex/organization';
import {
  createOrganizationSchema,
  updateOrganizationSchema,
} from '@codex/organization';
import {
  BrandingSettingsService,
  FeatureSettingsService,
} from '@codex/platform-settings';
import { describeThrown, NotFoundError } from '@codex/service-errors';
import type {
  Bindings,
  CheckSlugResponse,
  HonoEnv,
  PublicBrandingResponse,
} from '@codex/shared-types';
import {
  createSearchQuerySchema,
  createSlugSchema,
  organizationQuerySchema,
  uuidSchema,
} from '@codex/validation';
import {
  cachedRead,
  invalidateOrgSlugCacheEntry,
  PaginatedResult,
  procedure,
  purgeOrgFront,
  writeCreatorMembership,
} from '@codex/worker-utils';
import { Hono } from 'hono';
import { z } from 'zod';

const app = new Hono<HonoEnv>();

/**
 * POST /api/organizations
 * Create new organization
 *
 * Body: CreateOrganizationInput
 * Returns: Organization (201)
 * Security: Authenticated users, API rate limit (100 req/min)
 * @returns {CreateOrganizationResponse}
 */
app.post(
  '/',
  procedure({
    policy: { auth: 'required', roles: ['creator', 'admin', 'platform_owner'] },
    input: { body: createOrganizationSchema },
    successStatus: 201,
    handler: async (ctx): Promise<CreateOrganizationResponse['data']> => {
      const org = await ctx.services.organization.create(
        ctx.input.body,
        ctx.user.id
      );

      // The owner's cached membership row, written before this answers: the
      // creator's first read of the new org must find them its owner, never
      // the database's first moments, which have missed the row
      // (Codex-jko8i). Their row began with the org (`create`).
      // (worker-utils person-standing.ts, Codex-4mxee.10.18 step 12.)
      await writeCreatorMembership(ctx, org.id, {
        role: 'owner',
        joinedAt: toIso(org.createdAt),
      });

      // Dev-only: provision a Cloudflare Custom Domain so the new org's
      // `{slug}.dev.revelations.studio` hostname gets a per-hostname TLS
      // cert + routing binding. Fire-and-forget — org creation must
      // not block on or fail because of Cloudflare API hiccups. No-op
      // outside the deployed `dev` environment.
      ctx.executionCtx.waitUntil(
        ctx.services.devDomain.ensureDevDomain(org.slug)
      );

      return org;
    },
  })
);

/**
 * GET /api/organizations/check-slug/:slug
 * Check if slug is available
 *
 * Returns: { available: boolean } (200)
 * Security: Authenticated users, API rate limit (100 req/min)
 * @returns {CheckSlugResponse}
 */
app.get(
  '/check-slug/:slug',
  procedure({
    policy: { auth: 'required' },
    input: { params: z.object({ slug: createSlugSchema(255) }) },
    handler: async (ctx): Promise<CheckSlugResponse> => {
      const available = await ctx.services.organization.isSlugAvailable(
        ctx.input.params.slug
      );
      return { available };
    },
  })
);

/**
 * GET /api/organizations/slug/:slug
 * Get organization by slug
 *
 * Returns: Organization (200)
 * Security: Authenticated users, API rate limit (100 req/min)
 * @returns {OrganizationBySlugResponse}
 */
app.get(
  '/slug/:slug',
  procedure({
    policy: { auth: 'required' },
    input: { params: z.object({ slug: createSlugSchema(255) }) },
    handler: async (ctx): Promise<OrganizationBySlugResponse['data']> => {
      const organization = await ctx.services.organization.getBySlug(
        ctx.input.params.slug
      );

      if (!organization) {
        throw new NotFoundError('Organization not found', {
          slug: ctx.input.params.slug,
        });
      }

      return organization;
    },
  })
);

/**
 * GET /api/organizations/my-organizations
 * Get current user's organizations
 *
 * Returns: Array of organizations with user's role (200)
 * Security: Authenticated users only
 */
app.get(
  '/my-organizations',
  procedure({
    policy: { auth: 'required' },
    handler: async (ctx) => {
      return await ctx.services.organization.getUserOrganizations(ctx.user.id);
    },
  })
);

/**
 * GET /api/organizations/public/:slug
 * Public branding endpoint - no auth required
 *
 * Returns only public branding fields: { logoUrl, primaryColorHex }
 * Returns: PublicBrandingResponse (200)
 * Security: No auth required, rate limited
 * Cache: `public` — org branding tokens, keyed entirely by the `:slug` in the
 * path. `auth: 'none'` means no session is even resolved, so the body cannot
 * differ between viewers. This route is NOT KV cache-aside (it calls
 * `fetchPublicOrgInfo` directly), so the 60s CDN window is its only cache; the
 * `/info` route below serves the same data through KV on a 4-hour TTL, which
 * is the window this 60s one has to stay inside.
 * @returns {PublicBrandingResponse}
 */
app.get(
  '/public/:slug',
  procedure({
    policy: { auth: 'none', cache: 'public' },
    input: { params: z.object({ slug: createSlugSchema(255) }) },
    handler: async (ctx): Promise<PublicBrandingResponse> => {
      // Use fetchPublicOrgInfo — ctx.services.settings requires org context
      // which is unavailable on public (no-auth) endpoints. Branding only:
      // this uncached route never reads the features or the intro film it
      // would not return.
      const { info } = await fetchPublicOrgInfo(ctx, ctx.input.params.slug, {
        brandingOnly: true,
      });

      return {
        logoUrl: info.logoUrl ?? null,
        primaryColorHex: info.brandColors.primary ?? BRAND_COLORS.DEFAULT_BLUE,
        secondaryColorHex: info.brandColors.secondary ?? null,
        accentColorHex: info.brandColors.accent ?? null,
        backgroundColorHex: info.brandColors.background ?? null,
        fontBody: info.brandFonts.body ?? null,
        fontHeading: info.brandFonts.heading ?? null,
        radiusValue: info.brandRadius ?? 0.5,
        densityValue: info.brandDensity ?? 1,
      };
    },
  })
);

/**
 * Fetch public org identity + branding from DB.
 * Extracted so VersionedCache can use it as a fetcher on cache miss,
 * and it can be called directly when CACHE_KV is unavailable.
 *
 * Branding, features and the intro film are each non-critical: a part whose
 * read fails is answered with its fallback, so the page still draws.
 * `partial` says one did, or that the film had no R2 host to resolve
 * against (`CACHE_TTL.ORG_PUBLIC_INFO_PARTIAL_SECONDS` on why that matters).
 * `brandingOnly` skips the features and the film, for a caller that returns
 * neither (its `enableSubscriptions` is then the fallback, and means nothing).
 */
async function fetchPublicOrgInfo(
  ctx: {
    services: {
      organization: {
        getBySlug(slug: string): Promise<{
          id: string;
          slug: string;
          name: string;
          description: string | null;
        } | null>;
      };
    };
    env: Bindings;
    obs?: Pick<ObservabilityClient, 'warn'>;
  },
  slug: string,
  { brandingOnly = false }: { brandingOnly?: boolean } = {}
) {
  const organization = await ctx.services.organization.getBySlug(slug);

  if (!organization) {
    throw new NotFoundError('Organization not found', { slug });
  }

  // Fetch branding + features in parallel (both need org.id, but are independent).
  // Can't use ctx.services.settings — requires requireOrgMembership
  // which isn't available on this public (no-auth) endpoint.
  const db = createDbClient(ctx.env);
  const svcOpts = {
    db,
    environment: ctx.env.ENVIRONMENT ?? 'development',
    organizationId: organization.id,
  };
  const brandingSvc = new BrandingSettingsService(svcOpts);
  const featureSvc = new FeatureSettingsService(svcOpts);

  // The intro film (Codex-376dl) is read by the same check its minter runs,
  // so the landing never offers a full film the minter would refuse.
  const [brandingResult, featuresResult, introResult] =
    await Promise.allSettled([
      brandingSvc.get(),
      brandingOnly ? null : featureSvc.get(),
      brandingOnly ? null : resolveIntroFilm(db, organization.id),
    ]);

  // Each failed part is served as its fallback below; the answer says so.
  const failed = Object.entries({
    branding: brandingResult,
    features: featuresResult,
    introFilm: introResult,
  }).flatMap(([part, result]) =>
    result.status === 'rejected'
      ? [`${part}: ${describeFailure(result.reason)}`]
      : []
  );
  if (failed.length > 0) {
    ctx.obs?.warn('Public org info served with fallbacks', {
      organizationId: organization.id,
      failed: failed.join('; '),
    });
  }

  type BrandingInfo = {
    logoUrl: string | null;
    primaryColorHex: string;
    secondaryColorHex: string | null;
    accentColorHex: string | null;
    backgroundColorHex: string | null;
    fontBody: string | null;
    fontHeading: string | null;
    radiusValue: number;
    densityValue: number;
    tokenOverrides: string | null;
    darkModeOverrides: string | null;
    darkTokenOverrides: string | null;
    front: string | null;
  };

  const brandingDefaults: BrandingInfo = {
    logoUrl: null,
    primaryColorHex: BRAND_COLORS.DEFAULT_BLUE,
    secondaryColorHex: null,
    accentColorHex: null,
    backgroundColorHex: null,
    fontBody: null,
    fontHeading: null,
    radiusValue: 0.5,
    densityValue: 1,
    tokenOverrides: null,
    darkModeOverrides: null,
    darkTokenOverrides: null,
    front: null,
  };

  let branding: BrandingInfo = brandingDefaults;
  if (brandingResult.status === 'fulfilled') {
    const b = brandingResult.value;
    branding = {
      logoUrl: b.logoUrl ?? null,
      primaryColorHex: b.primaryColorHex ?? BRAND_COLORS.DEFAULT_BLUE,
      secondaryColorHex: b.secondaryColorHex ?? null,
      accentColorHex: b.accentColorHex ?? null,
      backgroundColorHex: b.backgroundColorHex ?? null,
      fontBody: b.fontBody ?? null,
      fontHeading: b.fontHeading ?? null,
      radiusValue: b.radiusValue ?? 0.5,
      densityValue: b.densityValue ?? 1,
      tokenOverrides: b.tokenOverrides ?? null,
      darkModeOverrides: b.darkModeOverrides ?? null,
      darkTokenOverrides: b.darkTokenOverrides ?? null,
      front: b.front ?? null,
    };
  }

  // Non-critical — defaults to true so subscriptions aren't hidden on fetch failure.
  const enableSubscriptions =
    featuresResult.status === 'fulfilled'
      ? (featuresResult.value?.enableSubscriptions ?? true)
      : true;

  // Non-critical too: a failed read draws the hero with no film.
  const introResolution =
    introResult.status === 'fulfilled' ? introResult.value : null;
  const bases = resolveR2PublicBases(ctx.env);
  const baseMissing =
    Boolean(introResolution?.film) && (!bases.assets || !bases.mediaPreview);
  if (baseMissing) {
    // A key with no host to resolve it against draws no poster, or no film
    // at all for a paid one, with nothing on the page to say why. Partial,
    // so a fixed config is not held back by a 4h slot.
    ctx.obs?.warn('r2_public_base.missing', {
      organizationId: organization.id,
      assetsBaseSet: Boolean(bases.assets),
      mediaPreviewBaseSet: Boolean(bases.mediaPreview),
    });
  }
  const introFilm = introResolution
    ? toPublicIntroFilm(introResolution, bases)
    : null;

  const info = {
    id: organization.id,
    slug: organization.slug,
    name: organization.name,
    description: organization.description,
    logoUrl: branding.logoUrl,
    brandColors: {
      primary: branding.primaryColorHex,
      secondary: branding.secondaryColorHex,
      accent: branding.accentColorHex,
      background: branding.backgroundColorHex,
    },
    brandFonts: {
      body: branding.fontBody,
      heading: branding.fontHeading,
    },
    brandRadius: branding.radiusValue,
    brandDensity: branding.densityValue,
    introFilm,
    brandFineTune: {
      // Fine-tune values (text/heading/body weight, shadow scale/color,
      // heading colour, etc.) are stored as keys inside tokenOverrides JSON.
      // The previously broken-out columns were dropped in Codex-g49b4.
      tokenOverrides: branding.tokenOverrides,
      darkModeOverrides: branding.darkModeOverrides,
      darkTokenOverrides: branding.darkTokenOverrides,
    },
    enableSubscriptions,
    // The Front's settings (Codex-4mxee.12.3): its look, words, blocks and
    // uploads, as a JSON string every reader takes through `readFront`.
    front: branding.front,
    // The host the Front's picture and poster keys resolve against (they are
    // stored by key, as `getCoursePage` echoes its own), or null with none.
    mediaBaseUrl: bases.assets ?? null,
  };
  // The answer says whether a part of it is its fallback (Codex-4mxee.13.1):
  // the Front's kept copy is made only from a whole answer, so a missing logo
  // or film is never served to every visitor for the copy's life.
  const partial = failed.length > 0 || baseMissing;
  return { info: { ...info, partial }, partial };
}

/**
 * A failed part, for the log: what failed, never the SQL or its bound params
 * (`describeThrown` names a drizzle error by the driver error under it).
 */
function describeFailure(reason: unknown): string {
  if (reason instanceof Error && !('params' in reason)) {
    // A service wraps a DB failure in a ServiceError whose message is the
    // client's ("An unexpected error occurred"): what failed is its cause.
    if (reason.cause !== undefined) return describeThrown(reason.cause);
    // A ServiceError's class name does not survive the package build's
    // minifier (it logs as "f"); its code does.
    if ('code' in reason && typeof reason.code === 'string') {
      return `${reason.code}: ${reason.message}`;
    }
  }
  return describeThrown(reason);
}

/**
 * GET /api/organizations/public/:slug/info
 * Public org info endpoint - no auth required
 *
 * Returns org identity + branding for the org layout (works without cookies) —
 * "works without cookies" is the same fact `cache: 'public'` states to a CDN.
 * Cached in KV for 4 hours (`CACHE_TTL.ORG_PUBLIC_INFO_SECONDS`); invalidated on branding/settings updates.
 *
 * Cache: `public`. This is the read every org page's layout makes, so it is the
 * single highest-volume beneficiary of a shared cache on the platform, and the
 * 60s CDN window sits well inside the 4-hour KV TTL it fronts — a branding
 * write bumps the KV version immediately and the edge catches up within 60s.
 */
app.get(
  '/public/:slug/info',
  procedure({
    policy: { auth: 'none', cache: 'public' },
    input: { params: z.object({ slug: createSlugSchema(255) }) },
    handler: async (ctx) => {
      const slug = ctx.input.params.slug;

      // KV cache-aside on the org slug — we don't know the orgId yet, and the
      // fetcher resolves slug → org + branding from the DB on a miss.
      //
      // `cachedRead` owns the `CACHE_KV` check, the `waitUntil` that a read path
      // REQUIRES (Codex-e32xz — without it workerd cancels the un-awaited
      // data-slot put and this cache can never hit), the unbound-KV fallback,
      // and the stats emit. This is the busiest cached read on the platform and
      // its key is one of the four data slots live in CACHE_KV_PRODUCTION, so
      // it was also one of the reads the hit ratio could not see.
      //
      // The slot holds `partial` beside the info, so its TTL is priced by
      // what was fetched: a fallback briefly, a whole answer for 4h.
      const { info } = await cachedRead(
        ctx,
        slug,
        CacheType.ORG_CONFIG,
        () => fetchPublicOrgInfo(ctx, slug),
        {
          ttl: ({ partial }) =>
            partial
              ? CACHE_TTL.ORG_PUBLIC_INFO_PARTIAL_SECONDS
              : CACHE_TTL.ORG_PUBLIC_INFO_SECONDS,
        }
      );
      return info;
    },
  })
);

/**
 * GET /api/organizations/public/:slug/stats
 * Public organization statistics - no auth required
 *
 * Returns aggregate statistics for an organization:
 * - Content counts by type (video, audio, written)
 * - Total duration in seconds (from linked media items)
 * - Active creator count
 * - Total views across all published content
 *
 * Designed for hero section display — lightweight, cacheable.
 *
 * Returns: OrganizationPublicStatsResponse (200)
 * Security: No auth required, API rate limited
 * Cache: `public` — aggregate counts over PUBLISHED content, no viewer input
 * beyond the `:slug`. The docstring already called it "lightweight, cacheable";
 * before this change nothing on the wire said so.
 */
app.get(
  '/public/:slug/stats',
  procedure({
    policy: { auth: 'none', rateLimit: 'api', cache: 'public' },
    input: { params: z.object({ slug: createSlugSchema(255) }) },
    handler: async (ctx) => {
      const slug = ctx.input.params.slug;

      return cachedRead(
        ctx,
        slug,
        CacheType.ORG_STATS,
        () => ctx.services.organization.getPublicStats(slug),
        { ttl: CACHE_TTL.ORG_PUBLIC_INFO_SECONDS }
      );
    },
  })
);

/**
 * GET /api/organizations/public/:slug/pricing-questions
 * The questions a space wrote for under its plans - no auth required
 *
 * They were only ever read through the settings, which a buyer may not read,
 * so nobody but the space's team was shown them (Codex-a66cp). This answers
 * them alone: `{ id, question, answer, order }` each, nothing else of the
 * settings. An empty list says the space wrote none; what could not be read is
 * an error, never an empty list.
 *
 * Returns: { questions } (200); a deleted or unknown space is a 404
 * Security: No auth required, API rate limited
 * Cache: `public`, and KV. An error is never kept.
 *
 * BY THE SLUG, NOT THE ID: a save in the studio moves the slug's version before
 * it answers and the id's only afterwards (`invalidateBrandAndCache`), so by
 * the id a creator who saves and looks at once could be shown the old ones.
 */
app.get(
  '/public/:slug/pricing-questions',
  procedure({
    policy: { auth: 'none', rateLimit: 'api', cache: 'public' },
    input: { params: z.object({ slug: createSlugSchema(255) }) },
    handler: async (ctx) => {
      const slug = ctx.input.params.slug;

      return cachedRead(
        ctx,
        slug,
        CacheType.ORG_PRICING_QUESTIONS,
        async () => ({
          questions:
            await ctx.services.organization.getPublicPricingQuestions(slug),
        }),
        { ttl: CACHE_TTL.ORG_PUBLIC_INFO_SECONDS }
      );
    },
  })
);

/**
 * GET /api/organizations/public/:slug/creators
 * Public creators endpoint - no auth required
 *
 * Returns paginated public creator profiles for an organization.
 * Includes name, username, avatar, bio, social links, role, joinedAt,
 * published content count, up to 4 recent published items, and the creator's
 * other orgs.
 * Only active members with owner/admin/creator roles are included.
 * No emails. Each creator's user id is sent as `id`, as on the org's
 * creators page, which keys its cards on it.
 *
 * Query Params:
 * - page: Page number (default: 1, min: 1)
 * - limit: Items per page (default: 20, min: 1, max: 100)
 * - search: Optional text a creator's name or username must contain (the
 *   search palette's, Codex-pd8m1)
 *
 * Returns: PaginatedListResponse<{ id, name, username, avatarUrl, bio, socialLinks, role, joinedAt, contentCount, recentContent, organizations }> (200)
 * Security: No auth required, API rate limited (a direct caller, by IP; a
 * read through apps/web's server hop has no client subject to limit, so
 * /api/search gates a short term itself)
 * Cache: `public` — the published creator roster. `page`, `limit` and `search`
 * ride the QUERY STRING, which a shared cache keys on, so two pages or two
 * searches cannot collide at the edge (the same reason the KV data slot
 * carries `:page:limit`). A shared copy is safe because nothing in the
 * response depends on who is asking: no session is read and every field is
 * public.
 * A search is NOT KV-cached: every typed term would be its own slot, which
 * is why the content lists skip KV for one too.
 */
app.get(
  '/public/:slug/creators',
  procedure({
    policy: { auth: 'none', rateLimit: 'api', cache: 'public' },
    input: {
      params: z.object({ slug: createSlugSchema(255) }),
      query: z
        .object({
          page: z.coerce.number().min(1).default(1),
          limit: z.coerce.number().min(1).max(100).default(20),
          search: createSearchQuerySchema(),
        })
        .optional(),
    },
    handler: async (ctx) => {
      const slug = ctx.input.params.slug;
      const { page, limit, search } = ctx.input.query ?? {
        page: 1,
        limit: 20,
        search: undefined,
      };

      if (search) {
        const result = await ctx.services.organization.getPublicCreators(slug, {
          page,
          limit,
          search,
        });
        return new PaginatedResult(result.items, result.pagination);
      }

      const fetcher = () =>
        ctx.services.organization.getPublicCreators(slug, { page, limit });

      // Its own id, not the slug: a member's profile write invalidates only
      // this list, not the org's config and stats (Codex-kk9nv.9).
      const result = await cachedRead(
        ctx,
        CacheType.COLLECTION_ORG_CREATORS(slug),
        `${CacheType.ORG_CREATORS}:${page}:${limit}`,
        fetcher,
        { ttl: CACHE_TTL.ORG_PUBLIC_INFO_SECONDS }
      );
      return new PaginatedResult(result.items, result.pagination);
    },
  })
);

/**
 * GET /api/organizations/public/:slug/members
 * Public members endpoint - no auth required
 *
 * Returns paginated public member profiles for an organization.
 * Includes name, avatar, role, and joinedAt.
 * Only active members are included (all roles: owner, admin, creator, subscriber, member).
 * No emails or internal user IDs are exposed.
 *
 * Query Params:
 * - page: Page number (default: 1, min: 1)
 * - limit: Items per page (default: 20, min: 1, max: 100)
 * - role: Optional filter by role (owner, admin, creator, subscriber, member)
 *
 * Returns: PaginatedListResponse<{ name, avatarUrl, role, joinedAt }> (200)
 * Security: No auth required, API rate limited
 * Cache: `public` — the same shape as `/creators`, with `page`/`limit`/`role`
 * all in the query string. NOT KV-cached (unlike `/creators`), so the 60s CDN
 * window is this route's only cache; a membership change is visible within it.
 */
app.get(
  '/public/:slug/members',
  procedure({
    policy: { auth: 'none', rateLimit: 'api', cache: 'public' },
    input: {
      params: z.object({ slug: createSlugSchema(255) }),
      query: z
        .object({
          page: z.coerce.number().min(1).default(1),
          limit: z.coerce.number().min(1).max(100).default(20),
          role: z
            .enum(['owner', 'admin', 'creator', 'subscriber', 'member'])
            .optional(),
        })
        .optional(),
    },
    handler: async (ctx) => {
      const result = await ctx.services.organization.getPublicMembers(
        ctx.input.params.slug,
        ctx.input.query ?? { page: 1, limit: 20 }
      );
      return new PaginatedResult(result.items, result.pagination);
    },
  })
);

/**
 * GET /api/organizations/:id
 * Get organization by ID
 *
 * Returns: Organization (200)
 * Security: Authenticated users, API rate limit (100 req/min)
 * @returns {OrganizationResponse}
 */
app.get(
  '/:id',
  procedure({
    policy: { auth: 'required' },
    input: { params: z.object({ id: uuidSchema }) },
    handler: async (ctx): Promise<OrganizationResponse['data']> => {
      const organization = await ctx.services.organization.get(
        ctx.input.params.id
      );

      if (!organization) {
        throw new NotFoundError('Organization not found', {
          organizationId: ctx.input.params.id,
        });
      }

      return organization;
    },
  })
);

/**
 * PATCH /api/organizations/:id
 * Update organization
 *
 * Body: UpdateOrganizationInput
 * Returns: Organization (200)
 * Security: Requires owner/admin role in the organization, API rate limit (100 req/min)
 * @returns {UpdateOrganizationResponse}
 */
app.patch(
  '/:id',
  procedure({
    policy: { auth: 'required', requireOrgManagement: true },
    input: {
      params: z.object({ id: uuidSchema }),
      body: updateOrganizationSchema,
    },
    handler: async (ctx): Promise<UpdateOrganizationResponse['data']> => {
      // Get org before update to detect slug change for cache invalidation
      const existingOrg = await ctx.services.organization.get(
        ctx.input.params.id
      );
      const oldSlug = existingOrg?.slug;

      const updated = await ctx.services.organization.update(
        ctx.input.params.id,
        ctx.input.body
      );

      // The Front shows the org's name and words (Codex-4mxee.13.3): its
      // copy is purged, at the old address too on a rename, which the slugs
      // in hand make one request and no slug read.
      purgeOrgFront(ctx, updated.id, ctx.obs, {
        slugs: oldSlug ? [updated.slug, oldSlug] : [updated.slug],
      });

      // Invalidate VersionedCache for public org info (keyed by slug)
      if (ctx.env.CACHE_KV) {
        const cache = new VersionedCache({
          kv: ctx.env.CACHE_KV,
          waitUntil: (promise) => ctx.executionCtx.waitUntil(promise),
          // The cache logs a failed invalidation only through its own obs.
          obs: ctx.obs,
        });
        const invalidations: Promise<void>[] = [
          invalidateOrgPublicCaches(cache, updated.slug),
        ];
        // If slug changed, also invalidate the old slug's cache
        if (oldSlug && updated.slug !== oldSlug) {
          invalidations.push(invalidateOrgPublicCaches(cache, oldSlug));
        }

        // The `slug -> organization id` cache read by
        // extractOrganizationFromSubdomain on every org-scoped request is
        // stored with a 24h `expirationTtl` (a backstop, not a plan), so a rename
        // must delete both keys or the old
        // subdomain keeps resolving and the new one is never populated
        // (Codex-kgrdp.23 defect 1).
        const slugIdKv = ctx.env.CACHE_KV;
        invalidations.push(invalidateOrgSlugCacheEntry(slugIdKv, updated.slug));
        if (oldSlug && updated.slug !== oldSlug) {
          invalidations.push(invalidateOrgSlugCacheEntry(slugIdKv, oldSlug));
        }

        ctx.executionCtx.waitUntil(Promise.all(invalidations).catch(() => {}));
      }

      // Dev-only: if the slug changed, swap the Cloudflare Custom Domain
      // (delete old hostname binding + create new). No-op outside dev.
      if (oldSlug && updated.slug !== oldSlug) {
        ctx.executionCtx.waitUntil(
          ctx.services.devDomain.renameDevDomain(oldSlug, updated.slug)
        );
      }

      return updated;
    },
  })
);

/**
 * GET /api/organizations
 * List organizations with filters
 *
 * Query params: search, sortBy, sortOrder, page, limit
 * Returns: PaginatedResponse<Organization> (200)
 * Security: Authenticated users, API rate limit (100 req/min)
 * @returns {OrganizationListResponse}
 */
app.get(
  '/',
  procedure({
    policy: { auth: 'required' },
    input: { query: organizationQuerySchema },
    handler: async (ctx) => {
      const { search, sortBy, sortOrder, page, limit } = ctx.input.query;

      const result = await ctx.services.organization.list(
        { search, sortBy, sortOrder },
        { page, limit }
      );
      return new PaginatedResult(result.items, result.pagination);
    },
  })
);

/**
 * DELETE /api/organizations/:id
 * Soft delete organization
 *
 * Returns: 204 No Content
 * Security: Requires owner/admin role in the organization, Strict rate limit (5 req/15min)
 */
app.delete(
  '/:id',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'strict', // 20/min for destructive operations
    },
    input: { params: z.object({ id: uuidSchema }) },
    successStatus: 204,
    handler: async (ctx) => {
      // Get org slug for cache invalidation before deletion
      const org = await ctx.services.organization.get(ctx.input.params.id);

      await ctx.services.organization.delete(ctx.input.params.id);

      // Invalidate slug-keyed VersionedCache for public org info
      if (org) {
        // A deleted org's Front must not go on being served from its copy
        // (Codex-4mxee.13.3).
        purgeOrgFront(ctx, org.id, ctx.obs, { slugs: [org.slug] });
        const invalidations: Promise<unknown>[] = [];
        if (ctx.env.CACHE_KV) {
          const cache = new VersionedCache({
            kv: ctx.env.CACHE_KV,
            waitUntil: (promise) => ctx.executionCtx.waitUntil(promise),
            obs: ctx.obs,
          });
          invalidations.push(invalidateOrgPublicCaches(cache, org.slug));
          // content-api caches the org's public content list and its topics
          // under the org's ID for up to 2h, so a deleted org's catalogue went
          // on being served to direct API clients until then. Bump both so
          // the next read misses and re-reads through a live-org rule (listPublic
          // for the list, listPublicForOrg for the topics), which drops a deleted org.
          invalidations.push(
            cache.invalidate(CacheType.COLLECTION_ORG_CONTENT(org.id)),
            cache.invalidate(CacheType.CATEGORIES(org.id))
          );
          // Drop the `slug -> id` entry too — its 24h TTL is a backstop, far too
          // long to rely on here — so the freed hostname
          // stops resolving from cache (Codex-kgrdp.23 defect 1).
          invalidations.push(
            invalidateOrgSlugCacheEntry(ctx.env.CACHE_KV, org.slug)
          );
        }
        if (invalidations.length > 0) {
          ctx.executionCtx.waitUntil(
            Promise.all(invalidations).catch(() => {})
          );
        }

        // Dev-only: tear down the Cloudflare Custom Domain that was
        // provisioned at org-create time so the hostname is freed up.
        // No-op outside dev.
        ctx.executionCtx.waitUntil(
          ctx.services.devDomain.removeDevDomain(org.slug)
        );
      }

      return null;
    },
  })
);

export default app;
