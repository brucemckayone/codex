/**
 * Media Management Endpoints
 *
 * RESTful API for managing media items (uploaded videos and audio files).
 * All routes require authentication and enforce creator ownership.
 *
 * Endpoints:
 * - POST   /api/media        - Create media item
 * - GET    /api/media/:id    - Get by ID
 * - PATCH  /api/media/:id    - Update media
 * - GET    /api/media        - List with filters (each item's usage counts)
 * - GET    /api/media/summary - The whole library: count, size, needs attention
 * - GET    /api/media/:id/usage - Where the item is used
 * - GET    /api/media/:id/preview - The owner's own media, signed to play (15 min)
 * - DELETE /api/media/:id    - Soft delete, refused while anything live uses it
 */

import { type MediaPreviewResponse, publicUrl } from '@codex/access';
import {
  AUTH_ROLES,
  FILE_SIZES,
  MEDIA_STATUS,
  SUPPORTED_MEDIA_MIME_TYPES,
} from '@codex/constants';
import type {
  CreateMediaResponse,
  DeleteMediaResponse,
  MediaResponse,
  MediaUsageResponse,
  UpdateMediaResponse,
} from '@codex/content';
import {
  createMediaItemSchema,
  deleteMediaQuerySchema,
  MediaNotFoundError,
  mediaQuerySchema,
  updateMediaItemSchema,
} from '@codex/content';
import { messageForLog } from '@codex/database';
import { workerFetch } from '@codex/security';
import { ConflictError, InternalServiceError } from '@codex/service-errors';
import type { HonoEnv, MediaLibrarySummary } from '@codex/shared-types';
import { createIdParamsSchema, uploadCompleteSchema } from '@codex/validation';
import {
  binaryUploadProcedure,
  bumpOrgJourneysVersion,
  dispatchOrgPublicInvalidation,
  PaginatedResult,
  procedure,
} from '@codex/worker-utils';
import { Hono } from 'hono';
import { triggerFailureReason } from '../transcoding-trigger';

const app = new Hono<HonoEnv>();

/**
 * POST /api/media
 * Create new media item
 *
 * Body: CreateMediaItemInput
 * Returns: MediaItem (201)
 * Security: Creator/Admin only, API rate limit (100 req/min)
 * @returns {CreateMediaResponse}
 */
app.post(
  '/',
  procedure({
    policy: {
      auth: 'required',
      roles: [AUTH_ROLES.CREATOR, AUTH_ROLES.ADMIN],
    },
    input: { body: createMediaItemSchema },
    successStatus: 201,
    handler: async (ctx): Promise<CreateMediaResponse['data']> => {
      return await ctx.services.media.create(ctx.input.body, ctx.user.id);
    },
  })
);

/**
 * GET /api/media/summary
 * The creator's whole library in four numbers (Codex-a6ofh.1.6): the library
 * header ("12 items · 6.4 GB", "5 of 12") and its needs-attention line, which
 * the paged list cannot give because its total is its filter's.
 *
 * Registered ABOVE `/:id`: Hono matches in order, and `/:id` would read
 * "summary" as an id and refuse it as a 400.
 *
 * Returns: MediaLibrarySummary (200)
 * Security: Authenticated users, own media only, API rate limit (100 req/min)
 */
app.get(
  '/summary',
  procedure({
    policy: { auth: 'required' },
    handler: async (ctx): Promise<MediaLibrarySummary> =>
      ctx.services.media.summary(ctx.user.id),
  })
);

/**
 * GET /api/media/:id
 * Get media item by ID
 *
 * Returns: MediaItem (200)
 * Security: Authenticated users, API rate limit (100 req/min)
 * @returns {MediaResponse}
 */
app.get(
  '/:id',
  procedure({
    policy: { auth: 'required' },
    input: { params: createIdParamsSchema() },
    handler: async (ctx): Promise<MediaResponse['data']> => {
      const media = await ctx.services.media.get(
        ctx.input.params.id,
        ctx.user.id
      );
      if (!media) {
        throw new MediaNotFoundError(ctx.input.params.id);
      }
      // The picker shows the chosen item from this read alone (Codex-a6ofh.1.8):
      // its poster resolves as the list rows' do (`publicUrl`, @codex/access).
      return {
        ...media,
        thumbnailUrl: publicUrl(ctx.env.R2_PUBLIC_URL_BASE, media.thumbnailKey),
      };
    },
  })
);

