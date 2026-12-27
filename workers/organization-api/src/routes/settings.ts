/**
 * Organization Settings Endpoints
 *
 * RESTful API for managing organization platform settings.
 * All routes require organization management permissions.
 *
 * Endpoints:
 * - GET    /api/organizations/:id/settings              - Get all settings
 * - GET    /api/organizations/:id/settings/branding     - Get branding settings
 * - PUT    /api/organizations/:id/settings/branding     - Update branding settings
 * - POST   /api/organizations/:id/settings/branding/logo - Upload logo
 * - DELETE /api/organizations/:id/settings/branding/logo - Delete logo
 * - POST   /api/organizations/:id/settings/branding/front-picture - The Front's picture
 * - DELETE /api/organizations/:id/settings/branding/front-picture - Remove it
 * - POST   /api/organizations/:id/settings/branding/front-poster - The world's poster
 * - GET    /api/organizations/:id/settings/contact      - Get contact settings
 * - PUT    /api/organizations/:id/settings/contact      - Update contact settings
 * - GET    /api/organizations/:id/settings/features     - Get feature settings
 * - PUT    /api/organizations/:id/settings/features     - Update feature settings
 */

import { CacheType, VersionedCache, type WaitUntilFn } from '@codex/cache';
import { createDbClient } from '@codex/database';

import type { ObservabilityClient } from '@codex/observability';
import { InternalServiceError } from '@codex/service-errors';
import type {
  AllSettingsResponse,
  Bindings,
  BrandingSettingsResponse,
  ContactSettingsResponse,
  FeatureSettingsResponse,
  HonoEnv,
  StudioIntroFilm,
} from '@codex/shared-types';
import {
  ALLOWED_LOGO_MIME_TYPES,
  FRONT_POSTER_COLOURS,
  linkIntroVideoSchema,
  MAX_IMAGE_SIZE_BYTES,
  MAX_LOGO_FILE_SIZE_BYTES,
  readFront,
  SUPPORTED_IMAGE_MIME_TYPES,
  updateBrandingSchema,
  updateContactSchema,
  updateFeaturesSchema,
  uuidSchema,
} from '@codex/validation';
import {
  invalidateOrgSlugCache,
  multipartProcedure,
  procedure,
  purgeOrgFront,
} from '@codex/worker-utils';

import { Hono } from 'hono';
import { z } from 'zod';

/**
 * Invalidate the slug-keyed public info cache (read by `/public/:slug/info`)
 * and bump the org-id version key for client staleness detection.
 *
 * Codex-ja9zp: the SLUG-keyed CACHE_KV invalidation runs INLINE (awaited)
 * because that is the key the org layout reads via `/public/:slug/info`.
 * If it stayed in waitUntil, a user reloading fast enough after save would
 * hit the stale pre-save cached branding (the race that made font/color
 * changes appear to "not persist"). The orgId-keyed version bump stays
 * fire-and-forget via waitUntil — clients detect staleness via polling.
 *
 * Caller contract: awaited. Every call site is inside an async procedure
 * handler, so `await invalidateBrandAndCache(...)` blocks the response
 * by ~5–50ms (one DB lookup + one KV write). Acceptable for correctness.
 */
async function invalidateBrandAndCache(
  ctx: {
    env: Bindings;
    executionCtx: { waitUntil: WaitUntilFn };
  },
  orgId: string,
  obs?: ObservabilityClient,
  saved?: { look: boolean }
): Promise<void> {
  try {
    if (!ctx.env.CACHE_KV) return;

    // 1. Synchronous: invalidate the slug-keyed public info cache.
    //    This is the cache that `/public/:slug/info` reads on reload.
    //    R14 (denoise iter-011): use shared `invalidateOrgSlugCache` helper
    //    instead of inlining the slug-resolve + invalidate block.
    const db = createDbClient(ctx.env);
    const cache = new VersionedCache({
      kv: ctx.env.CACHE_KV,
      waitUntil: (promise) => ctx.executionCtx.waitUntil(promise),
      // The cache logs a failed invalidation only through its own obs.
      obs,
    });
    await invalidateOrgSlugCache({ db, cache, orgId, logger: obs });
    // The space's look decides which page draws a portal, and what visitors
    // are given of one is made for that page (`visitorPortalOf`, two hours).
    // Never throws: a failure is logged by the cache.
    if (saved?.look) {
      await cache.invalidate(CacheType.COLLECTION_ORG_JOURNEYS(orgId));
    }

    // 2. Fire-and-forget: bump orgId-keyed version for client staleness polling.
    ctx.executionCtx.waitUntil(
      cache.invalidate(orgId).catch((err: unknown) => {
        obs?.warn(`Background CACHE_KV invalidate failed for org ${orgId}`, {
          orgId,
          error: err instanceof Error ? err.message : String(err),
        });
      })
    );
  } finally {
    // 3. The org's kept Front shows its brand (Codex-4mxee.13.3). Purged in
    //    waitUntil, never awaited, and only once the slug-keyed info is
    //    stale, so the next visit here draws the new brand, not the old.
    //    Also without CACHE_KV, which says nothing about the edge copy.
    purgeOrgFront(ctx, orgId, obs);
  }
}

