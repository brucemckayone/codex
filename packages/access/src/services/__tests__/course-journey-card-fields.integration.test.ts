/**
 * What a portal card knows (Codex-4mxee.3.4), against a real database:
 *   - `includedInTierIds` on the public card (`listPublishedJourneys`) and the
 *     enrolled card: the tiers that include it, by tier `sortOrder`, a deleted
 *     tier left out;
 *   - `categorySlugs`, worked out from its practices (D1 decision 6): only
 *     PUBLISHED practices of live stages, only the org's live topics, once
 *     each, in the org's topic order;
 *   - `nextPractice` on the enrolled card: the first published practice not
 *     done, with its stage and the stage's number; null once all are done;
 *   - a stage's `about` and `mediaId` (portal round P4): the curriculum save
 *     writes them, keeps them when left out, clears them on null; a media
 *     item of a non-member is refused; the public page and the editor read
 *     them, a deleted item lending no picture;
 *   - `world` (Codex-4mxee.10.3): the page design's `world` on every card
 *     read, null when none was chosen or the stored value is unknown;
 *   - `lettered` (Codex-4mxee.10.2): the page design's `lettered` on every
 *     card read, false when unset or anything but a stored `true`;
 *   - a stage's `clipUrl` (Codex-4mxee.10.2): its video's PUBLIC preview
 *     playlist on the public page, never for an audio item or one whose
 *     preview has not transcoded.
 *
 * DB-BACKED. Seeds uniquely-slugged rows of its own and calls no
 * `cleanupDatabase`.
 */

import {
  categories,
  content,
  contentCategories,
  courseEnrollments,
  courseStages,
  courseSubscriptionPlans,
  courses,
  courseTierAccess,
  landingPages,
  mediaItems,
  organizationMemberships,
  organizations,
  practiceCompletions,
  stagePractices,
  subscriptionTiers,
} from '@codex/database/schema';
import { ForbiddenError } from '@codex/service-errors';
import type { SectionDesign } from '@codex/shared-types';
import {
  createTestContentInput,
  createTestMediaItemInput,
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CourseJourneyService } from '../course-journey-service';

const CDN = 'https://cdn.test.example';

