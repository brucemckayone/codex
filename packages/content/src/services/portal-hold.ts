/**
 * Whether a portal holds a piece (Codex-ttb4s): it is a practice in a stage
 * that is not deleted, of a course that is not deleted, in any status, and it
 * was not taken out: those who keep it have their own right to it. The
 * test `saveCurriculum` lifts the portal-only gate by, asked the same way.
 */
import { practiceOnOffer } from '@codex/database';
import { courseStages, courses, stagePractices } from '@codex/database/schema';
import { and, eq, isNull } from 'drizzle-orm';
import type { DatabaseTransaction } from '../types';

export async function isHeldByPortal(
  tx: DatabaseTransaction,
  contentId: string
): Promise<boolean> {
  const [held] = await tx
    .select({ courseId: courseStages.courseId })
    .from(stagePractices)
    .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
    .innerJoin(courses, eq(courses.id, courseStages.courseId))
    .where(
      and(
        eq(stagePractices.contentId, contentId),
        isNull(courseStages.deletedAt),
        practiceOnOffer(),
        isNull(courses.deletedAt)
      )
    )
    .limit(1);
  return held !== undefined;
}
