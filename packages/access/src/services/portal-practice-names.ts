/**
 * The practices of a space's published portals, by name. A portal is one the
 * discovery list shows (`listPublishedJourneys`), and a practice one its sales
 * page names (`loadPublicStages`): out, not deleted, in a stage that is still
 * there. So nothing is told here that a visitor could not read there.
 */
import { CONTENT_STATUS } from '@codex/constants';
import {
  type DatabaseClient,
  practiceOnOffer,
  stageOnOffer,
} from '@codex/database';
import {
  content,
  courseStages,
  courses,
  landingPages,
  stagePractices,
} from '@codex/database/schema';
import type { PortalPracticeNames } from '@codex/shared-types';
import { and, asc, eq, isNull } from 'drizzle-orm';

/** One read. A portal with nothing out yet is not in the answer. */
export async function practiceNamesOfPortals(
  db: DatabaseClient,
  organizationId: string
): Promise<PortalPracticeNames[]> {
  const rows = await db
    .select({
      pageId: landingPages.id,
      contentId: content.id,
      title: content.title,
    })
    .from(landingPages)
    .innerJoin(
      courses,
      and(
        eq(courses.id, landingPages.subjectId),
        eq(courses.organizationId, organizationId),
        eq(courses.status, CONTENT_STATUS.PUBLISHED),
        isNull(courses.deletedAt)
      )
    )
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
      and(
        eq(content.id, stagePractices.contentId),
        eq(content.status, CONTENT_STATUS.PUBLISHED),
        isNull(content.deletedAt)
      )
    )
    .where(
      and(
        eq(landingPages.organizationId, organizationId),
        eq(landingPages.subjectType, 'course'),
        eq(landingPages.status, CONTENT_STATUS.PUBLISHED),
        isNull(landingPages.deletedAt)
      )
    )
    .orderBy(
      asc(landingPages.id),
      asc(courseStages.sortOrder),
      asc(stagePractices.sortOrder)
    );

  // One in two stages is one practice, by one name.
  const byPage = new Map<string, Map<string, string>>();
  for (const { pageId, contentId, title } of rows) {
    const names = byPage.get(pageId) ?? new Map<string, string>();
    names.set(contentId, title);
    byPage.set(pageId, names);
  }
  return [...byPage].map(([pageId, names]) => ({
    pageId,
    practices: [...names.values()],
  }));
}
