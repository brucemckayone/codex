/** The address of a portal, which moves at once: it is no part of a draft. */
import { courses, landingPages, portalAddresses } from '@codex/database/schema';
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import {
  type PortalReadersWorld,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, expect, it } from 'vitest';
import { CourseJourneyService } from '../../course-journey-service';
import { docOf, makerOn, meanwhile, PICTURES } from '../helpers/portal-maker';

const db = setupTestDatabase();
const maker = makerOn(db);
const journey = new CourseJourneyService({
  db,
  environment: 'test',
  offers: undefined,
});
let world: PortalReadersWorld;
let me: string;

beforeEach(async () => {
  world = await portalReadersWorld(db, 'maker-address');
  me = world.person('team');
}, 60_000);
afterEach(() => world.clear());
afterAll(teardownTestDatabase);

const move = (id: string, slug: string) => maker.moveTo(world.orgId, id, slug);
const leadsTo = (slug: string) =>
  journey.getMovedAddress(world.orgId, slug, null);
const answers = async (slug: string) =>
  (await journey.getCoursePage(world.orgId, slug)) !== null;

it('moves a public portal, and links to the old address lead on', async () => {
  const old = world.slug('portal-live');
  expect(await move(world.portal('live'), 'bone-deep')).toEqual({
    slug: 'bone-deep',
  });
  expect(await answers('bone-deep')).toBe(true);
  expect(await answers(old)).toBe(false);
  expect(await leadsTo(old)).toEqual({ slug: 'bone-deep' });
  // And back again.
  await move(world.portal('live'), old);
  expect(await answers(old)).toBe(true);
  expect(await leadsTo('bone-deep')).toEqual({ slug: old });
});

it('doesn’t meet a second page that is published at that moment', async () => {
  const id = world.portal('live');
  const old = world.slug('portal-live');
  // As today's builder does: the course first, and then its page's address.
  const moved = await meanwhile(
    db,
    (tx) =>
      tx
        .update(courses)
        .set({ updatedAt: new Date() })
        .where(eq(courses.id, id)),
    () => move(id, 'bone-deep'),
    (tx) =>
      tx
        .insert(portalAddresses)
        .values({ organizationId: world.orgId, slug: old, courseId: id })
        .onConflictDoNothing()
  );
  expect(moved).toEqual({ slug: 'bone-deep' });
  expect(await leadsTo(old)).toEqual({ slug: 'bone-deep' });
});

it('leaves nothing behind for one nobody has seen', async () => {
  const { id } = await maker.make(world.orgId, me, { title: 'Bone' });
  await move(id, 'bone-deep');
  expect(await leadsTo('bone')).toBeNull();
  // So the first is free for the next.
  expect((await maker.make(world.orgId, me, { title: 'Bone' })).slug).toBe(
    'bone'
  );
});

it('says whose an address is that isn’t free', async () => {
  const old = world.slug('portal-live');
  await expect(move(world.portal('second'), old)).rejects.toMatchObject({
    statusCode: 409,
    message: '“portal live” has this address already',
  });
  await move(world.portal('live'), 'bone-deep');
  await expect(move(world.portal('second'), old)).rejects.toMatchObject({
    statusCode: 409,
    message: '“portal live” had this address, and links to it still lead there',
  });
  const [page] = await db
    .select()
    .from(landingPages)
    .where(eq(landingPages.id, world.id('page second')));
  expect(page?.slug).toBe(world.slug('portal-second'));
});

it('of two that want one at the same moment, one has it', async () => {
  const both = await Promise.allSettled([
    move(world.portal('live'), 'bone-deep'),
    move(world.portal('second'), 'bone-deep'),
  ]);
  expect(both.map(({ status }) => status).sort()).toEqual([
    'fulfilled',
    'rejected',
  ]);
  expect(both.find(({ status }) => status === 'rejected')).toMatchObject({
    reason: { statusCode: 409 },
  });
});