/**
 * GET /api/media/:id/usage
 * Where the media item is used (Codex-6sbn1): what the delete dialog and the
 * library popover draw. Names only uses the caller can already see; counts
 * the rest. Never cached: it is the delete's guard.
 *
 * Returns: MediaUsage (200)
 * Security: Authenticated users, own media only, API rate limit (100 req/min)
 * @returns {MediaUsageResponse}
 */
app.get(
  '/:id/usage',
  procedure({
    policy: { auth: 'required' },
    input: { params: createIdParamsSchema() },
    handler: async (ctx): Promise<MediaUsageResponse['data']> => {
      return await ctx.services.media.getUsage(
        ctx.input.params.id,
        ctx.user.id
      );
    },
  })
);

/**
 * GET /api/media/:id/preview
 * The creator's OWN media, signed for the studio's player (Codex-a6ofh.1.5):
 * the library drawer's and the editor's media card's preview, whatever uses
 * the media, paid content included. The read is creator-scoped, and that is
 * the gate; another creator's item is the same 404 as an unknown id.
 *
 * The URL opens the preview proxies (`/api/access/media/:id/hls/...`) with a
 * 15-minute preview token, which no content or film proxy accepts. `fresh`
 * (`private, no-store`): the body is a credential. Default `api` limit
 * (data-design §1.2).
 *
 * Returns: MediaPreviewResponse (200); 404 not found; 422 not ready
 * Security: Authenticated users, own media only, API rate limit (100 req/min)
 * @returns {MediaPreviewResponse}
 */
app.get(
  '/:id/preview',
  procedure({
    policy: { auth: 'required', cache: 'fresh' },
    input: { params: createIdParamsSchema() },
    handler: async (ctx): Promise<MediaPreviewResponse> =>
      ctx.services.access.getMediaPreviewStream(
        ctx.user.id,
        ctx.input.params.id
      ),
  })
);

/**
 * PATCH /api/media/:id
 * Update media item
 *
 * Body: UpdateMediaItemInput
 * Returns: MediaItem (200)
 * Security: Creator/Admin only, API rate limit (100 req/min)
 *
 * A new title refreshes each org whose intro film the item is: its public
 * info and its Front carry the title (Codex-4mxee.13). The description is on
 * neither.
 * @returns {UpdateMediaResponse}
 */
app.patch(
  '/:id',
  procedure({
    policy: {
      auth: 'required',
      roles: [AUTH_ROLES.CREATOR, AUTH_ROLES.ADMIN],
    },
    input: {
      params: createIdParamsSchema(),
      body: updateMediaItemSchema,
    },
    handler: async (ctx): Promise<UpdateMediaResponse['data']> => {
      const mediaId = ctx.input.params.id;
      const updated = await ctx.services.media.update(
        mediaId,
        ctx.input.body,
        ctx.user.id
      );
      if (ctx.input.body.title !== undefined) {
        // After the edit commits, off the response: the orgs (scoped to the
        // creator, as the edit is), then each one's caches and its purge.
        ctx.background(
          ctx.services.media
            .introFilmOrgs(mediaId, ctx.user.id)
            .then((orgs) => dispatchOrgPublicInvalidation(ctx, orgs, ctx.obs))
            .catch((error: unknown) => {
              ctx.obs?.warn('Intro film orgs not refreshed after its edit', {
                mediaId,
                error: messageForLog(error),
              });
            })
        );
      }
      return updated;
    },
  })
);

/**
 * GET /api/media
 * List media items with filters and pagination
 *
 * Query params: MediaQueryInput
 * Returns: PaginatedResponse<MediaItem> (200)
 * Security: Authenticated users, API rate limit (100 req/min)
 * @returns {MediaListResponse}
 */
app.get(
  '/',
  procedure({
    policy: { auth: 'required' },
    input: { query: mediaQuerySchema },
    handler: async (ctx) => {
      // `list()` pages from its third argument only. Passed inside the
      // filters, page and limit were ignored, so every call returned the
      // newest 20 (Codex-9hh1n), as the content lists did (Codex-uuj1g).
      const { page, limit, ...filters } = ctx.input.query;
      const result = await ctx.services.media.list(ctx.user.id, filters, {
        page,
        limit,
      });
      const items = result.items.map((item) => ({
        ...item,
        thumbnailUrl: publicUrl(ctx.env.R2_PUBLIC_URL_BASE, item.thumbnailKey),
      }));
      return new PaginatedResult(items, result.pagination);
    },
  })
);