/**
 * After a Front picture save that reported failure, delete the new upload's
 * files only if the row does not name them, as the stills'
 * `discardUnlessAddressed` does: a save can commit and still report failure
 * (a COMMIT whose reply was lost), and deleting then breaks the picture the
 * row now shows. If the row cannot be read either, the files are kept, and
 * this line is what names them.
 */
async function dropFrontPictureUnlessNamed(
  ctx: {
    services: {
      settings: { getBranding(): Promise<{ front?: string | null }> };
      imageProcessing: { deleteFrontPicture(key: string): Promise<void> };
    };
    obs?: ObservabilityClient;
  },
  key: string
): Promise<void> {
  let named: boolean;
  try {
    named =
      readFront((await ctx.services.settings.getBranding()).front).picture
        ?.key === key;
  } catch (error) {
    ctx.obs?.error(
      'Front picture save failed and its row could not be read; its files are kept',
      { key, error: error instanceof Error ? error.message : String(error) }
    );
    return;
  }
  if (!named) await ctx.services.imageProcessing.deleteFrontPicture(key);
}

const app = new Hono<HonoEnv>();

// Param schema for org ID validation
const orgIdParamSchema = z.object({ id: uuidSchema });

/** The poster's colours, as the web hashes them (`FRONT_POSTER_COLOURS`). */
const frontPosterQuerySchema = z.object({
  colours: z.string().regex(FRONT_POSTER_COLOURS),
});

/** One of the poster's three drawn files: a raster picture, decoded again here. */
const POSTER_FILE = {
  required: true,
  maxSize: MAX_IMAGE_SIZE_BYTES,
  allowedMimeTypes: Array.from(SUPPORTED_IMAGE_MIME_TYPES),
} as const;

// ============================================================================
// GET /api/organizations/:id/settings - Get all settings
// ============================================================================

app.get(
  '/',
  procedure({
    policy: { auth: 'required', requireOrgManagement: true },
    input: { params: orgIdParamSchema },
    handler: async (ctx): Promise<AllSettingsResponse> => {
      return await ctx.services.settings.getAllSettings();
    },
  })
);

// ============================================================================
// Branding Settings Endpoints
// ============================================================================

/**
 * GET /api/organizations/:id/settings/branding
 * Get branding settings (logo URL, primary color)
 */
app.get(
  '/branding',
  procedure({
    policy: { auth: 'required', requireOrgManagement: true },
    input: { params: orgIdParamSchema },
    handler: async (ctx): Promise<BrandingSettingsResponse> => {
      return await ctx.services.settings.getBranding();
    },
  })
);

/**
 * PUT /api/organizations/:id/settings/branding
 * Update branding settings (primary color only - use POST /logo for logo)
 */
app.put(
  '/branding',
  procedure({
    policy: { auth: 'required', requireOrgManagement: true },
    input: {
      params: orgIdParamSchema,
      body: updateBrandingSchema,
    },
    handler: async (ctx): Promise<BrandingSettingsResponse> => {
      const result = await ctx.services.settings.updateBranding(ctx.input.body);

      await invalidateBrandAndCache(ctx, ctx.input.params.id, ctx.obs, {
        look: ctx.input.body.look !== undefined,
      });

      return result;
    },
  })
);

