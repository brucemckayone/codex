/**
 * What a portal is sold for by the month and the year, what it was sold for last,
 * and who pays that. The plan's row stays when a price is taken away, for those
 * who go on paying it, and keeps the last price.
 */
import {
  CHECKOUT_SESSION_KIND,
  CHECKOUT_SESSION_STATUS,
} from '@codex/constants';
import type { DatabaseClient } from '@codex/database';
import {
  checkoutSessions,
  courseSubscriptionPlans,
} from '@codex/database/schema';
import type { OpenPortal, PortalPayers } from '@codex/shared-types';
import { and, eq, gt, inArray, isNull, type SQL } from 'drizzle-orm';
import type { Tx } from '../portal-path';
import { countPayers } from './inside';
import { NO_PLAN, type PlanPrice } from './plans';

export interface PlanStanding {
  now: PlanPrice;
  last: OpenPortal['lastPlan'];
  payers: PortalPayers;
}

export const NOBODY_PAYS: PortalPayers = { monthly: 0, yearly: 0 };
/** Of a portal that has no course of its own, or never had such a price. */
export const NEVER_SOLD_SO: PlanStanding = {
  now: NO_PLAN,
  last: null,
  payers: NOBODY_PAYS,
};

/** By course. One that never had such a price is left out. */
export async function plansOf(
  db: DatabaseClient | Tx,
  courseIds: readonly string[]
): Promise<Map<string, PlanStanding>> {
  if (courseIds.length === 0) return new Map();
  const [rows, payers] = await Promise.all([
    db
      .select({
        courseId: courseSubscriptionPlans.courseId,
        monthly: courseSubscriptionPlans.priceMonthly,
        yearly: courseSubscriptionPlans.priceAnnual,
        isActive: courseSubscriptionPlans.isActive,
      })
      .from(courseSubscriptionPlans)
      .where(
        and(
          inArray(courseSubscriptionPlans.courseId, [...courseIds]),
          isNull(courseSubscriptionPlans.deletedAt)
        )
      ),
    countPayers(db, courseIds),
  ]);
  return new Map(
    rows.map(({ courseId, isActive, ...price }) => [
      courseId,
      {
        now: isActive ? price : NO_PLAN,
        last: isActive ? null : price,
        payers: payers.get(courseId) ?? NOBODY_PAYS,
      },
    ])
  );
}

/**
 * The same of one course, for a publish that may change it. Its row is held
 * until the end: whoever begins to pay for it names that row, and so waits, and
 * a checkout that has just been written down reads it once more.
 */
export async function holdPlan(
  tx: Tx,
  courseId: string
): Promise<PlanStanding> {
  await tx
    .select({ id: courseSubscriptionPlans.id })
    .from(courseSubscriptionPlans)
    .where(
      and(
        eq(courseSubscriptionPlans.courseId, courseId),
        isNull(courseSubscriptionPlans.deletedAt)
      )
    )
    .for('update');
  return (await plansOf(tx, [courseId])).get(courseId) ?? NEVER_SOLD_SO;
}

/**
 * Whether somebody is at the checkout with a price that `next` makes another.
 * Asked once {@link holdPlan} holds the row. Taken away it harms nobody: they
 * may still pay what they were shown.
 */
export async function atCheckoutWithTheOld(
  tx: Tx,
  courseId: string,
  { now, last }: PlanStanding,
  next: PlanPrice
): Promise<boolean> {
  const changed = (['monthly', 'yearly'] as const).filter(
    (which) =>
      next[which] !== null && next[which] !== (now[which] ?? last?.[which])
  );
  if (changed.length === 0) return false;
  const [row] = await tx
    .select({
      monthly: courseSubscriptionPlans.stripePriceMonthlyId,
      yearly: courseSubscriptionPlans.stripePriceAnnualId,
    })
    .from(courseSubscriptionPlans)
    .where(
      and(
        eq(courseSubscriptionPlans.courseId, courseId),
        isNull(courseSubscriptionPlans.deletedAt)
      )
    )
    .limit(1);
  const old = changed.flatMap((which) => row?.[which] ?? []);
  if (old.length === 0) return false;
  const [paying] = await tx
    .select({ id: checkoutSessions.id })
    .from(checkoutSessions)
    .where(
      and(
        beingPaid(courseId),
        eq(checkoutSessions.kind, CHECKOUT_SESSION_KIND.SUBSCRIPTION),
        inArray(checkoutSessions.stripePriceId, old)
      )
    )
    .limit(1);
  return paying !== undefined;
}

/**
 * A checkout is open for half an hour; a payment made in its last minute has as
 * long again to be told of.
 */
const CHECKOUT_MS = 30 * 60 * 1000;

/** Somebody is paying for this course, in whichever way, at this moment. */
export const beingPaid = (courseId: string): SQL | undefined =>
  and(
    eq(checkoutSessions.courseId, courseId),
    eq(checkoutSessions.status, CHECKOUT_SESSION_STATUS.OPEN),
    gt(checkoutSessions.expiresAt, new Date(Date.now() - CHECKOUT_MS))
  );
