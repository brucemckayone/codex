/**
 * A portal's plan, cancelled by its member: at the end of the period they paid
 * for, or at once when there is none (`endNow`). Stripe first, then our row,
 * so that the page is right before the webhook mirrors Stripe's answer.
 */
import { SUBSCRIPTION_STATUS } from '@codex/constants';
import type { DatabaseClient } from '@codex/database';
import {
  type CourseSubscription,
  courseSubscriptions,
} from '@codex/database/schema';
import { revokeCourseSubscriptionEntitlement } from '@codex/purchase';
import { and, eq, isNull } from 'drizzle-orm';
import { cancelCourseSubscriptionAtPeriodEnd } from './course-billing-wait';
import {
  courseToggleKey,
  NO_WAITING_BILLING,
} from './course-subscription-cards';
import { type EndingDeps, endNow } from './ended-by-member';

type Tx = Parameters<Parameters<DatabaseClient['transaction']>[0]>[0];

type OwnPlan = Pick<
  CourseSubscription,
  | 'id'
  | 'userId'
  | 'courseId'
  | 'stripeSubscriptionId'
  | 'status'
  | 'cancelAtPeriodEnd'
  | 'currentPeriodEnd'
  | 'updatedAt'
> & { courseTitle: string };

/**
 * Already set to cancel: unchanged, unless a payment is due. `withLock` runs a
 * write under the plan's own lock, as every event about it does.
 */
export async function cancelCoursePlan(
  deps: EndingDeps & {
    withLock(write: (tx: Tx) => Promise<void>): Promise<void>;
  },
  row: OwnPlan
): Promise<void> {
  const isDue = row.status === SUBSCRIPTION_STATUS.PAST_DUE;
  if (row.cancelAtPeriodEnd && !isDue) return;

  const { stripe, obs } = deps;
  const ids = {
    courseSubscriptionId: row.id,
    courseId: row.courseId,
    userId: row.userId,
  };
  const live = await stripe.subscriptions.retrieve(row.stripeSubscriptionId);
  const name = async () => row.courseTitle;
  if (await endNow(deps, { ...row, name }, live)) {
    // What it opens is a grant of its own, and shuts with it.
    await deps.withLock(async (tx) => {
      const at = new Date();
      await write(tx, row.id, {
        status: SUBSCRIPTION_STATUS.CANCELLED,
        cancelledAt: at,
      });
      await revokeCourseSubscriptionEntitlement(tx, {
        courseSubscriptionId: row.id,
      });
    });
    obs.info('course_subscription.ended_by_user', { ...ids, was: live.status });
    return;
  }

  await cancelCourseSubscriptionAtPeriodEnd(
    stripe,
    row.stripeSubscriptionId,
    courseToggleKey('course-cancel', row),
    { known: live }
  );
  // Active at Stripe although ours says that a payment is due: it was paid
  // just now, and Stripe's event is still on its way.
  const isPaid =
    row.status === SUBSCRIPTION_STATUS.ACTIVE || live.status === 'active';
  await deps.withLock((tx) =>
    write(tx, row.id, {
      cancelAtPeriodEnd: true,
      ...NO_WAITING_BILLING, // the helper called off a waiting move
      ...(isPaid && { status: SUBSCRIPTION_STATUS.CANCELLING }),
    })
  );
  obs.info('course_subscription.cancelled_by_user', ids);
}

/** Never over the tombstone of one that has ended. */
async function write(
  tx: Tx,
  id: string,
  values: Partial<typeof courseSubscriptions.$inferInsert>
): Promise<void> {
  await tx
    .update(courseSubscriptions)
    .set({ ...values, updatedAt: new Date() })
    .where(
      and(eq(courseSubscriptions.id, id), isNull(courseSubscriptions.endedAt))
    );
}
