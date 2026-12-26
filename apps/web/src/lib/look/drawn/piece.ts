/** A piece, from the app's rows to what a drawn card and the player need. */
import type { PlayablePiece } from '$lib/components/player/global-player.svelte';
import { pieceKind } from '$lib/for-you/org';
import { takesOf } from '$lib/for-you/takes';
import type { ForYouAccess, ForYouPiece, ForYouRead } from '$lib/for-you/types';
import { pieceLength } from '$lib/kinds/filters';
import { savedOf } from '$lib/piece/piece-page';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import { buildContentUrl } from '$lib/utils/subdomain';
import { getDisplayThumbnail } from '$lib/utils/thumbnail';
import type { ChoicesOf } from './parts/choices';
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
  piece: {
    id: string;
    slug: string | null;
    organization?: { slug?: string | null } | null;
  },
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

/** Open to them, as far as is known: with what they hold not read, only what is free to everyone. */
export function opensTo(
  piece: ForYouPiece,
  access: ForYouRead<ForYouAccess>
): boolean {
  const { kind } = takesOf(piece, access.ok ? access.value : HOLDS_NOTHING);
  return kind === 'open' || kind === 'bought';
}

interface Home {
  id: string;
  slug: string;
}

/** What a card's menu can do with a piece. */
export function choicesFor(
  piece: ForYouPiece,
  href: string,
  org: Home,
  access: ForYouRead<ForYouAccess>
): ChoicesOf {
  return {
    kind: pieceKind(piece),
    href,
    save: savedOf(
      { ...piece, organizationId: org.id },
      piece.organization?.slug ?? org.slug
    ),
    plays: opensTo(piece, access) ? playableOf(piece, href) : null,
  };
}

/** The same for something under way. */
export function choicesUnderWay(
  item: ContinueWatchingItem,
  href: string,
  org: Home,
  plays: boolean
): ChoicesOf {
  return {
    kind: item.contentType,
    href,
    save: savedOf(
      {
        id: item.id,
        slug: item.slug,
        title: item.title,
        thumbnailUrl: item.thumbnail,
        contentType:
          item.contentType === 'article' ? 'written' : item.contentType,
        mediaItem: { durationSeconds: item.duration || null },
        organizationId: org.id,
      },
      item.organizationSlug
    ),
    plays: plays ? playableUnderWay(item, href) : null,
  };
}
