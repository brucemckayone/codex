/**
 * A paused membership, ended by its member.
 *
 * It ends now, and not at the end of its period. Pausing moved that to the
 * moment it was paused
 * (https://docs.stripe.com/billing/subscriptions/pause), so there is nothing
 * left to keep until then; and `cancelling`, which a cancel at the period's
 * end writes, would open what the pause has shut.
 */
import { SUBSCRIPTION_STATUS } from '@codex/constants';
import type { DatabaseClient } from '@codex/database';
import { subscriptions } from '@codex/database/schema';
import { and, eq, isNull } from 'drizzle-orm';
import type Stripe from 'stripe';
import { cancelNow } from './plan-for-nobody';

/**
 * Ends it at Stripe and says so on the row. The tombstone, the place in the
 * space and the email follow from `customer.subscription.deleted`.
 */
export async function endPausedMembership(
  deps: {
    db: Pick<DatabaseClient, 'update'>;
    stripe: Stripe;
    obs: { info(message: string, metadata?: Record<string, unknown>): void };
  },
  sub: { id: string; stripeSubscriptionId: string; organizationId: string },
  live: Pick<Stripe.Subscription, 'status'>,
  why: { reason?: string; churnReason?: string }
): Promise<void> {
  await cancelNow(deps.stripe, sub.stripeSubscriptionId, live, {
    comment: 'Ended by its member while it was paused',
    idempotencyKey: `paused_cancel_${sub.stripeSubscriptionId}`,
  });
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
  deps.obs.info('Paused subscription ended by its member', {
    subscriptionId: sub.id,
    organizationId: sub.organizationId,
  });
}
