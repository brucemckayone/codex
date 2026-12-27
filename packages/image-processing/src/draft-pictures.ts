/**
 * The files behind the pictures a portal's draft names, for the clean-up. Whose
 * a picture is, is read from where it stands, and not from the portal: a copy
 * names those of the one it was made from, and may be the last that does.
 */
import { uuidSchema } from '@codex/validation';
import { coverEngravingKeys } from '@codex/validation/pure';
import type { RecordOrphanInput } from './orphaned-file-service';
import { pageIdOfPageImageKey, pageImageObjectKeys } from './page-image-keys';
import { CALLER_OWNED_STILL_BASE } from './still-bases';
import { ownedStillFolder, stillFileList } from './utils/upload-pipeline';

export interface DraftPicture {
  key: string;
  /** Not the cover with this key but its two drawings, which this word names. */
  word?: string;
}

/** Anything that isn't a picture an upload could have made has no files. */
export function draftPictureFiles(
  pictures: readonly DraftPicture[]
): RecordOrphanInput[] {
  return pictures.flatMap(({ key, word }): RecordOrphanInput[] => {
    const pageId = pageIdOfPageImageKey(key);
    if (pageId)
      return pageImageObjectKeys(key).map((r2Key) => ({
        r2Key,
        imageType: 'page_image' as const,
        entityType: 'landing_page' as const,
        entityId: pageId,
      }));
    const still = stillOf(key, word !== undefined);
    if (!still) return [];
    if (word === undefined)
      return stillFileList(key).map((r2Key) => ({ r2Key, ...still }));
    return still.entityType === 'course'
      ? Object.values(coverEngravingKeys(key, word)).map((r2Key) => ({
          ...still,
          r2Key,
          imageType: 'course_engraving' as const,
        }))
      : [];
  });
}

/** Of an old page's two pictures either can be the cover, where it stands. */
const STILLS = [
  ['course_cover', 'course'],
  ['course_hero', 'course'],
  ['course_guide', 'course'],
  ['stage_picture', 'course_stage'],
] as const;

type StillOwner = {
  imageType: (typeof STILLS)[number][0];
  entityType: (typeof STILLS)[number][1];
  entityId: string;
};

/**
 * Whose upload made this picture, by its key: one exactly as an upload writes
 * it, and none that only begins so. An address made of a key with `..` in it is
 * another picture's.
 */
export function ownerOfStill(key: string): StillOwner | null {
  const entityId = key.split('/')[1] ?? '';
  if (!uuidSchema.safeParse(entityId).success) return null;
  for (const [imageType, entityType] of STILLS)
    if (ownedStillFolder(key, CALLER_OWNED_STILL_BASE[imageType](entityId)))
      return { imageType, entityType, entityId };
  return null;
}

/** @param drawn Whether it is asked for the drawings beside it. */
function stillOf(key: string, drawn: boolean): StillOwner | null {
  const owner = ownerOfStill(key);
  if (!owner || drawn) return owner;
  // The base itself is a picture from before sized folders: the sweep has no
  // way to tell whether its row still uses one, so it is never handed over.
  // Of its drawings it can tell, by the word.
  const base = CALLER_OWNED_STILL_BASE[owner.imageType](owner.entityId);
  return key === base ? null : owner;
}