/**
 * POST /api/media/:id/upload
 * Upload file data to R2 via the media service.
 *
 * Fallback for local dev when presigned R2 URLs are unavailable.
 * In production, clients PUT directly to the presigned URL instead.
 *
 * NOTE: Uses procedure() normally — the body is read from the raw request
 * inside the handler since procedure() skips body parsing when no body schema
 * is defined. The Hono context is accessed via the closure.
 *
 * Security: Creator/Admin only
 */
app.post(
  '/:id/upload',
  binaryUploadProcedure({
    policy: {
      auth: 'required',
      roles: [AUTH_ROLES.CREATOR, AUTH_ROLES.ADMIN],
    },
    input: { params: createIdParamsSchema() },
    file: {
      // Cloudflare refuses a body over 100 MB outright. Under that, a file
      // past this limit gets a clear 400, though only after the body is
      // buffered (binaryUploadProcedure reads it before it checks the size).
      maxSize: FILE_SIZES.WORKER_UPLOAD_MAX_BYTES,
      minSize: FILE_SIZES.MEDIA_MIN_BYTES,
      allowedMimeTypes: SUPPORTED_MEDIA_MIME_TYPES,
    },
    handler: async (ctx) => {
      return ctx.services.media.upload(
        ctx.input.params.id,
        ctx.file.body,
        ctx.file.contentType,
        ctx.user.id
      );
    },
  })
);

/**
 * POST /api/media/:id/upload-complete
 * Mark upload as complete and trigger transcoding
 *
 * Called by frontend after R2 upload completes.
 * Transitions status: uploading → uploaded → transcoding
 *
 * Flow:
 * 1. Verify creator owns media and status is 'uploading'
 * 2. Record the client-measured duration if we do not have one yet
 * 3. Update status to 'uploaded'
 * 4. Call media-api to trigger transcoding
 *
 * Security: Creator/Admin only
 * @returns {{ success: boolean, status: string }}
 */
app.post(
  '/:id/upload-complete',
  procedure({
    policy: {
      auth: 'required',
      roles: [AUTH_ROLES.CREATOR, AUTH_ROLES.ADMIN],
    },
    input: {
      params: createIdParamsSchema(),
      body: uploadCompleteSchema,
    },
    handler: async (
      ctx
    ): Promise<{
      success: boolean;
      transcodingTriggered: boolean;
      status: string;
    }> => {
      const mediaId = ctx.input.params.id;
      const creatorId = ctx.user.id;

      // 1. Verify ownership and get current media
      const media = await ctx.services.media.get(mediaId, creatorId);
      if (!media) {
        throw new MediaNotFoundError(mediaId);
      }

      // 2. Idempotent: if already uploaded, skip status update and re-trigger transcoding.
      // This handles the case where upload succeeded but transcoding trigger failed.
      if (
        media.status !== MEDIA_STATUS.UPLOADING &&
        media.status !== MEDIA_STATUS.UPLOADED
      ) {
        throw new ConflictError(
          `Cannot mark upload complete: media is in '${media.status}' state`
        );
      }

      // 3. Record the client's measurement, so the runtime badge is available
      // IMMEDIATELY rather than only after RunPod calls back minutes later.
      //
      // ONLY INTO AN EMPTY COLUMN, checked in the write itself. The RunPod
      // completion webhook writes the figure measured off the transcoded
      // output, the better authority for the file that actually gets
      // streamed, and this route is deliberately idempotent (step 2
      // re-triggers transcoding when a dispatch failed): a retry arriving
      // after transcoding completed must not clobber the good value.
      const clientDuration = ctx.input.body?.durationSeconds;
      if (clientDuration) {
        await ctx.services.media.recordClientDuration(
          mediaId,
          creatorId,
          clientDuration
        );
      }

      // 4. Update status to 'uploaded' and stamp uploaded_at (no-op if
      // already uploaded: the stamp is the time the file arrived).
      if (media.status === MEDIA_STATUS.UPLOADING) {
        await ctx.services.media.markUploaded(mediaId, creatorId);
      }

      // 5. Trigger transcoding via media-api (worker HMAC). media-api claims
      // the item and answers at once (its RunPod call runs after its own
      // reply), but the hop still runs after ours: the bytes are in R2, so
      // the creator is answered whatever media-api says.
      const mediaApiUrl = ctx.env.MEDIA_API_URL;
      if (!mediaApiUrl) {
        throw new InternalServiceError(
          'Media transcoding service URL not configured'
        );
      }

      const workerSecret = ctx.env.WORKER_SHARED_SECRET;
      if (!workerSecret) {
        throw new InternalServiceError('Worker shared secret not configured');
      }

      // The row stays `uploaded`, marked TRANSCODER_UNAVAILABLE, for the
      // maintenance cron to re-claim. Only a fixed sentence reaches the
      // creator; the cause goes to the logs.
      const recordTriggerFailure = async (reason: string) => {
        try {
          await ctx.services.media.recordTranscodingTriggerFailure(
            mediaId,
            creatorId,
            reason
          );
        } catch (error) {
          ctx.obs?.error('transcoding.trigger_failure_not_recorded', {
            mediaId,
            error: messageForLog(error),
          });
        }
      };

      // ctx.background, not waitUntil: it holds the service registry's
      // cleanup off until the hop (and its failure write) has settled.
      ctx.background(
        workerFetch(
          `${mediaApiUrl}/internal/media/${mediaId}/transcode`,
          {
            method: 'POST',
            body: JSON.stringify({ creatorId }),
            // media-api answers after one UPDATE; a hung hop must reject
            // (and be recorded) rather than be cancelled at the budget.
            signal: AbortSignal.timeout(10_000),
          },
          workerSecret
        )
          .then(async (response) => {
            if (response.ok) return;
            let body = '';
            try {
              body = await response.text();
            } catch {
              // The status alone decides; the body is for the logs.
            }
            const reason = triggerFailureReason(response.status, body);
            const log = reason ? ctx.obs?.error : ctx.obs?.warn;
            log?.call(ctx.obs, 'transcoding.trigger_failed', {
              mediaId,
              statusCode: response.status,
              itemAnswer: reason === null,
              error: body.slice(0, 500),
            });
            if (reason) await recordTriggerFailure(reason);
          })
          .catch(async (error: unknown) => {
            ctx.obs?.error('transcoding.trigger_unreachable', {
              mediaId,
              error: error instanceof Error ? error.message : String(error),
            });
            await recordTriggerFailure(
              'Transcoding dispatch could not reach the media service'
            );
          })
      );

      // Note: the transcoding hop runs in the background.
      // Frontend should poll media status rather than relying on this field.
      return {
        success: true,
        transcodingTriggered: true,
        status: MEDIA_STATUS.UPLOADED,
      };
    },
  })
);

