/**
 * What the path asks of the app's own requests for content and media: to
 * publish a piece, and to send a file up as a new one. Both existed before the
 * maker did. Finding pieces is the maker's own request, and is not here.
 */
import { closesWhenInPortal, MEDIA_STATUS } from '@codex/constants';
import { mediaStatus } from '$lib/client/media-status.svelte';
import { uploadQueue } from '$lib/client/upload-queue.svelte';
import {
  createContentDraft,
  deleteContent,
  getContent,
  publishContent,
  publishContentWhenReady,
  readPublishState,
  saveContent,
} from '$lib/remote/content.remote';
import { getMediaItem } from '$lib/remote/media.remote';
import {
  queryErrorMessage,
  readFreshQuery,
  remoteErrorStatus,
} from '$lib/remote/query-result';
import * as m from '$paraglide/messages';
import { createUploader } from './piece-uploads.svelte';
import type { PieceServer } from './pieces.svelte';

/** A refusal's words are for the creator; an outage's are not. */
function reason(error: unknown): string | undefined {
  const status = remoteErrorStatus(error);
  if (!status || status < 400 || status >= 500) return undefined;
  return queryErrorMessage(error, '') || undefined;
}

const ENDS: ReadonlySet<string> = new Set([
  MEDIA_STATUS.READY,
  MEDIA_STATUS.FAILED,
]);

/** By the studio's one live line, which bounds its own asking when it is down. */
function watch(media: string, settled: (plays: boolean) => void): () => void {
  let over = false;
  const end = (status: string) => {
    if (over || !ENDS.has(status)) return;
    over = true;
    settled(status === MEDIA_STATUS.READY);
  };
  return mediaStatus.register({
    listed: () => new Map([[media, MEDIA_STATUS.UPLOADING]]),
    refresh: async () => {
      if (!over) end((await readFreshQuery(getMediaItem(media))).status);
    },
    settled: (id, lifecycle) => {
      if (id === media) end(lifecycle);
    },
  });
}

export function createPieceServer(
  organizationId: string
): Omit<PieceServer, 'findPieces'> {
  return {
    async publishPiece(id) {
      try {
        const piece = await readFreshQuery(getContent(id));
        // Free to everybody from this press otherwise, until the portal is live.
        if (closesWhenInPortal(piece))
          await saveContent({ id, patch: { courseOnly: true } });
        await publishContent(id);
        return { ok: true };
      } catch (error) {
        return { ok: false, message: reason(error) };
      }
    },
    uploadPiece: createUploader({
      queue: uploadQueue,
      draft: async ({ title, kind, media }) =>
        (
          await createContentDraft({
            title,
            contentType: kind,
            organizationId,
            mediaItemId: media,
          })
        ).id,
      close: (id) =>
        saveContent({ id, patch: { courseOnly: true }, asDraft: true }),
      attach: (id, media) =>
        saveContent({ id, patch: { mediaItemId: media }, asDraft: true }),
      publishWhenReady: (id) => publishContentWhenReady(id),
      discard: (id) => deleteContent(id),
      watch,
      async read(id, media) {
        const [state, item] = await Promise.all([
          readPublishState(id),
          readFreshQuery(getMediaItem(media)),
        ]);
        const seconds = item.durationSeconds;
        return {
          published: state.status === 'published',
          minutes: seconds ? Math.max(1, Math.round(seconds / 60)) : null,
          picture: item.thumbnailUrl ?? null,
        };
      },
      reason,
      unplayable: m.portal_maker_path_piece_unplayable(),
      unmade: m.portal_maker_path_piece_unmade(),
    }),
  };
}