describe('CourseJourneyService portal card fields (Codex-4mxee.3.4)', () => {
  let db: Database;
  let svc: CourseJourneyService;
  let creatorId: string;
  let memberId: string;
  let outsiderId: string;
  let orgId: string;
  let courseId: string;
  let pageId: string;
  let pageSlug: string;
  const tiers = { second: '', first: '', deleted: '' };
  const topics = { breath: '', sleep: '', draftOnly: '', gone: '' };
  const stages = { one: '', two: '', three: '', deleted: '' };
  const practices = { p1: '', p2: '', draft: '', p3: '', inDeleted: '' };

  async function seedTier(sortOrder: number, deleted = false): Promise<string> {
    const [row] = await db
      .insert(subscriptionTiers)
      .values({
        organizationId: orgId,
        name: `Tier ${sortOrder}`,
        sortOrder,
        priceMonthly: 1200,
        priceAnnual: 12000,
        ...(deleted ? { deletedAt: new Date() } : {}),
      })
      .returning({ id: subscriptionTiers.id });
    if (!row) throw new Error('failed to seed tier');
    return row.id;
  }

  async function seedTopic(
    name: string,
    sortOrder: number,
    deleted = false
  ): Promise<string> {
    const [row] = await db
      .insert(categories)
      .values({
        organizationId: orgId,
        creatorId,
        name,
        slug: createUniqueSlug(name.toLowerCase()),
        sortOrder,
        ...(deleted ? { deletedAt: new Date() } : {}),
      })
      .returning({ id: categories.id, slug: categories.slug });
    if (!row) throw new Error('failed to seed topic');
    return row.slug;
  }

  async function topicId(slug: string): Promise<string> {
    const [row] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, slug));
    if (!row) throw new Error(`no topic ${slug}`);
    return row.id;
  }

  async function seedStage(
    name: string,
    sortOrder: number,
    deleted = false
  ): Promise<string> {
    const [row] = await db
      .insert(courseStages)
      .values({
        courseId,
        name,
        sortOrder,
        ...(deleted ? { deletedAt: new Date() } : {}),
      })
      .returning({ id: courseStages.id });
    if (!row) throw new Error('failed to seed stage');
    return row.id;
  }

  async function seedPractice(
    stageId: string,
    sortOrder: number,
    opts: { status?: 'published' | 'draft'; topicSlugs?: string[] } = {}
  ): Promise<string> {
    const status = opts.status ?? 'published';
    const [row] = await db
      .insert(content)
      .values(
        createTestContentInput(creatorId, {
          organizationId: orgId,
          contentType: 'written',
          status,
          publishedAt: status === 'published' ? new Date() : null,
        })
      )
      .returning({ id: content.id });
    if (!row) throw new Error('failed to seed practice');
    await db
      .insert(stagePractices)
      .values({ stageId, contentId: row.id, sortOrder });
    for (const slug of opts.topicSlugs ?? []) {
      await db
        .insert(contentCategories)
        .values({ contentId: row.id, categoryId: await topicId(slug) });
    }
    return row.id;
  }

  async function seedMedia(ownerId: string, deleted = false): Promise<string> {
    const [row] = await db
      .insert(mediaItems)
      .values(
        createTestMediaItemInput(ownerId, {
          status: 'ready',
          ...(deleted ? { deletedAt: new Date() } : {}),
        })
      )
      .returning({ id: mediaItems.id });
    if (!row) throw new Error('failed to seed media');
    return row.id;
  }

  async function thumbnailKeyOf(mediaId: string): Promise<string | null> {
    const [row] = await db
      .select({ key: mediaItems.thumbnailKey })
      .from(mediaItems)
      .where(eq(mediaItems.id, mediaId));
    return row?.key ?? null;
  }

  beforeAll(async () => {
    db = setupTestDatabase();
    svc = new CourseJourneyService({
      db,
      environment: 'test',
      offers: undefined,
    });
    const seeded = await seedTestUsers(db, 3);
    const [creator, member, outsider] = seeded;
    if (!creator || !member || !outsider)
      throw new Error('failed to seed users');
    creatorId = creator;
    memberId = member;
    outsiderId = outsider;

    const [org] = await db
      .insert(organizations)
      .values({ name: 'Card fields org', slug: createUniqueSlug('cardf') })
      .returning({ id: organizations.id });
    if (!org) throw new Error('failed to create org');
    orgId = org.id;
    await db.insert(organizationMemberships).values({
      userId: creatorId,
      organizationId: orgId,
      role: 'owner',
      status: 'active',
    });

    const [course] = await db
      .insert(courses)
      .values({
        organizationId: orgId,
        creatorId,
        slug: createUniqueSlug('cardf-course'),
        title: 'Card fields course',
        status: 'published',
        publishedAt: new Date(),
      })
      .returning({ id: courses.id });
    if (!course) throw new Error('failed to create course');
    courseId = course.id;

    pageSlug = createUniqueSlug('cardf-page');
    const [page] = await db
      .insert(landingPages)
      .values({
        organizationId: orgId,
        creatorId,
        pageType: 'course',
        slug: pageSlug,
        title: 'Card fields page',
        status: 'published',
        publishedAt: new Date(),
        subjectType: 'course',
        subjectId: courseId,
        sections: [],
      })
      .returning({ id: landingPages.id });
    if (!page) throw new Error('failed to create page');
    pageId = page.id;

    // Tiers: two live (sortOrder 2 seeded first, so order is the sort's, not
    // the insert's) and one deleted.
    tiers.second = await seedTier(2);
    tiers.first = await seedTier(1);
    tiers.deleted = await seedTier(3, true);
    await db.insert(courseTierAccess).values(
      [tiers.second, tiers.first, tiers.deleted].map((tierId) => ({
        courseId,
        tierId,
        organizationId: orgId,
      }))
    );

    // Topics: sleep before breath in the org's order; one carried only by a
    // draft practice; one deleted.
    topics.breath = await seedTopic('Breath', 2);
    topics.sleep = await seedTopic('Sleep', 1);
    topics.draftOnly = await seedTopic('Draftonly', 0);
    topics.gone = await seedTopic('Gone', 0, true);

    // Stages: one (empty), two, three; and a deleted one holding a practice.
    stages.one = await seedStage('Arriving', 0);
    stages.two = await seedStage('The descent', 1);
    stages.three = await seedStage('Coming back', 2);
    stages.deleted = await seedStage('Removed', 3, true);

    practices.p1 = await seedPractice(stages.two, 0, {
      topicSlugs: [topics.breath, topics.gone],
    });
    practices.draft = await seedPractice(stages.two, 1, {
      status: 'draft',
      topicSlugs: [topics.draftOnly],
    });
    practices.p2 = await seedPractice(stages.two, 2, {
      topicSlugs: [topics.breath, topics.sleep],
    });
    practices.p3 = await seedPractice(stages.three, 0);
    practices.inDeleted = await seedPractice(stages.deleted, 0, {
      topicSlugs: [topics.draftOnly],
    });

    await db.insert(courseEnrollments).values({
      userId: memberId,
      courseId,
      source: 'first_access',
    });
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  describe('the public card', () => {
    it('says what its own plan costs, by the month, while that is on sale', async () => {
      const price = async () =>
        (await svc.listPublishedJourneys(orgId)).find(
          (it) => it.courseId === courseId
        )?.planPrice;
      expect(await price()).toBeNull();
      const its = eq(courseSubscriptionPlans.courseId, courseId);
      await db
        .insert(courseSubscriptionPlans)
        .values({ courseId, priceMonthly: 1500, priceAnnual: 15000 });
      expect(await price()).toEqual({ pence: 1500, every: 'month' });
      await db
        .update(courseSubscriptionPlans)
        .set({ isActive: false })
        .where(its);
      expect(await price()).toBeNull();
      await db
        .update(courseSubscriptionPlans)
        .set({ isActive: true, deletedAt: new Date() })
        .where(its);
      expect(await price()).toBeNull();
      await db.delete(courseSubscriptionPlans).where(its);
    });

    it('names the live tiers that include it, by tier order', async () => {
      const cards = await svc.listPublishedJourneys(orgId);
      const card = cards.find((c) => c.pageId === pageId);
      expect(card?.includedInTierIds).toEqual([tiers.first, tiers.second]);
    });

    it('lists its topics from its published practices of live stages, once each, in the org’s order', async () => {
      const cards = await svc.listPublishedJourneys(orgId);
      const card = cards.find((c) => c.pageId === pageId);
      // Not the draft practice's topic, not the deleted stage's practice's,
      // not the deleted topic; breath once though two practices carry it.
      expect(card?.categorySlugs).toEqual([topics.sleep, topics.breath]);
    });

    it('a portal with no tier and no topic says so with empty lists', async () => {
      const [bare] = await db
        .insert(courses)
        .values({
          organizationId: orgId,
          creatorId,
          slug: createUniqueSlug('cardf-bare'),
          title: 'Bare course',
          status: 'published',
          publishedAt: new Date(),
        })
        .returning({ id: courses.id });
      if (!bare) throw new Error('failed to create bare course');
      const [barePage] = await db
        .insert(landingPages)
        .values({
          organizationId: orgId,
          creatorId,
          pageType: 'course',
          slug: createUniqueSlug('cardf-bare-page'),
          title: 'Bare page',
          status: 'published',
          publishedAt: new Date(),
          subjectType: 'course',
          subjectId: bare.id,
          sections: [],
        })
        .returning({ id: landingPages.id });

      const cards = await svc.listPublishedJourneys(orgId);
      const card = cards.find((c) => c.pageId === barePage?.id);
      expect(card?.includedInTierIds).toEqual([]);
      expect(card?.categorySlugs).toEqual([]);
    });
  });

  describe('the enrolled card', () => {
    it('names the next practice: the first published one not done, with its stage and number', async () => {
      const [card] = (await svc.listEnrolledJourneys(memberId, orgId)).filter(
        (c) => c.courseId === courseId
      );
      expect(card?.includedInTierIds).toEqual([tiers.first, tiers.second]);
      expect(card?.categorySlugs).toEqual([topics.sleep, topics.breath]);
      expect(card?.nextPractice).toMatchObject({
        contentId: practices.p1,
        contentType: 'written',
        durationSeconds: null,
        stageId: stages.two,
        stageName: 'The descent',
        // Stage one has no practice yet; it is still Stage I.
        stageNumber: 2,
      });
    });

    it('moves on past a done practice, and is null once all published ones are done', async () => {
      await db.insert(practiceCompletions).values({
        userId: memberId,
        contentId: practices.p1,
        source: 'manual',
      });
      let [card] = (await svc.listEnrolledJourneys(memberId, orgId)).filter(
        (c) => c.courseId === courseId
      );
      // Skips the draft practice between them.
      expect(card?.nextPractice?.contentId).toBe(practices.p2);

      await db.insert(practiceCompletions).values([
        { userId: memberId, contentId: practices.p2, source: 'manual' },
        { userId: memberId, contentId: practices.p3, source: 'manual' },
      ]);
      [card] = (await svc.listEnrolledJourneys(memberId, orgId)).filter(
        (c) => c.courseId === courseId
      );
      expect(card?.nextPractice).toBeNull();
    });

    it('reads only the session person’s completions', async () => {
      // The creator is not enrolled; enrol them with nothing done.
      await db.insert(courseEnrollments).values({
        userId: creatorId,
        courseId,
        source: 'first_access',
      });
      const [card] = (await svc.listEnrolledJourneys(creatorId, orgId)).filter(
        (c) => c.courseId === courseId
      );
      expect(card?.nextPractice?.contentId).toBe(practices.p1);
    });
  });

  describe('the portal’s world (Codex-4mxee.10.3)', () => {
    async function seedPortal(design: SectionDesign): Promise<{
      course: string;
      page: string;
    }> {
      const [course] = await db
        .insert(courses)
        .values({
          organizationId: orgId,
          creatorId,
          slug: createUniqueSlug('cardf-world'),
          title: 'World course',
          status: 'published',
          publishedAt: new Date(),
        })
        .returning({ id: courses.id });
      if (!course) throw new Error('failed to create world course');
      const [page] = await db
        .insert(landingPages)
        .values({
          organizationId: orgId,
          creatorId,
          pageType: 'course',
          slug: createUniqueSlug('cardf-world-page'),
          title: 'World page',
          status: 'published',
          publishedAt: new Date(),
          subjectType: 'course',
          subjectId: course.id,
          sections: [],
          design,
        })
        .returning({ id: landingPages.id });
      if (!page) throw new Error('failed to create world page');
      return { course: course.id, page: page.id };
    }

    it('both public cards carry the world chosen on the page that sells it', async () => {
      const night = await seedPortal({ style: 'bold', world: 'night' });
      const journey = (await svc.listPublishedJourneys(orgId)).find(
        (c) => c.pageId === night.page
      );
      const course = (await svc.listPublishedCourses(orgId)).find(
        (c) => c.id === night.course
      );
      expect(journey?.world).toBe('night');
      expect(course?.world).toBe('night');
    });

    it('a page that chose none says null (Mist), as does a stored value nobody knows', async () => {
      // Written past the save's schema (which refuses it), as an old row might be.
      const lava = await seedPortal({
        style: 'bold',
        world: 'lava',
      } as unknown as SectionDesign);
      const journeys = await svc.listPublishedJourneys(orgId);
      const courses = await svc.listPublishedCourses(orgId);
      expect(journeys.find((c) => c.pageId === pageId)?.world).toBeNull();
      expect(journeys.find((c) => c.pageId === lava.page)?.world).toBeNull();
      expect(courses.find((c) => c.id === courseId)?.world).toBeNull();
      expect(courses.find((c) => c.id === lava.course)?.world).toBeNull();
    });

    it('the enrolled card reads it from the same page, the same for every viewer', async () => {
      const [before] = await db
        .select({ design: landingPages.design })
        .from(landingPages)
        .where(eq(landingPages.id, pageId));
      await db
        .update(landingPages)
        .set({ design: { style: 'bold', world: 'depths' } })
        .where(eq(landingPages.id, pageId));
      try {
        const [card] = (await svc.listEnrolledJourneys(memberId, orgId)).filter(
          (c) => c.courseId === courseId
        );
        expect(card?.world).toBe('depths');
        const pub = (await svc.listPublishedJourneys(orgId)).find(
          (c) => c.pageId === pageId
        );
        expect(pub?.world).toBe('depths');
      } finally {
        await db
          .update(landingPages)
          .set({ design: before?.design ?? null })
          .where(eq(landingPages.id, pageId));
      }
    });
  });

  describe('the portal’s lettered cover (Codex-4mxee.10.2)', () => {
    it('every card read carries it from the page that sells it, false when unset', async () => {
      const [before] = await db
        .select({ design: landingPages.design })
        .from(landingPages)
        .where(eq(landingPages.id, pageId));
      const read = async () => ({
        enrolled: (await svc.listEnrolledJourneys(memberId, orgId)).find(
          (c) => c.courseId === courseId
        )?.lettered,
        journey: (await svc.listPublishedJourneys(orgId)).find(
          (c) => c.pageId === pageId
        )?.lettered,
        course: (await svc.listPublishedCourses(orgId)).find(
          (c) => c.id === courseId
        )?.lettered,
      });
      try {
        await db
          .update(landingPages)
          .set({ design: { style: 'bold' } })
          .where(eq(landingPages.id, pageId));
        expect(await read()).toEqual({
          enrolled: false,
          journey: false,
          course: false,
        });
        await db
          .update(landingPages)
          .set({ design: { style: 'bold', lettered: true } })
          .where(eq(landingPages.id, pageId));
        expect(await read()).toEqual({
          enrolled: true,
          journey: true,
          course: true,
        });
        // Written past the save's schema (which refuses it), as an old row might be.
        await db
          .update(landingPages)
          .set({
            design: {
              style: 'bold',
              lettered: 'true',
            } as unknown as SectionDesign,
          })
          .where(eq(landingPages.id, pageId));
        expect(await read()).toEqual({
          enrolled: false,
          journey: false,
          course: false,
        });
      } finally {
        await db
          .update(landingPages)
          .set({ design: before?.design ?? null })
          .where(eq(landingPages.id, pageId));
      }
    });
  });

  describe('a stage’s about and media', () => {
    const editorStages = async () =>
      (await svc.getCourseCurriculumForEditor(orgId, courseId, CDN)).stages;

    const asSaved = async () =>
      (await editorStages()).map((s) => ({
        id: s.id,
        name: s.name,
        gloss: s.gloss,
        practices: s.practices.map((p) => ({ contentId: p.contentId })),
      }));

    it('saves both, and the page and the editor read them back', async () => {
      const mediaId = await seedMedia(creatorId);
      const body = await asSaved();
      const target = body.find((s) => s.id === stages.two);
      if (!target) throw new Error('no stage two');
      await svc.saveCurriculum(orgId, courseId, {
        stages: body.map((s) =>
          s.id === stages.two
            ? { ...s, about: 'Each practice takes you further in.', mediaId }
            : s
        ),
      });

      const editor = (await editorStages()).find((s) => s.id === stages.two);
      expect(editor?.about).toBe('Each practice takes you further in.');
      expect(editor?.mediaId).toBe(mediaId);

      const page = await svc.getCoursePage(orgId, pageSlug, CDN);
      const stage = page?.stages.find((s) => s.id === stages.two);
      expect(stage?.about).toBe('Each practice takes you further in.');
      expect(stage?.imageUrl).toBe(`${CDN}/${await thumbnailKeyOf(mediaId)}`);
      // The other stages have none.
      const other = page?.stages.find((s) => s.id === stages.three);
      expect(other?.about).toBeNull();
      expect(other?.imageUrl).toBeNull();
    });

    it('keeps both when a save leaves them out, and clears them on null', async () => {
      await svc.saveCurriculum(orgId, courseId, { stages: await asSaved() });
      let editor = (await editorStages()).find((s) => s.id === stages.two);
      expect(editor?.about).toBe('Each practice takes you further in.');
      expect(editor?.mediaId).not.toBeNull();

      const body = await asSaved();
      await svc.saveCurriculum(orgId, courseId, {
        stages: body.map((s) =>
          s.id === stages.two ? { ...s, about: '', mediaId: null } : s
        ),
      });
      editor = (await editorStages()).find((s) => s.id === stages.two);
      // A blank about is none.
      expect(editor?.about).toBeNull();
      expect(editor?.mediaId).toBeNull();
    });

    it('a stage’s clip is its video’s public preview, never an audio item’s or an untranscoded one', async () => {
      const video = await seedMedia(creatorId);
      const previewKey = `${creatorId}/hls/${video}/preview/preview.m3u8`;
      await db
        .update(mediaItems)
        .set({ hlsPreviewKey: previewKey, mediaType: 'video' })
        .where(eq(mediaItems.id, video));
      const audio = await seedMedia(creatorId);
      await db
        .update(mediaItems)
        .set({
          hlsPreviewKey: `${creatorId}/hls/${audio}/preview/preview.m3u8`,
          mediaType: 'audio',
          // A ready audio item carries its waveform (`status_ready_requires_keys`).
          waveformKey: `${creatorId}/waveforms/${audio}/waveform.json`,
        })
        .where(eq(mediaItems.id, audio));
      const bare = await seedMedia(creatorId);
      await db
        .update(mediaItems)
        .set({ hlsPreviewKey: null, mediaType: 'video' })
        .where(eq(mediaItems.id, bare));

      const clipOf = async (mediaId: string) => {
        const body = await asSaved();
        await svc.saveCurriculum(orgId, courseId, {
          stages: body.map((s) =>
            s.id === stages.two ? { ...s, mediaId } : s
          ),
        });
        const page = await svc.getCoursePage(orgId, pageSlug, CDN);
        return page?.stages.find((s) => s.id === stages.two)?.clipUrl;
      };
      expect(await clipOf(video)).toBe(`${CDN}/${previewKey}`);
      expect(await clipOf(audio)).toBeNull();
      expect(await clipOf(bare)).toBeNull();
      // A stage with no media has no clip.
      const page = await svc.getCoursePage(orgId, pageSlug, CDN);
      expect(
        page?.stages.find((s) => s.id === stages.three)?.clipUrl ?? null
      ).toBeNull();

      const body = await asSaved();
      await svc.saveCurriculum(orgId, courseId, {
        stages: body.map((s) =>
          s.id === stages.two ? { ...s, mediaId: null } : s
        ),
      });
    });

    it('refuses a media item of someone outside the org, and changes nothing', async () => {
      const foreign = await seedMedia(outsiderId);
      const body = await asSaved();

      await expect(
        svc.saveCurriculum(orgId, courseId, {
          stages: body.map((s) =>
            s.id === stages.three ? { ...s, mediaId: foreign } : s
          ),
        })
      ).rejects.toBeInstanceOf(ForbiddenError);

      const editor = (await editorStages()).find((s) => s.id === stages.three);
      expect(editor?.mediaId).toBeNull();
    });

    it('a deleted item lends no picture, and a save sending it back unchanged goes through', async () => {
      const mediaId = await seedMedia(creatorId);
      let body = await asSaved();
      await svc.saveCurriculum(orgId, courseId, {
        stages: body.map((s) =>
          s.id === stages.three ? { ...s, mediaId } : s
        ),
      });
      await db
        .update(mediaItems)
        .set({ deletedAt: new Date() })
        .where(eq(mediaItems.id, mediaId));

      const page = await svc.getCoursePage(orgId, pageSlug, CDN);
      expect(
        page?.stages.find((s) => s.id === stages.three)?.imageUrl
      ).toBeNull();

      body = await asSaved();
      await svc.saveCurriculum(orgId, courseId, {
        stages: body.map((s) =>
          s.id === stages.three ? { ...s, mediaId } : s
        ),
      });
      const editor = (await editorStages()).find((s) => s.id === stages.three);
      expect(editor?.mediaId).toBe(mediaId);
    });
  });
});
