import { z } from 'zod';
import { publicContentSlugSchema } from '../content/content-schemas';
import {
  nonNegativeIntSchema,
  positiveIntSchema,
  userIdSchema,
  uuidSchema,
} from '../primitives';
import { paginationSchema } from '../shared/pagination-schema';
import { createSearchQuerySchema } from '../shared/search-schema';
import { hlsVariantPathSchema, hlsVariantSchema } from './transcoding';

/**
 * Validation schemas for content access endpoints
 *
 * Design principles:
 * - Pure validation (no DB dependency)
 * - Clear error messages for API responses
 * - Sensible defaults (10 minute expiry, page 1, limit 20)
 * - Bounds checking (expiry: 5 minutes to 2 hours, page max 1000)
 * - Imperative error message pattern: "Must be..."
 */

export const getStreamingUrlSchema = z.object({
  contentId: uuidSchema,
  expirySeconds: z
    .number()
    .int('Must be a whole number')
    .min(300, 'Must be at least 5 minutes (300 seconds)')
    .max(7200, 'Must be 2 hours or less (7200 seconds)')
    .optional()
    .default(600), // 10 min default — mirrors DEFAULT_STREAMING_URL_TTL_SECONDS
  // in @codex/access/ContentAccessService. Bounds post-revocation exposure:
  // presigned URLs cannot be invalidated once issued, so this is the maximum
  // window during which a cancelled/revoked user can still stream.
});

/**
 * Query for GET /api/access/content/:id/stream. `include=body` also returns the
 * content's body once access is granted (a row never released is granted to no
 * one, Codex-nacky): the body source for an entitled reader of a gated piece
 * (Codex-039vo). The detail pages send it; the player's URL refreshes do not,
 * so they never carry a body.
 */
export const streamingUrlQuerySchema = getStreamingUrlSchema
  .pick({ expirySeconds: true })
  .extend({ include: z.literal('body').optional() });

const withdrawnSlugSchema = z.string().min(1).pipe(publicContentSlugSchema);

/**
 * Query for GET /api/access/content/withdrawn (Codex-ov2ii): the detail URL's
 * own key, exactly one of an org piece's `(orgId, slug)` or a personal piece's
 * `(creatorId, slug)`. Both slug keys are unique (per org, and per creator's
 * personal space). Strict, so a request naming both is a 400, never a guess.
 */
export const withdrawnContentQuerySchema = z.union([
  z.object({ orgId: uuidSchema, slug: withdrawnSlugSchema }).strict(),
  z.object({ creatorId: userIdSchema, slug: withdrawnSlugSchema }).strict(),
]);

export type WithdrawnContentQuery = z.infer<typeof withdrawnContentQuerySchema>;

export const savePlaybackProgressSchema = z.object({
  contentId: uuidSchema,
  positionSeconds: nonNegativeIntSchema,
  durationSeconds: positiveIntSchema,
  completed: z.boolean().optional().default(false),
  /**
   * How often this piece had been started again, as far as the browser knows
   * (`video_playback.restarts`): 0 until the server has told it otherwise. A
   * save from before the last restart is not kept. An older page leaves it
   * out, and its save is kept.
   */
  restarts: nonNegativeIntSchema.optional(),
});

/**
 * Undo "Mark as finished" (Codex-4mxee.10.6; prototype H's Undo, kit/app.js
 * `data-ct-undo`): the person's progress row as it was before, from the card
 * that showed it. `updatedAt` is that row's own, so the piece takes its place
 * in Continue again; the service only moves a row back in time, never on.
 */
export const unfinishPlaybackSchema = z.object({
  contentId: uuidSchema,
  positionSeconds: nonNegativeIntSchema,
  durationSeconds: positiveIntSchema,
  updatedAt: z.string().datetime(),
});

export const getPlaybackProgressSchema = z.object({
  contentId: uuidSchema,
});

/**
 * Query schema for the token-authenticated HLS playlist proxy routes
 * (`GET /content/:id/hls/master.m3u8` and `.../:variant/index.m3u8`).
 *
 * The short-lived HMAC token IS the auth (no session cookie / CORS), so it is
 * required. Kept loose (non-empty string) — structural + signature + expiry
 * validation happens in `verifyHlsToken` (@codex/access), which fails closed
 * to 403, not 400.
 */
export const hlsProxyQuerySchema = z.object({
  token: z.string().min(1, 'Must provide a streaming token'),
});

/**
 * Route-params schema for the HLS variant playlist proxy. `variant` is bounded
 * to the PHYSICAL HLS directory names the transcoder emits into the master
 * playlist (`hlsVariantPathSchema`) so the proxy can never be coerced into
 * building an arbitrary R2 key path.
 *
 * Uses `hlsVariantPathSchema`, NOT the logical `hlsVariantSchema`: audio media
 * has no physical `audio/` directory — the master references bitrate rungs
 * (`128k` / `64k`) directly, so validating against the logical set 403'd all
 * audio playback (the client follows master → `<rung>/index.m3u8`).
 */
export const hlsVariantParamsSchema = z.object({
  id: uuidSchema,
  variant: hlsVariantPathSchema,
});

export type HlsProxyQuery = z.infer<typeof hlsProxyQuerySchema>;
export type HlsVariantParams = z.infer<typeof hlsVariantParamsSchema>;

