/**
 * Is this piece theirs already, so that there is nothing to sell them?
 * (docs/payments/purchases.md). Asked before a checkout for it begins.
 */

import { PURCHASE_STATUS } from '@codex/constants';
import { type DatabaseClient, practiceKeptSince } from '@codex/database';
import {
  courseStages,
  entitlements,
  purchases,
  stagePractices,
} from '@codex/database/schema';
import { and, eq, gt, isNull, or } from 'drizzle-orm';

/** They bought it, or a portal they bought opens it to them. */
export async function ownsPiece(
  db: DatabaseClient,
  customerId: string,
  contentId: string
): Promise<boolean> {
  const bought = await db.query.purchases.findFirst({
    where: and(
      eq(purchases.customerId, customerId),
      eq(purchases.contentId, contentId),
      eq(purchases.status, PURCHASE_STATUS.COMPLETED)
    ),
    columns: { id: true },
  });
  return bought !== undefined || boughtPortalOpens(db, customerId, contentId);
}

/**
 * Does a portal this person BOUGHT open this piece to them now? Asked of the
 * grant that came with the purchase and not of the purchase: the grant is what
 * the access decision reads, and a refund and an open dispute both take it
 * back, so nobody is refused a piece they could not open.
 *
 * By the decision's rule for a piece for sale (@codex/access
 * `contentReachableViaOwnedCourse`): any stage that is still there, in a
 * portal that is out, taken down or deleted. A membership, a portal by
 * subscription and a grant from support do not count: those can end, and
 * buying the piece keeps it.
 */
async function boughtPortalOpens(
  db: DatabaseClient,
  customerId: string,
  contentId: string
): Promise<boolean> {
  // Another time at every press, so no kept answer is ever found again: it
  // decides whether they are charged. Never round it.
  const asOf = new Date();
  const [grant] = await db
    .select({ id: entitlements.id })
    .from(entitlements)
    .innerJoin(
      courseStages,
      and(
        eq(courseStages.courseId, entitlements.courseId),
        isNull(courseStages.deletedAt)
      )
    )
    .innerJoin(
      stagePractices,
      and(
        eq(stagePractices.stageId, courseStages.id),
        eq(stagePractices.contentId, contentId)
      )
    )
    .where(
      and(
        eq(entitlements.userId, customerId),
        eq(entitlements.source, 'course_purchase'),
        // One taken out since they bought it is theirs all the same.
        practiceKeptSince(entitlements.grantedAt),
        isNull(entitlements.revokedAt),
        or(isNull(entitlements.expiresAt), gt(entitlements.expiresAt, asOf))
      )
    )
    .limit(1);
  return grant !== undefined;
}
