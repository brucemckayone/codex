/**
 * Media Item Service
 *
 * Manages media items (uploaded videos/audio).
 * All operations are scoped to creator.
 *
 * Key Principles:
 * - NO `any` types - all types properly inferred from Drizzle
 * - Creator scoping on ALL queries
 * - Transaction safety for multi-step operations
 * - Proper error handling with custom error classes
 * - Soft deletes only (sets deleted_at)
 */

import type { CdnCachePurger, R2Service } from '@codex/cloudflare-clients';
import {
  MEDIA_LIBRARY_PAGE_SIZE,
  MEDIA_STATUS,
  MEDIA_STATUS_GROUPS,
  MEDIA_UPLOAD_STALLED_AFTER_MS,
  MEDIA_UPLOAD_URL_TTL_SECONDS,
  type MediaStatusGroup,
  MIME_TO_EXTENSION,
  TRANSCODING_ERROR_CODES,
  TRANSCODING_ERROR_MAX_LENGTH,
} from '@codex/constants';
import {
  MEDIA_ITEM_RESPONSE_COLUMNS,
  messageForLog,
  paginatedQuery,
  scopedNotDeleted,
  withCreatorScope,
  withoutTranscodingDetail,
} from '@codex/database';
import {
  brandingSettings,
  mediaItems,
  organizations,
} from '@codex/database/schema';
import {
  BaseService,
  BusinessLogicError,
  ConflictError,
  InternalServiceError,
  type ServiceConfig,
  ValidationError,
} from '@codex/service-errors';
import type {
  MediaLibrarySummary,
  MediaUsage,
  PaginatedListResponse,
} from '@codex/shared-types';
import {
  getHlsPrefix,
  getMediaThumbnailPrefix,
  getOriginalKey,
  isValidR2Key,
  type MediaStatusPublisher,
  PATH_CONFIG,
  parseR2Key,
  publishMediaRemoved,
  publishMediaStatus,
} from '@codex/transcoding';
import type {
  CreateMediaItemInput,
  UpdateMediaItemInput,
} from '@codex/validation';
import {
  createMediaItemSchema,
  updateMediaItemSchema,
} from '@codex/validation';
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  notInArray,
  type SQL,
  sql,
} from 'drizzle-orm';
import { MediaNotFoundError } from '../errors';
import type {
  MediaItem,
  MediaItemFilters,
  MediaItemWithRelations,
  MediaListItem,
  PaginationParams,
  ServedMediaItem,
} from '../types';
import {
  assertMediaDeletable,
  countMediaUses,
  listUsedMediaIds,
  readMediaUses,
  readStageOrgIds,
  summariseMediaUsage,
} from './media-usage';

const DAY_MS = 24 * 60 * 60 * 1000;

/** How long a delete keeps the files (owner, Codex-6sbn1). */
const MEDIA_FILES_KEPT_MS = 30 * DAY_MS;

/** Due items one purge run takes; what's left waits a day. */
const MEDIA_FILES_PURGE_BATCH = 25;

/**
 * How far an item something live uses moves down the purge's queue: it is
 * skipped, never purged, and without the move 25 of them would hold the head
 * of the queue for ever.
 */
const MEDIA_FILES_IN_USE_RETRY_MS = 7 * DAY_MS;

/** What one {@link MediaItemService.purgeDueFiles} run did. Ids only. */
export interface MediaFilesPurgeReport {
  due: number;
  purged: number;
  skippedInUse: number;
  failed: number;
  objectsDeleted: number;
  durationMs: number;
}

/**
 * Every folder a media item's files live in, with its bucket. MEDIA_BUCKET
 * holds the original, the HLS ladder (its 30-second preview is inside it) and
 * the waveform. The poster frames are in ASSETS_BUCKET, where the transcoder
 * writes them for the public CDN; until Codex-9seq3 the purge looked for them
 * in a MEDIA_BUCKET `thumbnails/` folder nothing writes, so a deleted video's
 * posters stayed public for good.
 */
function mediaFileFolders(
  creatorId: string,
  mediaId: string,
  buckets: { media: R2Service; assets: R2Service }
): { r2: R2Service; prefix: string }[] {
  return [
    {
      r2: buckets.media,
      prefix: `${creatorId}/${PATH_CONFIG.ORIGINALS_FOLDER}/${mediaId}/`,
    },
    { r2: buckets.media, prefix: getHlsPrefix(creatorId, mediaId) },
    {
      r2: buckets.media,
      prefix: `${creatorId}/${PATH_CONFIG.WAVEFORMS_FOLDER}/${mediaId}/`,
    },
    { r2: buckets.assets, prefix: getMediaThumbnailPrefix(creatorId, mediaId) },
  ];
}

/** How far one item's purge got: whether any R2 delete was sent, and how many keys. */
interface PurgeProgress {
  attempted: boolean;
  deleted: number;
}

/**
 * Delete every object under `prefix`, a listed page (up to 1,000 keys) per
 * call. R2 has no "delete folder", and an HLS folder is hundreds of segments.
 * Throws on any failure. `progress` is written BEFORE each delete is sent: a
 * failed batch may still have removed some keys, so from then on the item
 * counts as half removed.
 */
