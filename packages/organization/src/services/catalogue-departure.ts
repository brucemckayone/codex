/**
 * A creator removed from an organisation has everything of theirs there taken
 * off sale (owner decision 2026-10-21, Codex-2hxff.64;
 * docs/payments/agreements.md §Leaving an organisation):
 * - their published content and courses become `archived`, stamped with
 *   `off_sale_at` — every checkout refuses anything that is not `published`;
 * - each course's published landing pages move with it, keeping the rule that
 *   a course is published exactly when a page sells it.
 *
 * Buyers keep what they bought: purchase, entitlement and course grants
 * survive unpublication, and the course player opens anything released
 * (Codex-2hxff.65). Tier subscribers keep it until their next renewal, which
 * the access layer reads from `off_sale_at`. Drafts were never on sale and are
 * left alone. But a course can be off sale and still be somebody's: one paid
 * for by the month, or one its creator took off sale, whose page still answers
 * and whose members still have it. Those are stamped too, or people would go on
 * paying for somebody who is gone (Codex-xytfk). Runs in the removal's
 * transaction, beside the membership change.
 */

import {
  OFF_SALE_CANCELLABLE_COURSE_SUBSCRIPTION_STATUSES,
  SUBSCRIPTION_STATUS,
} from '@codex/constants';
import type { DatabaseClient } from '@codex/database';
import {
  content,
  courseSubscriptions,
  courses,
  landingPages,
} from '@codex/database/schema';
import { and, asc, eq, exists, inArray, isNull, sql } from 'drizzle-orm';

type Tx = Parameters<Parameters<DatabaseClient['transaction']>[0]>[0];

export interface WithdrawnCatalogue {
  contentIds: string[];
  courseIds: string[];
  /** Not on sale, and somebody's still: monthly payments for these end too. */
  endedPlanCourseIds: string[];
}

/** The creator's published content and courses in the organisation, archived at `at`. */
export async function withdrawCatalogueOnDeparture(
  tx: Tx | DatabaseClient,
  params: { organizationId: string; creatorId: string; at: Date }
): Promise<WithdrawnCatalogue> {
  // Held first, in the order in which everybody holds pieces: a portal of
  // somebody else's may be taking two of them in at this moment.
  const onSale = and(
    eq(content.organizationId, params.organizationId),
    eq(content.creatorId, params.creatorId),
    eq(content.status, 'published'),
    isNull(content.deletedAt)
  );
  await tx
    .select({ id: content.id })
    .from(content)
    .where(onSale)
    .orderBy(asc(content.id))
    .for('no key update');
  const archivedContent = await tx
    .update(content)
    .set({ status: 'archived', offSaleAt: params.at, updatedAt: params.at })
    .where(onSale)
    .returning();

  const archivedCourses = await tx
    .update(courses)
    // No page of it stays open to visitors, one its creator had taken off sale
    // before included.
    .set({
      status: 'archived',
      offSaleAt: params.at,
      saleEndedAt: null,
      updatedAt: params.at,
    })
    .where(
      and(
        eq(courses.organizationId, params.organizationId),
        eq(courses.creatorId, params.creatorId),
        eq(courses.status, 'published'),
        isNull(courses.deletedAt)
      )
    )
    .returning();

  const courseIds = archivedCourses.map((course) => course.id);
  if (courseIds.length > 0) {
    await tx
      .update(landingPages)
      .set({ status: 'archived', updatedAt: params.at })
      .where(
        and(
          eq(landingPages.organizationId, params.organizationId),
          eq(landingPages.subjectType, 'course'),
          inArray(landingPages.subjectId, courseIds),
          eq(landingPages.status, 'published'),
          isNull(landingPages.deletedAt)
        )
      );
  }

  // Whatever else of theirs is somebody's still: paid for by the month, in any
  // state, a deleted one too, or off sale with its page open. Its status stays
  // as it is. A plan that is ending already counts: without the stamp the
  // person could take that back (`reactivateForUser`), and pay on.
  const paidByTheMonth = tx
    .select({ id: courseSubscriptions.id })
    .from(courseSubscriptions)
    .where(
      and(
        eq(courseSubscriptions.courseId, courses.id),
        inArray(courseSubscriptions.status, [
          ...OFF_SALE_CANCELLABLE_COURSE_SUBSCRIPTION_STATUSES,
          SUBSCRIPTION_STATUS.CANCELLING,
        ])
      )
    );
  const stillSomebodys = await tx
    .update(courses)
    .set({ offSaleAt: params.at, saleEndedAt: null, updatedAt: params.at })
    .where(
      and(
        eq(courses.organizationId, params.organizationId),
        eq(courses.creatorId, params.creatorId),
        isNull(courses.offSaleAt),
        // Raw `sql`, not `or()`: `and()` drops an undefined argument silently,
        // and losing this one would stamp every draft.
        sql`(${courses.saleEndedAt} IS NOT NULL OR ${exists(paidByTheMonth)})`
      )
    )
    .returning();

  return {
    contentIds: archivedContent.map((item) => item.id),
    courseIds,
    endedPlanCourseIds: stillSomebodys.map((course) => course.id),
  };
}