it('a second page that moves leaves the first one its old links', async () => {
  const first = world.slug('portal-live');
  const { id: copy } = await journey.duplicateJourneyPage(
    world.orgId,
    me,
    world.id('page live')
  );
  // It was public once, and its address leads to the portal that sells it all.
  const [page] = await db
    .update(landingPages)
    .set({ publishedAt: new Date() })
    .where(eq(landingPages.id, copy))
    .returning();
  const second = page?.slug ?? '';
  await db.insert(portalAddresses).values({
    organizationId: world.orgId,
    slug: second,
    courseId: world.portal('live'),
  });
  expect(await leadsTo(second)).toEqual({ slug: first });
  await move(copy, 'bone-deep');
  expect(await leadsTo(second)).toEqual({ slug: first });
});

it('a second page that was saved, and moves then, leaves the first one its old links', async () => {
  const first = world.slug('portal-live');
  const { id: copy, slug: second } = await journey.duplicateJourneyPage(
    world.orgId,
    me,
    world.id('page live')
  );
  await db
    .update(landingPages)
    .set({ publishedAt: new Date() })
    .where(eq(landingPages.id, copy));
  await db.insert(portalAddresses).values({
    organizationId: world.orgId,
    slug: second,
    courseId: world.portal('live'),
  });
  // A portal of its own from here on, at the address it had as a second page.
  await maker.save(world.orgId, copy, me, { rev: 0, changes: 1, doc: docOf() });
  await move(copy, 'bone-deep');
  expect(await leadsTo(second)).toEqual({ slug: first });
});

it('moves a page that was public once and whose course is gone', async () => {
  const pageId = world.id('page live');
  const old = world.slug('portal-live');
  await db
    .update(courses)
    .set({ deletedAt: new Date() })
    .where(eq(courses.id, world.portal('live')));
  expect(await move(pageId, 'bone-deep')).toEqual({ slug: 'bone-deep' });
  // There is no portal that a link to it could lead to.
  expect(await leadsTo(old)).toBeNull();
});

it('moves a second page alone, which goes on showing what it did', async () => {
  const { id: copy } = await journey.duplicateJourneyPage(
    world.orgId,
    me,
    world.id('page live')
  );
  const open = () => maker.open(world.orgId, copy, me, PICTURES);
  const before = await open();
  expect(before.oldPage?.stages.length).toBeGreaterThan(1);
  await move(copy, 'bone-deep');
  // Not a portal of its own yet, which would be an empty one.
  expect(await open()).toEqual({ ...before, slug: 'bone-deep' });
  const rows = await db
    .select({ id: courses.id, slug: courses.slug })
    .from(courses)
    .where(eq(courses.organizationId, world.orgId));
  expect(rows.map(({ id }) => id)).not.toContain(copy);
  expect(rows).toContainEqual({
    id: world.portal('live'),
    slug: world.slug('portal-live'),
  });
  expect(await answers(world.slug('portal-live'))).toBe(true);
});

it('a second page that was public before addresses were kept leaves its old one', async () => {
  const { id: copy, slug: old } = await journey.duplicateJourneyPage(
    world.orgId,
    me,
    world.id('page live')
  );
  await db
    .update(landingPages)
    .set({ publishedAt: new Date() })
    .where(eq(landingPages.id, copy));
  expect(await leadsTo(old)).toBeNull();
  await move(copy, 'bone-deep');
  expect(await leadsTo(old)).toEqual({ slug: world.slug('portal-live') });
});

it('doesn’t move a second page that is public with the first', async () => {
  const { id: copy } = await journey.duplicateJourneyPage(
    world.orgId,
    me,
    world.id('page live')
  );
  await db
    .update(landingPages)
    .set({ status: 'published', publishedAt: new Date() })
    .where(eq(landingPages.id, copy));
  await expect(move(copy, 'bone-deep')).rejects.toMatchObject({
    statusCode: 409,
  });
});
