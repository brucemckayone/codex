/**
 * What a portal's pieces are open to outside it. Whoever writes a portal's path
 * calls this in the same transaction, after the path is written: today's builder
 * and a publish from the portal maker.
 */
import { closesWhenInPortal } from '@codex/constants';
import { practiceOnOffer, stageOnOffer } from '@codex/database';
import {
  content,
  courseStages,
  courses,
  stagePractices,
} from '@codex/database/schema';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Tx } from './portal-path';

/** What {@link closesWhenInPortal} reads of a piece. */
export const ACCESS_FLAG_COLUMNS = {
  courseOnly: content.courseOnly,
  isPurchasable: content.isPurchasable,
  isTierGated: content.isTierGated,
  isFollowerGated: content.isFollowerGated,
  isTeamOnly: content.isTeamOnly,
};

/** The pieces a portal's path has on offer now. */
export async function piecesHeldBy(
  tx: Tx,
  courseId: string
): Promise<string[]> {
  const held = await tx
    .selectDistinct({ id: stagePractices.contentId })
    .from(stagePractices)
    .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
    .where(
      and(
        eq(courseStages.courseId, courseId),
        stageOnOffer(),
        practiceOnOffer()
      )
    );
  return held.map(({ id }) => id);
}

/**
 * Hold pieces until the transaction ends, in the order in which everybody does,
 * and before any course: a membership that is deleted or changed takes them so.
 */
export async function holdPieces(
  tx: Tx,
  organizationId: string,
  ids: readonly string[]
): Promise<void> {
  if (ids.length === 0) return;
  await tx
    .select({ id: content.id })
    .from(content)
    .where(
      and(
        inArray(content.id, [...ids]),
        eq(content.organizationId, organizationId)
      )
    )
    .orderBy(asc(content.id))
    .for('no key update');
}

/**
 * @param path - The pieces it holds from now on, and those it held before.
 */
export async function gatePieces(
  tx: Tx,
  organizationId: string,
  { holds, held }: { holds: readonly string[]; held: readonly string[] }
): Promise<void> {
  // 1. CLOSE the pieces it holds (Codex-0biug — paywall bypass).
  //
  // A practice created in the studio carries the DEFAULT access policy,
  // and `ContentService.create` derives `isFree: true` whenever no other
  // flag is set. That flag set lands on the terminal `return grant('free')`
  // in `content-access/access-decision.ts`, so the practice was streamable
  // by an ANONYMOUS visitor at its standalone `/content/[slug]` URL — the
  // course gate gave no protection because it guards the JOURNEY routes,
  // not this second door to the same media.
  //
  // `courseOnly` is the existing fix that was never applied: the resolver
  // checks it FIRST and suppresses every standalone path regardless of the
  // other flags (schema/content.ts:270), so setting it alone is sufficient
  // for the RESOLVER — `isFree` is deliberately left untouched, because it
  // still drives display badges.
  //
  // THAT WAS NOT SUFFICIENT FOR THE WHOLE SYSTEM (Codex-al9ft). This
  // comment used to add "and it can no longer grant access once
  // `courseOnly` wins", which is true of the resolver and was FALSE of
  // apps/web: `isPublicContent(isFree)` never read `courseOnly`, so a
  // practice gated here came back PUBLIC there and had its full body
  // rendered into the anonymous SSR payload. This write closed the stream
  // door and left the body door open, and a production row
  // (`embodiement-meditation`, isFree=true + courseOnly=true) was in
  // exactly that state until #524. `isPublicContent` now reads the whole
  // policy and fails closed, which is what makes leaving `isFree` alone
  // safe — so do not restore the old claim: the safety lives in the
  // CONSUMER, not in `courseOnly` winning.
  //
  // SURGICAL BY DESIGN: only a practice with no gate of its own, which is
  // `closesWhenInPortal`'s to say (@codex/constants); the editor tells the
  // creator beforehand by the same rule. It leaves out one that is closed
  // already, so a re-save heals practices linked before this landed and
  // writes no others. Locked, so a price set in the same moment is seen
  // here or waits for this save. NO KEY UPDATE and never UPDATE: a link
  // inserted above already shares a lock on its piece, and with UPDATE two
  // portals taking the same piece would each wait for the other's.
  if (holds.length > 0) {
    const linked = await tx
      .select({ id: content.id, ...ACCESS_FLAG_COLUMNS })
      .from(content)
      .where(
        and(
          inArray(content.id, holds),
          eq(content.organizationId, organizationId),
          isNull(content.deletedAt)
        )
      )
      .orderBy(asc(content.id))
      .for('no key update');
    const closing = linked.filter(closesWhenInPortal).map((c) => c.id);
    if (closing.length > 0) {
      await tx
        .update(content)
        .set({ courseOnly: true })
        .where(
          and(
            inArray(content.id, closing),
            eq(content.organizationId, organizationId)
          )
        );
    }
  }

  // 2. OPEN the pieces this save let go of that have a way in of
  // their own: a price, a plan, followers or the team (the symmetric half
  // of 1). Without a portal, `courseOnly` would suppress that way in too.
  //
  // One with NO way in of its own stays `courseOnly`: closed (Codex-ttb4s).
  // Step 1 leaves `isFree` as it was, true by default, so lifting the gate
  // opened a practice people pay for to everyone, unasked. The editor says
  // it is in no portal and asks who can watch; that choice lifts the gate.
  // Put back in a portal, it opens there again as it did.
  //
  // Orphaned means no LIVE link left anywhere — not just in this course.
  // The same content may be a practice in another stage here or in a
  // different course, and those links must keep it gated.
  //
  // The liveness join is the crux: a save SOFT-deletes dropped stages, so
  // their `stage_practices` rows survive pointing at a dead stage. A bare
  // existence check on `stage_practices` therefore reports "still linked"
  // for a stage the editor just removed, and the gate would never lift.
  // Require the stage AND its course to be non-deleted.
  if (held.length > 0) {
    const stillLinked = await tx
      .select({ contentId: stagePractices.contentId })
      .from(stagePractices)
      .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
      .innerJoin(courses, eq(courses.id, courseStages.courseId))
      .where(
        and(
          inArray(stagePractices.contentId, held),
          isNull(courseStages.deletedAt),
          practiceOnOffer(),
          isNull(courses.deletedAt)
        )
      );
    const stillLinkedIds = new Set(stillLinked.map((r) => r.contentId));
    const orphanedIds = held.filter((id) => !stillLinkedIds.has(id));

    if (orphanedIds.length > 0) {
      await tx
        .update(content)
        .set({ courseOnly: false })
        .where(
          and(
            inArray(content.id, orphanedIds),
            eq(content.organizationId, organizationId),
            eq(content.courseOnly, true),
            // Raw `sql`, not `or()`: `and()` drops an undefined argument
            // silently, and losing this one opens the practice.
            sql`(${content.isPurchasable} OR COALESCE(${content.priceCents}, 0) > 0 OR ${content.isTierGated} OR ${content.isFollowerGated} OR ${content.isTeamOnly})`
          )
        );
    }
  }
}
