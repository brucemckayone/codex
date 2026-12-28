/**
 * Which plans a closing space ends, and about what that will cost, from our
 * own rows. The real days are counted once Stripe has ended each plan.
 */
import { SUBSCRIPTION_STATUS } from '@codex/constants';
import type { DatabaseClient } from '@codex/database';
import {
  checkoutSessions,
  content,
  courseSubscriptions,
  courses,
  organizations,
  payouts,
  spaceClosingPlans,
  subscriptions,
} from '@codex/database/schema';
import { and, eq, inArray, isNull, ne, or, type SQL, sql } from 'drizzle-orm';
import { MEMBER_STATUSES } from './membership-statuses';
import {
  closingNote,
  moneyAhead,
  type PlanStanding,
} from './space-closing-words';
import { unusedOf } from './unused-days';

type Reader = Pick<DatabaseClient, 'select'>;
export type ClosingTx = Parameters<
  Parameters<DatabaseClient['transaction']>[0]
>[0];

/**
 * A plan that goes on at Stripe: running, due, set to end, paused or in
 * dispute. Not one that was never paid for, nor one Stripe gave up on: should
 * its old bill still be paid, it came too late (`paidForNobody`). Nor a
 * duplicate, which is ended and paid back in full by its own rule.
 */
const isMembership = (organizationId: string): SQL | undefined =>
  and(
    eq(subscriptions.organizationId, organizationId),
    inArray(subscriptions.status, MEMBER_STATUSES),
    isNull(subscriptions.endedAt),
    isNull(subscriptions.duplicateOfSubscriptionId)
  );
/** Read with its portal, whose space is always there; the plan's copy may not be. */
const isPortalPlan = (organizationId: string): SQL | undefined =>
  and(
    eq(courses.organizationId, organizationId),
    inArray(courseSubscriptions.status, MEMBER_STATUSES),
    isNull(courseSubscriptions.endedAt),
    isNull(courseSubscriptions.duplicateOfCourseSubscriptionId)
  );

/** Cancel writes the status at once, and Stripe's event the other. */
const isSetToEnd = (plan: {
  status: string;
  cancelAtPeriodEnd: boolean;
}): boolean =>
  plan.cancelAtPeriodEnd || plan.status === SUBSCRIPTION_STATUS.CANCELLING;

/** Writes a line for each such plan that has none yet. Returns how many. */
export async function listPlans(
  tx: ClosingTx,
  organizationId: string
): Promise<number> {
  const memberships = await tx
    .select({
      subscriptionId: subscriptions.id,
      status: subscriptions.status,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
    })
    .from(subscriptions)
    .where(isMembership(organizationId));
  const portalPlans = await tx
    .select({
      courseSubscriptionId: courseSubscriptions.id,
      status: courseSubscriptions.status,
      cancelAtPeriodEnd: courseSubscriptions.cancelAtPeriodEnd,
    })
    .from(courseSubscriptions)
    .innerJoin(courses, eq(courses.id, courseSubscriptions.courseId))
    .where(isPortalPlan(organizationId));
  const lines = [...memberships, ...portalPlans].map(
    ({ status, cancelAtPeriodEnd, ...plan }) => ({
      organizationId,
      ...plan,
      wasSetToEnd: isSetToEnd({ status, cancelAtPeriodEnd }),
    })
  );
  let written = 0;
  // A statement takes at most 65,535 values.
  for (let from = 0; from < lines.length; from += 1000) {
    const made = await tx
      .insert(spaceClosingPlans)
      .values(lines.slice(from, from + 1000))
      .onConflictDoNothing()
      .returning();
    written += made.length;
  }
  return written;
}

export interface ClosingForecast {
  /** Plans that will end. */
  plans: number;
  /** About what goes back to members in all, in pence. */
  refundCents: number;
  /** About how much of it comes out of what creators and the space earned. */
  fromEarningsCents: number;
}

/**
 * What becomes of a membership, for its own member to read, while its space is
 * closing. Only then does it ask for anything.
 */
export async function closingNoteOf(
  db: Reader,
  space: { name: string; closingAt: Date | null },
  plan: Omit<PlanStanding, 'wasSetToEnd'> & { id: string }
): Promise<{ closingNote?: string }> {
  if (!space.closingAt) return {};
  const [line] = await db
    .select({ wasSetToEnd: spaceClosingPlans.wasSetToEnd })
    .from(spaceClosingPlans)
    .where(eq(spaceClosingPlans.subscriptionId, plan.id))
    .limit(1);
  const wasSetToEnd = line?.wasSetToEnd ?? false;
  return closingNote(space, { ...plan, wasSetToEnd });
}

