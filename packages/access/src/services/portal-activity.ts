/**
 * A portal's last activity (`course_enrollments.last_activity_at`): a
 * person's portals are listed by the one they used last (Codex-zuied). Only
 * the seed wrote it before; a recorded completion and a saved progress now do.
 */

import type { DatabaseClient } from '@codex/database';
import { courseEnrollments } from '@codex/database/schema';
import { and, eq, inArray } from 'drizzle-orm';
import { portalsHolding, type Tx } from './portal-path';

/**
 * Stamp now as the last activity on this person's enrollment in every portal
 * that holds the piece.
 *
 * One UPDATE: the portals are a subquery on `stage_practices` (indexed by
 * content), through live stages and live portals only, and one this person
 * keeps after it was taken out counts as well; so a piece in no
 * portal, or in none this person is enrolled in, matches no row and needs no
 * lookup first. Scoped to `userId`: another person's enrollment never moves.
 */
export async function touchPortalActivity(
  db: DatabaseClient | Tx,
  userId: string,
  contentId: string
): Promise<void> {
  await db
    .update(courseEnrollments)
    .set({ lastActivityAt: new Date() })
    .where(
      and(
        eq(courseEnrollments.userId, userId),
        inArray(
          courseEnrollments.courseId,
          portalsHolding(db, userId, contentId)
        )
      )
    );
}
