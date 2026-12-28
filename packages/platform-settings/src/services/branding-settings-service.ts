/**
 * Branding Settings Service
 *
 * Manages organization branding: logo and primary color.
 * Uses R2 for logo storage with public URLs.
 */

import type { R2Service } from '@codex/cloudflare-clients';
import {
  MEDIA_STATUS,
  MEDIA_TYPES,
  MIME_TYPES,
  R2_OVERWRITTEN_OBJECT_CACHE_CONTROL,
} from '@codex/constants';
import {
  type dbHttp,
  type dbWs,
  schema,
  scopedNotDeleted,
} from '@codex/database';
import {
  BaseService,
  BusinessLogicError,
  ForbiddenError,
  InternalServiceError,
  NotFoundError,
  ValidationError,
} from '@codex/service-errors';
import type { BrandingSettingsResponse } from '@codex/shared-types';
import {
  ALLOWED_LOGO_MIME_TYPES,
  DEFAULT_BRANDING,
  emailLogoKey,
  type FrontPicture,
  type FrontPoster,
  type FrontSettings,
  frontSettingsSchema,
  mayChooseLook,
  pricingFaqSchema,
  readFront,
  type StoredFront,
  type UpdateBrandingInput,
} from '@codex/validation';
import { and, eq } from 'drizzle-orm';
import { InvalidFileTypeError, SettingsUpsertError } from '../errors';
import { overridesToStore, readOverrides } from './overrides-to-store';

/**
 * Configuration for BrandingSettingsService
 */
export interface BrandingSettingsConfig {
  /** Database connection (supports both HTTP and WebSocket clients) */
  db: typeof dbHttp | typeof dbWs;
  /** Runtime environment */
  environment: string;
  /** Organization ID for scoping */
  organizationId: string;
  /** R2 service for logo storage */
  r2?: R2Service;
  /** Public URL base for R2 bucket (e.g., https://bucket.r2.cloudflarestorage.com) */
  r2PublicUrlBase?: string;
  /**
   * Where a logo key goes when its R2 delete fails, so the orphan sweep can
   * reclaim it (Codex-r85jo.5). Without it the key survives only in a log line.
   */
  orphanRecorder?: LogoOrphanRecorder;
}

/**
 * The one method of `@codex/image-processing`'s `OrphanedFileService` this
 * service needs. It is declared structurally so that platform-settings takes
 * no dependency on image-processing; the service registry passes the real
 * service.
 */
export interface LogoOrphanRecorder {
  recordOrphanedFiles(
    inputs: {
      r2Key: string;
      imageType: 'logo';
      entityId: string;
      entityType: 'organization';
    }[]
  ): Promise<unknown>;
}

/**
 * A stored radius (varchar), or the 0.5 default when the text isn't a number.
 * 0 is a real radius, the Shape slider's "Sharp" end, so `|| 0.5` read every
 * saved 0 back as 0.5 (Codex-jxa7t). Density keeps `|| 1`: its minimum is 0.75.
 */
function storedRadius(text: string): number {
  const radius = Number.parseFloat(text);
  return Number.isFinite(radius) ? radius : 0.5;
}

/**
 * The org's part of the Front's settings, from the brand save. The route has
 * already checked it (`frontJsonSchema`); this is the service's own check,
 * as `pricingFaq` has. Null clears the org's part.
 */
function parseOrgFront(json: string | null): FrontSettings {
  if (json === null) return {};
  try {
    return frontSettingsSchema.parse(JSON.parse(json));
  } catch {
    throw new ValidationError(
      'front must be valid JSON matching the Front settings schema'
    );
  }
}

/** The org's new settings, with the uploads the row already holds kept. */
function withUploads(
  settings: FrontSettings,
  stored: StoredFront
): StoredFront {
  return {
    ...settings,
    ...(stored.picture ? { picture: stored.picture } : {}),
    ...(stored.poster ? { poster: stored.poster } : {}),
  };
}

