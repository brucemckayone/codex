/**
 * A practice taken out of a portal: gone for anybody new, and kept by those
 * whose right to the portal began before that day (`stage_practices.retired_at`;
 * a stage taken out takes all it holds with it, `course_stages.retired_at`).
 *
 * So every read of a portal's practice list says which of two things it means:
 *
 * - ON OFFER: what the portal holds now. The sales page, lists, counts,
 *   topics, search, the studio, and how far somebody has come. A practice
 *   taken out never stands in the way of finishing.
 * - KEPT: also what was taken out, for a person whose right is older. May they
 *   open it, is it in their library, is it theirs already at the checkout, who
 *   would lose it if it went.
 *
 * Here, below every service package, because access, content and purchase all
 * have to answer alike and none of them can import the others' rule.
 *
 * Each fragment reads `stage_practices` and `course_stages` as the caller has
 * joined them, so not inside a relational `findMany`.
 */
import { type AnyColumn, type SQL, sql } from 'drizzle-orm';
import { courseStages, stagePractices } from '../schema/journeys';

/** The stage is there, and on offer. */
export function stageOnOffer(): SQL {
  return sql`(${courseStages.deletedAt} IS NULL AND ${courseStages.retiredAt} IS NULL)`;
}

/** Neither the practice nor the stage it stands in was taken out. */
export function practiceOnOffer(): SQL {
  return sql`(${stagePractices.retiredAt} IS NULL AND ${courseStages.retiredAt} IS NULL)`;
}

/** The day it was taken out, by itself or with its stage; NULL on offer. */
export function practiceTakenOutAt(): SQL {
  // LEAST passes over a NULL: the earlier of the two days there are.
  return sql`LEAST(${stagePractices.retiredAt}, ${courseStages.retiredAt})`;
}

/**
 * On offer, or kept by a right that began on `began`. The same moment counts
 * for the person: doubt always does.
 */
export function practiceKeptSince(began: AnyColumn | SQL): SQL {
  return sql`(${practiceOnOffer()} OR ${began} <= ${practiceTakenOutAt()})`;
}
