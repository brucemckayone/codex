/**
 * A plan that is paid for and stands for nothing: how it is ended at once and
 * paid back, and when that is because its account was deleted, or its space
 * was closing.
 *
 * An account isn't deleted while a plan of its own would still renew
 * (`deleteAccount` in @codex/identity). So a plan that would, and whose
 * account is gone, is one we were told of too late: its payment page was open
 * while the account was deleted, or somebody then paid an old invoice. One
 * that was set to end before runs out by itself, and what was paid before the
 * deletion did buy what it was for.
 *
 * A closing space ends the plans on its list, each paid back for the days that
 * are left (space-closing-plan.ts). One that isn't on it was recorded, or
 * revived, after the space began to close: it bought nothing, and is paid back
 * in full here.
 */
import { closedBeforePlan, type DatabaseClient } from '@codex/database';
import { organizationMemberships, users } from '@codex/database/schema';
import { issueRefund, resolveInvoiceCharge } from '@codex/payments';
import { InternalServiceError } from '@codex/service-errors';
import { and, eq, isNotNull } from 'drizzle-orm';
import type Stripe from 'stripe';

/** In the place of the newer subscription's id, where there is no such one. */
export const NO_ACCOUNT = 'none: its account was deleted';
export const NO_SPACE = 'none: its space was closing';

/** Why a plan is ended for a newer one, or for none. For whoever looks at Stripe. */
export function whyRetired(keptSubscriptionId: string, newer: string): string {
  if (keptSubscriptionId === NO_SPACE) return 'Its space was closing';
  return keptSubscriptionId === NO_ACCOUNT
    ? 'Its account was deleted before it was recorded'
    : `Revived next to a newer subscription to the ${newer}`;
}

/** Nothing took its place, so nothing keeps their place in the space either. */
export const isForNobody = (keptSubscriptionId: string): boolean =>
  keptSubscriptionId === NO_ACCOUNT || keptSubscriptionId === NO_SPACE;

/**
 * The subscription has ended at Stripe: `canceled` is terminal
 * (https://docs.stripe.com/billing/subscriptions/overview#subscription-statuses),
 * and an `incomplete_expired` one never started and never will.
 */
export function endedAtStripeStatus(
  status: Stripe.Subscription.Status
): boolean {
  return status === 'canceled' || status === 'incomplete_expired';
}

/** The id of the subscription's latest invoice, expanded or not. */
export function latestInvoiceId(
  stripeSub: Pick<Stripe.Subscription, 'latest_invoice'>
): string | undefined {
  const latest = stripeSub.latest_invoice;
  return typeof latest === 'string' ? latest : (latest?.id ?? undefined);
}

export interface PlanForNobody {
  /** The plan as Stripe has it now. */
  live: Stripe.Subscription;
  /** The invoice asked about bought nothing either: it is paid back. */
  isInvoiceToo: boolean;
  goneFor: typeof NO_ACCOUNT | typeof NO_SPACE;
}

/** A time of Stripe's, in seconds, against one of ours. */
const isAfter = (seconds: number | null | undefined, at: Date): boolean =>
  typeof seconds === 'number' && seconds * 1000 >= at.getTime();

interface OwnedPlan {
  id: string;
  userId: string;
  organizationId: string | null;
  stripeSubscriptionId: string;
}

async function goneFrom(
  db: Pick<DatabaseClient, 'select'>,
  plan: OwnedPlan
): Promise<{ since: Date; goneFor: PlanForNobody['goneFor'] } | undefined> {
  const [account] = await db
    .select({ deletedAt: users.deletedAt })
    .from(users)
    .where(and(eq(users.id, plan.userId), isNotNull(users.deletedAt)))
    .limit(1);
  if (account?.deletedAt) {
    return { since: account.deletedAt, goneFor: NO_ACCOUNT };
  }
  const space = await closedBeforePlan(db, plan);
  return space && { since: space.closingAt, goneFor: NO_SPACE };
}

/**
 * Whether a plan, or this payment for it, came for an account that is gone, or
 * for a space that was closing. Undefined when both are there, and when all is
 * as it was left at the deletion: set to end, and nothing paid since.
 *
 * Stripe is asked for the plan only once the account is known to be gone: an
 * event can be old, and one from before the plan was set to end would make it
 * look as if it renewed.
 */