/** The Front's value as the column keeps it: nothing at all is null. */
function frontText(front: StoredFront): string | null {
  return Object.keys(front).length > 0 ? JSON.stringify(front) : null;
}

/** What a locked brand write works from. */
interface LockedBrand {
  front: StoredFront;
  /** The override map's text, as stored: it may not be readable. */
  tokenOverrides: string | null;
  slug: string | null;
}

/**
 * BrandingSettingsService
 *
 * Handles branding configuration (logo, colors) for an organization.
 * Uses composition pattern - instantiated by PlatformSettingsService.
 */
export class BrandingSettingsService extends BaseService {
  private readonly organizationId: string;
  private readonly r2?: R2Service;
  private readonly r2PublicUrlBase?: string;
  private readonly orphanRecorder?: LogoOrphanRecorder;

  constructor(config: BrandingSettingsConfig) {
    super(config);
    this.organizationId = config.organizationId;
    this.r2 = config.r2;
    this.r2PublicUrlBase = config.r2PublicUrlBase;
    this.orphanRecorder = config.orphanRecorder;
  }

  /**
   * Record a logo key whose R2 delete failed, for the orphan sweep
   * (Codex-r85jo.5).
   *
   * Before this, every such failure was logged and then dropped. Once the row
   * no longer names the key, nothing in the system could, and the key and the
   * live logo share the `logos/{orgId}/` prefix, so no scan can tell them
   * apart. The sweep checks each key before deleting it, so a key a later
   * upload re-uses is kept (Codex-r85jo.6).
   *
   * Never throws. Every caller is already on a failure path with its own
   * outcome to deliver, and bookkeeping must not replace it. If the record
   * cannot be written, the key is logged at ERROR, because that line is then
   * the only thing that can still name the object.
   */
  private async recordOrphanedLogo(
    r2Key: string,
    context: string,
    cause: unknown
  ): Promise<void> {
    const details = {
      organizationId: this.organizationId,
      r2Path: r2Key,
      context,
      error: String(cause),
    };
    if (!this.orphanRecorder) {
      this.obs.error(
        'Logo R2 delete failed with no orphan recorder; the key is untracked',
        details
      );
      return;
    }
    try {
      await this.orphanRecorder.recordOrphanedFiles([
        {
          r2Key,
          imageType: 'logo',
          entityId: this.organizationId,
          entityType: 'organization',
        },
      ]);
      this.obs.warn(
        'Logo R2 delete failed; recorded for the orphan sweep',
        details
      );
    } catch (recordError) {
      this.obs.error('Failed to record orphaned logo; the key is untracked', {
        ...details,
        recordError: String(recordError),
      });
    }
  }

  /**
   * Get branding settings for the organization.
   * Returns defaults if no settings exist.
   */
  async get(): Promise<BrandingSettingsResponse> {
    const result = await this.db
      .select({
        logoUrl: schema.brandingSettings.logoUrl,
        primaryColorHex: schema.brandingSettings.primaryColorHex,
        secondaryColorHex: schema.brandingSettings.secondaryColorHex,
        accentColorHex: schema.brandingSettings.accentColorHex,
        backgroundColorHex: schema.brandingSettings.backgroundColorHex,
        fontBody: schema.brandingSettings.fontBody,
        fontHeading: schema.brandingSettings.fontHeading,
        radiusValue: schema.brandingSettings.radiusValue,
        densityValue: schema.brandingSettings.densityValue,
        introVideoMediaItemId: schema.brandingSettings.introVideoMediaItemId,
        tokenOverrides: schema.brandingSettings.tokenOverrides,
        darkModeOverrides: schema.brandingSettings.darkModeOverrides,
        darkTokenOverrides: schema.brandingSettings.darkTokenOverrides,
        pricingFaq: schema.brandingSettings.pricingFaq,
        front: schema.brandingSettings.front,
      })
      .from(schema.brandingSettings)
      .where(eq(schema.brandingSettings.organizationId, this.organizationId))
      .limit(1);

    const row = result[0];
    if (!row) {
      this.obs.info('No branding settings found, returning defaults', {
        organizationId: this.organizationId,
      });
      return { ...DEFAULT_BRANDING };
    }

    return this.mapRow(row);
  }

