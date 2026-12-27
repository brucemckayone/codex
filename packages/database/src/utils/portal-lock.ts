/**
 * A portal is written in one of two places: today's builder, or the portal maker
 * once it was published from there. Here is how each knows, and how the two take
 * turns. Below every service package, because the builder's prices are written in
 * `@codex/subscription` and all the rest in `@codex/access`.
 */
import { and, eq, isNotNull, type SQL, sql } from 'drizzle-orm';
import type { DatabaseClient } from '../client';
import { courses } from '../schema/journeys';

type Reader = Pick<DatabaseClient, 'select'>;

/**
 * Hold a portal's writing until the transaction ends. A lock with a name, for
 * there may be no draft to hold yet, and holding the course would meet a creator
 * who leaves: that takes the courses first, and then their pages.
 */
export const portalLock = (courseId: string): SQL =>
  sql`SELECT pg_advisory_xact_lock(hashtext(${`portal-draft:${courseId}`}))`;

/**
 * It was published from the maker, which alone writes it from then on. Asked
 * within the space, so nobody learns that another space's portal is there.
 */
export async function isTheMakers(
  db: Reader,
  organizationId: string,
  courseId: string
): Promise<boolean> {
  const [course] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(
      and(
        eq(courses.id, courseId),
        eq(courses.organizationId, organizationId),
        isNotNull(courses.words)
      )
    )
    .limit(1);
  return course !== undefined;
}

/**
 * For today's builder, at the start of a write: wait for a publish that is under
 * way, and then ask. A write that also holds the page's row takes that first, as
 * a publish does.
 */
export async function isTheMakersNow(
  tx: Reader & Pick<DatabaseClient, 'execute'>,
  organizationId: string,
  courseId: string
): Promise<boolean> {
  await tx.execute(portalLock(courseId));
  return isTheMakers(tx, organizationId, courseId);
}
