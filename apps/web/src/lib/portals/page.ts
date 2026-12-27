/**
 * The Portals page's model (Codex-4mxee.10.4; prototype H, kit/app.js
 * `bodyOne`, `filterChips` and `scope` for `view=portal`; kit/side.js's
 * Portals bar). PURE.
 *
 * - A portal is open (on your plan), owned (bought), for members, or to buy:
 *   H's `state`. Its three chips are open, for members and to buy, each
 *   drawn only when some portal is under it.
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
import { insideHref } from './inside/address';

/** What the page draws: from the org's sets since part 10.10 (`$lib/org-copy/views/portals`). */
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

/**
 * H's `state` for a portal: a chip's, or owned (bought), which is under no
 * chip but still plays, or shut: nobody new can have it, so it is under none
 * and is not offered.
 */
export type PortalState = PortalTake | 'owned' | 'shut';

type PortalItem = Pick<
  JourneyCardView,
  'pageId' | 'courseId' | 'priceCents' | 'includedInTierIds'
>;

/** H knows only what opens a portal, not whether you are walking it. */
const NOT_YOURS: ReadonlySet<string> = new Set();

/** A portal's state for this person (prototype H, kit/app.js `state`). */
export function portalStateOf(
  portal: PortalItem,
  access: ForYouAccess
): PortalState {
  const takes = portalTakesOf(portal, access, NOT_YOURS);
  if (takes.kind === 'bought') return 'owned';
  if (takes.kind === 'price') return 'buy';
  if (takes.kind === 'members' || takes.kind === 'followers') return 'member';
  if (takes.kind === 'unsaid') return 'shut';
  return 'open';
}

/** How many portals are in each state. */
export function takeCounts(
  portals: readonly PortalItem[],
  access: ForYouAccess
): Record<PortalState, number> {
  const counts: Record<PortalState, number> = {
    open: 0,
    owned: 0,
    member: 0,
    buy: 0,
    shut: 0,
  };
  for (const portal of portals) counts[portalStateOf(portal, access)] += 1;
  return counts;
}

/** The heading line's "open to you": what plays, open or owned (H `playable`). */
export function openToYou(counts: Record<PortalState, number>): number {
  return counts.open + counts.owned;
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
        // Inside the portal, at that practice (Codex-4mxee.11.3).
        href: insideHref(
          portal.courseSlug || portal.courseId,
          next.slug ?? next.contentId
        ),
      };
    }
  }
  return null;
}