export async function paidForNobody(
  deps: { db: Pick<DatabaseClient, 'select'>; stripe: Stripe },
  plan: OwnedPlan,
  invoice?: Stripe.Invoice
): Promise<PlanForNobody | undefined> {
  const gone = await goneFrom(deps.db, plan);
  if (!gone) return undefined;

  const live = await deps.stripe.subscriptions.retrieve(
    plan.stripeSubscriptionId
  );
  // In a closing space nothing is left to run out: also one set to end goes.
  const wouldRenew =
    !endedAtStripeStatus(live.status) &&
    (gone.goneFor === NO_SPACE || !live.cancel_at_period_end);
  // A payment that is late for a plan that had ended by then is for time they
  // had: that one stays paid.
  const isPaidSince =
    isAfter(invoice?.status_transitions?.paid_at, gone.since) &&
    (live.ended_at == null || isAfter(live.ended_at, gone.since));
  if (!wouldRenew && !isPaidSince) return undefined;
  return {
    live,
    goneFor: gone.goneFor,
    isInvoiceToo:
      isPaidSince ||
      (invoice !== undefined && latestInvoiceId(live) === invoice.id),
  };
}

/**
 * End a plan now, for good, with nothing billed or credited for the rest.
 * Returns it as Stripe ended it; undefined for one that had ended before.
 */
export async function cancelNow(
  stripe: Stripe,
  stripeSubscriptionId: string,
  live: Pick<Stripe.Subscription, 'status'>,
  how: { comment: string; idempotencyKey: string }
): Promise<Stripe.Subscription | undefined> {
  if (endedAtStripeStatus(live.status)) return undefined;
  return stripe.subscriptions.cancel(
    stripeSubscriptionId,
    { prorate: false, cancellation_details: { comment: how.comment } },
    { idempotencyKey: how.idempotencyKey }
  );
}

/**
 * The subscription's latest invoice when it is paid, with its charge: null
 * when the card paid nothing of it (customer credit paid it all,
 * Codex-2hxff.98).
 */
async function paidLatestInvoice(
  stripe: Stripe,
  stripeSub: Stripe.Subscription
): Promise<{ invoice: Stripe.Invoice; chargeId: string | null } | undefined> {
  const latest = stripeSub.latest_invoice;
  const invoice =
    typeof latest === 'string'
      ? await stripe.invoices.retrieve(latest)
      : latest;
  if (!invoice?.id || invoice.status !== 'paid') return undefined;
  if (invoice.amount_paid <= 0) return { invoice, chargeId: null };
  const chargeId = await resolveInvoiceCharge(stripe, invoice);
  if (!chargeId) {
    throw new InternalServiceError(
      'A paid invoice that revived a subscription has no charge to refund',
      { invoiceId: invoice.id }
    );
  }
  return { invoice, chargeId };
}

/**
 * Refund the card part of the invoice that revived a subscription: the
 * one the caller names, or (on `updated`) the latest invoice, if paid.
 * Returns that paid invoice, for the credit alert (Codex-2hxff.98), and
 * its id when a refund was made.
 */
export async function refundReviving(
  deps: { stripe: Stripe; environment: string },
  atStripe: Stripe.Subscription,
  reviving?: { invoice: Stripe.Invoice; chargeId: string }
): Promise<{ paid?: Stripe.Invoice; refundedInvoiceId?: string }> {
  const paid = reviving ?? (await paidLatestInvoice(deps.stripe, atStripe));
  if (!paid?.chargeId) return { paid: paid?.invoice };
  await issueRefund(deps.stripe, {
    chargeId: paid.chargeId,
    reason: 'requested_by_customer',
    idempotencyKey: `refund_revived_${paid.invoice.id}`,
    environment: deps.environment,
  });
  return { paid: paid.invoice, refundedInvoiceId: paid.invoice.id };
}

/**
 * The member's place in the space, once no membership holds it: only while
 * the role is `subscriber`, so a team role (owner, admin, creator, member)
 * stays (BUG-016).
 */
export async function closeSubscriberPlace(
  tx: Pick<DatabaseClient, 'update'>,
  { userId, organizationId }: { userId: string; organizationId: string }
): Promise<void> {
  await tx
    .update(organizationMemberships)
    .set({ status: 'inactive', updatedAt: new Date() })
    .where(
      and(
        eq(organizationMemberships.organizationId, organizationId),
        eq(organizationMemberships.userId, userId),
        eq(organizationMemberships.role, 'subscriber')
      )
    );
}