  /** Map a database row to the response shape */
  private mapRow(row: {
    logoUrl: string | null;
    primaryColorHex: string;
    secondaryColorHex: string | null;
    accentColorHex: string | null;
    backgroundColorHex: string | null;
    fontBody: string | null;
    fontHeading: string | null;
    radiusValue: string;
    densityValue: string;
    introVideoMediaItemId: string | null;
    tokenOverrides: string | null;
    darkModeOverrides: string | null;
    darkTokenOverrides: string | null;
    pricingFaq: string | null;
    front: string | null;
  }): BrandingSettingsResponse {
    return {
      logoUrl: row.logoUrl,
      primaryColorHex: row.primaryColorHex,
      secondaryColorHex: row.secondaryColorHex,
      accentColorHex: row.accentColorHex,
      backgroundColorHex: row.backgroundColorHex,
      fontBody: row.fontBody,
      fontHeading: row.fontHeading,
      radiusValue: storedRadius(row.radiusValue),
      densityValue: parseFloat(row.densityValue) || 1,
      introVideoMediaItemId: row.introVideoMediaItemId,
      tokenOverrides: row.tokenOverrides,
      darkModeOverrides: row.darkModeOverrides,
      darkTokenOverrides: row.darkTokenOverrides,
      pricingFaq: row.pricingFaq,
      front: row.front,
    };
  }

  /**
   * Update branding settings.
   * Uses upsert pattern to create or update.
   */
  async update(input: UpdateBrandingInput): Promise<BrandingSettingsResponse> {
    // Ensure hub row exists first
    await this.ensurePlatformSettingsExists();

    // Build update values from input (only include fields that were provided).
    // Fine-tune fields (text/heading/body weight, shadow scale/color, etc.) are
    // routed exclusively through tokenOverrides JSON since Codex-g49b4 dropped
    // the broken-out columns.
    const updateValues: Record<string, unknown> = {};
    const fieldMap: Record<string, keyof UpdateBrandingInput> = {
      primaryColorHex: 'primaryColorHex',
      secondaryColorHex: 'secondaryColorHex',
      accentColorHex: 'accentColorHex',
      backgroundColorHex: 'backgroundColorHex',
      fontBody: 'fontBody',
      fontHeading: 'fontHeading',
      radiusValue: 'radiusValue',
      densityValue: 'densityValue',
      tokenOverrides: 'tokenOverrides',
      darkModeOverrides: 'darkModeOverrides',
      darkTokenOverrides: 'darkTokenOverrides',
      pricingFaq: 'pricingFaq',
    };

    // Server-side JSON validation for pricingFaq (defense-in-depth)
    if (input.pricingFaq !== undefined && input.pricingFaq !== null) {
      try {
        const parsed = JSON.parse(input.pricingFaq);
        pricingFaqSchema.parse(parsed);
      } catch {
        throw new ValidationError(
          'pricingFaq must be valid JSON matching the FAQ schema'
        );
      }
    }

    for (const [dbField, inputField] of Object.entries(fieldMap)) {
      if (input[inputField] !== undefined) {
        const val = input[inputField];
        // Convert numbers to strings for varchar columns (radius/density)
        updateValues[dbField] = typeof val === 'number' ? String(val) : val;
      }
    }

    // The look lives in the override map, which a save sends whole.
    const { look, tokenOverrides } = input;
    const writesMap = look !== undefined || tokenOverrides !== undefined;

    // If no updates, just return current state
    if (
      Object.keys(updateValues).length === 0 &&
      input.front === undefined &&
      !writesMap
    ) {
      return this.get();
    }

    // Two values are worked out from what the row already holds: the Front's
    // settings keep its uploads, and the override map keeps its look. One
    // locked read and the write, in one transaction, so an upload or a look
    // landing between them is never written over.
    if (input.front !== undefined || writesMap) {
      const settings =
        input.front !== undefined ? parseOrgFront(input.front) : undefined;
      const { branding } = await this.writeLocked(
        ({ front, tokenOverrides: stored, slug }) => ({
          ...updateValues,
          ...(settings
            ? { front: frontText(withUploads(settings, front)) }
            : {}),
          ...(writesMap
            ? {
                tokenOverrides: this.nextOverrides(slug, {
                  stored,
                  sent: tokenOverrides,
                  look,
                }),
              }
            : {}),
        })
      );
      this.obs.info('Branding settings updated', {
        organizationId: this.organizationId,
        updatedFields: Object.keys(input),
      });
      return branding;
    }

    // Upsert branding settings.
    // updateValues must be spread into BOTH .values() and the conflict set —
    // the set clause only fires on UPDATE (existing row), so fields like
    // fontBody that aren't in .values() would be silently dropped on INSERT.
    const result = await this.db
      .insert(schema.brandingSettings)
      .values({
        ...(updateValues as Partial<
          typeof schema.brandingSettings.$inferInsert
        >),
        organizationId: this.organizationId,
        // primaryColorHex is NOT NULL — fall back to default if not provided
        primaryColorHex:
          (updateValues.primaryColorHex as string | undefined) ??
          DEFAULT_BRANDING.primaryColorHex,
      })
      .onConflictDoUpdate({
        target: schema.brandingSettings.organizationId,
        set: {
          ...updateValues,
          updatedAt: new Date(),
        },
      })
      .returning();

    this.obs.info('Branding settings updated', {
      organizationId: this.organizationId,
      updatedFields: Object.keys(updateValues),
    });

    const row = result[0];
    if (!row) {
      throw new SettingsUpsertError('branding', this.organizationId);
    }
    return this.mapRow(row);
  }

