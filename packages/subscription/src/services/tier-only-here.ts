/** What only one membership opens: asked when that membership is deleted. */
import {
  content,
  contentTierAccess,
  courses,
  courseTierAccess,
} from '@codex/database/schema';
import { type SQL, sql } from 'drizzle-orm';

/**
 * Live films of this org ticked for `tierId` and for NO other live tier, as
 * `content_id`: paid or closed alike (the delete dialog splits them). One
 * query for both the delete's count and its move, so the two cannot drift.
 */
export function onlyHereFilmsSql(orgId: string, tierId: string): SQL {
  return sql`
    SELECT ${contentTierAccess.contentId} AS content_id
      FROM ${contentTierAccess}
      INNER JOIN ${content} ON ${content.id} = ${contentTierAccess.contentId}
        AND ${content.deletedAt} IS NULL
     WHERE ${contentTierAccess.tierId} = ${tierId}
       AND ${contentTierAccess.organizationId} = ${orgId}
       AND NOT EXISTS (
         SELECT 1 FROM content_tier_access o
           INNER JOIN subscription_tiers ot ON ot.id = o.tier_id
            AND ot.deleted_at IS NULL
          WHERE o.content_id = ${contentTierAccess.contentId}
            AND o.tier_id <> ${tierId})`;
}

/**
 * {@link onlyHereFilmsSql} for live courses, as `course_id`. A membership taken
 * off a course (`removed_at`) no longer offers it, so it doesn't count here.
 */
export function onlyHereCoursesSql(orgId: string, tierId: string): SQL {
  return sql`
    SELECT ${courseTierAccess.courseId} AS course_id
      FROM ${courseTierAccess}
      INNER JOIN ${courses} ON ${courses.id} = ${courseTierAccess.courseId}
        AND ${courses.deletedAt} IS NULL
     WHERE ${courseTierAccess.tierId} = ${tierId}
       AND ${courseTierAccess.organizationId} = ${orgId}
       AND ${courseTierAccess.removedAt} IS NULL
       AND NOT EXISTS (
         SELECT 1 FROM course_tier_access o
           INNER JOIN subscription_tiers ot ON ot.id = o.tier_id
            AND ot.deleted_at IS NULL
          WHERE o.course_id = ${courseTierAccess.courseId}
            AND o.tier_id <> ${tierId}
            AND o.removed_at IS NULL)`;
}
