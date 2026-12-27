/**
 * How the people inside a portal are getting on. Only those who can open it
 * now: somebody whose money went back keeps their ticks, and is not inside.
 */
import { type DatabaseClient, practiceOnOffer } from '@codex/database';
import {
  courseEnrollments,
  courseStages,
  practiceCompletions,
  stagePractices,
} from '@codex/database/schema';
import type { PortalDocStage, PortalPeople } from '@codex/shared-types';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { revenueByCourse } from '../course-revenue';
import { type InsightsPeriod, resolveInsightsWindow } from '../insights-window';
import { countInside, everybodyIn, NOBODY, peopleInside } from './inside';

export async function peopleOf(
  db: DatabaseClient,
  courseId: string,
  stages: readonly PortalDocStage[],
  period: InsightsPeriod
): Promise<PortalPeople> {
  const window = resolveInsightsWindow(period, new Date());
  const people = peopleInside(db, [courseId]);
  const [inside, [gone], furthest, revenue] = await Promise.all([
    countInside(db, [courseId]),
    db
      .select({
        entered: sql<number>`count(*)::int`,
        active: sql<number>`(count(*) FILTER (WHERE ${courseEnrollments.lastActivityAt} >= ${window.start} AND ${courseEnrollments.lastActivityAt} < ${window.end}))::int`,
        finished: sql<number>`(count(*) FILTER (WHERE ${courseEnrollments.completedAt} IS NOT NULL))::int`,
      })
      .from(courseEnrollments)
      .innerJoin(people, eq(people.userId, courseEnrollments.userId))
      .where(eq(courseEnrollments.courseId, courseId)),
    furthestStages(db, courseId, stages),
    revenueByCourse(db, [courseId], window),
  ]);
  const counts = inside.get(courseId) ?? NOBODY;
  return {
    ...counts,
    inside: everybodyIn(counts),
    active: gone?.active ?? 0,
    finished: gone?.finished ?? 0,
    // Whoever has gone in is at the first stage; further by what they ticked.
    reached: stages.map(({ id }, at) => ({
      stageId: id,
      people:
        at === 0
          ? (gone?.entered ?? 0)
          : furthest.filter((stage) => stage >= at).length,
    })),
    earned: revenue.get(courseId)?.pence ?? 0,
  };
}

/** For each person inside who has ticked anything, the last stage they have. */
async function furthestStages(
  db: DatabaseClient,
  courseId: string,
  stages: readonly PortalDocStage[]
): Promise<number[]> {
  if (stages.length === 0) return [];
  const people = peopleInside(db, [courseId]);
  // A piece that stands in two stages counts for the first: a tick is on the
  // piece, and doesn't say where it was done.
  const order = sql.join(
    stages.map(({ id }, at) => sql`WHEN ${id}::uuid THEN ${at}::int`),
    sql` `
  );
  const placed = db
    .select({
      contentId: stagePractices.contentId,
      at: sql<number>`min(CASE ${stagePractices.stageId} ${order} END)`.as(
        'at'
      ),
    })
    .from(stagePractices)
    .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
    .where(
      and(
        inArray(
          stagePractices.stageId,
          stages.map(({ id }) => id)
        ),
        // As their own place in it goes: by what is on the path now.
        practiceOnOffer()
      )
    )
    .groupBy(stagePractices.contentId)
    .as('placed');
  const rows = await db
    .select({ at: sql<number>`max(${placed.at})::int` })
    .from(practiceCompletions)
    .innerJoin(placed, eq(placed.contentId, practiceCompletions.contentId))
    .innerJoin(people, eq(people.userId, practiceCompletions.userId))
    .innerJoin(
      courseEnrollments,
      and(
        eq(courseEnrollments.userId, practiceCompletions.userId),
        eq(courseEnrollments.courseId, courseId)
      )
    )
    .groupBy(practiceCompletions.userId);
  return rows.map(({ at }) => at);
}