  /**
   * Upload a new logo.
   * MIME type and size validated by the multipart handler. SVG content
   * sanitization is performed by this method (see inline comment below).
   *
   * @param validatedFile - Validated file data from multipart handler
   * @returns Updated branding settings with new logo URL
   */
  async uploadLogo(
    validatedFile: import('@codex/validation').ValidatedLogoFile
  ): Promise<BrandingSettingsResponse> {
    if (!this.r2) {
      throw new InternalServiceError(
        'R2 service not configured for logo uploads'
      );
    }

    let { buffer } = validatedFile;
    const { mimeType } = validatedFile;

    // SVG sanitization — strip <script>, on-*, javascript:, foreignObject, etc.
    // Required per packages/image-processing/CLAUDE.md: "MUST sanitize ALL SVG
    // uploads with sanitizeSvgContent() — unsanitized SVGs are XSS vectors"
    // (This used to cite ImageProcessingService.processOrgLogo as the pattern
    // it mirrors. That method was a second, unreachable org-logo implementation
    // and was removed in Codex-z520h — THIS is the only org-logo path.)
    if (mimeType === 'image/svg+xml') {
      const { sanitizeSvgContent } = await import('@codex/validation');
      const svgText = new TextDecoder().decode(new Uint8Array(buffer));
      const sanitized = await sanitizeSvgContent(svgText);
      buffer = new TextEncoder().encode(sanitized).buffer as ArrayBuffer;
    }

    // Generate R2 path for logo
    const extension = this.getExtensionFromMimeType(mimeType);
    const r2Path = `logos/${this.organizationId}/logo.${extension}`;

    // Get old logo path before upload (for deletion after success)
    const currentResult = await this.db
      .select({ logoR2Path: schema.brandingSettings.logoR2Path })
      .from(schema.brandingSettings)
      .where(eq(schema.brandingSettings.organizationId, this.organizationId))
      .limit(1);

    const oldLogoPath = currentResult[0]?.logoR2Path;

    // Step 1: Upload new logo to R2 first.
    //
    // ONE POLICY FOR BOTH MIME BRANCHES, and it is not written here — it is
    // `R2_OVERWRITTEN_OBJECT_CACHE_CONTROL` from `@codex/constants`, shared
    // with the image pipeline in `@codex/image-processing`. `r2Path` above is
    // `logos/{organizationId}/logo.{ext}` for both branches: deterministic,
    // and overwritten in place on every re-upload of the same file type, which
    // is exactly the invariant that constant encodes.
    //
    // The raster branch used to declare `public, max-age=31536000` on the
    // grounds that "mime-distinct keys prevent stale reads" — but distinct MIME
    // types are the only case the extension distinguishes, and replacing a PNG
    // with a PNG writes new bytes at the identical key. A viewer could then be
    // served the superseded logo for up to a year, with no version query and no
    // content hash in the URL to break the tie, and no purge path (Codex-p3rre).
    // The SVG branch was the only one that had the right shape, and the two
    // hand-written strings are now one central decision.
    await this.r2.put(r2Path, buffer, undefined, {
      contentType: mimeType,
      cacheControl: R2_OVERWRITTEN_OBJECT_CACHE_CONTROL,
    });

    // Build public URL
    const logoUrl = this.r2PublicUrlBase
      ? `${this.r2PublicUrlBase}/${r2Path}`
      : r2Path;

    try {
      // Step 2: Update database with new logo
      // Ensure hub row exists
      await this.ensurePlatformSettingsExists();

      const result = await this.db
        .insert(schema.brandingSettings)
        .values({
          organizationId: this.organizationId,
          logoUrl,
          logoR2Path: r2Path,
          primaryColorHex: DEFAULT_BRANDING.primaryColorHex,
        })
        .onConflictDoUpdate({
          target: schema.brandingSettings.organizationId,
          set: {
            logoUrl,
            logoR2Path: r2Path,
            updatedAt: new Date(),
          },
        })
        .returning();

      this.obs.info('Logo uploaded', {
        organizationId: this.organizationId,
        r2Path,
        logoUrl,
      });

      const row = result[0];
      if (!row) {
        throw new SettingsUpsertError(
          'branding',
          this.organizationId,
          'logo_upload'
        );
      }

      // Step 3: Success - delete old logo (non-blocking)
      if (oldLogoPath && oldLogoPath !== r2Path) {
        try {
          await this.r2.delete(oldLogoPath);
          this.obs.info('Deleted old logo', {
            organizationId: this.organizationId,
            r2Path: oldLogoPath,
          });
        } catch (error) {
          // Non-blocking: the new logo is live, so the upload succeeded. The
          // old key is recorded so the sweep can reclaim it.
          await this.recordOrphanedLogo(oldLogoPath, 'logo-replace', error);
        }
      }

      if (oldLogoPath) await this.dropEmailLogo();

      return this.mapRow(row);
    } catch (error) {
      // Step 4: Compensation, only for a key the row does NOT already address.
      // Logo keys are `logos/{orgId}/logo.{ext}`, so replacing a logo with one
      // of the same type writes to the key the row still points at. The put
      // has already overwritten the old bytes, so deleting now would remove
      // the org's LIVE logo. Leaving it is self-healing: the row's URL serves
      // the new bytes, and a retry converges (Codex-r85jo.5).
      if (r2Path !== oldLogoPath) {
        try {
          await this.r2.delete(r2Path);
          this.obs.info('Compensation: deleted new logo after DB failure', {
            organizationId: this.organizationId,
            r2Path,
          });
        } catch (cleanupError) {
          await this.recordOrphanedLogo(
            r2Path,
            'logo-upload-compensation',
            cleanupError
          );
        }
      }
      throw error;
    }
  }

