/**
 * What a portal card knows beyond its course row (Codex-4mxee.3.4): the
 * memberships that include it, its topics, and, for a person enrolled in it,
 * the practice they do next. Each loader is ONE batched query for a whole
 * list of portals (the Neon HTTP driver makes a round trip per statement, so
 * a per-card query is O(N) in the rail's size; Codex-kgrdp.23).
 *
 * The curriculum they read is the one the card's counts read
 * (`loadCurriculumCounts`): for a topic, non-deleted stages and their
 * PUBLISHED, non-deleted practices; for a "next", what is on the path of
 * somebody in the portal (`portal-path.ts`). So either always comes from a
 * practice the card counts.
 */

import { CONTENT_STATUS } from '@codex/constants';
import {
  type DatabaseClient,
  practiceOnOffer,
  stageOnOffer,
} from '@codex/database';
import {
  categories,
  content,
  contentCategories,
  courseStages,
  courseSubscriptionPlans,
  courses,
  courseTierAccess,
  mediaItems,
  practiceCompletions,
  stagePractices,
  subscriptionTiers,
} from '@codex/database/schema';
import type { JourneyCardView, PracticeTopic } from '@codex/shared-types';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { onThePath } from './portal-path';

/** Append `value` to the list under `key`, creating the list on first use. */
function push<V>(map: Map<string, V[]>, key: string, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** A course's own plan, while it is on sale: there is one at most. */
export const planOnSale = () =>
  and(
    eq(courseSubscriptionPlans.courseId, courses.id),
    eq(courseSubscriptionPlans.isActive, true),
    isNull(courseSubscriptionPlans.deletedAt)
  );

/**
 * The least it is sold for by the month or the year. A plan has both, and a
 * year never costs less than a month (`priceFaults`), so it is the month's.
 */
export const planPriceOf = (
  monthly: number | null
): JourneyCardView['planPrice'] =>
  monthly ? { pence: monthly, every: 'month' } : null;

/**
 * The tiers that include each portal, by tier `sortOrder` (as a piece's
 * `includedInTierIds` are). Inactive tiers stay in (their subscribers still
 * see "Included"); a deleted tier is left out. Scoped to the org on the
 * grant row, so another org's grant can never surface. A portal no tier
 * includes is absent from the map.
 */
export async function loadPortalTierIds(
  db: DatabaseClient,
  organizationId: string,
  courseIds: readonly string[]
): Promise<Map<string, string[]>> {
  const byCourse = new Map<string, string[]>();
  const ids = [...new Set(courseIds)];
  if (ids.length === 0) return byCourse;

  const rows = await db
    .select({
      courseId: courseTierAccess.courseId,
      tierId: courseTierAccess.tierId,
    })
    .from(courseTierAccess)
    .innerJoin(
      subscriptionTiers,
      and(
        eq(subscriptionTiers.id, courseTierAccess.tierId),
        isNull(subscriptionTiers.deletedAt)
      )
    )
    .where(
      and(
        inArray(courseTierAccess.courseId, ids),
        eq(courseTierAccess.organizationId, organizationId),
        isNull(courseTierAccess.removedAt)
      )
    )
    .orderBy(asc(subscriptionTiers.sortOrder), asc(subscriptionTiers.id));

  for (const row of rows) push(byCourse, row.courseId, row.tierId);
  return byCourse;
}

/**
 * Each portal's topics, worked out from its practices (D1 decision 6): the
 * slugs of this org's non-deleted categories that its published practices
 * carry, once each, in the org's topic order (`sortOrder`, then name, as
 * the topic list is). Nothing is stored, so there is nothing to keep in
 * step; the portals cache is bumped by the writes that change the answer
 * (a curriculum save, a piece's edit or publish, a topic's reorder, edit or
 * delete). A portal with no topic is absent from the map.
 */
export async function loadPortalTopicSlugs(
  db: DatabaseClient,
  organizationId: string,
  courseIds: readonly string[]
): Promise<Map<string, string[]>> {
  const byCourse = new Map<string, string[]>();
  const ids = [...new Set(courseIds)];
  if (ids.length === 0) return byCourse;

  const rows = await db
    .selectDistinct({
      courseId: courseStages.courseId,
      slug: categories.slug,
      sortOrder: categories.sortOrder,
      name: categories.name,
    })
    .from(courseStages)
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
    .innerJoin(contentCategories, eq(contentCategories.contentId, content.id))
    .innerJoin(
      categories,
      and(
        eq(categories.id, contentCategories.categoryId),
        eq(categories.organizationId, organizationId),
        isNull(categories.deletedAt)
      )
    )
    .where(and(inArray(courseStages.courseId, ids), stageOnOffer()))
    .orderBy(
      asc(categories.sortOrder),
      asc(categories.name),
      asc(categories.slug)
    );

  for (const row of rows) {
    const held = byCourse.get(row.courseId);
    if (held?.includes(row.slug)) continue;
    push(byCourse, row.courseId, row.slug);
  }
  return byCourse;
}

/** The live topics of a piece's own space that it is in, in their order. */
export async function loadPieceTopics(
  db: DatabaseClient,
  contentId: string
): Promise<PracticeTopic[]> {
  return db
    .select({ name: categories.name, slug: categories.slug })
    .from(content)
    .innerJoin(contentCategories, eq(contentCategories.contentId, content.id))
    .innerJoin(
      categories,
      and(
        eq(categories.id, contentCategories.categoryId),
        eq(categories.organizationId, content.organizationId),
        isNull(categories.deletedAt)
      )
    )
    .where(eq(content.id, contentId))
    .orderBy(
      asc(categories.sortOrder),
      asc(categories.name),
      asc(categories.slug)
    );
}

/** A stage, as {@link pickNextPractices} numbers them. */
export interface NextPracticeStage {
  id: string;
  courseId: string;
  name: string;
  sortOrder: number;
}

/** A published practice, as {@link pickNextPractices} orders them. */
export interface NextPracticeCandidate {
  courseId: string;
  stageId: string;
  /** `stage_practices.sort_order`, within its stage. */
  sortOrder: number;
  contentId: string;
}

/** The next practice of one portal, with its stage and the stage's number. */
export interface PickedNextPractice<P extends NextPracticeCandidate> {
  practice: P;
  stage: { id: string; name: string; number: number };
}

/**
 * The first practice not yet done in each portal, in course order: by stage
 * (`sortOrder`), then by practice (`sortOrder`, then content id, so a tie is
 * still one answer). A stage's number is its 1-based place among ALL the
 * portal's stages, including one with no published practice yet: that is
 * the number the portal's own page shows. A portal with every practice done,
 * or none, is absent from the map.
 *
 * Pure, and sorts for itself, so it does not lean on the query's order.
 */
export function pickNextPractices<P extends NextPracticeCandidate>(
  stages: readonly NextPracticeStage[],
  practices: readonly P[],
  completedContentIds: ReadonlySet<string>
): Map<string, PickedNextPractice<P>> {
  const stageById = new Map<
    string,
    { id: string; name: string; number: number }
  >();
  const stagesByCourse = new Map<string, NextPracticeStage[]>();
  for (const stage of stages) push(stagesByCourse, stage.courseId, stage);
  for (const list of stagesByCourse.values()) {
    list
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
      .forEach((stage, i) => {
        stageById.set(stage.id, {
          id: stage.id,
          name: stage.name,
          number: i + 1,
        });
      });
  }

  const ordered = practices
    .filter((p) => stageById.has(p.stageId))
    .sort((a, b) => {
      const byStage =
        (stageById.get(a.stageId)?.number ?? 0) -
        (stageById.get(b.stageId)?.number ?? 0);
      return (
        byStage ||
        a.sortOrder - b.sortOrder ||
        a.contentId.localeCompare(b.contentId)
      );
    });

  const next = new Map<string, PickedNextPractice<P>>();
  for (const practice of ordered) {
    if (next.has(practice.courseId)) continue;
    if (completedContentIds.has(practice.contentId)) continue;
    const stage = stageById.get(practice.stageId);
    if (stage) next.set(practice.courseId, { practice, stage });
  }
  return next;
}

/** A published practice with what the card shows of it. */
export interface NextPracticeRow extends NextPracticeCandidate {
  slug: string | null;
  title: string;
  contentType: string | null;
  durationSeconds: number | null;
}

/**
 * The next practice of each portal for one person ({@link pickNextPractices}
 * over the portals' stages, published practices and this person's
 * completions). Three queries, run together; every one scoped to the
 * portals asked for, and the completions to `userId` (the SESSION user).
 */
export async function loadNextPractices(
  db: DatabaseClient,
  userId: string,
  courseIds: readonly string[]
): Promise<Map<string, PickedNextPractice<NextPracticeRow>>> {
  const ids = [...new Set(courseIds)];
  if (ids.length === 0) return new Map();

  // A function, so each query builds its own condition.
  const liveStages = () =>
    and(inArray(courseStages.courseId, ids), stageOnOffer());

  const [stageRows, practiceRows, completedRows] = await Promise.all([
    db
      .select({
        id: courseStages.id,
        courseId: courseStages.courseId,
        name: courseStages.name,
        sortOrder: courseStages.sortOrder,
      })
      .from(courseStages)
      .where(liveStages()),
    db
      .select({
        courseId: courseStages.courseId,
        stageId: courseStages.id,
        sortOrder: stagePractices.sortOrder,
        contentId: content.id,
        slug: content.slug,
        title: content.title,
        contentType: content.contentType,
        durationSeconds: mediaItems.durationSeconds,
      })
      .from(courseStages)
      .innerJoin(
        stagePractices,
        and(eq(stagePractices.stageId, courseStages.id), practiceOnOffer())
      )
      .innerJoin(
        content,
        and(eq(content.id, stagePractices.contentId), onThePath())
      )
      // In the ON clause, as the dashboard has it: a deleted media item lends
      // no length but never drops its practice.
      .leftJoin(
        mediaItems,
        and(
          eq(mediaItems.id, content.mediaItemId),
          isNull(mediaItems.deletedAt)
        )
      )
      .where(liveStages()),
    db
      .selectDistinct({ contentId: practiceCompletions.contentId })
      .from(practiceCompletions)
      .innerJoin(
        stagePractices,
        eq(stagePractices.contentId, practiceCompletions.contentId)
      )
      .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
      .where(and(eq(practiceCompletions.userId, userId), liveStages())),
  ]);

  return pickNextPractices(
    stageRows,
    practiceRows,
    new Set(completedRows.map((row) => row.contentId))
  );
}
