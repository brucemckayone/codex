/** What a portal's course holds today, in the document's own shapes. */
import {
  type DatabaseClient,
  practiceOnOffer,
  stageOnOffer,
} from '@codex/database';
import {
  content,
  courseStages,
  courseSubscriptionPlans,
  courses,
  courseTierAccess,
  stagePractices,
  subscriptionTiers,
} from '@codex/database/schema';
import type {
  PortalDocPrice,
  PortalDocStage,
  PortalMembership,
} from '@codex/shared-types';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { Tx } from '../portal-path';
import { pictureOf } from './document';

export interface StoredCourse {
  stages: PortalDocStage[];
  price: PortalDocPrice;
}

/** The ways to have each of these courses that aren't in its own row. */
export async function plansAndMemberships(
  db: DatabaseClient | Tx,
  ids: readonly string[]
): Promise<Map<string, Omit<PortalDocPrice, 'once'>>> {
  const [planRows, tierRows] = await Promise.all([
    db
      .select({
        courseId: courseSubscriptionPlans.courseId,
        monthly: courseSubscriptionPlans.priceMonthly,
        yearly: courseSubscriptionPlans.priceAnnual,
      })
      .from(courseSubscriptionPlans)
      .where(
        and(
          inArray(courseSubscriptionPlans.courseId, [...ids]),
          eq(courseSubscriptionPlans.isActive, true),
          isNull(courseSubscriptionPlans.deletedAt)
        )
      ),
    db
      .select({
        courseId: courseTierAccess.courseId,
        tierId: courseTierAccess.tierId,
      })
      .from(courseTierAccess)
      .innerJoin(
        subscriptionTiers,
        and(
          eq(subscriptionTiers.id, courseTierAccess.tierId),
          isNull(subscriptionTiers.deletedAt)
        )
      )
      .where(
        and(
          inArray(courseTierAccess.courseId, [...ids]),
          isNull(courseTierAccess.removedAt)
        )
      )
      .orderBy(asc(subscriptionTiers.sortOrder)),
  ]);
  const ways = new Map<string, Omit<PortalDocPrice, 'once'>>(
    ids.map((id) => [id, { monthly: null, yearly: null, memberships: [] }])
  );
  for (const { courseId, ...plan } of planRows)
    Object.assign(ways.get(courseId) ?? {}, plan);
  for (const { courseId, tierId } of tierRows)
    ways.get(courseId)?.memberships.push(tierId);
  return ways;
}

/** The path and the price of each of these courses, as they are stored now. */
export async function storedCourses(
  db: DatabaseClient | Tx,
  courseIds: readonly string[]
): Promise<Map<string, StoredCourse>> {
  const ids = [...new Set(courseIds)];
  if (ids.length === 0) return new Map();
  const [stageRows, practiceRows, onceRows, ways] = await Promise.all([
    db
      .select({
        id: courseStages.id,
        courseId: courseStages.courseId,
        name: courseStages.name,
        gloss: courseStages.gloss,
        about: courseStages.about,
        pictureKey: courseStages.pictureKey,
      })
      .from(courseStages)
      .where(and(inArray(courseStages.courseId, ids), stageOnOffer()))
      .orderBy(asc(courseStages.sortOrder)),
    db
      .select({
        stageId: stagePractices.stageId,
        content: stagePractices.contentId,
        tryIt: stagePractices.tryIt,
      })
      .from(stagePractices)
      .innerJoin(
        courseStages,
        and(
          eq(courseStages.id, stagePractices.stageId),
          inArray(courseStages.courseId, ids),
          stageOnOffer()
        )
      )
      // A deleted piece has left the path already, for everybody.
      .innerJoin(
        content,
        and(eq(content.id, stagePractices.contentId), isNull(content.deletedAt))
      )
      .where(practiceOnOffer())
      // Two in one place always the same way: a portal's `liveRev` is made of it.
      .orderBy(asc(stagePractices.sortOrder), asc(stagePractices.contentId)),
    db
      .select({ id: courses.id, once: courses.priceCents })
      .from(courses)
      .where(inArray(courses.id, ids)),
    plansAndMemberships(db, ids),
  ]);

  const stored = new Map<string, StoredCourse>(
    onceRows.map(({ id, once }) => [
      id,
      {
        stages: [],
        price: {
          once: once || null,
          monthly: null,
          yearly: null,
          memberships: [],
          ...ways.get(id),
        },
      },
    ])
  );
  const stages = new Map<string, PortalDocStage>();
  for (const { courseId, pictureKey, ...row } of stageRows) {
    const stage: PortalDocStage = {
      id: row.id,
      name: row.name,
      gloss: row.gloss ?? '',
      about: row.about ?? '',
      picture: pictureOf(pictureKey),
      practices: [],
    };
    stages.set(row.id, stage);
    stored.get(courseId)?.stages.push(stage);
  }
  for (const { stageId, ...practice } of practiceRows)
    stages.get(stageId)?.practices.push(practice);
  return stored;
}

/** The memberships of a space, the cheapest first, the hidden ones among them. */
export async function membershipsOf(
  db: DatabaseClient | Tx,
  organizationId: string
): Promise<PortalMembership[]> {
  const rows = await db
    .select({
      id: subscriptionTiers.id,
      name: subscriptionTiers.name,
      monthly: subscriptionTiers.priceMonthly,
      yearly: subscriptionTiers.priceAnnual,
      active: subscriptionTiers.isActive,
    })
    .from(subscriptionTiers)
    .where(
      and(
        eq(subscriptionTiers.organizationId, organizationId),
        isNull(subscriptionTiers.deletedAt)
      )
    )
    .orderBy(asc(subscriptionTiers.priceMonthly), asc(subscriptionTiers.id));
  return rows.map(({ active, ...tier }) => ({ ...tier, hidden: !active }));
}