/**
 * The course sales films a visitor's press can ask for in full (owner P10,
 * "Full film unless it's paid"), named for the slots that hold them: the intro
 * film (`courses.intro_video_media_id`), the practice reel
 * (`preview_video_media_id`) and the guide's clip (`guide_video_media_id`).
 * The hero is not one: its loop plays the preview, muted.
 */
export const SALES_FILMS = ['intro', 'reel', 'guide'] as const;
export const salesFilmSchema = z.enum(SALES_FILMS);
export type SalesFilm = z.infer<typeof salesFilmSchema>;

/**
 * Params of `GET /api/access/courses/:courseId/films/:film/stream`, the public
 * minter of a film's signed full stream. Explicit `courseId`, never a bare
 * `:id`, so the procedure org resolver cannot read it as an org id.
 */
export const courseFilmParamsSchema = z.object({
  courseId: uuidSchema,
  film: salesFilmSchema,
});

/**
 * Query of the same route: the org whose sales page asks. The course must be
 * one of its published courses, or the answer is null.
 */
export const courseFilmQuerySchema = z.object({
  organizationId: uuidSchema,
});

/**
 * Params of the film HLS variant proxy (`/courses/:courseId/films/hls/...`).
 * The token carries the media; `courseId` must match the one it was minted
 * for. `variant` is bounded exactly as {@link hlsVariantParamsSchema}'s is.
 */
export const courseFilmVariantParamsSchema = z.object({
  courseId: uuidSchema,
  variant: hlsVariantPathSchema,
});

export type CourseFilmParams = z.infer<typeof courseFilmParamsSchema>;
export type CourseFilmQuery = z.infer<typeof courseFilmQuerySchema>;
export type CourseFilmVariantParams = z.infer<
  typeof courseFilmVariantParamsSchema
>;

/**
 * Params of the org intro film's minter and master proxy
 * (`/orgs/:organizationId/film/...`, Codex-376dl). The org is the film slot's
 * key: the minter reads the media from its branding, so a caller never names a
 * media item.
 */
export const orgFilmParamsSchema = z.object({
  organizationId: uuidSchema,
});

/**
 * Params of the org film's variant proxy: `organizationId` must match the one
 * the token was minted for, and `variant` is bounded as the course film's is.
 */
export const orgFilmVariantParamsSchema = z.object({
  organizationId: uuidSchema,
  variant: hlsVariantPathSchema,
});

/**
 * Response schema for GET /api/access/content/:id/stream.
 *
 * Mirrors `StreamingUrlResponse` in `@codex/access/types.ts`. Kept here as a
 * Zod schema so route handlers and clients can validate the wire shape
 * without duplicating the variant enum — `readyVariants` reuses
 * `hlsVariantSchema` from the transcoding schema.
 *
 * `readyVariants` is optional: absent when the media item has no transcoding
 * outputs yet (pre-transcode fallback) or for non-media (written) content.
 * When present, clients can surface a manual quality picker over HLS.js's
 * default auto-adaptive behaviour.
 */
export const streamingUrlResponseSchema = z.object({
  streamingUrl: z.string().nullable(),
  waveformUrl: z.string().nullable(),
  expiresAt: z.string(),
  contentType: z.string(),
  readyVariants: z.array(hlsVariantSchema).optional(),
  // Only with `?include=body`, after access is granted (Codex-039vo; a row
  // never released is granted to no one, Codex-nacky). Both or neither: absent means not returned, never "no body".
  body: z
    .object({
      contentBody: z.string().nullable(),
      contentBodyJson: z.record(z.string(), z.unknown()).nullable(),
    })
    .optional(),
});

export type StreamingUrlResponseSchema = z.infer<
  typeof streamingUrlResponseSchema
>;

export const listUserLibrarySchema = paginationSchema.extend({
  organizationId: uuidSchema.optional(),
  filter: z
    .enum(['all', 'in_progress', 'completed', 'not_started'])
    .optional()
    .default('all'),
  sortBy: z.enum(['recent', 'title', 'duration']).optional().default('recent'),
  // Values match DB content.contentType column
  contentType: z
    .enum(['all', 'video', 'audio', 'written'])
    .optional()
    .default('all'),
  accessType: z
    .enum([
      'all',
      'purchased',
      'membership',
      'subscription',
      'free',
      'followers',
    ])
    .optional()
    .default('all'),
  search: createSearchQuerySchema(200).default(''),
});

/**
 * Query for GET /api/access/user/saved, the person's Saved (Codex-4mxee.3.2):
 * a page, newest saved first, optionally one org's pieces only (on an org's
 * site, D1 decision 5).
 */
export const listSavedItemsSchema = paginationSchema.extend({
  organizationId: uuidSchema.optional(),
});

// Type exports
export type GetStreamingUrlInput = z.infer<typeof getStreamingUrlSchema>;
export type SavePlaybackProgressInput = z.infer<
  typeof savePlaybackProgressSchema
>;
export type UnfinishPlaybackInput = z.infer<typeof unfinishPlaybackSchema>;
export type GetPlaybackProgressInput = z.infer<
  typeof getPlaybackProgressSchema
>;
export type ListUserLibraryInput = z.infer<typeof listUserLibrarySchema>;
export type ListSavedItemsInput = z.infer<typeof listSavedItemsSchema>;