/**
 * POST /api/organizations/:id/settings/branding/logo
 * Upload a new logo (multipart form data)
 *
 * NOTE: This endpoint uses manual handling instead of procedure() because:
 * - Multipart form-data requires access to raw Request.formData()
 * - File objects cannot be validated with Zod schemas
 * - File validation (MIME type, size, magic numbers) happens after parsing
 * We still use mapErrorToResponse() for consistent error handling.
 *
 * Request body: multipart/form-data with 'logo' file field
 * Allowed types: image/png, image/jpeg, image/webp
 * Max size: 5MB
 */

app.post(
  '/branding/logo',
  multipartProcedure({
    policy: { auth: 'required', requireOrgManagement: true },
    input: { params: orgIdParamSchema },
    files: {
      logo: {
        required: true,
        maxSize: MAX_LOGO_FILE_SIZE_BYTES,
        allowedMimeTypes: ALLOWED_LOGO_MIME_TYPES,
      },
    },
    handler: async (ctx) => {
      // Create facade with org context for upload
      // Note: We're dynamically importing to avoid loading heavy dependencies for other routes
      // But for cleaner code with procedure(), we could trust the service registry
      // However, PlatformSettingsFacade is not in standard registry yet?
      // Actually ctx.services.settings IS PlatformSettingsFacade.

      const logoFile = ctx.files.logo; // Typed as ValidatedFile

      const result = await ctx.services.settings.uploadLogo({
        buffer: logoFile.buffer,
        mimeType: logoFile.type,
        size: logoFile.size,
      });

      await invalidateBrandAndCache(ctx, ctx.input.params.id, ctx.obs);

      return result;
    },
  })
);

/**
 * DELETE /api/organizations/:id/settings/branding/logo
 * Delete the current logo
 */
app.delete(
  '/branding/logo',
  procedure({
    policy: { auth: 'required', requireOrgManagement: true },
    input: { params: orgIdParamSchema },
    handler: async (ctx): Promise<BrandingSettingsResponse> => {
      // Check if R2 bucket is configured
      if (!ctx.env.MEDIA_BUCKET) {
        throw new InternalServiceError('Logo operations not configured');
      }
      const result = await ctx.services.settings.deleteLogo();

      await invalidateBrandAndCache(ctx, ctx.input.params.id, ctx.obs);

      return result;
    },
  })
);

// ============================================================================
// The Front's picture and poster (Codex-4mxee.12.3, D2 figures 4 and 6)
// ============================================================================

/**
 * POST /api/organizations/:id/settings/branding/front-picture
 *
 * The Front's own picture, behind or beside its first screen's words and in
 * its share card: four WebP widths and a JPEG for link previews, made as the
 * page builder's pictures are (`ImageProcessingService.processFrontPicture`),
 * under a fresh key per upload. Raster only: an SVG is refused before
 * anything is stored.
 *
 * Who: the org's owners and admins (`requireOrgManagement`, as every brand
 * write). `strict` (20/min), the page builder's image upload's preset; the
 * worker has its `RATE_LIMIT_STRICT` binding.
 *
 * Order: files first, then the row, then the replaced picture's files. A row
 * write that fails deletes the new files; the replaced files go only after
 * the row stops naming them, in `waitUntil`, so the answer never waits on R2.
 *
 * Multipart form: `picture`. Returns the brand settings, `front` carrying the
 * picture's key and size.
 */
app.post(
  '/branding/front-picture',
  multipartProcedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'strict',
    },
    input: { params: orgIdParamSchema },
    files: {
      picture: {
        required: true,
        maxSize: MAX_IMAGE_SIZE_BYTES,
        allowedMimeTypes: Array.from(SUPPORTED_IMAGE_MIME_TYPES),
      },
    },
    handler: async (ctx): Promise<BrandingSettingsResponse> => {
      const orgId = ctx.input.params.id;
      const { picture: upload } = ctx.files;
      const stored = await ctx.services.imageProcessing.processFrontPicture(
        orgId,
        new File([upload.buffer], upload.name, { type: upload.type })
      );

      // The brand's caches go stale on settle: a failed save may have landed.
      try {
        let result: Awaited<
          ReturnType<typeof ctx.services.settings.setFrontPicture>
        >;
        try {
          result = await ctx.services.settings.setFrontPicture({
            key: stored.key,
            w: stored.w,
            h: stored.h,
          });
        } catch (error) {
          await dropFrontPictureUnlessNamed(ctx, stored.key);
          throw error;
        }

        const { replaced } = result;
        if (replaced) {
          ctx.executionCtx.waitUntil(
            ctx.services.imageProcessing.deleteFrontPicture(replaced.key)
          );
        }
        return result.branding;
      } finally {
        await invalidateBrandAndCache(ctx, orgId, ctx.obs);
      }
    },
  })
);

