/**
 * Portals found by search (Codex-4mxee.3.5): `listPublishedJourneys` with a
 * `q` matches a portal's title, a live stage's name or a published practice's
 * title, case-insensitively.
 *
 * Pins: each of the three matches; a draft practice's title and a deleted
 * stage's name do not; `%` and `_` in a search match only themselves; with no
 * `q` every published portal is listed.
 *
 * DB-BACKED. Seeds a fresh org (unique slug), so no other portal reaches
 * these org-scoped reads; calls no `cleanupDatabase`.
 */

import {
  content,
  courseStages,
  courses,
  landingPages,
  organizations,
  stagePractices,
} from '@codex/database/schema';
import {
  createTestContentInput,
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CourseJourneyService } from '../course-journey-service';

describe('CourseJourneyService.listPublishedJourneys q (Codex-4mxee.3.5)', () => {
  let db: Database;
  let svc: CourseJourneyService;
  let creatorId: string;
  let orgId: string;
  const pages = {
    byTitle: '',
    byStage: '',
    byPractice: '',
    draftOnly: '',
    deletedStage: '',
    percent: '',
    plain: '',
  };

  /** A published portal (course + page); returns the page id and course id. */
  async function seedPortal(
    title: string
  ): Promise<{ pageId: string; courseId: string }> {
    const [course] = await db
      .insert(courses)
      .values({
        organizationId: orgId,
        creatorId,
        slug: createUniqueSlug('search-course'),
        title,
        status: 'published',
        publishedAt: new Date(),
      })
      .returning({ id: courses.id });
    if (!course) throw new Error('failed to create course');
    const [page] = await db
      .insert(landingPages)
      .values({
        organizationId: orgId,
        creatorId,
        pageType: 'course',
        slug: createUniqueSlug('search-page'),
        title,
        status: 'published',
        publishedAt: new Date(),
        subjectType: 'course',
        subjectId: course.id,
        sections: [],
      })
      .returning({ id: landingPages.id });
    if (!page) throw new Error('failed to create page');
    return { pageId: page.id, courseId: course.id };
  }

  async function seedStage(
    courseId: string,
    name: string,
    deleted = false
  ): Promise<string> {
    const [stage] = await db
      .insert(courseStages)
      .values({
        courseId,
        name,
        sortOrder: 0,
        ...(deleted ? { deletedAt: new Date() } : {}),
      })
      .returning({ id: courseStages.id });
    if (!stage) throw new Error('failed to create stage');
    return stage.id;
  }

  async function seedPractice(
    stageId: string,
    title: string,
    status: 'published' | 'draft' = 'published'
  ): Promise<void> {
    const [row] = await db
      .insert(content)
      .values(
        createTestContentInput(creatorId, {
          organizationId: orgId,
          contentType: 'written',
          title,
          status,
          publishedAt: status === 'published' ? new Date() : null,
        })
      )
      .returning({ id: content.id });
    if (!row) throw new Error('failed to create practice');
    await db
      .insert(stagePractices)
      .values({ stageId, contentId: row.id, sortOrder: 0 });
  }

  const found = async (q?: string) =>
    (await svc.listPublishedJourneys(orgId, { q, limit: 50 }))
      .map((card) => card.pageId)
      .sort();

  beforeAll(async () => {
    db = setupTestDatabase();
    svc = new CourseJourneyService({
      db,
      environment: 'test',
      offers: undefined,
    });
    const [creator] = await seedTestUsers(db, 1);
    if (!creator) throw new Error('failed to seed a test user');
    creatorId = creator;

    const [org] = await db
      .insert(organizations)
      .values({ name: 'Portal search org', slug: createUniqueSlug('psearch') })
      .returning({ id: organizations.id });
    if (!org) throw new Error('failed to create org');
    orgId = org.id;

    const byTitle = await seedPortal('The Descent');
    pages.byTitle = byTitle.pageId;
    await seedStage(byTitle.courseId, 'Arriving');

    const byStage = await seedPortal('Thirteen Moons');
    pages.byStage = byStage.pageId;
    await seedStage(byStage.courseId, 'Night river');

    const byPractice = await seedPortal('Stillness');
    pages.byPractice = byPractice.pageId;
    await seedPractice(
      await seedStage(byPractice.courseId, 'First'),
      'Breath at the edge'
    );

    const draftOnly = await seedPortal('Jade Path');
    pages.draftOnly = draftOnly.pageId;
    await seedPractice(
      await seedStage(draftOnly.courseId, 'Opening'),
      'Breath in the dark',
      'draft'
    );

    const deletedStage = await seedPortal('Water');
    pages.deletedStage = deletedStage.pageId;
    await seedStage(deletedStage.courseId, 'Night river again', true);

    pages.percent = (await seedPortal('100% present')).pageId;
    pages.plain = (await seedPortal('1000 present')).pageId;
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  it('matches a portal by its title, case-insensitively', async () => {
    expect(await found('descent')).toEqual([pages.byTitle]);
  });

  it('matches a portal by a live stage’s name, never a deleted one', async () => {
    expect(await found('NIGHT RIVER')).toEqual([pages.byStage]);
  });

  it('matches a portal by a published practice’s title, never a draft one', async () => {
    expect(await found('breath')).toEqual([pages.byPractice]);
  });

  it('a % in the search matches only itself', async () => {
    expect(await found('100%')).toEqual([pages.percent]);
    expect(await found('_00')).toEqual([]);
  });

  it('with no q, lists every published portal', async () => {
    expect(await found()).toEqual(Object.values(pages).sort());
  });
});
