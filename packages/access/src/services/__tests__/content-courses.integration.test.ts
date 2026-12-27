/**
 * `CourseJourneyService.getContentCourses` integration tests
 * (Codex-2pryk.3.10 · standalone content viewer · F19/F20).
 *
 * REAL Neon coverage for the PUBLIC "which published course(s) contain this
 * content" cross-link read. Every assertion is UNCONDITIONAL and every scoping
 * case seeds a real foreign/hidden row and asserts its ABSENCE, so the test
 * fails if the walk (`stage_practices → course_stages → courses`) or the
 * published/non-deleted scoping regresses. Data is scoped to freshly-created,
 * unique ids per test so a shared branch needs no inter-test cleanup.
 */

import {
  content,
  courseStages,
  courses,
  courseTierAccess,
  organizations,
  stagePractices,
  subscriptionTiers,
} from '@codex/database/schema';
import {
  createTestContentInput,
  createTestTierInput,
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CourseJourneyService } from '../course-journey-service';

async function createCourse(
  db: Database,
  orgId: string,
  creatorId: string,
  overrides: {
    title?: string;
    slug?: string;
    status?: string;
    deletedAt?: Date | null;
  } = {}
): Promise<{ id: string; slug: string }> {
  const [row] = await db
    .insert(courses)
    .values({
      organizationId: orgId,
      creatorId,
      slug: overrides.slug ?? createUniqueSlug('course'),
      title: overrides.title ?? 'Test Course',
      status: overrides.status ?? 'published',
      deletedAt: overrides.deletedAt ?? null,
    })
    .returning({ id: courses.id, slug: courses.slug });
  if (!row) throw new Error('failed to create course');
  return row;
}

async function createStage(
  db: Database,
  courseId: string,
  sortOrder: number,
  deletedAt: Date | null = null
): Promise<string> {
  const [row] = await db
    .insert(courseStages)
    .values({ courseId, name: `Stage ${sortOrder}`, sortOrder, deletedAt })
    .returning({ id: courseStages.id });
  if (!row) throw new Error('failed to create stage');
  return row.id;
}

/** Create a standalone `content` row (a practice not yet joined to any stage). */
async function createContent(
  db: Database,
  creatorId: string,
  organizationId: string,
  overrides: { status?: string; deletedAt?: Date | null } = {}
): Promise<string> {
  const [row] = await db
    .insert(content)
    .values(
      createTestContentInput(creatorId, {
        organizationId,
        status: overrides.status ?? 'published',
        deletedAt: overrides.deletedAt ?? null,
      })
    )
    .returning({ id: content.id });
  if (!row) throw new Error('failed to create content');
  return row.id;
}

/** Join an existing content row to a stage as a practice. */
async function joinPractice(
  db: Database,
  stageId: string,
  contentId: string,
  sortOrder = 0
): Promise<void> {
  await db.insert(stagePractices).values({ stageId, contentId, sortOrder });
}

