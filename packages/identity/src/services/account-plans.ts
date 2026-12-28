/**
 * The plans a person holds, and which of them still renew: an account isn't
 * deleted while one does, for without it nobody could sign in to stop it.
 *
 * Read from our own rows, which mirror Stripe. A plan paid for but not told
 * to us yet is not among them: @codex/subscription ends that one and pays it
 * back once it hears of it (`paidForNobody`).
 */
import {
  SUBSCRIPTION_STATUS,
  subscriptionStatusGrantsAccess,
} from '@codex/constants';
import type { DatabaseClient } from '@codex/database';
import {
  courseSubscriptions,
  courses,
  organizations,
  subscriptions,
  subscriptionTiers,
} from '@codex/database/schema';
import type { AccountPlan, AccountPlanState } from '@codex/shared-types';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';

/** Every status a plan can have that Stripe has not ended or given up on. */
const HELD_STATUSES = [
  SUBSCRIPTION_STATUS.ACTIVE,
  SUBSCRIPTION_STATUS.PAST_DUE,
  SUBSCRIPTION_STATUS.CANCELLING,
  SUBSCRIPTION_STATUS.PAUSED,
];

interface PlanRow {
  id: string;
  name: string;
  status: string;
  billingInterval: string;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
  disputedAt: Date | null;
  organizationId: string | null;
  spaceName: string | null;
  spaceSlug: string | null;
  spaceDeletedAt: Date | null;
}

/**
 * Set to end wins over everything else it is: that one renews no more. Both
 * marks are read, because each is written without the other somewhere: a
 * member's own cancel sets the status, and one with a payment due keeps
 * `past_due` and has only the flag.
 */
function stateOf(row: PlanRow): AccountPlanState {
  if (row.cancelAtPeriodEnd || row.status === SUBSCRIPTION_STATUS.CANCELLING) {
    return 'ending';
  }
  if (row.disputedAt) return 'held';
  if (row.status === SUBSCRIPTION_STATUS.PAST_DUE) return 'due';
  if (row.status === SUBSCRIPTION_STATUS.PAUSED) return 'paused';
  return 'renews';
}

function toPlan(kind: AccountPlan['kind'], row: PlanRow): AccountPlan {
  const state = stateOf(row);
  const periodEnd = row.currentPeriodEnd.toISOString();
  const isPaidFor =
    subscriptionStatusGrantsAccess(row.status) &&
    row.status !== SUBSCRIPTION_STATUS.PAST_DUE &&
    !row.disputedAt &&
    row.currentPeriodEnd > new Date();
  return {
    id: row.id,
    kind,
    name: row.name,
    interval: row.billingInterval === 'year' ? 'year' : 'month',
    state,
    renewsAt: state === 'renews' ? periodEnd : null,
    openUntil: state === 'ending' && isPaidFor ? periodEnd : null,
    space:
      row.spaceName !== null && row.spaceSlug !== null
        ? {
            name: row.spaceName,
            slug: row.spaceSlug,
            closed: row.spaceDeletedAt !== null,
          }
        : null,
  };
}

/**
 * A paused membership beside another one in the same space can't start again:
 * taking it up is refused while the other runs (`resumeSubscription`). It
 * keeps nobody from anything, and the space shows only the other.
 */
function withoutLeftBehind(rows: PlanRow[]): PlanRow[] {
  const running = new Set(
    rows
      .filter((row) => row.status !== SUBSCRIPTION_STATUS.PAUSED)
      .map((row) => row.organizationId)
  );
  return rows.filter(
    (row) =>
      row.status !== SUBSCRIPTION_STATUS.PAUSED ||
      !running.has(row.organizationId)
  );
}

/** Memberships first, then portals, the newest of each first. */
export async function readAccountPlans(
  db: Pick<DatabaseClient, 'select'>,
  userId: string
): Promise<AccountPlan[]> {
  // One after the other: the second ask is made inside a transaction, which
  // has a single connection.
  const memberships = await db
    .select({
      id: subscriptions.id,
      name: subscriptionTiers.name,
      status: subscriptions.status,
      billingInterval: subscriptions.billingInterval,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
      disputedAt: subscriptions.disputedAt,
      organizationId: subscriptions.organizationId,
      spaceName: organizations.name,
      spaceSlug: organizations.slug,
      spaceDeletedAt: organizations.deletedAt,
    })
    .from(subscriptions)
    .innerJoin(
      subscriptionTiers,
      eq(subscriptionTiers.id, subscriptions.tierId)
    )
    .innerJoin(
      organizations,
      eq(organizations.id, subscriptions.organizationId)
    )
    .where(
      and(
        eq(subscriptions.userId, userId),
        inArray(subscriptions.status, HELD_STATUSES),
        isNull(subscriptions.endedAt),
        isNull(subscriptions.duplicateOfSubscriptionId)
      )
    )
    .orderBy(desc(subscriptions.createdAt));
  const portals = await db
    .select({
      id: courseSubscriptions.id,
      name: courses.title,
      status: courseSubscriptions.status,
      billingInterval: courseSubscriptions.billingInterval,
      currentPeriodEnd: courseSubscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: courseSubscriptions.cancelAtPeriodEnd,
      disputedAt: courseSubscriptions.disputedAt,
      organizationId: courseSubscriptions.organizationId,
      spaceName: organizations.name,
      spaceSlug: organizations.slug,
      spaceDeletedAt: organizations.deletedAt,
    })
    .from(courseSubscriptions)
    .innerJoin(courses, eq(courses.id, courseSubscriptions.courseId))
    .leftJoin(
      organizations,
      eq(organizations.id, courseSubscriptions.organizationId)
    )
    .where(
      and(
        eq(courseSubscriptions.userId, userId),
        inArray(courseSubscriptions.status, HELD_STATUSES),
        isNull(courseSubscriptions.endedAt),
        isNull(courseSubscriptions.duplicateOfCourseSubscriptionId)
      )
    )
    .orderBy(desc(courseSubscriptions.createdAt));
  return [
    ...withoutLeftBehind(memberships).map((row) => toPlan('membership', row)),
    ...portals.map((row) => toPlan('portal', row)),
  ];
}
