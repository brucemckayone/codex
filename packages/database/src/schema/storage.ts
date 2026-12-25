import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/**
 * Image types that can become orphaned
 * Aligned with ImageProcessingService usage
 */
export const ORPHANED_IMAGE_TYPES = [
  'avatar',
  'logo',
  'content_thumbnail',
  'transcoding_artifact',
  // The four stills whose DB write the CALLER owns (Codex-29fs0). Without these
  // the CHECK below rejects their orphan rows, so a failed cleanup would be
  // logged and never swept.
  'category_cover',
  'course_cover',
  'course_hero',
  'course_signature',
  // A portal's cover drawn as an engraving (`courses.cover_engraving`): two
  // files beside the cover's own, under names the cover's clean-up can't guess.
  'course_engraving',
  // The guide's photograph (`courses.guide_picture_key`) and a stage's own
  // picture (`course_stages.picture_key`).
  'course_guide',
  'stage_picture',
  // Free-placement landing-page images (Codex-61zsk.10, contract amendment
  // A3). UNLIKE the types above, this one has no DB column at all —
  // `imageId` is a fresh uuid per upload, so there is nothing to overwrite in
  // place, and a key becomes orphaned only when `CourseJourneyService.
  // saveJourneyPage` finds it no longer referenced anywhere in the page's
  // `sections` jsonb. Without this entry the CHECK below rejects those orphan
  // rows and `recordOrphansOrLog` falls back to a log line nothing sweeps.
  'page_image',
] as const;

export type OrphanedImageType = (typeof ORPHANED_IMAGE_TYPES)[number];

/**
 * Entity types that own images
 */
export const ORPHANED_ENTITY_TYPES = [
  'user',
  'organization',
  'content',
  'media_item',
  'category',
  'course',
  'course_stage',
  // Owns `page_image` orphans (Codex-61zsk.10) — the landing page itself, NOT
  // its subject course, since a page image can sit on any block regardless of
  // what (or whether) the page presents.
  'landing_page',
] as const;

export type OrphanedEntityType = (typeof ORPHANED_ENTITY_TYPES)[number];

/**
 * Orphan cleanup status values
 */
export const ORPHAN_STATUS_VALUES = [
  'pending', // Awaiting cleanup
  'deleted', // Successfully deleted from R2
  'failed', // Cleanup failed after max attempts
  'retained', // Manually marked to keep (e.g., audit purposes)
] as const;

export type OrphanStatus = (typeof ORPHAN_STATUS_VALUES)[number];

/**
 * Orphaned Image Files
 *
 * Tracks R2 files that failed cleanup and need deferred deletion.
 * Used by OrphanedFileCleanupDO (Durable Object) for periodic batch cleanup.
 *
 * Orphan scenarios:
 * 1. R2 cleanup fails after successful DB update (network error, R2 unavailable)
 * 2. Entity deleted but R2 cleanup failed
 * 3. DB error after partial R2 upload (rolled back but files remain)
 * 4. A page image (`page_image`): recorded by its upload, and nominated again
 *    when a save drops it; the sweep deletes it only if no page shows it
 *
 * `page_image` rows are also the UPLOAD LEDGER (Codex-61zsk.17): a row of
 * any status proves an upload minted that object, and a save nominates only
 * those (`OrphanedFileService.mintedPageImageObjects`). Never purge
 * `page_image` rows as queue hygiene: once its row is gone, a dropped image
 * is skipped as never uploaded, and its R2 objects are kept for good.
 *
 * Cleanup strategy:
 * - Durable Object runs alarm every hour
 * - Processes up to 50 pending orphans per run
 * - Retries up to 3 times with exponential backoff
 * - After 3 failures, marks as 'failed' for manual review
 */
export const orphanedImageFiles = pgTable(
  'orphaned_image_files',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    // R2 storage location
    r2Key: varchar('r2_key', { length: 500 }).notNull(),

    // Classification
    imageType: varchar('image_type', { length: 50 })
      .notNull()
      .$type<OrphanedImageType>(),
    originalEntityId: varchar('original_entity_id', { length: 255 }),
    originalEntityType: varchar('original_entity_type', {
      length: 50,
    }).$type<OrphanedEntityType | null>(),

    // Tracking
    orphanedAt: timestamp('orphaned_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    cleanupAttempts: integer('cleanup_attempts').default(0).notNull(),
    lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),

    // Status
    status: varchar('status', { length: 50 })
      .default('pending')
      .notNull()
      .$type<OrphanStatus>(),
    errorMessage: text('error_message'),

    // Metadata
    fileSizeBytes: bigint('file_size_bytes', { mode: 'number' }),

    // Timestamps
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    // Primary query patterns
    index('idx_orphaned_files_status').on(table.status),
    index('idx_orphaned_files_orphaned_at').on(table.orphanedAt),
    index('idx_orphaned_files_type_status').on(table.imageType, table.status),

    // For cleanup job: find pending orphans ordered by age
    index('idx_orphaned_files_pending_cleanup').on(
      table.status,
      table.orphanedAt
    ),

    // For a page save: which dropped keys an upload minted
    // (OrphanedFileService.mintedPageImageObjects, Codex-61zsk.17). Rows are
    // never deleted, so without it the lookup scans every upload ever made.
    index('idx_orphaned_files_r2_key').on(table.r2Key),

    // CHECK constraints
    check(
      'check_image_type',
      sql`${table.imageType} IN ('avatar', 'logo', 'content_thumbnail', 'transcoding_artifact', 'category_cover', 'course_cover', 'course_hero', 'course_signature', 'course_engraving', 'course_guide', 'stage_picture', 'page_image')`
    ),
    check(
      'check_entity_type',
      sql`${table.originalEntityType} IS NULL OR ${table.originalEntityType} IN ('user', 'organization', 'content', 'media_item', 'category', 'course', 'course_stage', 'landing_page')`
    ),
    check(
      'check_orphan_status',
      sql`${table.status} IN ('pending', 'deleted', 'failed', 'retained')`
    ),
    check(
      'check_cleanup_attempts',
      sql`${table.cleanupAttempts} >= 0 AND ${table.cleanupAttempts} <= 10`
    ),
  ]
);

// Type exports
export type OrphanedImageFile = typeof orphanedImageFiles.$inferSelect;
export type NewOrphanedImageFile = typeof orphanedImageFiles.$inferInsert;
