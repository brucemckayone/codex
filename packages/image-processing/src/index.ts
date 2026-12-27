/**
 * @codex/image-processing
 *
 * Image upload validation and processing service
 * Handles static image assets: thumbnails, logos, avatars
 */

// Re-export from @codex/validation for convenience
export {
  extractMimeType,
  MAX_IMAGE_SIZE_BYTES,
  SUPPORTED_IMAGE_MIME_TYPES,
  validateImageSignature,
  validateImageUpload,
} from '@codex/validation';
export {
  type DraftPicture,
  draftPictureFiles,
  ownerOfStill,
} from './draft-pictures';
export { ImageUploadError, InvalidImageError } from './errors';
export {
  type CleanupStats,
  claimStagedCover,
  DRAFT_PICTURE_GRACE_MS,
  type OrphanedFileRecord,
  OrphanedFileService,
  PAGE_IMAGE_GRACE_MS,
  type RecordOrphanInput,
  STAGED_COVER_GRACE_MS,
  stagedCoverRefusal,
} from './orphaned-file-service';
// Page-image key shape (Codex-61zsk.10): the save that nominates page images
// for cleanup (`CourseJourneyService`) and the sweep that deletes them
// (media-api's orphan DO) must agree with the upload on every key.
export {
  droppedPageImageKeys,
  pageIdOfPageImageKey,
  pageImageKey,
  pageImageKeyOfObject,
  pageImageKeysIn,
  pageImageObjectKeys,
} from './page-image-keys';
export {
  type DroppedEngraving,
  type ImageProcessingResult,
  ImageProcessingService,
  // `ContentService.update` needs it too (Codex-kk9nv.5): a thumbnail URL in
  // this content's own folders can only be written by an upload.
  ownContentThumbnailFolder,
  type PortalPictureOwner,
  type SharePicture,
} from './service';
export { piecePictureFolder } from './shared-picture';
// `recordOrphansOrLog` (Codex-61zsk.10): the one guarded, never-throwing way to
// queue an orphan record from a failure/removal path. `CourseJourneyService`
// needs it directly — a page image's orphan candidates surface from a
// `sections` jsonb diff inside `saveJourneyPage`, not from an
// `ImageProcessingService` upload/persist call, so this is the one
// `upload-pipeline.ts` helper that has to leave the package rather than stay
// an internal implementation detail of `service.ts`.
export {
  recordOrphansOrLog,
  stagePictureFiles,
  stillFolderOf,
} from './utils/upload-pipeline';
