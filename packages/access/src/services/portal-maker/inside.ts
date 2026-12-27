/**
 * The people inside a portal: who can open it now, each counted once, and how
 * they came in. The same rights as the access decision reads.
 */
import { PURCHASE_STATUS } from '@codex/constants';
import { type DatabaseClient, paysForCourse } from '@codex/database';
import {
  courseEnrollments,
  courseSubscriptions,
  courses,
  courseTierAccess,
  entitlements,
  purchases,
  subscriptions,
} from '@codex/database/schema';
import type { PortalInside, PortalPayers } from '@codex/shared-types';
import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  COURSE_GRANT_SOURCES,
  liveGrant,
  membershipOpens,
} from '../content-access/entitlements-resolver';
import type { Tx } from '../portal-path';

export const NOBODY: PortalInside = {
  bought: 0,
  given: 0,
  monthly: 0,
  members: 0,
};
export const everybodyIn = (inside: PortalInside): number =>
  inside.bought + inside.given + inside.monthly + inside.members;

/** In the order they count: who bought it and is a member as well has bought it. */
const HOW = ['bought', 'given', 'monthly', 'members'] as const;

/**
 * Everybody who can open one of these courses, with the way in that counts.
 * A member counts once they have gone in: a membership opens every portal it
 * is ticked on to everybody who has it, and most never look.
 *
 * Drizzle names a computed column without its table, so these have names that no
 * table joined to them has.
 *
 * @param mayComeBack - Also whoever a dispute keeps out for now, and whoever
 *   bought it, let in or not: decided for them, it gives the portal back.
 */
export function peopleInside(
  db: DatabaseClient | Tx,
  courseIds: readonly string[],
  mayComeBack = false
) {
  const now = new Date();
  const ids = [...courseIds];
  const stored = (disputed: boolean) =>
    db
      .select({
        courseId: sql<string>`${entitlements.courseId}`.as('inside_course'),
        userId: sql<string>`${entitlements.userId}`.as('inside_person'),
        how: sql<number>`CASE ${entitlements.source} WHEN 'course_purchase' THEN 0 WHEN 'grant' THEN 1 ELSE 2 END`.as(
          'how'
        ),
      })
      .from(entitlements)
      .where(
        and(
          inArray(entitlements.courseId, ids),
          inArray(entitlements.source, COURSE_GRANT_SOURCES),
          liveGrant(now, disputed)
        )
      );
  const members = (disputed: boolean) =>
    db
      .select({
        courseId: sql<string>`${courseTierAccess.courseId}`.as('inside_course'),
        userId: sql<string>`${subscriptions.userId}`.as('inside_person'),
        how: sql<number>`3`.as('how'),
      })
      .from(courseTierAccess)
      .innerJoin(
        subscriptions,
        eq(subscriptions.tierId, courseTierAccess.tierId)
      )
      .innerJoin(courses, eq(courses.id, courseTierAccess.courseId))
      .innerJoin(
        courseEnrollments,
        and(
          eq(courseEnrollments.courseId, courseTierAccess.courseId),
          eq(courseEnrollments.userId, subscriptions.userId)
        )
      )
      .where(
        and(
          inArray(courseTierAccess.courseId, ids),
          ...membershipOpens(now, disputed)
        )
      );
  const bought = db
    .select({
      courseId: sql<string>`${purchases.courseId}`.as('inside_course'),
      userId: sql<string>`${purchases.customerId}`.as('inside_person'),
      how: sql<number>`0`.as('how'),
    })
    .from(purchases)
    .where(
      and(
        inArray(purchases.courseId, ids),
        eq(purchases.status, PURCHASE_STATUS.COMPLETED)
      )
    );
  const inside = stored(false).unionAll(members(false));
  const ways = (
    mayComeBack
      ? inside.unionAll(stored(true)).unionAll(members(true)).unionAll(bought)
      : inside
  ).as('ways');
  return db
    .select({
      courseId: ways.courseId,
      userId: ways.userId,
      how: sql<number>`min(${ways.how})`.as('first_way'),
    })
    .from(ways)
    .groupBy(ways.courseId, ways.userId)
    .as('people');
}

/** How many are inside each course, by how. One with nobody is left out. */
export async function countInside(
  db: DatabaseClient | Tx,
  courseIds: readonly string[],
  mayComeBack = false
): Promise<Map<string, PortalInside>> {
  const counts = new Map<string, PortalInside>();
  if (courseIds.length === 0) return counts;
  const people = peopleInside(db, courseIds, mayComeBack);
  const rows = await db
    .select({
      courseId: people.courseId,
      how: people.how,
      n: sql<number>`count(*)::int`,
    })
    .from(people)
    .groupBy(people.courseId, people.how);
  for (const { courseId, how, n } of rows) {
    const inside = counts.get(courseId) ?? { ...NOBODY };
    const way = HOW[Number(how)];
    if (way) inside[way] = n;
    counts.set(courseId, inside);
  }
  return counts;
}

/** How many pay for each course by the month and by the year. One with nobody is left out. */
export async function countPayers(
  db: DatabaseClient | Tx,
  courseIds: readonly string[]
): Promise<Map<string, PortalPayers>> {
  const rows = await db
    .select({
      courseId: courseSubscriptions.courseId,
      monthly: sql<number>`(count(*) FILTER (WHERE ${courseSubscriptions.billingInterval} = 'month'))::int`,
      yearly: sql<number>`(count(*) FILTER (WHERE ${courseSubscriptions.billingInterval} = 'year'))::int`,
    })
    .from(courseSubscriptions)
    .where(
      and(
        inArray(courseSubscriptions.courseId, [...courseIds]),
        paysForCourse()
      )
    )
    .groupBy(courseSubscriptions.courseId);
  return new Map(rows.map(({ courseId, ...pay }) => [courseId, pay]));
}
