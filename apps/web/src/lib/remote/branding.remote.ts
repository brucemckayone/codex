/**
 * Branding Remote Functions
 *
 * Server-side functions for organization branding settings.
 * Uses `query()` for cached reads, `form()` for progressive-enhancement mutations,
 * and `command()` for programmatic mutations (logo upload/delete).
 *
 * References:
 * - Pattern: apps/web/src/lib/remote/avatar-upload.remote.ts
 * - Backend: workers/organization-api/src/routes/settings.ts
 * - Validation: packages/validation/src/schemas/settings.ts
 */

import type { BrandingSettingsResponse } from '@codex/shared-types';
import {
  FRONT_POSTER_COLOURS,
  frontJsonSchema,
  HERO_LAYOUTS,
} from '@codex/validation';
import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { command, form, getRequestEvent, query } from '$app/server';
import { FRONT_PICTURE_TYPES } from '$lib/front/front-editor';
import { createServerApi } from '$lib/server/api';
import { invalidateCache } from '$lib/server/cache';
import { forwardClientErrors } from '$lib/server/forward-client-errors';

// ─────────────────────────────────────────────────────────────────────────────
// Branding Settings Query
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Get branding settings for an organization
 *
 * Fetches all settings and extracts the branding section.
 * Requires admin/owner role (enforced by parent layout guard).
 *
 * Usage:
 * ```svelte
 * <script>
 *   const branding = await getBrandingSettings(orgId);
 * </script>
 * ```
 */
export const getBrandingSettings = query(
  z.string().uuid(),
  async (orgId): Promise<BrandingSettingsResponse> => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);

    const settings = await api.org.getSettings(orgId);
    // A missing branding object is a failed read, not a brand still loading:
    // the studio would otherwise sit on its skeletons with nothing to retry.
    if (!settings?.branding) error(502, 'Branding settings were not returned');
    return settings.branding;
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// Branding Schema Helpers
// ─────────────────────────────────────────────────────────────────────────────

// Form-data helpers: input stays as string (compatible with RemoteFormInput)
// while output can be the validated/transformed value.
const hexColorOptional = z.string().pipe(
  z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Invalid hex color')
    .optional()
);

const hexColorNullable = z
  .string()
  .transform((v) => (v === '' ? null : v))
  .pipe(
    z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/, 'Invalid hex color')
      .nullable()
      .optional()
  );

const nullableString = z.string().transform((v) => (v === '' ? null : v));

// ─────────────────────────────────────────────────────────────────────────────
// Update Branding Command (programmatic — for brand editor panel)
// ─────────────────────────────────────────────────────────────────────────────

const updateBrandingCommandSchema = z.object({
  orgId: z.string().uuid(),
  primaryColorHex: hexColorOptional,
  secondaryColorHex: hexColorNullable,
  accentColorHex: hexColorNullable,
  backgroundColorHex: hexColorNullable,
  fontBody: z
    .string()
    .max(50)
    .or(z.literal(''))
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  fontHeading: z
    .string()
    .max(50)
    .or(z.literal(''))
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  radiusValue: z.number().min(0).max(2).optional(),
  densityValue: z.number().min(0.75).max(1.25).optional(),
  // Fine-tune fields — text/heading/body weight, shadow scale/color, heading
  // colour, etc. are all stored as keys inside tokenOverrides JSON. The
  // previously broken-out columns were dropped in Codex-g49b4.
  tokenOverrides: nullableString.optional(), // JSON string of Record<string, string | null>
  // Dark mode overrides
  darkModeOverrides: nullableString.optional(), // JSON string of Partial<ThemeColors>
  // Codex-wwedk: dark-theme tokenOverrides JSON (parallel to tokenOverrides).
  darkTokenOverrides: nullableString.optional(), // JSON string of Record<string, string | null>
  // Hero layout — HERO_LAYOUTS is the single source of truth (@codex/validation).
  heroLayout: z.enum(HERO_LAYOUTS).optional(),
  // The Front's settings ("Your selling page", Codex-4mxee.12.3): a JSON
  // object string, null to clear them; the worker checks it again.
  front: frontJsonSchema,
});

/**
 * Update branding settings programmatically (for brand editor panel).
 *
 * Uses command() instead of form() since the panel submits via JS,
 * not a native <form> submission.
 */
