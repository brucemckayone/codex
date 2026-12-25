/**
 * The day a portal is finished (`course_enrollments.completed_at`), for
 * somebody recorded in it.
 *
 * THE RULE. Every practice they see on its path is ticked: each live piece,
 * published now or once, in a live stage of a live portal. A portal with no
 * practices is never finished. The day is that of their last tick.
 *
 * It is written in three more places, which have to say the same:
 * `loadStagesForCourses` (what the path shows), `needsEntry` on the dashboard
 * (whether there is anything here to settle) and migration 0140 (once, for
 * people who finished before anything wrote it down).
 */

import type { DatabaseClient } from '@codex/database';
import {
  content,
  courseEnrollments,
  courseStages,
  courses,
  practiceCompletions,
  stagePractices,
} from '@codex/database/schema';
import type { FinishedPortal } from '@codex/shared-types';
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  max,
  or,
  sql,
} from 'drizzle-orm';

/** A transaction, derived from the client's own `transaction` callback. */
type Tx = Parameters<Parameters<DatabaseClient['transaction']>[0]>[0];

/**
 * Write the day on those of `courseIds` this person has finished and that
 * have none yet, and answer them. Nothing for a portal they aren't recorded
 * in, one that has its day already, or one with a practice still to do.
 *
 * In a transaction, because of the lock. Two last practices ticked at once in
 * two tabs are two transactions, and neither sees the other's tick: both
 * would find one still to do, and the day would never be written. The second
 * waits here for the first to finish, and then sees its tick. In id order, so
 * two that hold several can't wait for each other.
 */
export async function settleFinishedPortals(
  tx: Tx,
  userId: string,
  courseIds: readonly string[]
): Promise<FinishedPortal[]> {
  if (courseIds.length === 0) return [];

  const open = await tx
    .select({ courseId: courseEnrollments.courseId })
    .from(courseEnrollments)
    .where(
      and(
        eq(courseEnrollments.userId, userId),
        inArray(courseEnrollments.courseId, [...courseIds]),
        isNull(courseEnrollments.completedAt)
      )
    )
    .orderBy(asc(courseEnrollments.id))
    .for('update');
  if (open.length === 0) return [];

  const done = await tx
    .select({
      courseId: courses.id,
      title: courses.title,
      lastTick: max(practiceCompletions.completedAt),
    })
    .from(courses)
    .innerJoin(
      courseStages,
      and(eq(courseStages.courseId, courses.id), isNull(courseStages.deletedAt))
    )
    .innerJoin(stagePractices, eq(stagePractices.stageId, courseStages.id))
    .innerJoin(
      content,
      and(
        eq(content.id, stagePractices.contentId),
        isNull(content.deletedAt),
        or(eq(content.status, 'published'), isNotNull(content.publishedAt))
      )
    )
    .leftJoin(
      practiceCompletions,
      and(
        eq(practiceCompletions.contentId, content.id),
        eq(practiceCompletions.userId, userId)
      )
    )
    .where(
      and(
        inArray(
          courses.id,
          open.map((o) => o.courseId)
        ),
        isNull(courses.deletedAt)
      )
    )
    .groupBy(courses.id, courses.title)
    .having(sql`bool_and(${practiceCompletions.id} IS NOT NULL)`);

  const finished: FinishedPortal[] = [];
  for (const { courseId, title, lastTick } of done) {
    // (`having` leaves no group without a tick)
    if (!lastTick) continue;
    await tx
      .update(courseEnrollments)
      .set({ completedAt: lastTick })
      .where(
        and(
          eq(courseEnrollments.userId, userId),
          eq(courseEnrollments.courseId, courseId)
        )
      );
    finished.push({ courseId, title, completedAt: lastTick.toISOString() });
  }
  return finished;
}
