/**
 * The day a portal is finished (`course_enrollments.completed_at`), for
 * somebody recorded in it.
 *
 * THE RULE. Every practice they see on its path (`portal-path.ts`) is ticked.
 * One that was taken out is not on it, and never stands in the way. A portal
 * with no practices is never finished. The day is that of their last
 * tick, and it stays when practices are added later.
 *
 * Two more places say the same, and have to: `needsEntry` on the dashboard
 * (whether there is anything here to settle), and migration 0140 (once, for
 * people who finished before anything wrote it down).
 */

import { practiceOnOffer, stageOnOffer } from '@codex/database';
import {
  content,
  courseEnrollments,
  courseStages,
  courses,
  practiceCompletions,
  stagePractices,
} from '@codex/database/schema';
import type { FinishedPortal } from '@codex/shared-types';
import { and, asc, eq, inArray, isNull, max, sql } from 'drizzle-orm';
import { onThePath, type Tx } from './portal-path';

/**
 * Lock this person's records in these portals until the transaction ends.
 * Every write that adds or removes a tick takes it, after the tick and before
 * it looks at the day. Two at once in two tabs are two transactions, and
 * neither sees the other's tick:
 *  - two last practices ticked: both would find one still to do, and the day
 *    would never be written;
 *  - the last one ticked while another is taken back: the first would still
 *    see the other, and write a day for a portal with one to do. So taking
 *    back locks them whether or not there is a day to clear.
 * The second waits here for the first to end, and then sees what it did. In
 * id order, so two that hold several can't wait for each other.
 */
async function lockRecords(
  tx: Tx,
  userId: string,
  courseIds: readonly string[]
): Promise<{ courseId: string; completedAt: Date | null }[]> {
  if (courseIds.length === 0) return [];
  return tx
    .select({
      courseId: courseEnrollments.courseId,
      completedAt: courseEnrollments.completedAt,
    })
    .from(courseEnrollments)
    .where(
      and(
        eq(courseEnrollments.userId, userId),
        inArray(courseEnrollments.courseId, [...courseIds])
      )
    )
    .orderBy(asc(courseEnrollments.id))
    .for('update');
}

/**
 * Write the day on those of `courseIds` this person has finished and that
 * have none yet, and answer them. Nothing for a portal they aren't recorded
 * in, one that has its day already, or one with a practice still to do.
 *
 * After the tick is written, in its transaction, because of the lock.
 */
export async function settleFinishedPortals(
  tx: Tx,
  userId: string,
  courseIds: readonly string[]
): Promise<FinishedPortal[]> {
  const open = (await lockRecords(tx, userId, courseIds)).filter(
    (record) => record.completedAt === null
  );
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
      and(eq(courseStages.courseId, courses.id), stageOnOffer())
    )
    .innerJoin(
      stagePractices,
      and(eq(stagePractices.stageId, courseStages.id), practiceOnOffer())
    )
    .innerJoin(
      content,
      and(eq(content.id, stagePractices.contentId), onThePath())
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

/**
 * Take the day off these portals, for this person: a practice in them is not
 * done any more. After its tick is removed, in the same transaction.
 */
export async function unfinishPortals(
  tx: Tx,
  userId: string,
  courseIds: readonly string[]
): Promise<void> {
  const finished = (await lockRecords(tx, userId, courseIds)).filter(
    (record) => record.completedAt !== null
  );
  if (finished.length === 0) return;
  await tx
    .update(courseEnrollments)
    .set({ completedAt: null })
    .where(
      and(
        eq(courseEnrollments.userId, userId),
        inArray(
          courseEnrollments.courseId,
          finished.map((record) => record.courseId)
        )
      )
    );
}
