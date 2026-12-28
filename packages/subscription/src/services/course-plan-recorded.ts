/**
 * What Stripe tells us of a course's monthly or yearly plan, as our row, and
 * whether there is a portal for it still.
 */
import { BILLING_INTERVAL } from '@codex/constants';
import type { DatabaseClient } from '@codex/database';
import { type courseSubscriptions, courses } from '@codex/database/schema';
import { and, eq, isNotNull, lt } from 'drizzle-orm';
import type Stripe from 'stripe';
import { NO_ACCOUNT } from './plan-for-nobody';
import { resolveStatus } from './stripe-status-mapper';

/**
 * The row a Stripe subscription describes, from its course metadata and
 * first item. Null, logged, when the metadata is missing.
 */
export function rowFromStripe(
  stripeSub: Stripe.Subscription,
  obs: { warn(message: string, details?: Record<string, unknown>): void }
): typeof courseSubscriptions.$inferInsert | null {
  const metadata = stripeSub.metadata ?? {};
  const userId = metadata.codex_user_id;
  const courseId = metadata.codex_course_id;
  const planId = metadata.codex_plan_id;
  const organizationId = metadata.codex_organization_id;
  if (!userId || !courseId || !planId || !organizationId) {
    obs.warn('Course subscription webhook missing metadata', {
      stripeSubscriptionId: stripeSub.id,
      metadata,
    });
    return null;
  }

  const item = stripeSub.items.data[0];
  const periodStart = item?.current_period_start ?? 0;
  const periodEnd = item?.current_period_end ?? 0;
  return {
    userId,
    courseId,
    planId,
    organizationId,
    stripeSubscriptionId: stripeSub.id,
    stripeCustomerId:
      typeof stripeSub.customer === 'string'
        ? stripeSub.customer
        : stripeSub.customer.id,
    status: resolveStatus(
      stripeSub.status,
      stripeSub.cancel_at_period_end ?? false,
      'active'
    ),
    billingInterval:
      item?.price?.recurring?.interval === 'year'
        ? BILLING_INTERVAL.YEAR
        : BILLING_INTERVAL.MONTH,
    currentPeriodStart: new Date(periodStart * 1000),
    currentPeriodEnd: new Date(periodEnd * 1000),
    cancelAtPeriodEnd: stripeSub.cancel_at_period_end ?? false,
    // What it bills each period, for the account card (Codex-2hxff.52).
    amountCents: item?.price?.unit_amount ?? null,
  };
}

/** In the place of the newer subscription's id, where there is no such one. */
const NO_PORTAL = 'none: its portal was deleted';

/**
 * A portal isn't deleted while anybody pays for it (`removePortal` in
 * @codex/access, the only one that deletes one). So a plan that is live for one
 * that is gone came to life after that: its checkout was paid at the last
 * minute and Stripe told us late, or Stripe had left it unpaid and somebody
 * then paid the old invoice. Nobody can open what it is for.
 */
export async function portalIsGone(
  db: Pick<DatabaseClient, 'select'>,
  courseId: string
): Promise<string | undefined> {
  const [gone] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), isNotNull(courses.deletedAt)))
    .limit(1);
  return gone && NO_PORTAL;
}

/**
 * Whether a subscription's portal was deleted before we were ever told of it:
 * then no invoice of it bought anything, also one that is paid after it was
 * ended (a direct debit takes days). One that was recorded while its portal was
 * there did buy what it was for, however late it is paid.
 */
export async function boughtNothing(
  db: Pick<DatabaseClient, 'select'>,
  { courseId, createdAt }: { courseId: string; createdAt: Date }
): Promise<boolean> {
  const [gone] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), lt(courses.deletedAt, createdAt)))
    .limit(1);
  return gone !== undefined;
}

/**
 * Whether a charge has been refunded in full, so a late invoice on an ended
 * subscription pays no one rather than paying out only to be reversed.
 * Slices recorded after a refund are clawed back anyway
 * (`reverseEarlierRefunds`), but that reads the refunds we have recorded,
 * and a refund just made (a revival's) may not be recorded yet: Stripe is
 * asked here.
 */
export async function chargeRefundedInFull(
  stripe: Stripe,
  chargeId: string
): Promise<boolean> {
  const charge = await stripe.charges.retrieve(chargeId);
  return (
    charge.refunded === true ||
    (charge.amount > 0 && charge.amount_refunded >= charge.amount)
  );
}

/** For whoever looks at the ended subscription at Stripe. */
export function whyItEnds(supersededBy: string): string {
  if (supersededBy === NO_PORTAL) {
    return 'Its portal was deleted before it was paid';
  }
  return supersededBy === NO_ACCOUNT
    ? 'Its account was deleted before it was recorded'
    : 'Revived next to a newer subscription to the course';
}