export const updateBrandingCommand = command(
  updateBrandingCommandSchema,
  async ({
    orgId,
    primaryColorHex,
    secondaryColorHex,
    accentColorHex,
    backgroundColorHex,
    fontBody,
    fontHeading,
    radiusValue,
    densityValue,
    tokenOverrides,
    darkModeOverrides,
    darkTokenOverrides,
    heroLayout,
    front,
  }) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);

    // A refused save (a 4xx, e.g. an override the schema refuses) reaches the
    // page with its message, not as an unexpected 500 (Codex-403d3).
    const result = await forwardClientErrors(() =>
      api.org.updateBranding(orgId, {
        primaryColorHex,
        secondaryColorHex,
        accentColorHex,
        backgroundColorHex,
        fontBody,
        fontHeading,
        radiusValue,
        densityValue,
        tokenOverrides,
        darkModeOverrides,
        darkTokenOverrides,
        heroLayout,
        front,
      })
    );

    await invalidateCache(platform, orgId);

    try {
      await getBrandingSettings(orgId).refresh();
    } catch {
      /* non-critical */
    }

    return result;
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// Upload Logo Form
// ─────────────────────────────────────────────────────────────────────────────

const uploadLogoSchema = z.object({
  orgId: z.string().uuid(),
  logo: z
    .instanceof(File)
    .refine(
      (file) =>
        ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(
          file.type
        ),
      'Logo must be PNG, JPEG, WebP, or SVG'
    )
    .refine(
      (file) => file.size <= 5 * 1024 * 1024,
      'File must be less than 5MB'
    ),
});

/**
 * Upload organization logo
 *
 * Uses form() for native FormData submission (File objects cannot be
 * serialized by command()/devalue).
 *
 * Usage:
 * ```svelte
 * <form {...uploadLogoForm} enctype="multipart/form-data">
 *   <input type="hidden" name="orgId" value={orgId} />
 *   <input type="file" name="logo" accept="image/*" />
 *   <button>Upload</button>
 * </form>
 * ```
 */
export const uploadLogoForm = form(
  uploadLogoSchema,
  async ({ orgId, logo }) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);

    try {
      const result = await api.org.uploadLogo(orgId, logo);

      // Invalidate cache so layout picks up the new logo
      await invalidateCache(platform, orgId);

      try {
        await getBrandingSettings(orgId).refresh();
      } catch {
        /* non-critical */
      }

      return { success: true, data: result };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to upload logo',
      };
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// The Front's own picture (Codex-4mxee.12.3)
// ─────────────────────────────────────────────────────────────────────────────

const uploadFrontPictureSchema = z.object({
  orgId: z.string().uuid(),
  picture: z
    .instanceof(File)
    .refine(
      (file) => FRONT_PICTURE_TYPES.includes(file.type),
      'A picture must be PNG, JPEG or WebP'
    )
    .refine(
      (file) => file.size <= 5 * 1024 * 1024,
      'File must be less than 5MB'
    ),
});

/**
 * Upload (or replace) the picture the selling page can stand behind its
 * words. A form, as the logo's is: a File cannot cross a command.
 */
export const uploadFrontPictureForm = form(
  uploadFrontPictureSchema,
  async ({ orgId, picture }) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);
    try {
      await api.org.uploadFrontPicture(orgId, picture);
      await invalidateCache(platform, orgId);
      return { success: true as const };
    } catch (error) {
      return {
        success: false as const,
        error:
          error instanceof Error ? error.message : 'Failed to upload picture',
      };
    }
  }
);

/** One of the poster's drawn files, as a data URL: WebP, at most 2 MB. */
const posterFile = z
  .string()
  .max(2_800_000)
  .regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/);

/** A poster file's data URL as a File, for the multipart body. */
function posterFileOf(dataUrl: string, name: string): File {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return new File([bytes], `${name}.webp`, { type: 'image/webp' });
}

/**
 * The world's poster the studio baked (Codex-4mxee.12.3, D2 figure 6): its
 * two shapes and its share picture, under the colours it was drawn in. A
 * command, with each file as a data URL, because the bake makes them in the
 * browser, not in a form. organization-api decodes and re-encodes each one at
 * its exact size, so only a picture can be stored. One call, the write: the
 * studio re-reads its settings itself (Codex-luo5q).
 */
