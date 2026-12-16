/**
 * Change card reaches every plan (Codex-4mxee.10.7).
 *
 * The billing portal's card update sets only the customer's
 * `invoice_settings.default_payment_method`
 * (customer-management/portal-deep-links), and a subscription's own
 * `default_payment_method` takes precedence over it (API: the subscription
 * object). A plan bought with a card of its own therefore kept charging the
 * old card after Change card, so a member whose payment failed fixed the card
 * and the plan went on failing. Stripe's answer to `customer.updated` is to
 * check each subscription's own default
 * (customer-management/integrate-customer-portal); the documented write is to
 * set it (payments/checkout/subscriptions/update-payment-details).
 *
 * Pure over Stripe: the caller resolves the plans from our own rows. Nothing
 * here reaches a subscription that is not this customer's, by our row and
 * again by Stripe's.
 */

import type Stripe from 'stripe';

/** One of our plan rows, as the move reads it. */
export interface CardFollowPlan {
  kind: 'membership' | 'course';
  /** Our row id: `subscriptions.id` or `course_subscriptions.id`. */
  id: string;
  stripeSubscriptionId: string;
  stripeCustomerId: string;
}

export interface CardFollowResult {
  /** Our row ids now paying with the customer's new default. */
  moved: string[];
  /** Already on it, following the customer's default, ended, or not theirs. */
  unchanged: string[];
}

/** Stripe's statuses that never bill again. */
const ENDED: ReadonlySet<string> = new Set(['canceled', 'incomplete_expired']);

/** An expandable field's id. */
export function idOf(
  field: string | { id: string } | null | undefined
): string | null {
  if (!field) return null;
  return typeof field === 'string' ? field : field.id;
}

/**
 * Put `paymentMethodId`, the customer's new default, on each plan that pays
 * with a card of its own. A plan with none already follows the customer's
 * default (Stripe moved it); one already on it is left alone, so a replayed
 * event writes nothing. Every plan is tried; if any Stripe call failed, the
 * call rejects after the rest are done, so the event is delivered again and
 * the ones already moved are skipped.
 */
export async function followCustomerDefault(
  stripe: Stripe,
  args: {
    customerId: string;
    paymentMethodId: string;
    plans: readonly CardFollowPlan[];
  }
): Promise<CardFollowResult> {
  const settled = await Promise.allSettled(
    args.plans.map((plan) => followOne(stripe, args, plan))
  );
  const result: CardFollowResult = { moved: [], unchanged: [] };
  const failures: unknown[] = [];
  for (const [index, outcome] of settled.entries()) {
    const plan = args.plans[index];
    if (!plan) continue;
    if (outcome.status === 'rejected') {
      failures.push(outcome.reason);
      continue;
    }
    (outcome.value ? result.moved : result.unchanged).push(plan.id);
  }
  // Together, so the webhook retries when any one of them is worth a retry.
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) {
    throw new AggregateError(failures, 'Some plans could not follow the card');
  }
  return result;
}

async function followOne(
  stripe: Stripe,
  {
    customerId,
    paymentMethodId,
  }: { customerId: string; paymentMethodId: string },
  plan: CardFollowPlan
): Promise<boolean> {
  // Another customer's row is never read, let alone written.
  if (plan.stripeCustomerId !== customerId) return false;
  const live = await stripe.subscriptions.retrieve(plan.stripeSubscriptionId);
  if (idOf(live.customer) !== customerId) return false;
  if (ENDED.has(live.status)) return false;
  const own = idOf(live.default_payment_method);
  // A legacy source pays too: setting the payment method takes precedence.
  if (own === null && idOf(live.default_source) === null) return false;
  if (own === paymentMethodId) return false;
  await stripe.subscriptions.update(
    live.id,
    { default_payment_method: paymentMethodId },
    // Per subscription and card: a replay, or two events for one change,
    // is the same write.
    { idempotencyKey: `card-follow_${live.id}_${paymentMethodId}` }
  );
  return true;
}
