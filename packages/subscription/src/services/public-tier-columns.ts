/**
 * The seven `subscription_tiers` columns the org pages read from the public,
 * unauthenticated tier list (Codex-2emws): no Stripe product or price ids,
 * no org id, no timestamps. `TierService.listTiers` selects exactly these and
 * returns `PublicSubscriptionTier`.
 */

import {
  type PublicSubscriptionTier,
  subscriptionTiers,
} from '@codex/database/schema';

/** What `listTiers` returns: {@link publicTierColumns}' row. */
export type PublicTier = PublicSubscriptionTier;

export const publicTierColumns = {
  id: subscriptionTiers.id,
  name: subscriptionTiers.name,
  description: subscriptionTiers.description,
  sortOrder: subscriptionTiers.sortOrder,
  priceMonthly: subscriptionTiers.priceMonthly,
  priceAnnual: subscriptionTiers.priceAnnual,
  isRecommended: subscriptionTiers.isRecommended,
};
