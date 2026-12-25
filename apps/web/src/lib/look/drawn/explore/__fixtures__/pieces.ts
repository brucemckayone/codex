/** Pieces and topics for the tests of Explore and a topic. */
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type { ForYouAccess } from '$lib/for-you/types';
import type { Piece } from '$lib/kinds/filters';

let days = 0;
/** The first made is the newest. Free to everyone unless it says otherwise. */
export function aPiece(id: string, over: Partial<Piece> = {}): Piece {
  days += 1;
  return {
    id,
    slug: id,
    title: id,
    contentType: 'video',
    thumbnail: null,
    durationSeconds: 20 * 60,
    publishedAt: new Date(Date.UTC(2026, 11, 1) - days * 864e5).toISOString(),
    featured: false,
    categorySlugs: ['healing'],
    creator: { id: 'luzura', name: 'Luzura Peralta' },
    isFree: true,
    isPurchasable: false,
    priceCents: null,
    isTierGated: false,
    isFollowerGated: false,
    isTeamOnly: false,
    includedInTierIds: [],
    ...over,
  };
}

/** Sold, in a membership, or both. */
export const SOLD = { isFree: false, isPurchasable: true, priceCents: 1299 };
export const WITH_PLAN = {
  isFree: false,
  isTierGated: true,
  includedInTierIds: ['soul-path'],
};

export const aTopic = (
  slug: string,
  over: Partial<TopicItem> = {}
): TopicItem => ({
  id: `id-${slug}`,
  slug,
  name: slug.charAt(0).toUpperCase() + slug.slice(1),
  description: `About ${slug}.`,
  ...over,
});

export const FOLLOWER: ForYouAccess = {
  team: false,
  tierId: null,
  following: true,
  bought: [],
};
export const MEMBER: ForYouAccess = { ...FOLLOWER, tierId: 'soul-path' };
