/**
 * A course plan's change of billing (Codex-4mxee.10.7): which change it is,
 * or why not, by the membership's rules (tier-move.ts), and the shapes the
 * service and its waiting-move writes share. Pure: no database, no Stripe.
 */

import { BILLING_INTERVAL, SUBSCRIPTION_STATUS } from '@codex/constants';
import type Stripe from 'stripe';

export type Interval = 'month' | 'year';

export type CourseBillingChangeKind =
  /** Monthly to yearly: a new year starts today, charged now. */
  | 'into_yearly'
  /** Yearly to monthly: waits for the end of the paid year. */
  | 'out_of_yearly';

export type CourseBillingRefusal =
  /** A chargeback is open, or billing is paused for one. */
  | 'disputed'
  /** A payment is due: put it right first. */
  | 'payment_due'
  /** Set to cancel: keep it first. */
  | 'cancelling'
  /** The portal does not sell both billings now. */
  | 'not_sold'
  /** Already billed that way, nothing waiting. */
  | 'unchanged'
  /** A move to monthly waits; staying yearly is Keep, not a change. */
  | 'keep_first';

export interface CourseBillingFacts {
  status: string;
  disputed: boolean;
  /** Set to cancel, on our row or at Stripe. */
  cancelling: boolean;
  /** On sale, with a live Price for each billing. */
  sellsBoth: boolean;
  /** As Stripe bills it now. */
  currentInterval: Interval;
  /** The billing a waiting change lands on at the renewal, if one waits. */
  waitingInterval: Interval | null;
  target: Interval;
}

/**
 * What refuses any change of billing, whichever way: read from our row, so
 * it is checked before Stripe is read, and again with Stripe's own cancel.
 */
export function refuseOnRow(
  facts: Pick<
    CourseBillingFacts,
    'status' | 'disputed' | 'cancelling' | 'sellsBoth'
  >
): CourseBillingRefusal | null {
  if (facts.disputed || facts.status === SUBSCRIPTION_STATUS.PAUSED) {
    return 'disputed';
  }
  if (facts.status === SUBSCRIPTION_STATUS.PAST_DUE) return 'payment_due';
  if (facts.cancelling || facts.status === SUBSCRIPTION_STATUS.CANCELLING) {
    return 'cancelling';
  }
  return facts.sellsBoth ? null : 'not_sold';
}

/** Decide a course plan's change of billing, before Stripe is written to. */
export function decideCourseBillingChange(
  facts: CourseBillingFacts
): { kind: CourseBillingChangeKind } | { refused: CourseBillingRefusal } {
  const refused = refuseOnRow(facts);
  if (refused) return { refused };
  if (facts.target === facts.currentInterval) {
    return facts.waitingInterval && facts.waitingInterval !== facts.target
      ? { refused: 'keep_first' }
      : { refused: 'unchanged' };
  }
  return facts.target === BILLING_INTERVAL.YEAR
    ? { kind: 'into_yearly' }
    : { kind: 'out_of_yearly' };
}

/** The caller's course plan at the org, with what the portal sells now. */
export interface OwnedPlan {
  id: string;
  stripeSubscriptionId: string;
  status: string;
  cancelAtPeriodEnd: boolean;
  disputedAt: Date | null;
  currentPeriodStart: Date;
  courseOffSale: boolean;
  /** The plan on sale now; null when none is. */
  onSale: {
    priceMonthly: number;
    priceAnnual: number;
    monthlyPriceId: string;
    annualPriceId: string;
  } | null;
}

/** What the course and its portal plan row say about selling the plan now. */
export interface CoursePlanSaleRow {
  courseOffSaleAt: Date | null;
  courseDeletedAt: Date | null;
  /** The plan row's; null when the course has no live plan row (a left join). */
  planActive: boolean | null;
  planDeletedAt: Date | null;
  priceMonthly: number | null;
  priceAnnual: number | null;
  monthlyPriceId: string | null;
  annualPriceId: string | null;
}

/**
 * The portal's plan as it sells both billings now, or null when it does not:
 * the plan active and not deleted, both prices and both Stripe Prices set, and
 * the course neither off sale nor deleted. The ONE rule: a change of billing
 * refuses by it (`ownedPlan`), and the plans list says it (`sellsBoth`), so
 * the page never offers a change the service would refuse.
 */
export function bothBillingsOnSale(
  row: CoursePlanSaleRow
): OwnedPlan['onSale'] {
  if (row.courseOffSaleAt !== null || row.courseDeletedAt !== null) return null;
  if (row.planActive !== true || row.planDeletedAt !== null) return null;
  const { priceMonthly, priceAnnual, monthlyPriceId, annualPriceId } = row;
  if (
    priceMonthly === null ||
    priceAnnual === null ||
    monthlyPriceId === null ||
    annualPriceId === null
  ) {
    return null;
  }
  return { priceMonthly, priceAnnual, monthlyPriceId, annualPriceId };
}

/** Whether the portal sells its plan both monthly and yearly now (`bothBillingsOnSale`). */
export function sellsBothBillings(row: CoursePlanSaleRow): boolean {
  return bothBillingsOnSale(row) !== null;
}

/** What a preview or a change works from: our row, Stripe's, and the move. */
export interface BillingPlan {
  kind: CourseBillingChangeKind;
  row: OwnedPlan;
  prices: NonNullable<OwnedPlan['onSale']>;
  live: Stripe.Subscription;
  item: Stripe.SubscriptionItem;
  schedule: Stripe.SubscriptionSchedule | null;
}