export const uploadFrontPoster = command(
  z.object({
    orgId: z.string().uuid(),
    colours: z.string().regex(FRONT_POSTER_COLOURS),
    wide: posterFile,
    tall: posterFile,
    share: posterFile,
  }),
  async ({ orgId, colours, wide, tall, share }) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);
    await forwardClientErrors(() =>
      api.org.uploadFrontPoster(orgId, colours, {
        wide: posterFileOf(wide, 'wide'),
        tall: posterFileOf(tall, 'tall'),
        share: posterFileOf(share, 'share'),
      })
    );
    await invalidateCache(platform, orgId);
  }
);

/** Take the selling page's own picture away. */
export const deleteFrontPicture = command(z.string().uuid(), async (orgId) => {
  const { platform, cookies } = getRequestEvent();
  const api = createServerApi(platform, cookies);
  await forwardClientErrors(() => api.org.deleteFrontPicture(orgId));
  await invalidateCache(platform, orgId);
});

// ─────────────────────────────────────────────────────────────────────────────
// Delete Logo Command
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Delete organization logo
 *
 * Uses command() since only an orgId string is sent (devalue-serializable).
 */
export const deleteLogo = command(z.string().uuid(), async (orgId) => {
  const { platform, cookies } = getRequestEvent();
  const api = createServerApi(platform, cookies);

  const result = await api.org.deleteLogo(orgId);

  // Invalidate cache so layout picks up logo removal
  await invalidateCache(platform, orgId);

  try {
    await getBrandingSettings(orgId).refresh();
  } catch {
    /* non-critical */
  }

  return result;
});

// ─────────────────────────────────────────────────────────────────────────────
// Intro Video
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Pick one of the caller's finished videos as the org's intro film
 * (Codex-376dl). The worker refuses audio, unfinished media and a video that
 * is not the caller's; that refusal reaches the studio in the worker's words
 * (`forwardClientErrors`), never as an unexpected error.
 *
 * The studio re-reads `getIntroFilm` itself once this resolves. A refresh
 * HERE would ride in this command's answer, and in SvelteKit a failed one
 * fails the whole command, after the pick was already saved (Codex-luo5q).
 */
export const linkIntroVideo = command(
  z.object({ orgId: z.string().uuid(), mediaItemId: z.string().uuid() }),
  async ({ orgId, mediaItemId }) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);

    const result = await forwardClientErrors(() =>
      api.org.linkIntroVideo(orgId, mediaItemId)
    );
    await invalidateCache(platform, orgId);
    return result;
  }
);

/**
 * The org's intro film as the brand studio shows it (Codex-376dl): what was
 * picked and whether visitors get the whole film, its preview, or none.
 * Read once per change: only finished videos can be picked, so nothing polls.
 */
export const getIntroFilm = query(z.string().uuid(), async (orgId) => {
  const { platform, cookies } = getRequestEvent();
  const api = createServerApi(platform, cookies);
  return api.org.getIntroFilm(orgId);
});

/**
 * Take the org's intro film off its landing page. The media item stays in
 * the creator's library. As {@link linkIntroVideo}: a refusal keeps its
 * words, and the studio re-reads the film itself.
 */
export const unlinkIntroVideo = command(z.string().uuid(), async (orgId) => {
  const { platform, cookies } = getRequestEvent();
  const api = createServerApi(platform, cookies);

  const result = await forwardClientErrors(() =>
    api.org.unlinkIntroVideo(orgId)
  );
  await invalidateCache(platform, orgId);
  return result;
});

// ─────────────────────────────────────────────────────────────────────────────
// Pricing FAQ
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Get pricing FAQ items for an organization.
 * Returns parsed PricingFaqItem[] or null if none configured.
 */
export const getPricingFaq = query(z.string().uuid(), async (orgId) => {
  const { platform, cookies } = getRequestEvent();
  const api = createServerApi(platform, cookies);

  const settings = await api.org.getSettings(orgId);
  const raw = settings?.branding?.pricingFaq;
  if (!raw) return null;

  try {
    return JSON.parse(raw) as import('@codex/validation').PricingFaqItem[];
  } catch {
    return null;
  }
});

/**
 * Update pricing FAQ items for an organization.
 * Pass null to clear the FAQ (pricing page will show defaults).
 */
export const updatePricingFaq = command(
  z.object({
    orgId: z.string().uuid(),
    pricingFaq: z.union([z.literal(null), z.string().min(1)]),
  }),
  async ({ orgId, pricingFaq }) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);

    const result = await api.org.updateBranding(orgId, { pricingFaq });
    await invalidateCache(platform, orgId);

    return result;
  }
);
