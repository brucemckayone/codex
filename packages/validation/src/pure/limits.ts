import { MIME_TYPES } from '@codex/constants';
import { MAX_IMAGE_SIZE_BYTES } from './image';

/**
 * Field limits the studio's forms count down from, beside the schemas that
 * enforce them (Codex-4mxee.10.17 moved them here, so a form reads them from
 * `@codex/validation/pure` without loading a schema).
 */

// ── People (`auth.ts`) ─────────────────────────────────────────────────────

/** The longest name somebody may join under: the form's, and the auth worker's. */
export const PERSON_NAME_MAX_LENGTH = 100;

// ── Content (`content/content-schemas.ts`) ─────────────────────────────────

/** A content title's limit: the editor's field stops where a save would be refused. */
export const CONTENT_TITLE_MAX = 500;

/** A content description's limit. */
export const CONTENT_DESCRIPTION_MAX = 10_000;

/**
 * What a content thumbnail (its cover) may be: the upload's own check and
 * every field that takes one, so a field never offers what the upload refuses.
 */
export const CONTENT_THUMBNAIL_MIME_TYPES = [
  MIME_TYPES.IMAGE.PNG,
  MIME_TYPES.IMAGE.JPEG,
  MIME_TYPES.IMAGE.WEBP,
] as const;

/**
 * The largest cover the upload takes: the content-api thumbnail routes' own
 * `maxSize`, so a field never offers what the route refuses (Codex-a6ofh.2.5).
 * It was 10 MB here against the route's 5, and a shrunk photo between the two
 * passed every studio check only to be refused by the worker.
 */
export const CONTENT_THUMBNAIL_MAX_BYTES = MAX_IMAGE_SIZE_BYTES;

/** The same limit in whole megabytes, for the words that state it, so they never drift from it. */
export const CONTENT_THUMBNAIL_MAX_MB = Math.round(
  CONTENT_THUMBNAIL_MAX_BYTES / (1024 * 1024)
);

// ── Plan access (`schemas/subscription.ts`, Codex-2hxff.91) ───────────────

/** At most this many changes (adds + removes, films + courses) per delta. */
export const PLAN_ITEMS_DELTA_MAX = 200;

/** At most this many ids in one of the delta's four lists. */
export const PLAN_ITEMS_DELTA_LIST_MAX = 100;

/** The tier checklist's page size cap. */
export const PLAN_ITEMS_PAGE_MAX = 50;

// ── Support (`schemas/support.ts`) ────────────────────────────────────────

/** The longest note support can write on a settlement. */
export const SUPPORT_NOTE_MAX_LENGTH = 500;

// ── Portals (`schemas/journeys.ts`) ───────────────────────────────────────

/** A stage's `about`: "a little more" than its gloss. The editor's field stops here. */
export const STAGE_ABOUT_MAX_LENGTH = 320;
