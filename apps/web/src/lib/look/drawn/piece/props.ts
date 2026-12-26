/** What a piece's route hands its page: the load as it is, and its reads as they land. */

import type { PieceStream } from '$lib/components/player/global-player.svelte';
import type { pieceOf } from '$lib/kinds/filters';
import type { GatedPiece } from '$lib/piece/gate';
import type { OpenedPiece, PieceOpened } from '$lib/piece/opened.svelte';
import type { ContentHeld } from '$lib/server/content-detail';
import type { SharePicture } from '$lib/utils/image';

export interface DrawnPieceProps {
  data: Omit<PieceOpened, 'content' | 'org'> & {
    org?: { id: string; name: string; slug: string } | null;
    content: PieceOpened['content'] &
      Omit<GatedPiece, 'mediaItem'> & {
        slug: string;
        contentType: 'video' | 'audio' | 'written';
        description?: string | null;
        readingSeconds?: number | null;
        categorySlugs?: readonly string[] | null;
        shaderPreset?: PieceStream['shaderPreset'];
        publishedAt?: string | Date | null;
        createdAt?: string | Date | null;
        /** The picture a link to it shows in a chat. */
        share?: SharePicture | null;
        mediaItem?: {
          durationSeconds?: number | null;
          thumbnailUrl?: string | null;
          hlsPreviewUrl?: string | null;
          captions?: PieceStream['captions'] | null;
        } | null;
      };
    /** Made on the server, and only when it is open to them. */
    contentBodyHtml: string | null;
    contentBodyUnavailable?: boolean;
    withdrawnHeld?: ContentHeld | null;
    topic?: { name: string; slug: string } | null;
    /** All it is filed under, in the space's order; `topic` is the first. */
    topics?: readonly { name: string; slug: string }[];
  };
  opened: OpenedPiece<Parameters<typeof pieceOf>[0]>;
}
