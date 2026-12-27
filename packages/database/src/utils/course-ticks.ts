/**
 * A membership that stops opening courses. Below every service package: a
 * membership is deleted in `@codex/subscription`, and unticked in
 * `@codex/access`.
 */
import { and, eq, inArray, isNull, type SQL, sql } from 'drizzle-orm';
import type { DatabaseClient } from '../client';
import { courseTierAccess } from '../schema/course-commerce';
import { courses } from '../schema/journeys';

/**
 * Of a portal that was published from the portal maker the row is dated and
 * stays: it is all that says who had the portal by this membership on a day, and
 * so who keeps a practice that was taken out since (`kept-practices.ts`,
 * `@codex/access`). Of any other it goes, as ever.
 *
 * @param courseIds - Left out: every course it opens.
 */
export async function takeOffCourses(
  tx: Pick<DatabaseClient, 'update' | 'delete'>,
  {
    organizationId,
    tierId,
    courseIds,
  }: { organizationId: string; tierId: string; courseIds?: readonly string[] }
): Promise<void> {
  const these = (...more: SQL[]) =>
    and(
      eq(courseTierAccess.tierId, tierId),
      eq(courseTierAccess.organizationId, organizationId),
      ...(courseIds
        ? [inArray(courseTierAccess.courseId, [...courseIds])]
        : []),
      ...more
    );
  const makers = sql`EXISTS (SELECT 1 FROM ${courses} WHERE ${courses.id} = ${courseTierAccess.courseId} AND ${courses.words} IS NOT NULL)`;
  await tx
    .update(courseTierAccess)
    .set({ removedAt: new Date() })
    .where(these(isNull(courseTierAccess.removedAt), makers));
  await tx.delete(courseTierAccess).where(these(sql`NOT ${makers}`));
}
