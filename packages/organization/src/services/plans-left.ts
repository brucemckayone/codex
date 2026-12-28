/** Whether anybody would go on paying for a space after it was deleted. */
import { SUBSCRIPTION_STATUS } from '@codex/constants';
import type { DatabaseClient } from '@codex/database';
import {
  courseSubscriptions,
  courses,
  spaceClosingPlans,
  subscriptions,
} from '@codex/database/schema';
import { and, eq, inArray, isNull, ne } from 'drizzle-orm';

const GOES_ON = [
  SUBSCRIPTION_STATUS.ACTIVE,
  SUBSCRIPTION_STATUS.PAST_DUE,
  SUBSCRIPTION_STATUS.CANCELLING,
  SUBSCRIPTION_STATUS.PAUSED,
];

/**
 * A membership or a portal's plan that hasn't ended, or one that a closing has
 * ended and not paid back yet. Deleting the space would leave Stripe billing
 * for it: closing it ends them first (`SpaceClosingService` in
 * @codex/subscription).
 */
export async function hasPlansLeft(
  db: Pick<DatabaseClient, 'select'>,
  organizationId: string
): Promise<boolean> {
  const [membership] = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.organizationId, organizationId),
        inArray(subscriptions.status, GOES_ON),
        isNull(subscriptions.endedAt)
      )
    )
    .limit(1);
  if (membership) return true;
  const [portalPlan] = await db
    .select({ id: courseSubscriptions.id })
    .from(courseSubscriptions)
    .innerJoin(courses, eq(courses.id, courseSubscriptions.courseId))
    .where(
      and(
        eq(courses.organizationId, organizationId),
        inArray(courseSubscriptions.status, GOES_ON),
        isNull(courseSubscriptions.endedAt)
      )
    )
    .limit(1);
  if (portalPlan) return true;
  const [line] = await db
    .select({ id: spaceClosingPlans.id })
    .from(spaceClosingPlans)
    .where(
      and(
        eq(spaceClosingPlans.organizationId, organizationId),
        ne(spaceClosingPlans.state, 'told')
      )
    )
    .limit(1);
  return line !== undefined;
}
