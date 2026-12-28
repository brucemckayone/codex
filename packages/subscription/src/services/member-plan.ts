/**
 * A membership as its member reads it: what is left out of the row, and what is
 * added to it. Moved out of subscription-service.ts, which is pinned at its
 * size (docs/architecture/rules.md#size).
 */
import type { Subscription, SubscriptionTier } from '@codex/database/schema';

/**
 * The columns a subscriber's own reads (`SubscriptionService.getSubscription`,
 * `getUserSubscriptions`) leave out (Codex-mbs2l):
 * the org's revenue-share terms, which is what the fee split is, and the
 * internal bookkeeping fields. Every ecom route that returns these reads
 * answers the subscriber, never the org. A `false` entry excludes that column
 * and keeps the rest; `satisfies` catches a misspelt key, which drizzle would
 * drop without a word. Because a column added later IS read, the service test
 * fails until every column of `subscriptions` is listed here or on its
 * visible list, so a new money column cannot reach subscribers unnoticed.
 */
export const SUBSCRIBER_HIDDEN_COLUMNS = {
  platformFeeCents: false,
  organizationFeeCents: false,
  creatorPayoutCents: false,
  duplicateOfSubscriptionId: false,
  duplicateSettledAt: false,
  churnReason: false,
  // A waiting move reaches the subscriber as `pendingTierChange` instead,
  // with the target's name and billing (Codex-2hxff.16). `heldAmountCents`
  // stays visible: the account card shows it while a move waits.
  pendingTierId: false,
  pendingTierFrom: false,
  // A waiting change of billing reaches them the same way (Codex-2hxff.97),
  // and the schedule carrying it is Stripe's bookkeeping.
  pendingBillingInterval: false,
  pendingAmountCents: false,
  stripeScheduleId: false,
} as const satisfies Partial<Record<keyof Subscription, false>>;

/**
 * A subscription as its subscriber reads it. apps/web's wire types are built
 * on this, so a column hidden here leaves the web's types too.
 */
export type SubscriberSubscription = Omit<
  Subscription,
  keyof typeof SUBSCRIBER_HIDDEN_COLUMNS
>;

/**
 * A change that waits for the renewal (Codex-2hxff.16, data design §2.3), as
 * the pricing page, the paywall and the account card read it: "Moving to
 * Basic on 12 November · Keep current plan". Until then the member keeps the
 * current tier, and `heldAmountCents` is what they pay.
 *
 * Leaving yearly billing waits for the year's end too (Codex-2hxff.97): a
 * change of billing alone, or of plan and billing together. One Keep undoes
 * the whole change (Q4).
 */
export interface PendingTierChange {
  /**
   * What waits: `plan`, a move to a cheaper plan on the same billing;
   * `billing`, a switch to monthly billing on the same plan ("Keep yearly
   * billing"); `plan_and_billing`, another plan billed monthly ("Keep current
   * plan").
   */
  kind: 'plan' | 'billing' | 'plan_and_billing';
  tierId: string;
  tierName: string;
  /**
   * The next bill, at the target's price on `billingInterval`. For a plan
   * move it is the row's `amountCents`; for a change of billing the row's
   * `amountCents` is still the yearly price paid now.
   */
  amountCents: number;
  /** The billing the change lands on: the waiting interval for a change of billing. */
  billingInterval: 'month' | 'year';
  /** ISO: the renewal the move lands on (`pending_tier_from`). */
  effectiveAt: string;
  /**
   * A price change on the target that lands after the move (T6), or null:
   * the newest change on the target they have been told about
   * (`subscription_price_moves`, scheduled, or told with its Stripe write
   * still to land), as their own email named it. Read from our record, never
   * from Stripe.
   */
  laterPrice: null | { amountCents: number; effectiveAt: string };
}

export interface SubscriptionWithTier extends SubscriberSubscription {
  tier: SubscriptionTier;
  pendingTierChange: PendingTierChange | null;
  /** Only while its space is closing: what becomes of the plan, in words. */
  closingNote?: string;
}

export interface SubscriptionWithOrg extends SubscriberSubscription {
  tier: SubscriptionTier;
  organization: {
    id: string;
    name: string;
    slug: string;
    logoUrl: string | null;
  };
  pendingTierChange: PendingTierChange | null;
  closingNote?: string;
}
