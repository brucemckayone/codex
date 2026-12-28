/**
 * A plan its member cancels runs to the end of the period they paid for. Two
 * have none, and end at once instead:
 *
 * - **Paused.** Pausing moved the period's end to the moment it was paused
 *   (https://docs.stripe.com/billing/subscriptions/pause).
 * - **A payment is due.** The period it is in was never paid: only a renewal can
 *   leave a plan `past_due`. A change that charges a difference mid-period goes
 *   with `payment_behavior: 'error_if_incomplete'`, so a declined one leaves
 *   the plan as it was. Any other setting there would make a period they HAVE
 *   paid look overdue, and this would take it from them. Nothing more is
 *   charged: the open bill is dropped, not only left alone (owner, 28 December
 *   2026: "End failed-payment plans at once."). A payment that fails ends
 *   nothing by itself; Stripe goes on trying, and access stays.
 *
 * `cancelling`, which a cancel at the period's end writes, would open what the
 * pause has shut, and give away what was not paid for.
 */
import { SUBSCRIPTION_STATUS } from '@codex/constants';
import type { DatabaseClient } from '@codex/database';
import {
  type Subscription,
  subscriptions,
  subscriptionTiers,
} from '@codex/database/schema';
import { issueRefund, resolveInvoiceCharge } from '@codex/payments';
import { describeThrown, InternalServiceError } from '@codex/service-errors';
import { and, eq, isNull } from 'drizzle-orm';
import type Stripe from 'stripe';
import { cancelNow, endedAtStripeStatus } from './plan-for-nobody';

export interface EndingDeps {
  stripe: Stripe;
  environment: string;
  obs: {
    info(message: string, metadata?: Record<string, unknown>): void;
    error(message: string, metadata?: Record<string, unknown>): void;
  };
}

interface EndedPlan {
  stripeSubscriptionId: string;
  name: () => Promise<string>;
}

/**
 * Ends the plan at Stripe if it is one of the two, and says whether it did.
 * False: it is paid for, so it is to be cancelled at its period's end. That is
 * also the answer when the payment that was due went through just before this.
 *
 * The tombstone, the place in the space and the letter follow from
 * `customer.subscription.deleted`. `name` reads what the member knows it by,
 * for the one letter that needs it.
 */
export async function endNow(
  deps: EndingDeps,
  plan: EndedPlan,
  live: Stripe.Subscription
): Promise<boolean> {
  const { stripe } = deps;
  const { stripeSubscriptionId } = plan;
  if (live.status === 'paused') {
    await cancelNow(stripe, stripeSubscriptionId, live, {
      comment: 'Ended by its member while it was paused',
      idempotencyKey: `paused_cancel_${stripeSubscriptionId}`,
    });
    return true;
  }
  // Ended: an earlier press got that far and no further.
  if (live.status !== 'past_due' && !endedAtStripeStatus(live.status)) {
    return false;
  }

  // Read before it ends: one of these that is paid afterwards was paid for
  // nothing.
  const due = await unpaidBills(stripe, stripeSubscriptionId);
  if (due.length === 0 && live.status === 'past_due') {
    const now = await stripe.subscriptions.retrieve(stripeSubscriptionId);
    if (now.status !== 'past_due') return false;
  }
  // Ended first. A plan whose bill is dropped first is a running one again.
  await cancelNow(stripe, stripeSubscriptionId, live, {
    comment: 'Ended by its member while a payment was due',
    idempotencyKey: `due_cancel_${stripeSubscriptionId}`,
  });
  for (const id of due) await dropBill(deps, plan, id);
  return true;
}

/** Its bills that can still be paid: also one Stripe has given up on. */
export async function unpaidBills(
  stripe: Stripe,
  stripeSubscriptionId: string
): Promise<string[]> {
  const ids: string[] = [];
  for (const status of ['open', 'uncollectible'] as const) {
    const { data } = await stripe.invoices.list({
      subscription: stripeSubscriptionId,
      status,
      limit: 100,
    });
    for (const { id } of data) if (id) ids.push(id);
  }
  return ids;
}