/**
 * DELETE /api/organizations/:id/settings/branding/front-picture
 *
 * Take the Front's picture away; its files are deleted after the row stops
 * naming them. The Front then draws its world, or its words alone.
 */
app.delete(
  '/branding/front-picture',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'strict',
    },
    input: { params: orgIdParamSchema },
    handler: async (ctx): Promise<BrandingSettingsResponse> => {
      // On settle: a clear that reports failure may have landed.
      try {
        const { branding, replaced } =
          await ctx.services.settings.clearFrontPicture();
        if (replaced) {
          ctx.executionCtx.waitUntil(
            ctx.services.imageProcessing.deleteFrontPicture(replaced.key)
          );
        }
        return branding;
      } finally {
        await invalidateBrandAndCache(ctx, ctx.input.params.id, ctx.obs);
      }
    },
  })
);

/**
 * POST /api/organizations/:id/settings/branding/front-poster?colours=<16 hex>
 *
 * The world's poster (D2 decision 2): drawn in the studio's browser from the
 * world it already shows, at its starting moment, in two shapes and the
 * share size. Each file is decoded and re-encoded here at exactly its size
 * (`processFrontPoster`), under one key per set of colours, so what a key
 * holds never changes and a page drawn before a brand change still finds the
 * poster it names. `colours` is the web's hash of the colours it was drawn
 * in; the page uses the poster only while its brand still hashes to it.
 *
 * Who and how often: as the picture.
 *
 * Multipart form: `wide` (720 by 450), `tall` (195 by 422), `share` (1200 by
 * 630).
 */
app.post(
  '/branding/front-poster',
  multipartProcedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'strict',
    },
    input: { params: orgIdParamSchema, query: frontPosterQuerySchema },
    files: {
      wide: POSTER_FILE,
      tall: POSTER_FILE,
      share: POSTER_FILE,
    },
    handler: async (ctx): Promise<BrandingSettingsResponse> => {
      const orgId = ctx.input.params.id;
      const asFile = (f: { buffer: ArrayBuffer; name: string; type: string }) =>
        new File([f.buffer], f.name, { type: f.type });
      const poster = await ctx.services.imageProcessing.processFrontPoster(
        orgId,
        ctx.input.query.colours,
        {
          wide: asFile(ctx.files.wide),
          tall: asFile(ctx.files.tall),
          share: asFile(ctx.files.share),
        }
      );
      // On settle: a save that reports failure may have landed.
      try {
        return await ctx.services.settings.setFrontPoster(poster);
      } finally {
        await invalidateBrandAndCache(ctx, orgId, ctx.obs);
      }
    },
  })
);

// ============================================================================
// Intro Video Endpoints
// ============================================================================

/**
 * POST /api/organizations/:id/settings/branding/intro-video
 * Link a media item as the org's intro film (Codex-376dl): one of the
 * caller's own finished videos, picked in the brand studio.
 */
app.post(
  '/branding/intro-video',
  procedure({
    policy: { auth: 'required', requireOrgManagement: true },
    input: {
      params: orgIdParamSchema,
      body: linkIntroVideoSchema,
    },
    handler: async (ctx): Promise<BrandingSettingsResponse> => {
      const result = await ctx.services.settings.linkIntroVideo(
        ctx.input.body.mediaItemId,
        ctx.user.id
      );

      await invalidateBrandAndCache(ctx, ctx.input.params.id, ctx.obs);

      return result;
    },
  })
);

