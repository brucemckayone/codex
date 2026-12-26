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
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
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
const save = (name: Portal, change: Partial<PageBuilderState>) =>
  saveById(world.id(`page ${name}`), change);
async function saveById(pageId: string, change: Partial<PageBuilderState>) {
  const record = await journey.getJourneyForBuilder(world.orgId, pageId);
  if (!record) throw new Error('no page');
  return journey.saveJourneyPage(world.orgId, { ...record, ...change });
}
const copyOf = async (name: Portal) =>
  (
    await journey.duplicateJourneyPage(
      world.orgId,
      world.person('creator'),
      world.id(`page ${name}`)
    )
  ).id;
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

  it('is every one that was public, and none that was only being typed', async () => {
    const kept = async () =>
      (
        await db
          .select({ slug: portalAddresses.slug })
          .from(portalAddresses)
          .where(eq(portalAddresses.courseId, world.portal('live')))
      )
        .map(({ slug }) => slug)
        .sort();
    await save('live', { status: 'draft' });
    for (const slug of ['s', 'se', 'sea']) await save('live', { slug });
    expect(await kept()).toEqual([first()]);
    await save('live', { status: 'published' });
    await save('live', { status: 'draft' });
    await save('live', { slug: 'sea-and' });
    expect(await kept()).toEqual([first(), 'sea'].sort());
    await save('live', { status: 'published' });
    expect(await from('sea')).toEqual({ slug: 'sea-and' });
    expect(await from(first())).toEqual({ slug: 'sea-and' });
  });

  // Leaving a space takes the page down without a save of it.
  it('is there too when its creator left, came back and moved it', async () => {
    await save('live', { slug: 'a-second' });
    await db
      .update(landingPages)
      .set({ status: 'archived' })
      .where(eq(landingPages.id, world.id('page live')));
    await save('live', { slug: 'a-third' });
    await save('live', { status: 'published' });
    expect(await from('a-second')).toEqual({ slug: 'a-third' });
    expect(await from(first())).toEqual({ slug: 'a-third' });
  });

  // A duplicate is a second page of the same course, and it saves itself as
  // soon as it is opened.
  it('is never the address of a copy that nobody can read', async () => {
    await save('live', { slug: 'a-second' });
    const copy = await copyOf('live');
    await saveById(copy, { slug: 'the-copy', title: 'The copy' });
    expect(await from(first())).toEqual({ slug: 'a-second' });
    expect(await from('a-second')).toBeNull();
    const [course] = await db
      .select({ slug: courses.slug, title: courses.title })
      .from(courses)
      .where(eq(courses.id, world.portal('live')));
    expect(course).toEqual({ slug: 'a-second', title: 'portal live' });
  });

  // Two public pages of one course, both from before anybody wrote an address
  // down. The course has one address, and each page of them can go.
  it('is where the page is that still sells it, of two', async () => {
    const copy = await copyOf('live');
    await saveById(copy, { slug: 'the-copy', status: 'published' });
    const course = async () =>
      (
        await db
          .select({ slug: courses.slug })
          .from(courses)
          .where(eq(courses.id, world.portal('live')))
      )[0]?.slug;
    // The copy went out last, so it names the portal. People inside had links
    // to where it was.
    expect(await course()).toBe('the-copy');
    expect(await from(first())).toEqual({ slug: 'the-copy' });

    await db
      .delete(portalAddresses)
      .where(eq(portalAddresses.courseId, world.portal('live')));
    await save('live', { status: 'draft' });
    await journey.deleteJourneyPage(world.orgId, world.id('page live'));
    expect(await from(first())).toEqual({ slug: 'the-copy' });
    await expect(save('second', { slug: first() })).rejects.toThrow(
      /already in use/
    );
  });

  it('is handed over when the page that named it is taken down', async () => {
    const copy = await copyOf('live');
    await saveById(copy, { slug: 'the-copy', status: 'published' });
    await save('live', { title: 'Saved last' });
    expect(await from('the-copy')).toEqual({ slug: first() });
    await save('live', { status: 'draft' });
    expect(await from(first())).toEqual({ slug: 'the-copy' });
    // Its own saves as a draft take nothing back.
    await save('live', { title: 'Typed on' });
    expect(await from(first())).toEqual({ slug: 'the-copy' });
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
      course: { id: world.portal('live'), priceCents: null },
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

  it('has no way in on its page, and has it again afterwards', async () => {
    const offer = () => offers.getCourseOffer(world.portal('live'), null);
    // Its memberships too: the studio saves them back as it was given them,
    // and one it wasn't given would be taken off, with everybody in it.
    await db.insert(courseTierAccess).values({
      courseId: world.portal('live'),
      tierId: world.tierAll,
      organizationId: world.orgId,
    });
    expect(await offer()).toMatchObject({
      paths: [],
      purchase: { priceCents: 4000 },
      tiers: [{ tierId: world.tierAll }],
    });
    await db
      .update(courses)
      .set({ saleEndedAt: null })
      .where(eq(courses.id, world.portal('live')));
    expect((await offer()).paths).toEqual(['purchase', 'tier']);
  });

  it('opens no second page of the same course with it', async () => {
    await saveById(await copyOf('live'), { slug: 'a-private-draft' });
    expect(
      await journey.getCoursePage(world.orgId, 'a-private-draft')
    ).toBeNull();
    // The copy's save took neither the address nor the page from it.
    expect(await page()).toMatchObject({ offSale: true });
  });

  it('is on sale again after a publish, with no day left on it', async () => {
    await db
      .update(courses)
      .set({ priceCents: null })
      .where(eq(courses.id, world.portal('live')));
    // What it had no way in on is kept for an hour, unless somebody says so.
    const changed = vi.fn();
    const telling = new CourseJourneyService({
      ...config,
      offers: { changed } as unknown as typeof undefined,
    });
    const record = await journey.getJourneyForBuilder(
      world.orgId,
      world.id('page live')
    );
    if (!record) throw new Error('no page');
    const publish = () =>
      telling.saveJourneyPage(world.orgId, {
        ...record,
        revision: undefined,
        status: 'published',
      });
    await publish();
    expect(changed.mock.calls).toEqual([[[world.portal('live')]]]);
    await publish();
    expect(changed).toHaveBeenCalledTimes(1);
    const [row] = await db
      .select()
      .from(courses)
      .where(eq(courses.id, world.portal('live')));
    expect(row).toMatchObject({ status: 'published', saleEndedAt: null });
  });
});
