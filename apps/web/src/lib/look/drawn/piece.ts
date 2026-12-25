/** A piece, from the app's rows to what a drawn card and the player need. */
import type { PlayablePiece } from '$lib/components/player/global-player.svelte';
import { pieceKind } from '$lib/for-you/org';
import type { ForYouAccess, ForYouPiece } from '$lib/for-you/types';
import { pieceLength } from '$lib/kinds/filters';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import { buildContentUrl } from '$lib/utils/subdomain';
import { getDisplayThumbnail } from '$lib/utils/thumbnail';
import { type Kind, whatIs } from './say';

/** Somebody we know nothing of: what is open to them is open to everyone. */
export const HOLDS_NOTHING: ForYouAccess = {
  team: false,
  tierId: null,
  following: false,
  bought: [],
};

/** The piece's own page, from any page of the org. */
export function pieceHref(
  here: URL,
  piece: ForYouPiece,
  orgSlug: string
): string {
  return buildContentUrl(here, {
    slug: piece.slug,
    id: piece.id,
    organizationSlug: piece.organization?.slug ?? orgSlug,
  });
}

/** What a card or a line draws of a piece. */
export function cardOf(piece: ForYouPiece): {
  id: string;
  title: string;
  image: string | null;
  kind: Kind;
  what: string;
} {
  const kind = pieceKind(piece);
  return {
    id: piece.id,
    title: piece.title,
    image: getDisplayThumbnail(piece),
    kind,
    what: whatIs(kind, pieceLength(piece)),
  };
}

/** What the player needs of a film or a recording; null for a read. */
export function playableOf(
  piece: ForYouPiece,
  href: string
): PlayablePiece | null {
  const kind = pieceKind(piece);
  if (kind === 'article') return null;
  const seconds = pieceLength(piece);
  return {
    id: piece.id,
    kind,
    title: piece.title,
    href,
    poster: getDisplayThumbnail(piece),
    durationSeconds: seconds,
    line: whatIs(kind, seconds),
  };
}

/** The same for something under way. */
export function playableUnderWay(
  item: ContinueWatchingItem,
  href: string
): PlayablePiece | null {
  if (item.contentType === 'article') return null;
  return {
    id: item.id,
    kind: item.contentType,
    title: item.title,
    href,
    poster: item.thumbnail,
    durationSeconds: item.duration || null,
    line: whatIs(item.contentType, item.duration),
  };
}
