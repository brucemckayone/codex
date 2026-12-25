/**
 * What is on a portal's path, for somebody in it: each live piece, published
 * now or once, in a live stage of a live portal. One rule for the path the
 * inside draws, the counts and the next practice on their card, and the day
 * they finished, so that none of them can say a practice is left that another
 * doesn't show. (The public card and the sales page count what is published
 * today: `loadContentPlaces`, `loadPublicStages`.)
 */

import type { DatabaseClient } from '@codex/database';
import {
  content,
  courseStages,
  courses,
  stagePractices,
} from '@codex/database/schema';
import { and, eq, isNull, type SQL, sql } from 'drizzle-orm';

/** A transaction, derived from the client's own `transaction` callback. */
export type Tx = Parameters<Parameters<DatabaseClient['transaction']>[0]>[0];

/**
 * The piece's half of the rule, for a query that has joined `content`:
 * `isContentReleased` (`@codex/constants`), and not deleted.
 */
export function onThePath(): SQL {
  return sql`(${content.deletedAt} is null and (${content.status} = 'published' or ${content.publishedAt} is not null))`;
}

/** The live portals that hold a piece in a live stage; a subquery, or awaited. */
export function portalsHolding(db: DatabaseClient | Tx, contentId: string) {
  return db
    .selectDistinct({ courseId: courseStages.courseId })
    .from(stagePractices)
    .innerJoin(
      courseStages,
      and(
        eq(courseStages.id, stagePractices.stageId),
        isNull(courseStages.deletedAt)
      )
    )
    .innerJoin(
      courses,
      and(eq(courses.id, courseStages.courseId), isNull(courses.deletedAt))
    )
    .where(eq(stagePractices.contentId, contentId));
}
