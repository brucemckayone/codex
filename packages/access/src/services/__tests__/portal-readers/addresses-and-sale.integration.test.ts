/**
 * Where a portal answers: at the address it has, from every one it had, and,
 * off sale, on its own page and nowhere else.
 */
import {
  courses,
  courseTierAccess,
  landingPages,
  portalAddresses,
} from '@codex/database/schema';
import type { PageBuilderState } from '@codex/shared-types';
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import {
  dropPlansOf,
  type Portal,
  type PortalReadersWorld,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CourseAccessService } from '../../course-access-service';
import { CourseJourneyService } from '../../course-journey-service';
import { resolveCourseFilm } from '../../sales-films';

const db = setupTestDatabase();
const config = { db, environment: 'test', offers: undefined };
const journey = new CourseJourneyService(config);
const offers = new CourseAccessService(config);
let world: PortalReadersWorld;

beforeEach(async () => {
  world = await portalReadersWorld(db, 'addresses');
  // Nothing to pay for, so that no save asks for payouts.
  const ids = [world.portal('live'), world.portal('second')];
  await dropPlansOf(db, ids);
  await db
    .delete(courseTierAccess)
    .where(inArray(courseTierAccess.courseId, ids));
  await db
    .update(courses)
    .set({ priceCents: null })
    .where(inArray(courses.id, ids));
}, 60_000);
afterEach(() => world.clear());
afterAll(teardownTestDatabase);

/** Save a portal's page as the builder does, with something changed. */
async function save(name: Portal, change: Partial<PageBuilderState>) {
  const pageId = world.id(`page ${name}`);
  const record = await journey.getJourneyForBuilder(world.orgId, pageId);
  if (!record) throw new Error('no page');
  return journey.saveJourneyPage(world.orgId, { ...record, ...change });
}
const from = (slug: string, userId: string | null = null) =>
  journey.getMovedAddress(world.orgId, slug, userId);

describe('an address a portal has left', () => {
  const first = () => world.slug('portal-live');

  it('leads on, also after two changes', async () => {
    await save('live', { slug: 'a-second' });
    expect(await from(first())).toEqual({ slug: 'a-second' });
    await save('live', { slug: 'a-third' });
    expect(await from(first())).toEqual({ slug: 'a-third' });
    expect(await from('a-second')).toEqual({ slug: 'a-third' });
    expect(await from('a-third')).toBeNull();
    expect(await from('never-was')).toBeNull();
  });

  it('is its own again when it goes back', async () => {
    await save('live', { slug: 'a-second' });
    await save('live', { slug: first() });
    expect(await from(first())).toBeNull();
    expect(await from('a-second')).toEqual({ slug: first() });
  });

  it('is given to no other portal, old or new', async () => {
    await save('live', { slug: 'a-second' });
    await expect(save('second', { slug: first() })).rejects.toThrow(
      /already in use/
    );
    // "Portal live" would have had it: a new one steps aside.
    await db.insert(portalAddresses).values({
      organizationId: world.orgId,
      slug: 'bone-deep',
      courseId: world.portal('live'),
    });
    const made = await journey.createJourney(
      world.orgId,
      world.person('creator'),
      { pageType: 'course', title: 'Bone deep' }
    );
    expect(made.slug).toBe('bone-deep-2');
  });

  it('is free again when its portal was deleted', async () => {
    await save('live', { slug: 'a-second' });
    await db
      .update(courses)
      .set({ deletedAt: new Date() })
      .where(eq(courses.id, world.portal('live')));
    expect(await from(first())).toBeNull();
    await save('second', { slug: first() });
    expect(await from(world.slug('portal-second'))).toEqual({ slug: first() });
  });

  it('is not kept for one that was never public', async () => {
    await db
      .update(landingPages)
      .set({ publishedAt: null })
      .where(eq(landingPages.id, world.id('page neverOut')));
    await save('neverOut', { slug: 'still-a-draft' });
    expect(
      await db
        .select()
        .from(portalAddresses)
        .where(eq(portalAddresses.organizationId, world.orgId))
    ).toEqual([]);
  });

  it('tells a stranger nothing of a portal taken down, and its buyers all', async () => {
    await save('takenDown', { slug: 'somewhere-else' });
    const old = world.slug('portal-takenDown');
    expect(await from(old)).toBeNull();
    expect(await from(old, world.person('nobody'))).toBeNull();
    expect(await from(old, world.person('bought'))).toEqual({
      slug: 'somewhere-else',
    });
  });
});

describe('a portal taken off sale', () => {
  const page = () =>
    journey.getCoursePage(world.orgId, world.slug('portal-live'));
  const film = () =>
    resolveCourseFilm(db, {
      organizationId: world.orgId,
      courseId: world.portal('live'),
      film: 'intro',
    });

  beforeEach(async () => {
    expect(await page()).not.toHaveProperty('offSale');
    // As Unpublish does it, and the day beside it.
    await save('live', { status: 'draft' });
    expect(await page()).toBeNull();
    expect(await film()).toEqual({ ok: false, reason: 'no-course' });
    await db
      .update(courses)
      .set({ saleEndedAt: new Date(), priceCents: 4000 })
      .where(eq(courses.id, world.portal('live')));
  });

  it('answers on its own page', async () => {
    expect(await page()).toMatchObject({
      offSale: true,
      course: { id: world.portal('live') },
    });
    expect(
      await journey.getCourseSellPreview(world.portal('live'), undefined)
    ).not.toBeNull();
    expect(await film()).toEqual({ ok: false, reason: 'empty-slot' });
    // The one that was only unpublished, as last month, is found by nobody.
    expect(
      await journey.getCoursePage(world.orgId, world.slug('portal-takenDown'))
    ).toBeNull();
  });

  it('is in no list, and nobody finds it by a search', async () => {
    const slug = world.slug('portal-live');
    const lists = [
      await journey.listPublishedJourneys(world.orgId, { limit: 50 }),
      await journey.listPublishedJourneys(world.orgId, { q: 'portal live' }),
      await journey.listPublishedCourses(world.orgId),
      (await journey.getContentCourses(world.piece('written'))).courses,
    ];
    for (const list of lists) {
      expect(JSON.stringify(list)).not.toContain(slug);
    }
    expect(await journey.getCourseBySlug(world.orgId, slug)).toBeNull();
  });

  it('has no price on its page, and has it again afterwards', async () => {
    const offer = () => offers.getCourseOffer(world.portal('live'), null);
    expect(await offer()).toMatchObject({ paths: [], purchase: null });
    await db
      .update(courses)
      .set({ saleEndedAt: null })
      .where(eq(courses.id, world.portal('live')));
    expect(await offer()).toMatchObject({
      paths: ['purchase'],
      purchase: { priceCents: 4000 },
    });
  });

  it('opens no second page of the same course with it', async () => {
    await db.insert(landingPages).values({
      organizationId: world.orgId,
      creatorId: world.person('creator'),
      pageType: 'course',
      subjectType: 'course',
      subjectId: world.portal('live'),
      slug: 'a-private-draft',
      title: 'Copy',
      status: 'draft',
    });
    expect(
      await journey.getCoursePage(world.orgId, 'a-private-draft')
    ).toBeNull();
  });

  it('is on sale again after a publish, with no day left on it', async () => {
    await db
      .update(courses)
      .set({ priceCents: null })
      .where(eq(courses.id, world.portal('live')));
    await save('live', { status: 'published' });
    const [row] = await db
      .select()
      .from(courses)
      .where(eq(courses.id, world.portal('live')));
    expect(row).toMatchObject({ status: 'published', saleEndedAt: null });
  });
});