describe('CourseJourneyService.getContentCourses (Codex-2pryk.3.10)', () => {
  let db: Database;
  let creatorId: string;
  let orgId: string;
  let orgSlug: string;

  beforeAll(async () => {
    db = setupTestDatabase();
    [creatorId] = await seedTestUsers(db, 1);

    orgSlug = createUniqueSlug('org-cc');
    const [org] = await db
      .insert(organizations)
      .values({ name: 'Org CC', slug: orgSlug })
      .returning({ id: organizations.id });
    if (!org) throw new Error('failed to create org');
    orgId = org.id;
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  const svc = () =>
    new CourseJourneyService({ db, environment: 'test', offers: undefined });

  it('returns the published course (id, slug, title, organizationSlug) a content item belongs to', async () => {
    const course = await createCourse(db, orgId, creatorId, {
      title: 'Rootwork',
    });
    const stage = await createStage(db, course.id, 0);
    const contentId = await createContent(db, creatorId, orgId);
    await joinPractice(db, stage, contentId);

    const result = await svc().getContentCourses(contentId);

    expect(result.courses).toEqual([
      {
        id: course.id,
        slug: course.slug,
        title: 'Rootwork',
        organizationSlug: orgSlug,
        // No cover key and no CDN base; the one practice in the one stage.
        coverImageUrl: null,
        coverEngraving: null,
        stage: { number: 1, name: 'Stage 0' },
        position: 1,
        total: 1,
        // Not sold alone, and no tier includes it.
        priceCents: null,
        includedInTierIds: [],
      },
    ]);
  });

  it('says what the course takes: its price and the live tiers that include it', async () => {
    const course = await createCourse(db, orgId, creatorId);
    await db
      .update(courses)
      .set({ priceCents: 12000 })
      .where(eq(courses.id, course.id));
    const [tier] = await db
      .insert(subscriptionTiers)
      .values(createTestTierInput(orgId, { sortOrder: 1 }))
      .returning({ id: subscriptionTiers.id });
    const [gone] = await db
      .insert(subscriptionTiers)
      .values(
        createTestTierInput(orgId, { sortOrder: 2, deletedAt: new Date() })
      )
      .returning({ id: subscriptionTiers.id });
    if (!tier || !gone) throw new Error('failed to create tiers');
    await db.insert(courseTierAccess).values([
      { courseId: course.id, tierId: tier.id, organizationId: orgId },
      { courseId: course.id, tierId: gone.id, organizationId: orgId },
    ]);
    const stage = await createStage(db, course.id, 0);
    const contentId = await createContent(db, creatorId, orgId);
    await joinPractice(db, stage, contentId);

    const [link] = (await svc().getContentCourses(contentId)).courses;

    expect(link?.priceCents).toBe(12000);
    // The deleted tier is left out, as the portal card leaves it out.
    expect(link?.includedInTierIds).toEqual([tier.id]);
  });

  it('returns an empty list for content that belongs to no course', async () => {
    const contentId = await createContent(db, creatorId, orgId);

    const result = await svc().getContentCourses(contentId);

    expect(result.courses).toEqual([]);
  });

  it('excludes a DRAFT course', async () => {
    const draft = await createCourse(db, orgId, creatorId, { status: 'draft' });
    const stage = await createStage(db, draft.id, 0);
    const contentId = await createContent(db, creatorId, orgId);
    await joinPractice(db, stage, contentId);

    const result = await svc().getContentCourses(contentId);

    expect(result.courses).toEqual([]);
  });

  it('excludes a soft-deleted course', async () => {
    const deleted = await createCourse(db, orgId, creatorId, {
      deletedAt: new Date(),
    });
    const stage = await createStage(db, deleted.id, 0);
    const contentId = await createContent(db, creatorId, orgId);
    await joinPractice(db, stage, contentId);

    const result = await svc().getContentCourses(contentId);

    expect(result.courses).toEqual([]);
  });

  it('excludes a practice reached only through a soft-deleted stage', async () => {
    const course = await createCourse(db, orgId, creatorId);
    const deletedStage = await createStage(db, course.id, 0, new Date());
    const contentId = await createContent(db, creatorId, orgId);
    await joinPractice(db, deletedStage, contentId);

    const result = await svc().getContentCourses(contentId);

    expect(result.courses).toEqual([]);
  });

  it('dedupes a content item that sits in multiple stages of the same course', async () => {
    const course = await createCourse(db, orgId, creatorId);
    const stageA = await createStage(db, course.id, 0);
    const stageB = await createStage(db, course.id, 1);
    const contentId = await createContent(db, creatorId, orgId);
    await joinPractice(db, stageA, contentId, 0);
    await joinPractice(db, stageB, contentId, 1);

    const result = await svc().getContentCourses(contentId);

    expect(result.courses).toHaveLength(1);
    expect(result.courses[0]?.id).toBe(course.id);
  });

  it('returns every published course a shared content item belongs to (title-ordered)', async () => {
    const alpha = await createCourse(db, orgId, creatorId, { title: 'Alpha' });
    const beta = await createCourse(db, orgId, creatorId, { title: 'Beta' });
    const stageAlpha = await createStage(db, alpha.id, 0);
    const stageBeta = await createStage(db, beta.id, 0);
    const contentId = await createContent(db, creatorId, orgId);
    // Join Beta first to prove ordering is by title, not insertion order.
    await joinPractice(db, stageBeta, contentId);
    await joinPractice(db, stageAlpha, contentId);

    const result = await svc().getContentCourses(contentId);

    expect(result.courses.map((c) => c.title)).toEqual(['Alpha', 'Beta']);
  });

  it('excludes an ARCHIVED course', async () => {
    const archived = await createCourse(db, orgId, creatorId, {
      status: 'archived',
    });
    const stage = await createStage(db, archived.id, 0);
    const contentId = await createContent(db, creatorId, orgId);
    await joinPractice(db, stage, contentId);

    const result = await svc().getContentCourses(contentId);

    expect(result.courses).toEqual([]);
  });

  // ── Where the piece sits (Codex-4mxee.9: "Practice 5 of 26, in stage III") ──

  describe('the piece’s place in the course', () => {
    /** A published practice joined to a stage, for the count. */
    async function practice(stageId: string, sortOrder: number) {
      const id = await createContent(db, creatorId, orgId);
      await joinPractice(db, stageId, id, sortOrder);
      return id;
    }

    it('counts every published practice before it, across stages, in their order', async () => {
      const course = await createCourse(db, orgId, creatorId);
      const first = await createStage(db, course.id, 0);
      const second = await createStage(db, course.id, 1);
      await practice(first, 0);
      await practice(first, 1);
      await practice(second, 0);
      const contentId = await practice(second, 1);
      await practice(second, 2);

      const [link] = (await svc().getContentCourses(contentId)).courses;

      expect(link?.stage).toEqual({ number: 2, name: 'Stage 1' });
      expect(link?.position).toBe(4);
      expect(link?.total).toBe(5);
    });

    it('a DRAFT or deleted practice moves neither the position nor the total', async () => {
      const course = await createCourse(db, orgId, creatorId);
      const stage = await createStage(db, course.id, 0);
      const draft = await createContent(db, creatorId, orgId, {
        status: 'draft',
      });
      const deleted = await createContent(db, creatorId, orgId, {
        deletedAt: new Date(),
      });
      await joinPractice(db, stage, draft, 0);
      await joinPractice(db, stage, deleted, 1);
      const contentId = await practice(stage, 2);
      const laterDraft = await createContent(db, creatorId, orgId, {
        status: 'draft',
      });
      await joinPractice(db, stage, laterDraft, 3);

      const [link] = (await svc().getContentCourses(contentId)).courses;

      expect(link?.position).toBe(1);
      expect(link?.total).toBe(1);
    });

    it('a deleted stage moves nothing, and its name never shows', async () => {
      const course = await createCourse(db, orgId, creatorId);
      const gone = await createStage(db, course.id, 0, new Date());
      await db
        .update(courseStages)
        .set({ name: 'Hidden stage' })
        .where(eq(courseStages.id, gone));
      const live = await createStage(db, course.id, 1);
      await practice(gone, 0);
      await practice(gone, 1);
      const contentId = await practice(live, 0);

      const result = await svc().getContentCourses(contentId);
      const [link] = result.courses;

      expect(link?.stage).toEqual({ number: 1, name: 'Stage 1' });
      expect(link?.position).toBe(1);
      expect(link?.total).toBe(1);
      expect(JSON.stringify(result)).not.toContain('Hidden stage');
    });

    it('an empty live stage still counts as a stage, as the course page shows it', async () => {
      const course = await createCourse(db, orgId, creatorId);
      await createStage(db, course.id, 0);
      const second = await createStage(db, course.id, 1);
      const contentId = await practice(second, 0);

      const [link] = (await svc().getContentCourses(contentId)).courses;

      expect(link?.stage).toEqual({ number: 2, name: 'Stage 1' });
      expect(link?.position).toBe(1);
    });

    it('a piece in two stages takes its first place', async () => {
      const course = await createCourse(db, orgId, creatorId);
      const first = await createStage(db, course.id, 0);
      const second = await createStage(db, course.id, 1);
      const contentId = await practice(first, 0);
      await joinPractice(db, second, contentId, 0);

      const [link] = (await svc().getContentCourses(contentId)).courses;

      expect(link?.stage).toEqual({ number: 1, name: 'Stage 0' });
      expect(link?.position).toBe(1);
      // The course page lists it in both stages, and so does the total.
      expect(link?.total).toBe(2);
    });

    it('a DRAFT piece is listed with the total but no place', async () => {
      const course = await createCourse(db, orgId, creatorId);
      const stage = await createStage(db, course.id, 0);
      await practice(stage, 0);
      const contentId = await createContent(db, creatorId, orgId, {
        status: 'draft',
      });
      await joinPractice(db, stage, contentId, 1);

      const [link] = (await svc().getContentCourses(contentId)).courses;

      expect(link?.id).toBe(course.id);
      expect(link?.stage).toBeNull();
      expect(link?.position).toBeNull();
      expect(link?.total).toBe(1);
    });

    it('resolves the cover against the CDN base, and none without one', async () => {
      const course = await createCourse(db, orgId, creatorId);
      await db
        .update(courses)
        .set({ coverImageKey: `courses/${course.id}/cover/1600x900-n1` })
        .where(eq(courses.id, course.id));
      const stage = await createStage(db, course.id, 0);
      const contentId = await practice(stage, 0);

      const withBase = await svc().getContentCourses(
        contentId,
        'https://cdn.test'
      );
      const without = await svc().getContentCourses(contentId);

      expect(withBase.courses[0]?.coverImageUrl).toBe(
        `https://cdn.test/courses/${course.id}/cover/1600x900-n1/md.webp`
      );
      expect(without.courses[0]?.coverImageUrl).toBeNull();
    });
  });
});