/**
 * DELETE /api/media/:id?usage=<fingerprint>
 * Soft delete media item (sets deleted_at; the files are kept 30 days)
 *
 * Refused while anything live uses it (409 MEDIA_IN_USE), or when its uses
 * changed since `GET /api/media/:id/usage` gave the fingerprint (409
 * MEDIA_USAGE_CHANGED). Drafts using it keep their link. No public cache is
 * dropped: nothing live uses a deleted item, and an org's intro video always
 * counts as live (Codex-6sbn1).
 *
 * Returns: 204 No Content
 * Security: Creator/Admin only, Strict rate limit (5 req/15min)
 * @returns {DeleteMediaResponse}
 */
app.delete(
  '/:id',
  procedure({
    policy: {
      auth: 'required',
      roles: [AUTH_ROLES.CREATOR, AUTH_ROLES.ADMIN],
      rateLimit: 'strict', // 20/min for destructive operations
    },
    input: {
      params: createIdParamsSchema(),
      query: deleteMediaQuerySchema,
    },
    successStatus: 204,
    handler: async (ctx): Promise<DeleteMediaResponse> => {
      await ctx.services.media.delete(
        ctx.input.params.id,
        ctx.user.id,
        ctx.input.query.usage
      );
      // A draft scheduled to publish when this file is ready waits no more
      // (Codex-a6ofh.2.8). Settled after the delete commits, never inside it:
      // the delete locks media first, publish content first. No email: the
      // creator deleted it themselves (owner, 2026-11-07).
      // A portal stage showing it lends nothing now, so each org's cached
      // sales pages go stale (Codex-4mxee.10.18).
      ctx.background(
        ctx.services.content
          .settleScheduledForMedia(ctx.input.params.id)
          .then((settled) => {
            for (const organizationId of settled.stageOrgIds) {
              bumpOrgJourneysVersion(
                ctx.env,
                ctx.executionCtx,
                organizationId,
                ctx.obs
              );
            }
          })
          .catch((error: unknown) => {
            ctx.obs?.warn('Scheduled drafts on a deleted file not settled', {
              mediaId: ctx.input.params.id,
              error: messageForLog(error),
            });
          })
      );
      return null;
    },
  })
);

export default app;
