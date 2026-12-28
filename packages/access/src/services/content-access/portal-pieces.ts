/**
 * The pieces this person's portals open to them, in one space: what a card
 * needs so that it never asks for money, a membership or a follow for
 * something they can already open.
 *
 * It answers for the pieces a card could ask that of, and by the access
 * decision's own two rules (`decidePolicyAccess`): a piece for sale or for
 * members opens through any portal open to them, a deleted one too
 * (`contentReachableViaOwnedCourse`); one for followers only through a portal
 * that is not deleted (`contentInOpenPortal`). A portal that was only taken
 * down counts under both. One test holds this list and the decision to the
 * same answer.
 *
 * A label, never a gate: the piece's own page still decides.
 */
import {
  CONTENT_STATUS,
  type ContentAccessBranch,
  contentAccessBranch,
} from '@codex/constants';
import {
  content,
  courseStages,
  courses,
  stagePractices,
} from '@codex/database/schema';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { onOfferOrKeptBy } from '../kept-practices';
import {
  type AccessQueryClient,
  resolveCourseEntitlementsBatch,
} from './entitlements-resolver';

/**
 * Which portals open a piece of each kind, and `null` where a card asks
 * nothing or no portal opens it. A `Record`, so a new kind of access fails
 * the build until it is placed here.
 */
const OPENED_BY: Record<ContentAccessBranch, 'any' | 'not deleted' | null> = {
  subscribers: 'any',
  paid: 'any',
  followers_only: 'not deleted',
  // Open to everybody while it is out.
  free: null,
  // In no list outside its portal, so no card asks anything for it.
  course_only: null,
  team_only: null,
  orgless_tier_gate: null,
};

/** Four reads at most, however many portals and pieces. Nothing held: two or three. */
export async function piecesOpenedByPortals(
  db: AccessQueryClient,
  userId: string,
  organizationId: string
): Promise<string[]> {
  const portals = await db
    .select({ id: courses.id, deletedAt: courses.deletedAt })
    .from(courses)
    .where(eq(courses.organizationId, organizationId));
  const open = await resolveCourseEntitlementsBatch(
    db,
    userId,
    portals.map((portal) => portal.id)
  );
  if (open.size === 0) return [];

  const deleted = new Set(
    portals.filter((portal) => portal.deletedAt).map((portal) => portal.id)
  );
  const rows = await db
    .select({
      id: content.id,
      courseId: courseStages.courseId,
      organizationId: content.organizationId,
      priceCents: content.priceCents,
      courseOnly: content.courseOnly,
      isTeamOnly: content.isTeamOnly,
      isFollowerGated: content.isFollowerGated,
      isTierGated: content.isTierGated,
    })
    .from(stagePractices)
    .innerJoin(
      courseStages,
      and(
        eq(courseStages.id, stagePractices.stageId),
        inArray(courseStages.courseId, [...open]),
        isNull(courseStages.deletedAt),
        onOfferOrKeptBy(userId)
      )
    )
    .innerJoin(
      content,
      and(
        eq(content.id, stagePractices.contentId),
        eq(content.organizationId, organizationId),
        eq(content.status, CONTENT_STATUS.PUBLISHED),
        isNull(content.deletedAt)
      )
    );

  const pieces = new Set<string>();
  for (const row of rows) {
    const by = OPENED_BY[contentAccessBranch(row)];
    if (by === 'any' || (by && !deleted.has(row.courseId))) pieces.add(row.id);
  }
  return [...pieces];
}
