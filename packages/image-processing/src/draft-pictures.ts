/**
 * The files behind the pictures a portal's draft names, for the clean-up. A
 * document's keys are only text, so each counts as this portal's when its
 * folder is one that an upload for this portal makes, and not otherwise.
 */
import { coverEngravingKeys } from '@codex/validation/pure';
import type { RecordOrphanInput } from './orphaned-file-service';
import { pageIdOfPageImageKey, pageImageObjectKeys } from './page-image-keys';
import { CALLER_OWNED_STILL_BASE } from './still-bases';
import { ownedStillFolder, stillFileList } from './utils/upload-pipeline';

export type DraftPicture =
  | { place: 'cover' | 'first' | 'guide' | 'choice'; key: string }
  | { place: 'stage'; key: string; stage: string }
  /** A cover's two drawings: the cover's key, and the word that names them. */
  | { place: 'drawing'; key: string; word: string };

export function draftPictureFiles(
  portal: { courseId: string; pageId: string },
  pictures: readonly DraftPicture[]
): RecordOrphanInput[] {
  return pictures.flatMap((picture) => filesOf(portal, picture));
}

function filesOf(
  { courseId, pageId }: { courseId: string; pageId: string },
  picture: DraftPicture
): RecordOrphanInput[] {
  const course = { entityType: 'course', entityId: courseId } as const;
  switch (picture.place) {
    case 'choice':
      return pageIdOfPageImageKey(picture.key) === pageId
        ? pageImageObjectKeys(picture.key).map((r2Key) => ({
            r2Key,
            imageType: 'page_image',
            entityType: 'landing_page',
            entityId: pageId,
          }))
        : [];
    case 'stage': {
      const { stage } = picture;
      return still(picture.key, CALLER_OWNED_STILL_BASE.stage_picture(stage), {
        imageType: 'stage_picture',
        entityType: 'course_stage',
        entityId: stage,
      });
    }
    case 'guide':
      return still(
        picture.key,
        CALLER_OWNED_STILL_BASE.course_guide(courseId),
        {
          imageType: 'course_guide',
          ...course,
        }
      );
    // Of an old page's two pictures either can be the cover, where it stands.
    case 'cover':
    case 'first':
      return (['course_cover', 'course_hero'] as const).flatMap((imageType) =>
        still(picture.key, CALLER_OWNED_STILL_BASE[imageType](courseId), {
          imageType,
          ...course,
        })
      );
    case 'drawing': {
      const { key, word } = picture;
      return ownedStillFolder(
        key,
        CALLER_OWNED_STILL_BASE.course_cover(courseId)
      ) || ownedStillFolder(key, CALLER_OWNED_STILL_BASE.course_hero(courseId))
        ? Object.values(coverEngravingKeys(key, word)).map((r2Key) => ({
            r2Key,
            imageType: 'course_engraving',
            ...course,
          }))
        : [];
    }
  }
}

function still(
  key: string,
  base: string,
  owner: Omit<RecordOrphanInput, 'r2Key'>
): RecordOrphanInput[] {
  const folder = ownedStillFolder(key, base);
  // The base itself is a picture from before sized folders: the sweep has no
  // way to tell whether its row still uses one, so it is never handed over.
  return folder && folder !== base
    ? stillFileList(folder).map((r2Key) => ({ r2Key, ...owner }))
    : [];
}
