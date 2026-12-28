/**
 * What a closing space (`organizations.closing_at`, `space_closing_plans`)
 * means for the rest: nothing is joined or bought there from the moment its
 * owner closes it, and a plan that isn't on its list came too late.
 */
import { and, eq, isNotNull, or, sql } from 'drizzle-orm';
import type { DatabaseClient } from '../client';
import { organizations } from '../schema/organizations';
import { spaceClosingPlans } from '../schema/space-closings';

type Reader = Pick<DatabaseClient, 'select'>;

/**
 * The space when it takes no new member, buyer or change of plan: closing, or
 * closed. Undefined while it is open, and for what belongs to no space.
 *
 * `'share'` waits out a closing that is being written, for a sale that is
 * decided in the same transaction.
 */
export async function shutSpace(
  db: Reader,
  organizationId: string | null,
  lock?: 'share'
): Promise<{ name: string; closedAt: Date | null } | undefined> {
  if (organizationId === null) return undefined;
  const read = db
    .select({
      name: organizations.name,
      closingAt: organizations.closingAt,
      closedAt: organizations.deletedAt,
    })
    .from(organizations)
    .where(eq(organizations.id, organizationId));
  const [space] = lock ? await read.for(lock) : await read;
  if (!space?.closingAt && !space?.closedAt) return undefined;
  return { name: space.name, closedAt: space.closedAt };
}

/** The plan, a membership or a portal's own, is one its closing space ends. */
export async function isOnClosingList(
  db: Reader,
  planId: string
): Promise<boolean> {
  const [line] = await db
    .select({ id: spaceClosingPlans.id })
    .from(spaceClosingPlans)
    .where(
      or(
        eq(spaceClosingPlans.subscriptionId, planId),
        eq(spaceClosingPlans.courseSubscriptionId, planId)
      )
    )
    .limit(1);
  return line !== undefined;
}

/**
 * The space a plan came too late for: it was closing already, and the plan
 * isn't on its list. Nobody will have anything of it, so it is ended and paid
 * back in full.
 */
export async function closedBeforePlan(
  db: Reader,
  plan: { id: string; organizationId: string | null }
): Promise<{ name: string; closingAt: Date } | undefined> {
  if (plan.organizationId === null) return undefined;
  const [space] = await db
    .select({ name: organizations.name, closingAt: organizations.closingAt })
    .from(organizations)
    .where(
      and(
        eq(organizations.id, plan.organizationId),
        isNotNull(organizations.closingAt),
        sql`NOT EXISTS (
          SELECT 1 FROM ${spaceClosingPlans} listed
           WHERE listed."subscription_id" = ${plan.id}::uuid
              OR listed."course_subscription_id" = ${plan.id}::uuid)`
      )
    )
    .limit(1);
  return space?.closingAt
    ? { name: space.name, closingAt: space.closingAt }
    : undefined;
}
