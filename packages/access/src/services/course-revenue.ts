/**
 * What people paid for courses within a window: once, and by the month. Before
 * any fee, and less what went back to them, by the rule every figure of money
 * that went back is read by (`takenBack`, `@codex/purchase`).
 */
import type { DatabaseClient } from '@codex/database';
import {
  courseSubscriptions,
  payeeCredits,
  payoutReversals,
  payouts,
  purchases,
} from '@codex/database/schema';
import {
  disputesOfCharge,
  disputesOfPurchase,
  refundsOfCharge,
  refundsOfPurchase,
  takenBack,
} from '@codex/purchase';
import { and, eq, gte, inArray, lt, type SQL, sql } from 'drizzle-orm';

export interface CourseRevenue {
  pence: number;
  /** How many payments it was: a purchase, or one month or year paid. */
  payments: number;
}

export async function revenueByCourse(
  db: DatabaseClient,
  courseIds: readonly string[],
  window: { start: Date; end: Date }
): Promise<Map<string, CourseRevenue>> {
  const revenue = new Map<string, CourseRevenue>();
  if (courseIds.length === 0) return revenue;
  const ids = [...courseIds];

  const charge = sql<string>`coalesce(${payouts.stripeChargeId}, ${payouts.id}::text)`;
  // One charge is a row for each who has a share of it, ours too: together they
  // are all of it, whatever became of each since.
  const charges = db
    .select({
      charge: charge.as('charge'),
      courseId: courseSubscriptions.courseId,
      paid: sql<number>`sum(${payouts.amountCents})`.as('paid'),
      at: sql<Date>`min(${payouts.createdAt})`.as('charged_at'),
    })
    .from(payouts)
    .innerJoin(
      courseSubscriptions,
      eq(courseSubscriptions.id, payouts.courseSubscriptionId)
    )
    .where(and(inArray(courseSubscriptions.courseId, ids), ...isAShare()))
    .groupBy(charge, courseSubscriptions.courseId)
    .as('charges');
  const kept = sql<number>`(${charges.paid} - ${takenBack(
    sql`${charges.paid}`,
    refundsOfCharge(sql`${charges.charge}`),
    disputesOfCharge(sql`${charges.charge}`)
  )})`;

  const [once, byTheMonth] = await Promise.all([
    db
      .select({
        courseId: purchases.courseId,
        pence: sql<number>`coalesce(sum(${purchases.amountPaidCents} - ${takenBack(
          purchases.amountPaidCents,
          refundsOfPurchase(),
          disputesOfPurchase()
        )}), 0)::int`,
        payments: sql<number>`count(*)::int`,
      })
      .from(purchases)
      .where(
        and(
          inArray(purchases.courseId, ids),
          eq(purchases.status, 'completed'),
          gte(purchases.createdAt, window.start),
          lt(purchases.createdAt, window.end)
        )
      )
      .groupBy(purchases.courseId),
    db
      .select({
        courseId: charges.courseId,
        pence: sql<number>`coalesce(sum(${kept}), 0)::int`,
        payments: sql<number>`(count(*) FILTER (WHERE ${kept} > 0))::int`,
      })
      .from(charges)
      .where(
        sql`${charges.at} >= ${window.start.toISOString()}::timestamptz AND ${charges.at} < ${window.end.toISOString()}::timestamptz`
      )
      .groupBy(charges.courseId),
  ]);
  for (const { courseId, pence, payments } of [...once, ...byTheMonth]) {
    if (!courseId) continue;
    const sum = revenue.get(courseId) ?? { pence: 0, payments: 0 };
    revenue.set(courseId, {
      pence: sum.pence + pence,
      payments: sum.payments + payments,
    });
  }
  return revenue;
}

/** A share of a charge, and not money paid to somebody again after a dispute. */
const isAShare = (): SQL[] => [
  sql`NOT EXISTS (SELECT 1 FROM ${payoutReversals} WHERE ${payoutReversals.repaidByPayoutId} = ${payouts.id})`,
  sql`NOT EXISTS (SELECT 1 FROM ${payeeCredits} WHERE ${payeeCredits.repayPayoutId} = ${payouts.id})`,
];
