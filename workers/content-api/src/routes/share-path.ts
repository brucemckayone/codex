import { piecePictureFolder, stillFolderOf } from '@codex/image-processing';
import { type SharedKind, sharePicturePath } from '@codex/validation';

/**
 * What an answer says of the picture a link to the thing shows: the path on
 * this worker that answers with it (`/api/content/public/share/…`), or null
 * where it has none. The web app puts this worker's address before it.
 *
 * SAID HERE AND NOT WORKED OUT THERE: a web release that meets a content-api
 * without that route finds no path, and goes on naming the picture it names
 * today.
 */
export function sharePathOf(
  kind: SharedKind,
  id: string,
  folder: string | null | undefined
): string | null {
  return folder ? sharePicturePath(kind, id, folder) : null;
}

/** A piece's, from its row. Its picture is chosen as its page chooses it. */
export function pieceSharePath(
  row: {
    id: string;
    thumbnailUrl: string | null;
    mediaItem: { thumbnailKey: string | null } | null;
  },
  cdnBase: string | null | undefined
): string | null {
  if (!cdnBase) return null;
  return sharePathOf(
    'piece',
    row.id,
    piecePictureFolder(
      row.thumbnailUrl,
      row.mediaItem?.thumbnailKey ?? null,
      cdnBase
    )
  );
}

/** A portal's, from its course as the page's answer has it. */
export function portalSharePath(
  course: { id: string; coverImageUrl?: string | null },
  cdnBase: string | undefined
): string | null {
  if (!cdnBase) return null;
  return sharePathOf(
    'portal',
    course.id,
    stillFolderOf(course.coverImageUrl, cdnBase)
  );
}