  /**
   * Delete the current logo.
   * Removes from R2 and updates database.
   */
  async deleteLogo(): Promise<BrandingSettingsResponse> {
    if (!this.r2) {
      throw new InternalServiceError(
        'R2 service not configured for logo operations'
      );
    }

    // Get current logo path
    const currentResult = await this.db
      .select({ logoR2Path: schema.brandingSettings.logoR2Path })
      .from(schema.brandingSettings)
      .where(eq(schema.brandingSettings.organizationId, this.organizationId))
      .limit(1);

    const currentRow = currentResult[0];
    if (currentRow?.logoR2Path) {
      try {
        await this.r2.delete(currentRow.logoR2Path);
        this.obs.info('Deleted logo from R2', {
          organizationId: this.organizationId,
          r2Path: currentRow.logoR2Path,
        });
      } catch (error) {
        // The row is still cleared below: the user asked for the logo to stop
        // showing, and that does not need R2. The key is recorded first,
        // because once the row is cleared nothing else can name it.
        await this.recordOrphanedLogo(
          currentRow.logoR2Path,
          'logo-delete',
          error
        );
      }
    }

    // Update database to clear logo
    if (currentRow) {
      await this.db
        .update(schema.brandingSettings)
        .set({
          logoUrl: null,
          logoR2Path: null,
          updatedAt: new Date(),
        })
        .where(eq(schema.brandingSettings.organizationId, this.organizationId));
      await this.dropEmailLogo();
    }

    return this.get();
  }

