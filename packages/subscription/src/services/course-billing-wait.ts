/**
 * A course plan's waiting move to monthly (Codex-4mxee.10.7): set, called
 * off (Stay yearly), and let go by a Cancel. Its record is the
 * subscription's metadata (billing-change.ts), and the row's `pending_*`
 * columns mirror it for the list. The renewal's flip is our subscription
 * schedule, as for the membership's waiting change of billing
 * (Codex-2hxff.97). Functions over Stripe, given what they need, so the
 * service and the pinned course service share them.
 */

import { BILLING_INTERVAL, STRIPE_ENV_METADATA_KEY } from '@codex/constants';
import { describeThrown, InternalServiceError } from '@codex/service-errors';
import type Stripe from 'stripe';
import { TierChangeCancellingError } from '../errors';
import {
  billingMetadata,
  billingScheduleUpdate,
  CLEAR_BILLING_METADATA,
  isOurSchedule,
  readWaitingBilling,
  scheduleIdOf,
} from './billing-change';
import type { BillingPlan, OwnedPlan } from './course-billing-rules';
import { CLEAR_PENDING_PRICE_METADATA } from './pending-price-change';
import { cancelNow } from './plan-for-nobody';

/** On a plan the space has set to end, for its portal's creator left. */
export const OFF_SALE_COMMENT = 'Its portal is no longer offered';

interface WaitLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

export interface WaitDeps {
  stripe: Stripe;
  obs: WaitLogger;
  environment: string;
}

/**
 * Phase 2's metadata: the waiting move's record goes, and with it any
 * pending price change, which belonged to the yearly Price. Stripe applies it
 * in the same update that puts the monthly Price on (the membership's proof
 * P6), so the renewal's event never carries a stale yearly marker, and a
 * move called off leaves a yearly price change exactly as it was.
 */
const MONTHLY_FLIP: Record<string, string> = {
  ...CLEAR_BILLING_METADATA,
  ...CLEAR_PENDING_PRICE_METADATA,
};

/**
 * Set a course subscription to cancel at its period end, calling off a
 * waiting move to monthly first: Stripe runs a scheduled subscription's
 * cancel through its schedule, so ours is let go and the move's record
 * cleared, as the membership's Cancel does. Someone else's schedule is left
 * alone, and Stripe's refusal stands, as before. Used by the course plan's
 * Cancel and the off-sale sweep (course-subscription-service.ts).
 *
 * A paused one is ended now: its paid period ended when it was paused, as in
 * `endNow`, which a member's own Cancel asks first. The sweep leaves one with
 * a payment due to its period's end: they did not ask to stop.
 *
 * `known`: the subscription, when the caller has just read it. `comment`: why,
 * for whoever asks later who had set it to end (space-closing-plan.ts).
 */
export async function cancelCourseSubscriptionAtPeriodEnd(
  stripe: Stripe,
  stripeSubscriptionId: string,
  idempotencyKey: string,
  { known, comment }: { known?: Stripe.Subscription; comment?: string } = {}
): Promise<void> {
  const live =
    known ?? (await stripe.subscriptions.retrieve(stripeSubscriptionId));
  if (live.status === 'paused') {
    await cancelNow(stripe, stripeSubscriptionId, live, {
      comment: 'Ended while it was paused',
      idempotencyKey: `${idempotencyKey}_paused`,
    });
    return;
  }
  const scheduleId = scheduleIdOf(live);
  if (scheduleId) {
    const schedule = await stripe.subscriptionSchedules.retrieve(scheduleId);
    if (isOurSchedule(schedule, live.metadata)) {
      await stripe.subscriptionSchedules.release(
        scheduleId,
        {},
        { idempotencyKey: `${idempotencyKey}_release` }
      );
    }
  }
  const waiting = readWaitingBilling(live.metadata) !== null;
  await stripe.subscriptions.update(
    stripeSubscriptionId,
    {
      cancel_at_period_end: true,
      ...(comment && { cancellation_details: { comment } }),
      ...(waiting && { metadata: CLEAR_BILLING_METADATA }),
    },
    // Its own key when it also clears a record: the same key with other
    // parameters is refused by Stripe for 24 hours.
    { idempotencyKey: waiting ? `${idempotencyKey}_calloff` : idempotencyKey }
  );
}

