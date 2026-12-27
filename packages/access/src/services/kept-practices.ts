/**
 * What somebody keeps of a portal: a practice taken out of it stays open to a
 * person whose right to the portal began before that day. The two words of the
 * rule, on offer and kept, are `@codex/database`'s `utils/portal-practices.ts`;
 * this is a person's side of it.
 */
import {
  ACCESS_GRANTING_SUBSCRIPTION_STATUSES,
  PURCHASE_STATUS,
} from '@codex/constants';
import { type DatabaseClient, practiceOnOffer } from '@codex/database';
import {
  courseSubscriptions,
  courseTierAccess,
  entitlements,
  purchases,
  stagePractices,
  subscriptions,
} from '@codex/database/schema';
import { type SQL, sql } from 'drizzle-orm';

/**
 * The membership opens the portal, or did until a moment its members have paid
 * past: taken off it, they keep the portal until their next payment, as when a
 * creator leaves (`courses.off_sale_at`). Its members of that day: somebody who
 * has moved to it since never had the portal by it.
 *
 * For a query that has joined `course_tier_access` and `subscriptions`.
 */
export function membershipStillOpens(): SQL {
  return sql`(${courseTierAccess.removedAt} IS NULL OR (${courseTierAccess.removedAt} >= ${subscriptions.currentPeriodStart} AND NOT EXISTS (
    SELECT 1 FROM membership_moves since
    WHERE since.subscription_id = ${subscriptions.id}
      AND since.moved_at > ${courseTierAccess.removedAt})))`;
}

/**
 * The membership somebody was on that day: the one they left at their first
 * move after it, else the one they are on.
 */
const membershipOn = (day: SQL): SQL => sql`COALESCE((
  SELECT later.from_tier_id FROM membership_moves later
  WHERE later.subscription_id = ${subscriptions.id} AND later.moved_at > ${day}
  ORDER BY later.moved_at LIMIT 1), ${subscriptions.tierId})`;

/**
 * The practices, by stage and piece, that were taken out and this person
 * keeps: one of their rights to the portal began on or before that day.
 *
 * When a right began:
 *  - bought or given, the day of the grant. A purchase counts by itself too: a
 *    dispute revokes its grant, and the notice about that must still find it;
 *  - paid by the month, the day that plan began. Not its grant's own day,
 *    which starts again when a failed payment is made good;
 *  - by a membership, the later of the day they joined and the day the
 *    membership THEY WERE ON THEN began to open this portal. So whoever moves
 *    up to one that opens it gets what it holds now, and whoever moves between
 *    two that both open it loses nothing. A row from before anybody wrote that
 *    second day down leaves the first: the doubt falls for the member.
 *
 * Only WHEN is asked here, of rights that have not ended. Whether the portal
 * is open to them is the entitlement's own question, and every caller asks it
 * as well: a right paused by a dispute passes here and is refused there.
 */
function keptBy(userId: string): SQL {
  const began = sql`COALESCE(${courseSubscriptions.createdAt}, ${entitlements.grantedAt})`;
  const asOf = new Date();
  return sql`
    SELECT out.stage_id, out.content_id
    FROM (
      SELECT sp.stage_id, sp.content_id, cs.course_id,
             LEAST(sp.retired_at, cs.retired_at) AS on_day
      FROM stage_practices sp
      INNER JOIN course_stages cs ON cs.id = sp.stage_id
      WHERE (sp.retired_at IS NOT NULL OR cs.retired_at IS NOT NULL)
        -- Moved to another stage, it is on offer there: once is enough.
        AND NOT EXISTS (
          SELECT 1 FROM stage_practices there
          INNER JOIN course_stages its ON its.id = there.stage_id
          WHERE there.content_id = sp.content_id
            AND its.course_id = cs.course_id
            AND there.retired_at IS NULL
            AND its.retired_at IS NULL
            AND its.deleted_at IS NULL
        )
    ) out
    WHERE (EXISTS (
      SELECT 1 FROM ${entitlements}
      LEFT JOIN ${courseSubscriptions}
        ON ${courseSubscriptions.id} = ${entitlements.sourceRef}
        AND ${entitlements.source} = 'course_subscription'
      WHERE ${entitlements.userId} = ${userId}
        AND ${entitlements.courseId} = out.course_id
        AND ${entitlements.revokedAt} IS NULL
        AND (${entitlements.expiresAt} IS NULL OR ${entitlements.expiresAt} > ${asOf})
        AND ${began} <= out.on_day
    ) OR EXISTS (
      SELECT 1 FROM ${purchases}
      WHERE ${purchases.customerId} = ${userId}
        AND ${purchases.courseId} = out.course_id
        AND ${purchases.status} = ${PURCHASE_STATUS.COMPLETED}
        AND ${purchases.purchasedAt} <= out.on_day
    ) OR EXISTS (
      SELECT 1 FROM ${courseTierAccess}
      INNER JOIN ${subscriptions} ON ${subscriptions.tierId} = ${courseTierAccess.tierId}
      WHERE ${subscriptions.userId} = ${userId}
        AND ${courseTierAccess.courseId} = out.course_id
        AND ${subscriptions.status} IN (${sql.join(
          ACCESS_GRANTING_SUBSCRIPTION_STATUSES.map((status) => sql`${status}`),
          sql`, `
        )})
        AND ${subscriptions.currentPeriodEnd} > ${asOf}
        AND ${membershipStillOpens()}
        AND ${subscriptions.createdAt} <= out.on_day
        AND EXISTS (
          SELECT 1 FROM course_tier_access then_on
          WHERE then_on.course_id = out.course_id
            AND then_on.tier_id = ${membershipOn(sql`out.on_day`)}
            AND (then_on.created_at IS NULL OR then_on.created_at <= out.on_day)
            -- Taken off before that day, it opened nothing then. The one they
            -- are on still is asked above, by what they have paid for.
            AND (then_on.removed_at IS NULL
              OR then_on.removed_at >= out.on_day
              OR then_on.tier_id = ${subscriptions.tierId})
        )
    ))`;
}

/**
 * The practice is on offer, or this person keeps it. For a query about a piece
 * or about a space's portals, that has joined `stage_practices` and
 * `course_stages`.
 */
export function onOfferOrKeptBy(userId: string): SQL {
  return sql`(${practiceOnOffer()} OR (${stagePractices.stageId}, ${stagePractices.contentId}) IN (${keptBy(userId)}))`;
}

/**
 * {@link onOfferOrKeptBy}, with what they keep read beforehand: for somebody's
 * whole library, whose queries ask this of every piece there is, several times
 * over. Put into them, the question made the database reckon them dear enough
 * to compile, and a library that took a moment took seconds. Almost nobody
 * keeps anything, and then those queries are as they were.
 */
export async function readOnOfferOrKept(
  db: Pick<DatabaseClient, 'execute'>,
  userId: string
): Promise<SQL> {
  const { rows } = await db.execute<{ stage_id: string; content_id: string }>(
    keptBy(userId)
  );
  if (rows.length === 0) return practiceOnOffer();
  const kept = sql.join(
    rows.map((row) => sql`(${row.stage_id}::uuid, ${row.content_id}::uuid)`),
    sql`, `
  );
  return sql`(${practiceOnOffer()} OR (${stagePractices.stageId}, ${stagePractices.contentId}) IN (${kept}))`;
}
