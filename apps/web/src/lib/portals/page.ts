/**
 * The Portals page's model (Codex-4mxee.10.4; prototype H, kit/app.js
 * `bodyOne`, `filterChips` and `scope` for `view=portal`; kit/side.js's
 * Portals bar). PURE.
 *
 * - A portal takes nothing (open: yours, bought, or on your plan), a plan
 *   (for members), or a price (to buy): H's three chips, each drawn only when
 *   some portal takes it.
 * - More portals are the org's that are not yours, in the org's own order.
 * - The bar's one tap is the next practice of the portal you are walking.
 */
import { portalTakesOf } from '$lib/for-you/takes';
import type {
  ForYouAccess,
  ForYouPortal,
  ForYouRead,
} from '$lib/for-you/types';
import { portalsInOrder } from '$lib/for-you/yours';
import type { JourneyCardView } from '$lib/page-builder';

/** What the page's data holds (`$lib/server/portals-page`). */
export interface PortalsPageData {
  portals: ForYouRead<JourneyCardView[]>;
  /** The read stopped at its limit: the count says "at least". */
  atCap: boolean;
  yours: Promise<ForYouRead<ForYouPortal[]>>;
  access: Promise<ForYouRead<ForYouAccess>>;
}

/** H's chips: Open to me, For members, To buy. */
export const PORTAL_TAKES = ['open', 'member', 'buy'] as const;
export type PortalTake = (typeof PORTAL_TAKES)[number];

type PortalItem = Pick<
  JourneyCardView,
  'pageId' | 'courseId' | 'priceCents' | 'includedInTierIds'
>;

/** Which chip a portal is under, for this person. */
export function portalTakeOf(
  portal: PortalItem,
  access: ForYouAccess,
  yours: ReadonlySet<string>
): PortalTake {
  const takes = portalTakesOf(portal, access, yours);
  if (takes.kind === 'price') return 'buy';
  if (takes.kind === 'members' || takes.kind === 'followers') return 'member';
  return 'open';
}

/** How many portals each chip holds. */
export function takeCounts(
  portals: readonly PortalItem[],
  access: ForYouAccess,
  yours: ReadonlySet<string>
): Record<PortalTake, number> {
  const counts: Record<PortalTake, number> = { open: 0, member: 0, buy: 0 };
  for (const portal of portals)
    counts[portalTakeOf(portal, access, yours)] += 1;
  return counts;
}

/** The org's portals that are not yours, in the org's order. */
export function morePortals<T extends Pick<JourneyCardView, 'pageId'>>(
  portals: readonly T[],
  yours: ReadonlySet<string>
): T[] {
  return portals.filter((portal) => !yours.has(portal.pageId));
}

/**
 * The next practice of the portal you are walking: the first in Your
 * portal's order that has one, linked as its path card's Start is.
 */
export function nextPracticeOf(
  yours: readonly ForYouPortal[]
): { title: string; href: string } | null {
  for (const portal of portalsInOrder(yours)) {
    const next = portal.path?.next;
    if (next) {
      return {
        title: next.title,
        href: `/journeys/${portal.courseSlug || portal.courseId}/practice/${next.slug ?? next.contentId}`,
      };
    }
  }
  return null;
}