/**
 * Stay yearly's write: our schedule goes, then the record, so the year
 * renews yearly and nothing is charged. Nothing waiting: nothing written.
 * Returns whether a move was called off.
 */
export async function callOffWaitingMove(
  stripe: Stripe,
  row: Pick<OwnedPlan, 'id' | 'stripeSubscriptionId'>,
  live: Stripe.Subscription,
  schedule: Stripe.SubscriptionSchedule | null
): Promise<boolean> {
  if (!readWaitingBilling(live.metadata)) return false;
  const at = live.items.data[0]?.current_period_end ?? 0;
  if (schedule) {
    await stripe.subscriptionSchedules.release(
      schedule.id,
      {},
      { idempotencyKey: `course-billing-keep_${schedule.id}` }
    );
  }
  await stripe.subscriptions.update(
    row.stripeSubscriptionId,
    { metadata: CLEAR_BILLING_METADATA },
    // Per schedule (or none) and period: Keep, a new move, then Keep again
    // inside Stripe's 24 hours is a new write, not a replay.
    {
      idempotencyKey: `course-billing-keep-record_${row.id}_${schedule?.id ?? 'none'}_${at}`,
    }
  );
  return true;
}

/**
 * Out of yearly (the membership's state A, Codex-2hxff.97): nothing today,
 * nothing credited. The record goes on the subscription first, so every
 * later event snapshot carries it; then a schedule from the subscription,
 * its phases the paid year as it stands and the monthly Price from the
 * renewal (`billingScheduleUpdate`), phase 2 clearing the record. A
 * schedule of ours already attached (a waiting move replaced, latest wins)
 * is updated in place. If the schedule cannot be set, the record is put
 * back and the error stands: nothing changed. The row changes at the
 * renewal, through the webhook (the item's interval and price).
 */
