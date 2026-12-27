/** What the plans page is handed: the same as today's page reads (`(space)/pricing/+page.server.ts`). */
import type { JourneyCardView } from '$lib/page-builder';
import type { SubscriptionEnvelope } from '$lib/pricing/standing.svelte';
import type { SubscriptionTier } from '$lib/types';
import type { Gives } from './holds';
import type { whatIsHere } from './words';

/** The piece somebody came from, and the plans that have it. */
export interface ForPiece {
  title: string;
  slug: string;
  includedInTierIds: string[];
}

/** The space's portals, as the parts of the page have them: null where they could not be read. */
export type PlansPortals = Promise<JourneyCardView[] | null>;

export interface PlansRead {
  org: { id: string; slug: string; name: string };
  tiers: readonly SubscriptionTier[] | null | undefined;
  /** The plans could not be read: that is not a space with none. */
  tiersFailed?: boolean;
  currentSubscription: SubscriptionEnvelope | undefined;
  isAuthenticated: boolean;
  enableSubscriptions?: boolean;
  forContent: Promise<ForPiece | null>;
  portals: Promise<JourneyCardView[]>;
  /** They could not be read, and the empty list above is not a space with none. */
  portalsFailed?: Promise<boolean> | null;
  /** What each plan opens, for a visitor, after the page (`gives.server`). Somebody inside has it in the frame's sets. */
  gives?: Promise<Gives> | null;
  stats: Promise<Parameters<typeof whatIsHere>[0]>;
}