/**
 * GET /api/organizations/:id/settings/branding/intro-video
 * The intro film as the brand studio shows it: what was picked and which
 * version visitors get (the whole film, its 30-second preview, or none, with
 * why). Null when no film is picked. Read through the access service, by the
 * same check the landing's minter runs, so the two never disagree.
 */
app.get(
  '/branding/intro-video',
  procedure({
    policy: { auth: 'required', requireOrgManagement: true },
    input: { params: orgIdParamSchema },
    handler: async (ctx): Promise<StudioIntroFilm | null> =>
      ctx.services.access.getStudioIntroFilm(ctx.input.params.id),
  })
);

/**
 * DELETE /api/organizations/:id/settings/branding/intro-video
 * Take the intro film off the landing page. The media item stays in the
 * creator's library: it may be used by content too.
 */
app.delete(
  '/branding/intro-video',
  procedure({
    policy: { auth: 'required', requireOrgManagement: true },
    input: { params: orgIdParamSchema },
    handler: async (ctx): Promise<BrandingSettingsResponse> => {
      const result = await ctx.services.settings.unlinkIntroVideo();

      await invalidateBrandAndCache(ctx, ctx.input.params.id, ctx.obs);

      return result;
    },
  })
);

// ============================================================================
// Contact Settings Endpoints
// ============================================================================

/**
 * GET /api/organizations/:id/settings/contact
 * Get contact settings (platform name, support email, contact URL, timezone)
 */
app.get(
  '/contact',
  procedure({
    policy: { auth: 'required', requireOrgManagement: true },
    input: { params: orgIdParamSchema },
    handler: async (ctx): Promise<ContactSettingsResponse> => {
      return await ctx.services.settings.getContact();
    },
  })
);

/**
 * PUT /api/organizations/:id/settings/contact
 * Update contact settings
 */
app.put(
  '/contact',
  procedure({
    policy: { auth: 'required', requireOrgManagement: true },
    input: {
      params: orgIdParamSchema,
      body: updateContactSchema,
    },
    handler: async (ctx): Promise<ContactSettingsResponse> => {
      const result = await ctx.services.settings.updateContact(ctx.input.body);

      // Bump org version for client staleness detection
      if (ctx.env.CACHE_KV) {
        const cache = new VersionedCache({
          kv: ctx.env.CACHE_KV,
          waitUntil: (promise) => ctx.executionCtx.waitUntil(promise),
        });
        const orgId = ctx.input.params.id;
        ctx.executionCtx.waitUntil(
          cache.invalidate(orgId).catch((err: unknown) => {
            ctx.obs?.warn(`Failed to invalidate org cache after PUT /contact`, {
              orgId,
              error: err instanceof Error ? err.message : String(err),
            });
          })
        );
      }

      return result;
    },
  })
);

// ============================================================================
// Feature Settings Endpoints
// ============================================================================

/**
 * GET /api/organizations/:id/settings/features
 * Get feature settings (enable signups, enable purchases)
 */
app.get(
  '/features',
  procedure({
    policy: { auth: 'required', requireOrgManagement: true },
    input: { params: orgIdParamSchema },
    handler: async (ctx): Promise<FeatureSettingsResponse> => {
      return await ctx.services.settings.getFeatures();
    },
  })
);

/**
 * PUT /api/organizations/:id/settings/features
 * Update feature settings
 */
app.put(
  '/features',
  procedure({
    policy: { auth: 'required', requireOrgManagement: true },
    input: {
      params: orgIdParamSchema,
      body: updateFeaturesSchema,
    },
    handler: async (ctx): Promise<FeatureSettingsResponse> => {
      const result = await ctx.services.settings.updateFeatures(ctx.input.body);

      // Bump org version for client staleness detection
      if (ctx.env.CACHE_KV) {
        const cache = new VersionedCache({
          kv: ctx.env.CACHE_KV,
          waitUntil: (promise) => ctx.executionCtx.waitUntil(promise),
        });
        const orgId = ctx.input.params.id;
        ctx.executionCtx.waitUntil(
          cache.invalidate(orgId).catch((err: unknown) => {
            ctx.obs?.warn(
              `Failed to invalidate org cache after PUT /features`,
              {
                orgId,
                error: err instanceof Error ? err.message : String(err),
              }
            );
          })
        );
      }

      return result;
    },
  })
);

export default app;