export async function writeOutOfYearly(
  deps: WaitDeps,
  plan: BillingPlan,
  organizationId: string,
  input: { prorationDate: number }
): Promise<void> {
  const { stripe } = deps;
  const { row, prices, item, live } = plan;
  const moveAt = item.current_period_end;
  const stamp = `${moveAt}_${input.prorationDate}`;
  const billing = {
    interval: BILLING_INTERVAL.MONTH,
    priceId: prices.monthlyPriceId,
    amountCents: prices.priceMonthly,
  };
  // What the record's keys held before, to put back.
  const earlier = Object.fromEntries(
    Object.keys(CLEAR_BILLING_METADATA).map((key) => [
      key,
      live.metadata?.[key] ?? '',
    ])
  );

  await stripe.subscriptions.update(
    row.stripeSubscriptionId,
    { metadata: billingMetadata(billing) },
    { idempotencyKey: `course-billing-record_${row.id}_${stamp}` }
  );

  let created: Stripe.SubscriptionSchedule | null = null;
  try {
    created = plan.schedule
      ? null
      : await stripe.subscriptionSchedules.create(
          { from_subscription: row.stripeSubscriptionId },
          { idempotencyKey: `course-billing-sched_${row.id}_${stamp}` }
        );
  } catch (error) {
    await undoOutOfYearly(deps, row, null, earlier, stamp, error);
    throw error;
  }
  // Set to cancel since our read: `from_subscription` moved the cancel onto
  // the schedule (the membership's proof P10). Let it go, put the cancel and
  // the record back, and refuse. Its own try, as the membership's
  // `setBillingSchedule`: a put-back that fails is not "undone" with the
  // record alone, which would leave the cancel lost and the member renewing.
  if (created?.end_behavior === 'cancel') {
    const madeId = created.id;
    try {
      await stripe.subscriptionSchedules.release(
        madeId,
        {},
        { idempotencyKey: `course-billing-undo-cancelled_${madeId}` }
      );
      await stripe.subscriptions.update(
        row.stripeSubscriptionId,
        { cancel_at_period_end: true, metadata: earlier },
        { idempotencyKey: `course-billing-recancel_${madeId}` }
      );
    } catch (error) {
      deps.obs.error(
        'course_billing.cancel_restore_failed: a schedule was made from a course subscription set to cancel, and putting the cancel back failed; the member may now renew (support: release the schedule if still attached, and set the subscription to cancel at its period end)',
        {
          errorId: crypto.randomUUID(),
          courseSubscriptionId: row.id,
          stripeSubscriptionId: row.stripeSubscriptionId,
          stripeScheduleId: madeId,
          error: describeThrown(error),
        }
      );
      throw error;
    }
    throw new TierChangeCancellingError(organizationId);
  }
  try {
    const base = plan.schedule ?? created;
    if (!base) {
      throw new InternalServiceError('No subscription schedule to update', {
        courseSubscriptionId: row.id,
      });
    }
    await stripe.subscriptionSchedules.update(
      base.id,
      billingScheduleUpdate({
        schedule: base,
        priceId: billing.priceId,
        flip: MONTHLY_FLIP,
        environment: deps.environment,
        envKey: STRIPE_ENV_METADATA_KEY,
        subscriptionId: row.id,
      }),
      {
        idempotencyKey: `course-billing-sched-set_${base.id}_${billing.priceId}_${stamp}`,
      }
    );
  } catch (error) {
    await undoOutOfYearly(deps, row, created, earlier, stamp, error);
    throw error;
  }
  deps.obs.info('course_subscription.move_to_monthly_waiting', {
    courseSubscriptionId: row.id,
    moveAt: new Date(moveAt * 1000).toISOString(),
    replaced: plan.schedule !== null,
  });
}

/**
 * A move to monthly whose schedule could not be set: let go of a schedule
 * made for it, then put the record back. If the release fails the record
 * stays, so the half-made schedule still reads as ours (`isOurSchedule`)
 * and Stay yearly, Cancel or a retry can reach it; support is told.
 */
async function undoOutOfYearly(
  { stripe, obs }: WaitDeps,
  row: OwnedPlan,
  created: Stripe.SubscriptionSchedule | null,
  earlier: Record<string, string>,
  stamp: string,
  cause: unknown
): Promise<void> {
  if (created) {
    try {
      await stripe.subscriptionSchedules.release(
        created.id,
        {},
        { idempotencyKey: `course-billing-undo-sched_${created.id}` }
      );
    } catch (releaseError) {
      obs.error(
        "course_billing.undo_release_failed: a half-made schedule is left on the member's course subscription with its record beside it (support: release this schedule in Stripe, then clear codex_move_interval/price_id/amount)",
        {
          errorId: crypto.randomUUID(),
          courseSubscriptionId: row.id,
          stripeSubscriptionId: row.stripeSubscriptionId,
          stripeScheduleId: created.id,
          cause: describeThrown(cause),
          error: describeThrown(releaseError),
        }
      );
      return;
    }
  }
  try {
    await stripe.subscriptions.update(
      row.stripeSubscriptionId,
      { metadata: earlier },
      { idempotencyKey: `course-billing-undo_${row.id}_${stamp}` }
    );
  } catch (error) {
    obs.error(
      'course_billing.undo_failed: a move to monthly was recorded but its schedule could not be set, and the record could not be put back (support: clear codex_move_interval/price_id/amount on the subscription)',
      {
        errorId: crypto.randomUUID(),
        courseSubscriptionId: row.id,
        stripeSubscriptionId: row.stripeSubscriptionId,
        error: describeThrown(error),
      }
    );
  }
}