async function deletePrefix(
  r2: R2Service,
  prefix: string,
  progress: PurgeProgress
): Promise<void> {
  let cursor: string | undefined;
  do {
    const page = await r2.list({ prefix, cursor });
    const keys = page.objects.map((object) => object.key);
    if (keys.length > 0) {
      progress.attempted = true;
      await r2.delete(keys);
      progress.deleted += keys.length;
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

/** The columns applyUpdate writes: the creator's two, or a lifecycle write's. */
type MediaRowUpdate = Partial<
  Pick<
    typeof mediaItems.$inferInsert,
    | 'title'
    | 'description'
    | 'status'
    | 'durationSeconds'
    | 'width'
    | 'height'
    | 'hlsMasterPlaylistKey'
    | 'thumbnailKey'
  >
>;

/**
 * A key the caller named is used only inside the caller's OWN originals
 * folder. The key is the file a presigned PUT and the upload fallback
 * overwrite, and the file transcoding reads: another creator's key would
 * overwrite their original, or copy it into this creator's library
 * (Codex-58h6c).
 */
function isOwnOriginalKey(r2Key: string, creatorId: string): boolean {
  const parsed = parseR2Key(r2Key);
  return (
    parsed?.creatorId === creatorId &&
    parsed.folder === PATH_CONFIG.ORIGINALS_FOLDER
  );
}

interface MediaItemServiceConfig extends ServiceConfig {
  /** R2Service with signing config for presigned upload URLs. Optional in dev. */
  r2?: R2Service;
  /**
   * ASSETS_BUCKET, where the transcoder writes the poster frames. Only the
   * daily file purge uses it, and without it the purge removes nothing.
   */
  assets?: R2Service;
  /**
   * Takes a purged item's posters off Cloudflare's edge (Codex-9seq3): they
   * are stored `immutable` for a year, and an R2 delete doesn't evict them.
   * Absent, or without `assetsPublicUrlBase`: the purge logs the skipped
   * eviction, at error in production.
   */
  cdnPurger?: Pick<CdnCachePurger, 'purgePrefixes'>;
  /** `R2_PUBLIC_URL_BASE`, the CDN the posters are served from. */
  assetsPublicUrlBase?: string;
  /**
   * Live status for the creator's studio tabs (Codex-l2c48.9): told after a
   * write returned its row. Absent: nothing is published.
   */
  mediaStatus?: MediaStatusPublisher;
}

/**
 * Escape a search for `ILIKE`, whose escape character is the backslash: the
 * backslash first, then `%` and `_`, so each matches only itself.
 */
function escapeLikePattern(search: string): string {
  return search.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function isMediaStatusGroup(status: string): status is MediaStatusGroup {
  return Object.hasOwn(MEDIA_STATUS_GROUPS, status);
}

/**
 * The `status` filter (Codex-a6ofh.1.4): a raw status, or a group of them,
 * read from `MEDIA_STATUS_GROUPS` itself (the schema takes its names from
 * there too), so a new group filters by its statuses and never as a status
 * no row has. `attention` is also every upload stalled past
 * `MEDIA_UPLOAD_STALLED_AFTER_MS`, counted from the row's creation.
 */
function mediaStatusCondition(
  status: NonNullable<MediaItemFilters['status']>,
  now: Date
): SQL {
  if (!isMediaStatusGroup(status)) return eq(mediaItems.status, status);

  const byStatus = inArray(mediaItems.status, [...MEDIA_STATUS_GROUPS[status]]);
  if (status !== 'attention') return byStatus;
  // Plain SQL, never `or()`: it cannot come back undefined to be dropped.
  return sql`(${byStatus} or ${stalledUpload(now)})`;
}

/**
 * An upload that stopped before it finished: still `uploading` past
 * `MEDIA_UPLOAD_STALLED_AFTER_MS` from the row's creation. The `attention`
 * filter, the summary's `stopped` count and the content list's "Needs you"
 * (./content-attention.ts) read this one boundary.
 */
export function stalledUpload(now: Date): SQL {
  const stalledBefore = new Date(now.getTime() - MEDIA_UPLOAD_STALLED_AFTER_MS);
  return sql`(${eq(mediaItems.status, MEDIA_STATUS.UPLOADING)} and ${lt(mediaItems.createdAt, stalledBefore)})`;
}

/**
 * Media Item Service Class
 *
 * Handles all media item-related business logic:
 * - Create media items (during upload) with presigned upload URL
 * - Update media metadata (after transcoding)
 * - Where a media item is used, and the delete guard on it (Codex-6sbn1)
 * - Delete media items (soft delete; the files are kept 30 days)
 * - Restore a deleted item inside the 30 days (support), and the daily
 *   purge of the files after
 * - List media items with filters
 *
 * Media items are creator-scoped: all R2 paths use {creatorId}/ prefix.
 */
export class MediaItemService extends BaseService {
  private readonly r2?: R2Service;
  private readonly assets?: R2Service;
  private readonly cdnPurger?: Pick<CdnCachePurger, 'purgePrefixes'>;
  private readonly assetsPublicUrlBase?: string;
  private readonly mediaStatus?: MediaStatusPublisher;

  constructor(config: MediaItemServiceConfig) {
    super(config);
    this.r2 = config.r2;
    this.assets = config.assets;
    this.cdnPurger = config.cdnPurger;
    this.assetsPublicUrlBase = config.assetsPublicUrlBase;
    this.mediaStatus = config.mediaStatus;
  }
  /**
   * Create new media item
   *
   * Security:
   * - Scoped to creator
   * - Validates R2 key format; a key the caller names must be in its own
   *   originals folder
   * - Starts with 'uploading' status
   *
   * @param input - Media item creation data
   * @param creatorId - ID of the creator (uploader)
   * @returns Created media item with optional presigned upload URL
   */
  async create(
    input: CreateMediaItemInput,
    creatorId: string
  ): Promise<ServedMediaItem & { presignedUrl: string | null }> {
    const validated = createMediaItemSchema.parse(input);

    // Resolve file extension from MIME type using the validation schema's enum as SSOT.
    // Throws if MIME type is unknown — upstream validation should have caught this.
    const ext = MIME_TO_EXTENSION[validated.mimeType];
    if (!ext) {
      throw new ValidationError(
        `Unsupported MIME type '${validated.mimeType}' — no file extension mapping exists`
      );
    }
    if (
      validated.r2Key !== undefined &&
      !isOwnOriginalKey(validated.r2Key, creatorId)
    ) {
      throw new ValidationError(
        'The storage key must be in your own originals folder'
      );
    }

    try {
      const mediaId = crypto.randomUUID();

      // Generate R2 key server-side using SSOT path helper.
      // Media items are creator-scoped: {creatorId}/originals/{mediaId}/media.{ext}
      // A key the caller named (tests do) was checked above to be its own.
      const r2Key =
        validated.r2Key ?? getOriginalKey(creatorId, mediaId, `media.${ext}`);

      // Validate generated key matches expected format (defense-in-depth)
      if (!isValidR2Key(r2Key)) {
        throw new ValidationError(
          `Generated r2Key '${r2Key}' failed validation`,
          { r2Key, creatorId, mediaId }
        );
      }

      const [newMediaItem] = await this.db
        .insert(mediaItems)
        .values({
          id: mediaId,
          creatorId,
          title: validated.title,
          description: validated.description || null,
          mediaType: validated.mediaType,
          status: MEDIA_STATUS.UPLOADING,
          r2Key,
          fileSizeBytes: validated.fileSizeBytes,
          mimeType: validated.mimeType,
        })
        .returning();

      if (!newMediaItem) {
        throw new InternalServiceError('Failed to create media item', {
          creatorId,
          mediaId,
        });
      }
      // The uploading tab reports its % against this row (owner's choice 2A).
      publishMediaStatus(this.mediaStatus, newMediaItem, this.obs);

      // Generate presigned upload URL if R2 signing is available.
      // Null in local dev (no S3 creds) — client uses fallback upload endpoint.
      let presignedUrl: string | null = null;
      if (this.r2 && newMediaItem.r2Key && newMediaItem.mimeType) {
        try {
          presignedUrl = await this.r2.generateSignedUploadUrl(
            newMediaItem.r2Key,
            newMediaItem.mimeType,
            MEDIA_UPLOAD_URL_TTL_SECONDS
          );
        } catch (err) {
          // Log so signing config issues are visible — but don't fail the create
          this.obs.error('Failed to generate presigned upload URL', {
            r2Key: newMediaItem.r2Key,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      return { ...withoutTranscodingDetail(newMediaItem), presignedUrl };
    } catch (error) {
      this.handleError(error, 'create');
    }
  }

  /**
   * Upload file data to R2 for a media item.
   *
   * Verifies creator ownership and that media is in 'uploading' status.
   * Stores the file at the media item's r2Key path (creator-scoped).
   *
   * Used as a fallback when presigned URLs are unavailable (local dev).
   * In production, the client PUTs directly to the presigned R2 URL.
   *
   * @param mediaId - Media item UUID
   * @param body - File data (ArrayBuffer or ReadableStream)
   * @param contentType - MIME type of the file
   * @param creatorId - Creator ID for authorization
   */
  async upload(
    mediaId: string,
    body: ArrayBuffer,
    contentType: string,
    creatorId: string
  ): Promise<{ success: true; r2Key: string }> {
    if (!this.r2) {
      throw new InternalServiceError(
        'R2 service not configured — cannot upload media files'
      );
    }

    const media = await this.get(mediaId, creatorId);
    if (!media) throw new MediaNotFoundError(mediaId);

    if (media.status !== MEDIA_STATUS.UPLOADING) {
      throw new BusinessLogicError(
        `Cannot upload: media status is '${media.status}'`,
        { mediaId, status: media.status }
      );
    }
    if (!media.r2Key) {
      throw new ValidationError('Media has no r2Key', { mediaId });
    }

    await this.r2.put(media.r2Key, body, undefined, { contentType });

    return { success: true, r2Key: media.r2Key };
  }

  /**
   * Get media item by ID
   *
   * Security:
   * - Scoped to creator (can only see own media)
   * - Excludes soft-deleted media
   * - Populates creator relation
   *
   * @param id - Media item ID
   * @param creatorId - Creator ID (for authorization)
   * @returns Media item with relations or null if not found
   */
  async get(
    id: string,
    creatorId: string
  ): Promise<MediaItemWithRelations | null> {
    try {
      const result = await this.db.query.mediaItems.findFirst({
        where: and(
          eq(mediaItems.id, id),
          scopedNotDeleted(mediaItems, creatorId)
        ),
        columns: MEDIA_ITEM_RESPONSE_COLUMNS,
        with: {
          creator: {
            columns: {
              id: true,
              email: true,
              name: true,
            },
          },
        },
      });

      return result || null;
    } catch (error) {
      this.handleError(error, 'get');
    }
  }

  /**
   * Update what a creator may edit: title and description (PATCH
   * /api/media/:id). Lifecycle, keys and dimensions are written only by the
   * upload and transcoding paths, whose guarded writes publish to the live
   * status object (Codex-l2c48.9).
   *
   * @param id - Media item ID
   * @param input - Partial update data
   * @param creatorId - Creator ID (for authorization)
   * @returns Updated media item
   * @throws {MediaNotFoundError} If media doesn't exist or isn't the creator's
   */
  async update(
    id: string,
    input: UpdateMediaItemInput,
    creatorId: string
  ): Promise<ServedMediaItem> {
    return withoutTranscodingDetail(
      await this.applyUpdate(id, updateMediaItemSchema.parse(input), creatorId)
    );
  }

  /**
   * The live orgs whose intro film this item is (Codex-376dl), by id and
   * slug: its title is on their public info and their Front, so an edit to it
   * refreshes both (Codex-4mxee.13). Scoped to the creator's own live media,
   * as the edit is.
   *
   * @param id - Media item ID
   * @param creatorId - Creator ID (for authorization)
   */
  async introFilmOrgs(
    id: string,
    creatorId: string
  ): Promise<{ id: string; slug: string }[]> {
    return await this.db
      .select({ id: organizations.id, slug: organizations.slug })
      .from(brandingSettings)
      .innerJoin(
        organizations,
        eq(organizations.id, brandingSettings.organizationId)
      )
      .innerJoin(
        mediaItems,
        eq(mediaItems.id, brandingSettings.introVideoMediaItemId)
      )
      .where(
        and(
          eq(mediaItems.id, id),
          scopedNotDeleted(mediaItems, creatorId),
          isNull(organizations.deletedAt)
        )
      );
  }

  /** One scoped write of the given columns; the row it wrote. */
  private async applyUpdate(
    id: string,
    fields: MediaRowUpdate,
    creatorId: string
  ): Promise<MediaItem> {
    try {
      const result = await this.db.transaction(async (tx) => {
        // Verify media exists and belongs to creator
        const existing = await tx.query.mediaItems.findFirst({
          where: and(
            eq(mediaItems.id, id),
            scopedNotDeleted(mediaItems, creatorId)
          ),
        });

        if (!existing) {
          throw new MediaNotFoundError(id);
        }

        // Update media item
        const [updated] = await tx
          .update(mediaItems)
          .set({
            ...fields,
            updatedAt: new Date(),
          })
          .where(
            and(eq(mediaItems.id, id), withCreatorScope(mediaItems, creatorId))
          )
          .returning();

        if (!updated) {
          throw new MediaNotFoundError(id);
        }

        return updated;
      });

      if (!result) {
        throw new MediaNotFoundError(id);
      }

      return result;
    } catch (error) {
      if (error instanceof MediaNotFoundError) {
        throw error;
      }
      this.obs.error('Media item update failed', {
        mediaItemId: id,
        error: error instanceof Error ? error.message : String(error),
      });
      this.handleError(error, 'update');
    }
  }

  /**
   * Where the item is used (GET /api/media/:id/usage, Codex-6sbn1): the list
   * the delete dialog and the library popover draw, naming only uses the
   * caller can already see. Never cached: it is the delete's guard.
   *
   * @throws {MediaNotFoundError} If media doesn't exist or isn't the creator's
   */
  async getUsage(id: string, creatorId: string): Promise<MediaUsage> {
    try {
      const [owned] = await this.db
        .select({ id: mediaItems.id })
        .from(mediaItems)
        .where(
          and(eq(mediaItems.id, id), scopedNotDeleted(mediaItems, creatorId))
        )
        .limit(1);
      if (!owned) throw new MediaNotFoundError(id);
      return await summariseMediaUsage(
        await readMediaUses(this.db, [id], creatorId),
        creatorId
      );
    } catch (error) {
      this.handleError(error, 'getUsage');
    }
  }

  /**
   * Soft delete a media item (Codex-6sbn1).
   *
   * Refused with 409 `MEDIA_IN_USE` while anything live uses it (published
   * or bought content, a published course, an org's intro video), and with
   * 409 `MEDIA_USAGE_CHANGED` when `usageFingerprint` (from {@link getUsage})
   * no longer describes its uses, or is missing while drafts use it. Drafts
   * keep their link to the deleted row: they show "media missing", can't
   * publish (`MEDIA_DELETED`), and a {@link restore} heals them.
   *
   * The check and the write are one transaction, the media row locked FOR
   * UPDATE first. An attach's foreign key check takes FOR KEY SHARE, which a
   * plain UPDATE doesn't conflict with, so without the lock an attach would
   * not be ordered against the delete. Each attach path re-reads the row
   * with a locking read, so one that waited on this lock finds it deleted.
   *
   * The files stay: `filesPurgeAfter` is set 30 days on, and media-api's
   * daily purge ({@link purgeDueFiles}) removes them after, unless something
   * live uses the item by then. Nothing here touches R2.
   *
   * @param usageFingerprint - `MediaUsage.fingerprint` the dialog showed
   * @returns How many drafts are left without their media
   * @throws {MediaNotFoundError} If media doesn't exist or isn't the creator's
   * @throws {MediaInUseError} If anything live uses it
   * @throws {MediaUsageChangedError} If its uses changed since the dialog read them
   */
  async delete(
    id: string,
    creatorId: string,
    usageFingerprint?: string
  ): Promise<{ drafts: number }> {
    try {
      const drafts = await this.db.transaction(async (tx) => {
        const [locked] = await tx
          .select({ id: mediaItems.id })
          .from(mediaItems)
          .where(
            and(eq(mediaItems.id, id), scopedNotDeleted(mediaItems, creatorId))
          )
          .for('update');
        if (!locked) throw new MediaNotFoundError(id);

        const uses = await readMediaUses(tx, [id], creatorId);
        await assertMediaDeletable(uses, usageFingerprint);

        const deletedAt = new Date();
        await tx
          .update(mediaItems)
          .set({
            deletedAt,
            filesPurgeAfter: new Date(
              deletedAt.getTime() + MEDIA_FILES_KEPT_MS
            ),
            updatedAt: deletedAt,
          })
          .where(
            and(eq(mediaItems.id, id), withCreatorScope(mediaItems, creatorId))
          );
        return uses.length;
      });
      // After commit: a rolled-back delete must not vanish from the studio.
      publishMediaRemoved(this.mediaStatus, id, creatorId, this.obs);
      return { drafts };
    } catch (error) {
      this.handleError(error, 'delete');
    }
  }

  /**
   * Undo a delete inside the 30 days (support only: POST
   * /api/admin/media/:id/restore). One conditional update, so it and the
   * purge's claim can't both win. Drafts heal themselves: their link was
   * never cleared. The row goes to the live status feed where the worker has
   * one; admin-api has none in production, so the creator's library shows
   * the tile again on its next load.
   *
   * @throws {MediaNotFoundError} If no media item has this id
   * @throws {ConflictError} If it isn't deleted, or its files are (being)
   *   removed: the purge has claimed it, or it was deleted before files were
   *   kept
   */
  async restore(id: string): Promise<ServedMediaItem> {
    try {
      const [restored] = await this.db
        .update(mediaItems)
        .set({ deletedAt: null, filesPurgeAfter: null, updatedAt: new Date() })
        .where(
          and(
            eq(mediaItems.id, id),
            isNotNull(mediaItems.deletedAt),
            isNotNull(mediaItems.filesPurgeAfter),
            isNull(mediaItems.filesPurgeStartedAt),
            isNull(mediaItems.filesPurgedAt)
          )
        )
        .returning();
      if (restored) {
        publishMediaStatus(this.mediaStatus, restored, this.obs);
        this.obs.info('media.restored', { mediaItemId: id });
        return withoutTranscodingDetail(restored);
      }

      const [row] = await this.db
        .select({ deletedAt: mediaItems.deletedAt })
        .from(mediaItems)
        .where(eq(mediaItems.id, id))
        .limit(1);
      if (!row) throw new MediaNotFoundError(id);
      throw new ConflictError(
        row.deletedAt
          ? 'This media item can no longer be restored: its files are gone, or being removed.'
          : 'This media item is not deleted.',
        {
          mediaItemId: id,
          reason: row.deletedAt ? 'FILES_GONE' : 'NOT_DELETED',
        }
      );
    } catch (error) {
      this.handleError(error, 'restore');
    }
  }

  /**
   * The orgs whose live portal stages show this file (`readStageOrgIds`),
   * for a write that changes what it lends to stale their cached sales
   * pages. A restore is one: the stages show its still again
   * (Codex-4mxee.10.18).
   */
  async listStageOrgIds(id: string, creatorId: string): Promise<string[]> {
    try {
      return await readStageOrgIds(this.db, id, creatorId);
    } catch (error) {
      this.handleError(error, 'listStageOrgIds');
    }
  }

  /**
   * Remove the files of deleted items whose 30 days are up (media-api's
   * hourly cron, at 03:00 UTC only). NEVER throws: a failure is logged and
   * the item tried again a day later.
   *
   * Per due item, oldest first, until `deadline`:
   * 1. the usage lookup: anything live uses it, skip, log at error level and
   *    move it 7 days down the queue (the safety net: a race nobody thought
   *    of can't stop a published film playing, and support can restore it;
   *    the move keeps stuck items from holding the head of the queue);
   * 2. the claim, a conditional update stamping `filesPurgeStartedAt` on a
   *    row still deleted and still due (zero rows: restored, or deleted
   *    again, meanwhile). From here a restore is refused;
   * 3. list and delete each of its folders (in MEDIA_BUCKET, and its posters
   *    in ASSETS_BUCKET), then stamp `filesPurgedAt`;
   * 4. on any failure, due again in a day. Only an item no R2 delete was
   *    sent for gets its claim back (restorable again); a half-removed one
   *    keeps it, and that later run finishes it.
   *
   * Then one edge-cache purge for the posters of every item it finished.
   *
   * Idempotent: the claim is conditional, and an absent key or an empty
   * prefix is not an error, so a finishing run deletes what is left.
   */
  async purgeDueFiles(options: {
    deadline: number;
  }): Promise<MediaFilesPurgeReport> {
    const startedAt = Date.now();
    const report: MediaFilesPurgeReport = {
      due: 0,
      purged: 0,
      skippedInUse: 0,
      failed: 0,
      objectsDeleted: 0,
      durationMs: 0,
    };
    // Both buckets or nothing: a run with one would stamp items purged and
    // leave the other bucket's files behind for good.
    const { r2, assets } = this;
    if (!r2 || !assets) {
      this.obs.error('media.files_purge_unavailable', {
        reason: r2 ? 'no assets bucket' : 'no media bucket',
      });
      return report;
    }
    const purgedItems: { id: string; creatorId: string }[] = [];

    try {
      const due = await this.db
        .select({
          id: mediaItems.id,
          creatorId: mediaItems.creatorId,
          filesPurgeStartedAt: mediaItems.filesPurgeStartedAt,
        })
        .from(mediaItems)
        .where(
          and(
            isNotNull(mediaItems.deletedAt),
            isNull(mediaItems.filesPurgedAt),
            isNotNull(mediaItems.filesPurgeAfter),
            lte(mediaItems.filesPurgeAfter, new Date())
          )
        )
        .orderBy(asc(mediaItems.filesPurgeAfter))
        .limit(MEDIA_FILES_PURGE_BATCH);
      report.due = due.length;

      for (const item of due) {
        if (Date.now() >= options.deadline) break;

        const counts = await countMediaUses(this.db, [item.id]);
        const live = counts.get(item.id)?.live ?? 0;
        if (live > 0) {
          report.skippedInUse++;
          this.obs.error('media.files_purge_skipped_in_use', {
            mediaItemId: item.id,
            live,
          });
          await this.postponePurge(item.id, MEDIA_FILES_IN_USE_RETRY_MS);
          continue;
        }

        // A claimed row from an earlier run that failed part-way is
        // finished, not claimed again.
        const resumed = item.filesPurgeStartedAt !== null;
        const now = new Date();
        const [claimed] = await this.db
          .update(mediaItems)
          .set({ filesPurgeStartedAt: item.filesPurgeStartedAt ?? now })
          .where(
            and(
              eq(mediaItems.id, item.id),
              isNotNull(mediaItems.deletedAt),
              isNull(mediaItems.filesPurgedAt),
              lte(mediaItems.filesPurgeAfter, now)
            )
          )
          .returning();
        if (!claimed) continue;

        const progress: PurgeProgress = { attempted: false, deleted: 0 };
        let prefix = '';
        try {
          for (const folder of mediaFileFolders(item.creatorId, item.id, {
            media: r2,
            assets,
          })) {
            prefix = folder.prefix;
            await deletePrefix(folder.r2, prefix, progress);
          }
          await this.db
            .update(mediaItems)
            .set({ filesPurgedAt: new Date() })
            .where(eq(mediaItems.id, item.id));
          purgedItems.push(item);
          report.purged++;
          report.objectsDeleted += progress.deleted;
          this.obs.info('media.files_purged', {
            mediaItemId: item.id,
            objects: progress.deleted,
          });
        } catch (error) {
          const release = !resumed && !progress.attempted;
          report.failed++;
          report.objectsDeleted += progress.deleted;
          this.obs.warn('media.files_purge_failed', {
            mediaItemId: item.id,
            prefix,
            objects: progress.deleted,
            claimReleased: release,
            error: messageForLog(error),
          });
          await this.postponePurge(item.id, DAY_MS, { release });
        }
      }
    } catch (error) {
      this.obs.error('media.files_purge_run_failed', {
        error: messageForLog(error),
      });
    }

    // After the R2 deletes: an edge purged first could fetch them back.
    await this.purgePosterEdgeCache(purgedItems);

    report.durationMs = Date.now() - startedAt;
    this.obs.info('media.files_purge_run', { ...report });
    return report;
  }

  /**
   * Take the purged items' posters off Cloudflare's edge, in one request (a
   * run purges at most 25 items, and one request takes 100 prefixes), each
   * prefix `{host}{path}/{creatorId}/media-thumbnails/{mediaId}`: the form a
   * prefix purge takes, covering both poster layouts. Best effort and never
   * throws: the files are already gone. Browser caches can't be purged.
   */
  private async purgePosterEdgeCache(
    items: readonly { id: string; creatorId: string }[]
  ): Promise<void> {
    if (items.length === 0) return;
    const skipped = 'media.files_edge_purge_skipped';
    if (!this.cdnPurger || !this.assetsPublicUrlBase) {
      // In production, the posters stay public until the edge evicts them.
      const level = this.environment === 'production' ? 'error' : 'warn';
      this.obs[level](skipped, {
        reason: 'no CDN purge configured',
        items: items.length,
      });
      return;
    }
    try {
      const { host, pathname } = new URL(this.assetsPublicUrlBase);
      const base = `${host}${pathname.replace(/\/+$/, '')}`;
      const result = await this.cdnPurger.purgePrefixes(
        items.map(
          (item) =>
            `${base}/${getMediaThumbnailPrefix(item.creatorId, item.id).replace(/\/$/, '')}`
        )
      );
      if (!result.ok) {
        this.obs.error(skipped, { reason: result.reason, items: items.length });
      }
    } catch (error) {
      this.obs.error(skipped, {
        reason: messageForLog(error),
        items: items.length,
      });
    }
  }

  /**
   * Move an item down the purge's queue by `delayMs`. With `release`, also
   * give its claim back: only for an item no R2 delete was sent for, which
   * is whole and so restorable again. Never throws.
   */
  private async postponePurge(
    id: string,
    delayMs: number,
    { release = false }: { release?: boolean } = {}
  ): Promise<void> {
    try {
      await this.db
        .update(mediaItems)
        .set({
          filesPurgeAfter: new Date(Date.now() + delayMs),
          ...(release ? { filesPurgeStartedAt: null } : {}),
        })
        .where(and(eq(mediaItems.id, id), isNull(mediaItems.filesPurgedAt)));
    } catch (error) {
      this.obs.error('media.files_purge_not_postponed', {
        mediaItemId: id,
        error: messageForLog(error),
      });
    }
  }

  /**
   * List media items with filtering and pagination
   *
   * Security:
   * - Scoped to creator (only shows own media)
   * - Excludes soft-deleted media
   *
   * Features (Codex-a6ofh.1.4, data-design §1.1):
   * - Pagination (page, limit); the total counts exactly the filtered rows
   * - Search in title or description, LIKE-escaped
   * - Status: a raw status or a `MEDIA_STATUS_GROUPS` group (`attention`
   *   includes stalled uploads); media type
   * - Usage: any, used or unused, by the chip's own reference set. It reads
   *   its own snapshot, so a use added or removed while the request runs can
   *   leave one row's chip disagreeing with the filter, until the next read
   * - Sorting by createdAt, uploadedAt, title, durationSeconds or
   *   fileSizeBytes; unmeasured last, id breaks ties
   *
   * @param creatorId - Creator ID (for authorization)
   * @param filters - Query filters
   * @param pagination - Pagination parameters
   * - Each item's `usage`: how many places use it, how many of them live
   *   (the library chip, Codex-6sbn1). One statement for the page, never
   *   one per item.
   *
   * @returns Paginated media item list with metadata
   */
  async list(
    creatorId: string,
    filters: MediaItemFilters = {},
    pagination: PaginationParams = {
      page: 1,
      limit: MEDIA_LIBRARY_PAGE_SIZE,
    }
  ): Promise<PaginatedListResponse<MediaListItem>> {
    try {
      // Every condition goes here, before `where`: the count reads the same
      // one, so the total always matches the filtered rows.
      const whereConditions: SQL[] = [scopedNotDeleted(mediaItems, creatorId)];

      if (filters.status) {
        whereConditions.push(mediaStatusCondition(filters.status, new Date()));
      }
      if (filters.mediaType) {
        whereConditions.push(eq(mediaItems.mediaType, filters.mediaType));
      }
      if (filters.search) {
        const pattern = `%${escapeLikePattern(filters.search)}%`;
        // Plain SQL, never `or()`: `and()` drops an undefined condition, and
        // a dropped search would list every row.
        whereConditions.push(
          sql`(${ilike(mediaItems.title, pattern)} or ${ilike(mediaItems.description, pattern)})`
        );
      }
      if (filters.usage === 'used' || filters.usage === 'unused') {
        const used = await listUsedMediaIds(this.db, creatorId);
        whereConditions.push(
          filters.usage === 'used'
            ? inArray(mediaItems.id, used)
            : notInArray(mediaItems.id, used)
        );
      }

      // Determine sort column and order. A duration is null until the
      // transcode measures it: last either way, never first. The id breaks
      // ties, so pages keep their rows (many items share a duration).
      const sortColumn = mediaItems[filters.sortBy || 'createdAt'];
      const sortOrder = filters.sortOrder || 'desc';
      const orderByClause =
        sortOrder === 'desc'
          ? sql`${sortColumn} desc nulls last`
          : sql`${sortColumn} asc nulls last`;
      const tieBreak =
        sortOrder === 'desc' ? desc(mediaItems.id) : asc(mediaItems.id);

      const where = and(...whereConditions);
      const page = await paginatedQuery({
        page: pagination.page,
        limit: pagination.limit,
        fetchItems: (limit, offset) =>
          this.db.query.mediaItems.findMany({
            where,
            limit,
            offset,
            orderBy: [orderByClause, tieBreak],
            columns: MEDIA_ITEM_RESPONSE_COLUMNS,
            with: {
              creator: {
                columns: {
                  id: true,
                  email: true,
                  name: true,
                },
              },
            },
          }),
        countQuery: { db: this.db, table: mediaItems, where },
      });
      const usage = await countMediaUses(
        this.db,
        page.items.map((item) => item.id)
      );
      return {
        ...page,
        items: page.items.map((item) => ({
          ...item,
          usage: usage.get(item.id) ?? { total: 0, live: 0 },
        })),
      };
    } catch (error) {
      this.handleError(error, 'list');
    }
  }

  /**
   * The creator's whole library in four numbers (Codex-a6ofh.1.6): the
   * library header and its needs-attention line, which the paged list cannot
   * give (its total is its filter's). One scan of the creator's live rows.
   */
  async summary(creatorId: string): Promise<MediaLibrarySummary> {
    try {
      const [row] = await this.db
        .select({
          total: sql<number>`count(*)`.mapWith(Number),
          // sum() of a bigint is numeric, which arrives as a string.
          totalBytes:
            sql<number>`coalesce(sum(${mediaItems.fileSizeBytes}), 0)`.mapWith(
              Number
            ),
          failed:
            sql<number>`count(*) filter (where ${eq(mediaItems.status, MEDIA_STATUS.FAILED)})`.mapWith(
              Number
            ),
          stopped:
            sql<number>`count(*) filter (where ${stalledUpload(new Date())})`.mapWith(
              Number
            ),
        })
        .from(mediaItems)
        .where(scopedNotDeleted(mediaItems, creatorId));
      // An aggregate with no GROUP BY always returns one row; zeros here
      // would tell the creator their library is empty.
      if (!row) {
        throw new InternalServiceError('Media summary returned no row', {
          creatorId,
        });
      }
      return row;
    } catch (error) {
      this.handleError(error, 'summary');
    }
  }

  /**
   * Update media status
   *
   * Convenience method for transcoding service to update status.
   * Common flow:
   * - 'uploading' -> 'uploaded' (after S3 upload complete)
   * - 'uploaded' -> 'transcoding' (transcoding started)
   * - 'transcoding' -> 'ready' (transcoding complete)
   * - 'transcoding' -> 'failed' (transcoding failed)
   *
   * @param id - Media item ID
   * @param status - New status
   * @param creatorId - Creator ID (for authorization)
   * @returns Updated media item
   */
  async updateStatus(
    id: string,
    status:
      | typeof MEDIA_STATUS.UPLOADING
      | typeof MEDIA_STATUS.UPLOADED
      | typeof MEDIA_STATUS.TRANSCODING
      | typeof MEDIA_STATUS.READY
      | typeof MEDIA_STATUS.FAILED,
    creatorId: string
  ): Promise<MediaItem> {
    // State transitions are enforced by:
    // 1. DB CHECK constraint (status_ready_requires_keys) for the critical ready path
    // 2. TranscodingService atomic WHERE (eq(status, 'transcoding')) for webhook updates
    // 3. upload-complete handler checking current status before calling this
    // No extra DB roundtrip here — avoids Neon proxy hang in workerd.
    const updated = await this.applyUpdate(id, { status }, creatorId);
    publishMediaStatus(this.mediaStatus, updated, this.obs);
    return updated;
  }

  /**
   * Record the uploading tab's own measurement of the file's runtime, so the
   * runtime badge shows before transcoding completes. Only into an empty
   * column, in the same statement: the completion webhook's figure, measured
   * off the transcoded output, is the better authority and is never
   * overwritten, even by an upload-complete re-POST racing it.
   *
   * Advisory, so it never throws: a badge must not cost the upload its
   * `uploaded` step (upload-complete calls this first). A failure is logged.
   */
  async recordClientDuration(
    id: string,
    creatorId: string,
    durationSeconds: number
  ): Promise<void> {
    try {
      await this.db
        .update(mediaItems)
        .set({ durationSeconds, updatedAt: new Date() })
        .where(
          and(
            eq(mediaItems.id, id),
            scopedNotDeleted(mediaItems, creatorId),
            isNull(mediaItems.durationSeconds)
          )
        );
    } catch (error) {
      this.obs.error('media.client_duration_not_recorded', {
        mediaId: id,
        error: messageForLog(error),
      });
    }
  }

  /**
   * Record that the upload finished: `uploading` -> `uploaded`, stamping
   * `uploaded_at`. The maintenance cron gives up on an upload 24 h after that
   * stamp, so it must be the time the file arrived.
   *
   * Guarded on `uploading`: upload-complete is idempotent (a re-POST
   * re-triggers transcoding), and a repeat must not move the stamp.
   */
  async markUploaded(id: string, creatorId: string): Promise<void> {
    try {
      const [uploaded] = await this.db
        .update(mediaItems)
        .set({
          status: MEDIA_STATUS.UPLOADED,
          uploadedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(mediaItems.id, id),
            scopedNotDeleted(mediaItems, creatorId),
            eq(mediaItems.status, MEDIA_STATUS.UPLOADING)
          )
        )
        .returning();
      if (uploaded) publishMediaStatus(this.mediaStatus, uploaded, this.obs);
    } catch (error) {
      this.handleError(error, 'markUploaded');
    }
  }

  /**
   * Mark media as ready with transcoding metadata
   *
   * Called by transcoding service when HLS generation is complete.
   *
   * @param id - Media item ID
   * @param metadata - Transcoding metadata (HLS playlist, thumbnail, dimensions, duration)
   * @param creatorId - Creator ID (for authorization)
   * @returns Updated media item
   */
  async markAsReady(
    id: string,
    metadata: {
      hlsMasterPlaylistKey: string;
      thumbnailKey: string;
      durationSeconds: number;
      width?: number;
      height?: number;
    },
    creatorId: string
  ): Promise<MediaItem> {
    const ready = await this.applyUpdate(
      id,
      {
        status: MEDIA_STATUS.READY,
        hlsMasterPlaylistKey: metadata.hlsMasterPlaylistKey,
        thumbnailKey: metadata.thumbnailKey,
        durationSeconds: metadata.durationSeconds,
        width: metadata.width,
        height: metadata.height,
      },
      creatorId
    );
    publishMediaStatus(this.mediaStatus, ready, this.obs);
    return ready;
  }

  /**
   * Record that triggering transcoding failed.
   *
   * The upload-complete handler makes the media-api transcode call in the
   * background (ctx.background) and returns immediately, so a failed hop
   * (media-api unreachable or down, worker auth refusing it) would otherwise
   * be invisible — the media row sits in 'uploaded' with no signal. Persisting the error makes it diagnosable: the row records
   * `transcodingError` (for the logs and the owner, never served; the studio
   * shows the sentence for the code), and the row stays in 'uploaded' so
   * re-POSTing /upload-complete re-dispatches (the existing idempotent recovery
   * path). The code TRANSCODER_UNAVAILABLE marks the row as waiting, so the
   * maintenance cron re-dispatches it too. The transcoding service's claim
   * flips status → 'transcoding' and clears both fields.
   *
   * Guarded on 'uploaded': when media-api answered late, after it had already
   * claimed the row, this must not stamp an error on a running transcode.
   *
   * A single scoped UPDATE: it runs after the response, and ctx.background
   * holds the registry's db cleanup off until it settles.
   */
  async recordTranscodingTriggerFailure(
    id: string,
    creatorId: string,
    error: string
  ): Promise<void> {
    const [waiting] = await this.db
      .update(mediaItems)
      .set({
        transcodingError: error.slice(0, TRANSCODING_ERROR_MAX_LENGTH),
        transcodingErrorCode: TRANSCODING_ERROR_CODES.TRANSCODER_UNAVAILABLE,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(mediaItems.id, id),
          scopedNotDeleted(mediaItems, creatorId),
          eq(mediaItems.status, MEDIA_STATUS.UPLOADED)
        )
      )
      .returning();
    // A waiting row: the status object retries it within minutes.
    if (waiting) publishMediaStatus(this.mediaStatus, waiting, this.obs);
  }
}