  /**
   * The small copy of the logo that emails show (`ImageProcessingService.
   * emailLogo`) goes with the logo it was made from. Never throws: that one is
   * gone or replaced by now, and a stale copy is never served.
   */
  private async dropEmailLogo(): Promise<void> {
    const key = emailLogoKey(this.organizationId);
    try {
      await this.r2?.delete(key);
    } catch (error) {
      await this.recordOrphanedLogo(key, 'email-logo', error);
    }
  }

  // ── Intro film ───────────────────────────────────────────────────

  /**
   * Link a media item as the org's intro film, the film its landing page
   * plays (Codex-376dl). It must be the caller's own, not deleted, a video,
   * and finished: the studio lists only ready videos, so nothing waits on
   * transcoding here. Only the id is stored. The landing builds the film's
   * URLs from the media row on each read (`resolveIntroFilm`), so a stored
   * URL can never point at a file the CDN does not serve (Codex-aexid).
   *
   * Another user's media reads as not found, exactly as a missing id does:
   * the ownership scope is in the WHERE, so the answer never says whether
   * someone else's media exists.
   *
   * The check and the link are one transaction, the check a LOCKING read
   * (FOR KEY SHARE): a media delete holds the row FOR UPDATE while it checks
   * the item's uses, so a link that started after it waits, re-reads the row,
   * finds it deleted and refuses, and one that committed first is seen by the
   * delete, which then refuses (Codex-6sbn1).
   */
  async linkIntroVideo(
    mediaItemId: string,
    creatorId: string
  ): Promise<BrandingSettingsResponse> {
    const result = await (this.db as typeof dbWs).transaction(async (tx) => {
      const [media] = await tx
        .select({
          status: schema.mediaItems.status,
          mediaType: schema.mediaItems.mediaType,
        })
        .from(schema.mediaItems)
        .where(
          and(
            eq(schema.mediaItems.id, mediaItemId),
            scopedNotDeleted(schema.mediaItems, creatorId)
          )
        )
        .for('key share');

      if (!media) {
        throw new NotFoundError('Media item not found');
      }
      if (media.mediaType !== MEDIA_TYPES.VIDEO) {
        throw new ValidationError('The intro film must be a video');
      }
      if (media.status !== MEDIA_STATUS.READY) {
        throw new BusinessLogicError(
          'This video is still processing. Pick it once it is ready.'
        );
      }

      // ensurePlatformSettingsExists, inside the transaction.
      await tx
        .insert(schema.platformSettings)
        .values({ organizationId: this.organizationId })
        .onConflictDoNothing();

      return tx
        .insert(schema.brandingSettings)
        .values({
          organizationId: this.organizationId,
          introVideoMediaItemId: mediaItemId,
          primaryColorHex: DEFAULT_BRANDING.primaryColorHex,
        })
        .onConflictDoUpdate({
          target: schema.brandingSettings.organizationId,
          set: {
            introVideoMediaItemId: mediaItemId,
            updatedAt: new Date(),
          },
        })
        .returning();
    });

    this.obs.info('Intro video linked', {
      organizationId: this.organizationId,
      mediaItemId,
    });

    const row = result[0];
    if (!row) {
      throw new SettingsUpsertError(
        'branding',
        this.organizationId,
        'intro_video'
      );
    }
    return this.mapRow(row);
  }