/** What the button's page says will happen: "about", and never a promise. */
export async function forecastClosing(
  db: Reader,
  organizationId: string,
  now: Date
): Promise<ClosingForecast> {
  const memberships = await db
    .select({
      id: subscriptions.id,
      status: subscriptions.status,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
      disputedAt: subscriptions.disputedAt,
      currentPeriodStart: subscriptions.currentPeriodStart,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      // While a move to a cheaper plan waits, `amount_cents` is the next bill.
      paidCents: sql<number>`COALESCE(${subscriptions.heldAmountCents}, ${subscriptions.amountCents})`,
    })
    .from(subscriptions)
    .where(isMembership(organizationId));
  const portalPlans = await db
    .select({
      id: courseSubscriptions.id,
      status: courseSubscriptions.status,
      cancelAtPeriodEnd: courseSubscriptions.cancelAtPeriodEnd,
      disputedAt: courseSubscriptions.disputedAt,
      offSaleAt: courses.offSaleAt,
      currentPeriodStart: courseSubscriptions.currentPeriodStart,
      currentPeriodEnd: courseSubscriptions.currentPeriodEnd,
      paidCents: sql<number>`COALESCE(${courseSubscriptions.amountCents}, 0)`,
    })
    .from(courseSubscriptions)
    .innerJoin(courses, eq(courses.id, courseSubscriptions.courseId))
    .where(isPortalPlan(organizationId));
  const earned = await earnedShares(db, organizationId);

  const forecast = {
    plans: memberships.length + portalPlans.length,
    refundCents: 0,
    fromEarningsCents: 0,
  };
  for (const plan of [...memberships, ...portalPlans]) {
    // One that is `unknown` counts: rather too much than too little.
    const ahead = moneyAhead({ ...plan, wasSetToEnd: isSetToEnd(plan) });
    if (ahead !== 'paid_back' && ahead !== 'unknown') continue;
    const paidCents = Number(plan.paidCents);
    const { cents } = unusedOf(
      {
        paidCents,
        refundedCents: 0,
        lines: [
          {
            amountCents: paidCents,
            start: plan.currentPeriodStart.getTime() / 1000,
            end: plan.currentPeriodEnd.getTime() / 1000,
          },
        ],
      },
      now.getTime() / 1000
    );
    forecast.refundCents += cents;
    // With no payout to go by, all of it, for the same reason.
    forecast.fromEarningsCents += Math.round(
      cents * (earned.get(plan.id) ?? 1)
    );
  }
  return forecast;
}

/** For each plan, the part of its payments that was not the platform's. */
async function earnedShares(
  db: Reader,
  organizationId: string
): Promise<Map<string, number>> {
  const plan = sql<string>`COALESCE(${payouts.subscriptionId}, ${payouts.courseSubscriptionId})`;
  const rows = await db
    .select({
      plan,
      all: sql<string>`SUM(${payouts.amountCents})`,
      earned: sql<string>`SUM(CASE WHEN ${payouts.payoutType} = 'platform_fee' THEN 0 ELSE ${payouts.amountCents} END)`,
    })
    .from(payouts)
    .where(
      and(
        eq(payouts.organizationId, organizationId),
        eq(payouts.sourceType, 'subscription')
      )
    )
    .groupBy(plan);
  return new Map(
    rows
      .filter(({ all }) => Number(all) > 0)
      .map(({ plan, all, earned }) => [plan, Number(earned) / Number(all)])
  );
}

/**
 * The space's payment pages somebody may still have open: a membership's, a
 * portal's, a film's.
 */
export async function openPaymentPages(
  db: Reader,
  organizationId: string
): Promise<Array<typeof checkoutSessions.$inferSelect>> {
  const rows = await db
    .select({ page: checkoutSessions })
    .from(checkoutSessions)
    .leftJoin(courses, eq(courses.id, checkoutSessions.courseId))
    .leftJoin(content, eq(content.id, checkoutSessions.contentId))
    .where(
      and(
        eq(checkoutSessions.status, 'open'),
        or(
          eq(checkoutSessions.organizationId, organizationId),
          eq(courses.organizationId, organizationId),
          eq(content.organizationId, organizationId)
        )
      )
    );
  return rows.map(({ page }) => page);
}

/**
 * Not in a space that is closing: its members hear of no new price while their
 * plans are being ended. Once it has closed they have ended, and what waited
 * for them is put away as for any plan that has.
 */
export const notWhileClosing = (organizationId: SQL): SQL =>
  sql`NOT EXISTS (SELECT 1 FROM ${organizations} shut
        WHERE shut."id" = ${organizationId}
          AND shut."closing_at" IS NOT NULL AND shut."deleted_at" IS NULL)`;

/** How far a closing is. */
export interface ClosingProgress {
  plans: number;
  left: number;
  /** Of those left, the ones that wait for support. */
  held: number;
}

export async function readProgress(
  db: Reader,
  organizationId: string
): Promise<ClosingProgress> {
  const isLeft = ne(spaceClosingPlans.state, 'told');
  const [row] = await db
    .select({
      plans: sql<string>`COUNT(*)`,
      left: sql<string>`COUNT(*) FILTER (WHERE ${isLeft})`,
      held: sql<string>`COUNT(*) FILTER (WHERE ${isLeft} AND ${spaceClosingPlans.heldReason} IS NOT NULL)`,
    })
    .from(spaceClosingPlans)
    .where(eq(spaceClosingPlans.organizationId, organizationId));
  return {
    plans: Number(row?.plans ?? 0),
    left: Number(row?.left ?? 0),
    held: Number(row?.held ?? 0),
  };
}