/**
 * Makes sure an ended plan's bill takes no money: dropped, or paid back when
 * it was paid in the same moment. Stripe stops collecting it by itself once
 * the plan has ended (https://docs.stripe.com/billing/subscriptions/cancel),
 * but its page can still be paid. The plan has ended by now, so a failure here
 * is support's and never the member's.
 */
async function dropBill(
  deps: EndingDeps,
  plan: EndedPlan,
  invoiceId: string
): Promise<void> {
  const { stripe, obs } = deps;
  const ids = { stripeSubscriptionId: plan.stripeSubscriptionId, invoiceId };
  try {
    try {
      await stripe.invoices.voidInvoice(
        invoiceId,
        {},
        { idempotencyKey: `due_void_${invoiceId}` }
      );
      return;
    } catch (error) {
      const bill = await stripe.invoices.retrieve(invoiceId);
      if (bill.status === 'void') return;
      if (bill.status !== 'paid') throw error;
      await payBackBill(deps, await plan.name(), bill);
      obs.info('A plan was paid while its member ended it: paid back', ids);
    }
  } catch (error) {
    obs.error(
      "An ended plan's unpaid bill could not be dropped: support must void it, or pay it back if it is paid",
      { errorId: crypto.randomUUID(), ...ids, error: describeThrown(error) }
    );
  }
}

/** All the card paid of it. Its own event writes the member about it. */
async function payBackBill(
  { stripe, environment }: EndingDeps,
  name: string,
  bill: Stripe.Invoice
): Promise<void> {
  if (bill.amount_paid <= 0) return;
  const chargeId = await resolveInvoiceCharge(stripe, bill);
  if (!chargeId) {
    throw new InternalServiceError('A paid bill has no charge to pay back', {
      invoiceId: bill.id,
    });
  }
  // The refund letter names what it is for by this, and "Content" without it.
  await stripe.charges.update(chargeId, { metadata: { contentTitle: name } });
  await issueRefund(stripe, {
    chargeId,
    reason: 'requested_by_customer',
    idempotencyKey: `refund_due_cancel_${bill.id}`,
    environment,
  });
}

/** What a membership is called: its tier's name. */
export async function membershipName(
  db: Pick<DatabaseClient, 'select'>,
  tierId: string | undefined
): Promise<string> {
  const [tier] = tierId
    ? await db
        .select({ name: subscriptionTiers.name })
        .from(subscriptionTiers)
        .where(eq(subscriptionTiers.id, tierId))
        .limit(1)
    : [];
  return tier?.name ?? 'Subscription';
}

/**
 * {@link endNow} for a membership, and its row says so, so that it shuts now.
 * False, and nothing done, when it is to end with its period.
 */
export async function endMembershipNow(
  deps: EndingDeps & { db: Pick<DatabaseClient, 'select' | 'update'> },
  sub: Subscription,
  live: Stripe.Subscription,
  why: { reason?: string; churnReason?: string }
): Promise<boolean> {
  const name = () => membershipName(deps.db, sub.tierId);
  if (!(await endNow(deps, { ...sub, name }, live))) return false;
  const at = new Date();
  await deps.db
    .update(subscriptions)
    .set({
      status: SUBSCRIPTION_STATUS.CANCELLED,
      cancelledAt: at,
      cancelReason: why.reason ?? null,
      churnReason: why.churnReason ?? null,
      updatedAt: at,
    })
    .where(and(eq(subscriptions.id, sub.id), isNull(subscriptions.endedAt)));
  deps.obs.info('Subscription ended by its member, at once', {
    subscriptionId: sub.id,
    organizationId: sub.organizationId,
    was: live.status,
  });
  return true;
}

/**
 * The day a plan ended, as its goodbye letter gives it: Stripe's own, and
 * today where it says none.
 */
export function endedOn(
  stripeSub: Pick<Stripe.Subscription, 'ended_at' | 'cancel_at'>
): string {
  const at = stripeSub.ended_at ?? stripeSub.cancel_at;
  return (at ? new Date(at * 1000) : new Date()).toLocaleDateString('en-GB');
}