  /**
   * Take the intro film off the landing page. Only the link goes: the film
   * stays in the creator's media library, where content may also use it.
   * (The old intro was an upload made for this slot alone, so removing it
   * once deleted the media item and its files.)
   */
  async unlinkIntroVideo(): Promise<BrandingSettingsResponse> {
    await this.db
      .update(schema.brandingSettings)
      .set({ introVideoMediaItemId: null, updatedAt: new Date() })
      .where(eq(schema.brandingSettings.organizationId, this.organizationId));

    this.obs.info('Intro video unlinked', {
      organizationId: this.organizationId,
    });

    return this.get();
  }

  // ── The Front's picture and poster (Codex-4mxee.12.3) ────────────

  /**
   * Point the Front at a picture its upload has just stored. Returns the
   * picture it replaced, if any, so the caller can delete that one's files
   * once this write has landed (never before: until then the row names it).
   */
  async setFrontPicture(picture: FrontPicture): Promise<{
    branding: BrandingSettingsResponse;
    replaced: FrontPicture | undefined;
  }> {
    const { branding, before } = await this.writeFront((stored) => ({
      ...stored,
      picture,
    }));
    this.obs.info('Front picture set', {
      organizationId: this.organizationId,
      key: picture.key,
    });
    const replaced =
      before.picture && before.picture.key !== picture.key
        ? before.picture
        : undefined;
    return { branding, replaced };
  }

  /**
   * Take the Front's picture away. Returns it, so the caller can delete its
   * files after this write.
   */
  async clearFrontPicture(): Promise<{
    branding: BrandingSettingsResponse;
    replaced: FrontPicture | undefined;
  }> {
    const { branding, before } = await this.writeFront(
      ({ picture: _gone, ...rest }) => rest
    );
    return { branding, replaced: before.picture };
  }

  /**
   * Note the colours the world's poster was last drawn in. Its files live
   * under one key per set of colours, so an older poster stays where it is
   * for any page still naming it.
   */
  async setFrontPoster(poster: FrontPoster): Promise<BrandingSettingsResponse> {
    const { branding } = await this.writeFront((stored) => ({
      ...stored,
      poster,
    }));
    this.obs.info('Front poster set', {
      organizationId: this.organizationId,
      colours: poster.colours,
    });
    return branding;
  }

  /**
   * The override map to store: what was sent, wearing the look that stands.
   * Only a space that may choose its look may send one.
   *
   * A stored map that can't be read is said in the log, without its text: the
   * org has silently lost every fine setting in it, and nothing else tells.
   */
  private nextOverrides(
    slug: string | null,
    save: Parameters<typeof overridesToStore>[0]
  ): string | null {
    if (save.look !== undefined && !mayChooseLook(slug)) {
      throw new ForbiddenError("This space can't choose its look yet");
    }
    if (!readOverrides(save.stored)) {
      this.obs.error('Stored brand overrides cannot be read', {
        organizationId: this.organizationId,
      });
    }
    return overridesToStore(save);
  }

  /** The one writer of `front` alone: see {@link writeLocked}. */
  private async writeFront(
    next: (stored: StoredFront) => StoredFront
  ): Promise<{ branding: BrandingSettingsResponse; before: StoredFront }> {
    const { branding, before } = await this.writeLocked(({ front }) => ({
      front: frontText(next(front)),
    }));
    return { branding, before: before.front };
  }

  /**
   * Write brand fields worked out from what the row holds. Reads it under a
   * lock, hands it to `next`, and writes what comes back in the same
   * transaction, so two saves can't each work from the other's old value.
   *
   * The lock is taken on the settings hub row too: on a space's first brand
   * save there is no branding row yet, and `FOR UPDATE` on a row that isn't
   * there holds nobody back.
   */
  private async writeLocked(
    next: (stored: LockedBrand) => Record<string, unknown>
  ): Promise<{ branding: BrandingSettingsResponse; before: LockedBrand }> {
    const result = await (this.db as typeof dbWs).transaction(async (tx) => {
      await tx
        .insert(schema.platformSettings)
        .values({ organizationId: this.organizationId })
        .onConflictDoNothing();
      await tx
        .select({ organizationId: schema.platformSettings.organizationId })
        .from(schema.platformSettings)
        .where(eq(schema.platformSettings.organizationId, this.organizationId))
        .for('update');
      const [current] = await tx
        .select({
          front: schema.brandingSettings.front,
          tokenOverrides: schema.brandingSettings.tokenOverrides,
        })
        .from(schema.brandingSettings)
        .where(eq(schema.brandingSettings.organizationId, this.organizationId))
        .limit(1)
        .for('update');
      const [org] = await tx
        .select({ slug: schema.organizations.slug })
        .from(schema.organizations)
        .where(eq(schema.organizations.id, this.organizationId))
        .limit(1);
      const before: LockedBrand = {
        front: readFront(current?.front),
        tokenOverrides: current?.tokenOverrides ?? null,
        slug: org?.slug ?? null,
      };
      const values = next(before);
      const [row] = await tx
        .insert(schema.brandingSettings)
        .values({
          ...(values as Partial<typeof schema.brandingSettings.$inferInsert>),
          organizationId: this.organizationId,
          primaryColorHex:
            (values.primaryColorHex as string | undefined) ??
            DEFAULT_BRANDING.primaryColorHex,
        })
        .onConflictDoUpdate({
          target: schema.brandingSettings.organizationId,
          set: { ...values, updatedAt: new Date() },
        })
        .returning();
      return { row, before };
    });
    if (!result.row) {
      throw new SettingsUpsertError('branding', this.organizationId);
    }
    return { branding: this.mapRow(result.row), before: result.before };
  }

  // ── Private Helpers ─────────────────────────────────────────────

  /**
   * Ensure platform_settings hub row exists for the organization.
   * Creates if missing.
   */
  private async ensurePlatformSettingsExists(): Promise<void> {
    await this.db
      .insert(schema.platformSettings)
      .values({ organizationId: this.organizationId })
      .onConflictDoNothing();
  }

  /**
   * Get file extension from MIME type.
   */
  private getExtensionFromMimeType(mimeType: string): string {
    let extension = '';
    switch (mimeType) {
      case MIME_TYPES.IMAGE.PNG:
        extension = 'png';
        break;
      case MIME_TYPES.IMAGE.JPEG:
        extension = 'jpg';
        break;
      case MIME_TYPES.IMAGE.WEBP:
        extension = 'webp';
        break;
      case MIME_TYPES.IMAGE.SVG:
        extension = 'svg';
        break;
      default:
        throw new InvalidFileTypeError(mimeType, ALLOWED_LOGO_MIME_TYPES);
    }
    return extension;
  }
}
