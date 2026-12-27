/**
 * A portal off sale and back on, on the landing page, and deleted: what those
 * inside keep, and that none of it happens to somebody who has it.
 */

import { courseRefusesBuyers } from '@codex/constants';
import {
  checkoutSessions,
  content,
  courseEnrollments,
  courseStages,
  courseSubscriptions,
  courses,
  courseTierAccess,
  entitlements,
  landingPages,
  organizationMemberships,
  portalAddresses,
  purchases,
  stagePractices,
  stripeConnectAccounts,
} from '@codex/database/schema';
import type { OrphanedFileService } from '@codex/image-processing';
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import {
  dropPlansOf,
  PEOPLE,
  type Portal,
  type PortalReadersWorld,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { and, eq } from 'drizzle-orm';
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { hasCourseEntitlement } from '../../content-access/entitlements-resolver';
import { CourseJourneyService } from '../../course-journey-service';
import { holdPortal } from '../../portal-maker/find';
import {
  canBePaid,
  docOf,
  makerIs,
  makerOn,
  meanwhile,
  PICTURES,
  stageOf,
} from '../helpers/portal-maker';

const db = setupTestDatabase();
const recordForDraft = vi.fn(async () => undefined);
const changed = vi.fn();
const maker = makerOn(db, {
  orphanedFileService: {
    recordForDraft,
    waitOutDraft: async () => undefined,
  } as unknown as OrphanedFileService,
  offers: { changed } as never,
});
const journey = new CourseJourneyService({
  db,
  environment: 'test',
  offers: undefined,
});
let world: PortalReadersWorld;
let me: string;
let live: string;

beforeEach(async () => {
  world = await portalReadersWorld(db, 'maker-sale');
  me = world.person('team');
  live = world.portal('live');
  await canBePaid(db, world.person('creator'), world.orgId);
  recordForDraft.mockClear();
  changed.mockClear();
}, 60_000);
afterEach(async () => {
  await db
    .delete(stripeConnectAccounts)
    .where(eq(stripeConnectAccounts.userId, world.person('creator')));
  await world.clear();
});
afterAll(teardownTestDatabase);

const sale = (on: boolean, id = live) => maker.sale(world.orgId, id, on);
const open = (id = live) => maker.open(world.orgId, id, me, PICTURES);
const remove = (id: string) => maker.remove(world.orgId, id);
const courseOf = async (id = live) =>
  (await db.select().from(courses).where(eq(courses.id, id)))[0];
/** What a payment that lands late is asked by: refused, it is given back. */
const refusesWhoPaid = async (id = live) => {
  const course = await courseOf(id);
  if (!course) throw new Error('no course');
  return courseRefusesBuyers({ ...course, organizationDeleted: false });
};
const pageOf = async (name: Portal = 'live') =>
  (
    await db
      .select()
      .from(landingPages)
      .where(eq(landingPages.id, world.id(`page ${name}`)))
  )[0];
/** Everybody who can open it. */
const opensFor = async (id = live) => {
  const all = await Promise.all(
    PEOPLE.map(async (name) =>
      (await hasCourseEntitlement(db, world.person(name), id)) ? [name] : []
    )
  );
  return all.flat();
};

describe('off sale', () => {
  it('nobody new can have it, and everybody inside keeps it', async () => {
    const before = await opensFor();
    const publishedAt = (await courseOf())?.publishedAt;
    expect(await sale(false)).toEqual({
      state: 'off',
      pageUp: true,
      liveRev: (await open()).liveRev,
    });
    expect(await open()).toMatchObject({ state: 'off', pageUp: true });
    expect(await courseOf()).toMatchObject({
      status: 'draft',
      saleEndedAt: expect.any(Date),
      // That one says that its creator left, and ends what people pay for it.
      offSaleAt: null,
      publishedAt,
    });
    expect((await pageOf())?.status).toBe('draft');
    // Whoever was at the checkout just then has paid, and is in.
    expect(await refusesWhoPaid()).toBe(false);
    expect(await opensFor()).toEqual(before);
    expect(before).toContain('monthly');
    expect(changed).toHaveBeenCalledWith([live]);
    // Its page stands, and sells nothing.
    const page = await journey.getCoursePage(
      world.orgId,
      world.slug('portal-live'),
      PICTURES
    );
    expect(page).toMatchObject({ offSale: true, course: { priceCents: null } });
    expect(
      (
        await db
          .select()
          .from(courseSubscriptions)
          .where(eq(courseSubscriptions.courseId, live))
      ).filter(({ status }) => status === 'active')
    ).toHaveLength(2);
  });

  it('and back on is as it was, whatever waits in its draft', async () => {
    const [course, page] = [await courseOf(), await pageOf()];
    await maker.save(world.orgId, live, me, {
      rev: 0,
      changes: 3,
      // One that could not be published.
      doc: docOf({ title: '' }),
    });
    await sale(false);
    expect((await open()).draft).not.toBeNull();
    expect(await sale(true)).toEqual({
      state: 'live',
      pageUp: true,
      liveRev: (await open()).liveRev,
    });
    const at = { updatedAt: undefined };
    expect({ ...(await courseOf()), ...at }).toEqual({ ...course, ...at });
    expect({ ...(await pageOf()), ...at }).toEqual({ ...page, ...at });
    expect((await open()).draft).not.toBeNull();
  });

  it('pressed twice is once', async () => {
    await sale(false);
    const since = (await courseOf())?.saleEndedAt;
    expect(await sale(false)).toEqual({
      state: 'off',
      pageUp: true,
      liveRev: (await open()).liveRev,
    });
    expect((await courseOf())?.saleEndedAt).toEqual(since);
    await sale(true);
    expect(await sale(true)).toEqual({
      state: 'live',
      pageUp: true,
      liveRev: (await open()).liveRev,
    });
  });

  it('writes its address down, which was public', async () => {
    await sale(false);
    const kept = await db
      .select()
      .from(portalAddresses)
      .where(eq(portalAddresses.courseId, live));
    expect(kept.map(({ slug }) => slug)).toContain(world.slug('portal-live'));
  });

  it('works alike for one that was published from the maker', async () => {
    const doc = docOf({
      stages: [stageOf(world.stage('live', 'one'), [world.piece('paid')])],
      price: {
        once: 4000,
        monthly: 700,
        yearly: 7000,
        memberships: [world.tierAll],
      },
    });
    await maker.save(world.orgId, live, me, { rev: 0, doc, changes: 1 });
    const { liveRev } = await open();
    await maker.publish(world.orgId, live, me, { rev: 1, liveRev });
    await sale(false);
    expect(await open()).toMatchObject({ state: 'off', live: doc });
    // What it needs is asked of what people had.
    await db
      .update(content)
      .set({ deletedAt: new Date() })
      .where(eq(content.id, world.piece('paid')));
    await expect(sale(true)).rejects.toMatchObject({
      statusCode: 422,
      context: { needs: ['practice'] },
    });
    await db
      .update(content)
      .set({ deletedAt: null })
      .where(eq(content.id, world.piece('paid')));
    expect(await sale(true)).toEqual({
      state: 'live',
      pageUp: true,
      liveRev: (await open()).liveRev,
    });
  });

  it('is refused while another public page sells the same', async () => {
    const id = world.id('another page');
    await db.insert(landingPages).values({
      id,
      organizationId: world.orgId,
      creatorId: me,
      pageType: 'course',
      subjectType: 'course',
      subjectId: live,
      slug: 'another-page',
      title: 'Another page',
      status: 'published',
      publishedAt: new Date(),
    });
    await expect(sale(false)).rejects.toMatchObject({
      statusCode: 409,
      message: expect.stringContaining('Another page'),
    });
    // Nor can the other be, by itself: the portal is the first one's.
    await expect(sale(false, id)).rejects.toMatchObject({ statusCode: 409 });
    expect((await courseOf())?.status).toBe('published');
  });

  it('is nothing for one that was never on, or whose creator left', async () => {
    const { id: never } = await maker.make(world.orgId, me, { title: 'New' });
    for (const on of [true, false])
      await expect(sale(on, never)).rejects.toMatchObject({ statusCode: 409 });
    await db.delete(landingPages).where(eq(landingPages.subjectId, never));
    await db.delete(courses).where(eq(courses.id, never));
    const left = world.portal('creatorLeft');
    await expect(sale(true, left)).rejects.toMatchObject({ statusCode: 409 });
    expect((await courseOf(left))?.offSaleAt).toBeInstanceOf(Date);
  });

  it('waits for whoever made it, who is leaving at that moment, and is refused', async () => {
    await sale(false);
    const place = and(
      eq(organizationMemberships.organizationId, world.orgId),
      eq(organizationMemberships.userId, world.person('creator'))
    );
    // As a removal does it: their place in the team, and later their courses.
    const came = await meanwhile(
      db,
      (tx) =>
        tx
          .update(organizationMemberships)
          .set({ status: 'inactive' })
          .where(place),
      () => sale(true),
      (tx) =>
        tx
          .update(courses)
          .set({ offSaleAt: new Date(), saleEndedAt: null })
          .where(eq(courses.id, live))
    );
    expect(came).toMatchObject({ statusCode: 409 });
    expect((await courseOf())?.status).toBe('draft');
  });

  it('keeps whoever made it in the space until it is done', async () => {
    let left = false;
    await meanwhile(
      db,
      (tx) => holdPortal(tx, world.orgId, live, { course: true }),
      async () => {
        await db
          .update(organizationMemberships)
          .set({ updatedAt: new Date() })
          .where(eq(organizationMemberships.userId, world.person('creator')));
        left = true;
      },
      async () => expect(left).toBe(false)
    );
    expect(left).toBe(true);
  });

  it('is not back on once whoever made it has left', async () => {
    await sale(false);
    await makerIs(db, world, { status: 'inactive' });
    // They own this space as well, so its own part has nobody to go to either.
    await expect(sale(true)).rejects.toMatchObject({
      context: { needs: ['maker_left', 'payouts_space'] },
    });
    expect((await courseOf())?.status).toBe('draft');
    await makerIs(db, world, { status: 'active', role: 'owner' });
    expect((await sale(true)).state).toBe('live');
  });

  it('is not back on for whoever can’t be paid', async () => {
    await sale(false);
    await db
      .update(stripeConnectAccounts)
      .set({ chargesEnabled: false })
      .where(eq(stripeConnectAccounts.userId, world.person('creator')));
    await expect(sale(true)).rejects.toMatchObject({
      context: { needs: ['payouts'] },
    });
  });
});

it('another space has none of it', async () => {
  const other = world.id('elsewhere');
  for (const work of [
    () => maker.sale(other, live, false),
    () => maker.onFront(other, live, true),
    () => maker.remove(other, live),
  ])
    await expect(work()).rejects.toMatchObject({ statusCode: 404 });
  expect(await courseOf()).toMatchObject({
    status: 'published',
    deletedAt: null,
  });
});

describe('on the landing page', () => {
  it('is shown and not, and keeps its switch while it is off sale', async () => {
    expect(await maker.onFront(world.orgId, live, true)).toEqual({
      onFront: true,
    });
    expect((await pageOf())?.featured).toBe(true);
    expect((await courseOf())?.onFront).toBe(true);
    await sale(false);
    await expect(maker.onFront(world.orgId, live, false)).rejects.toMatchObject(
      { statusCode: 409 }
    );
    await sale(true);
    expect((await open()).onFront).toBe(true);
    await maker.onFront(world.orgId, live, false);
    expect((await open()).onFront).toBe(false);
  });
});

describe('deleted', () => {
  /** One of the world's, with nobody in it and nobody paying. */
  const emptied = async (name: Portal = 'takenDown') => {
    const id = world.portal(name);
    await dropPlansOf(db, [id]);
    await db.delete(entitlements).where(eq(entitlements.courseId, id));
    await db.delete(purchases).where(eq(purchases.courseId, id));
    await db
      .delete(courseEnrollments)
      .where(eq(courseEnrollments.courseId, id));
    return id;
  };

  it('is gone with its page and its stages, and no row is', async () => {
    const id = await emptied();
    await db
      .update(courses)
      .set({ coverImageKey: `courses/${id}/cover/9x6-0f0f0f0f` })
      .where(eq(courses.id, id));
    await remove(id);
    expect(await courseOf(id)).toMatchObject({ deletedAt: expect.any(Date) });
    expect(await refusesWhoPaid(id)).toBe(true);
    expect(changed).toHaveBeenCalledWith([id]);
    expect(await pageOf('takenDown')).toMatchObject({
      deletedAt: expect.any(Date),
    });
    const stages = await db
      .select()
      .from(courseStages)
      .where(eq(courseStages.courseId, id));
    expect(stages.length).toBe(2);
    expect(stages.every(({ deletedAt }) => deletedAt)).toBe(true);
    const ticks = await db
      .select()
      .from(courseTierAccess)
      .where(eq(courseTierAccess.courseId, id));
    expect(ticks.every(({ removedAt }) => removedAt)).toBe(true);
    await expect(open(id)).rejects.toMatchObject({ statusCode: 404 });
    await expect(remove(id)).rejects.toMatchObject({ statusCode: 404 });
    // Its pictures are looked at in a week.
    expect(JSON.stringify(recordForDraft.mock.calls)).toContain(
      `courses/${id}/cover/9x6-0f0f0f0f`
    );
  });

  it('gives its address up, and one it had before', async () => {
    const id = await emptied();
    const was = world.slug('portal-takendown');
    await maker.moveTo(world.orgId, id, 'moved-since');
    await remove(id);
    for (const slug of [was, 'moved-since'])
      expect(await maker.moveTo(world.orgId, live, slug)).toEqual({ slug });
  });

  it('lets go of its pieces, and not of those another portal holds', async () => {
    const id = await emptied();
    await db
      .update(content)
      .set({ courseOnly: true })
      .where(eq(content.organizationId, world.orgId));
    await db
      .delete(courseStages)
      .where(eq(courseStages.id, world.stage('live', 'two')));
    await remove(id);
    const only = async (name: 'followers' | 'paid') =>
      (
        await db
          .select({ only: content.courseOnly })
          .from(content)
          .where(eq(content.id, world.piece(name)))
      )[0]?.only;
    expect(await only('followers')).toBe(false);
    expect(await only('paid')).toBe(true);
  });

  it('is refused while anybody is inside, and says how many', async () => {
    const id = world.portal('takenDown');
    const refused = await remove(id).catch((error) => error);
    expect(refused).toMatchObject({
      statusCode: 409,
      context: {
        // One of the two by the month is kept out by a dispute for now.
        inside: { bought: 3, given: 1, monthly: 2 },
        payers: { monthly: 2, yearly: 0 },
        checkout: false,
      },
    });
    expect((await courseOf(id))?.deletedAt).toBeNull();
  });

  it.each<[string, Partial<typeof courseSubscriptions.$inferInsert>]>([
    ['is late', { status: 'past_due' }],
    ['has paused', { status: 'paused' }],
    ['is about to stop', { status: 'cancelling', cancelAtPeriodEnd: true }],
  ])('is refused for somebody who %s, who can’t even go in', async (_, over) => {
    const id = world.portal('takenDown');
    await db.delete(entitlements).where(eq(entitlements.courseId, id));
    await db.delete(purchases).where(eq(purchases.courseId, id));
    await db
      .delete(courseEnrollments)
      .where(eq(courseEnrollments.courseId, id));
    await db
      .update(courseSubscriptions)
      .set({ status: 'cancelled', endedAt: new Date() })
      .where(eq(courseSubscriptions.courseId, id));
    await db
      .update(courseSubscriptions)
      .set({ ...over, endedAt: null, billingInterval: 'year' })
      .where(eq(courseSubscriptions.id, world.id('monthly monthly takenDown')));
    expect((await open(id)).payers).toEqual({ monthly: 0, yearly: 1 });
    await expect(remove(id)).rejects.toMatchObject({
      context: {
        inside: { bought: 0, given: 0, monthly: 0, members: 0 },
        payers: { monthly: 0, yearly: 1 },
      },
    });
  });

  it('is refused while somebody is paying, and for as long as that can take', async () => {
    const id = await emptied();
    const over = () =>
      db.delete(checkoutSessions).where(eq(checkoutSessions.courseId, id));
    const pays = async (minutes: number, status: string) => {
      await over();
      await db.insert(checkoutSessions).values({
        customerId: world.person('nobody'),
        courseId: id,
        kind: 'purchase',
        amountCents: 4000,
        status,
        expiresAt: new Date(Date.now() + minutes * 60_000),
      });
    };
    for (const minutes of [20, -20]) {
      await pays(minutes, 'open');
      await expect(remove(id)).rejects.toMatchObject({
        context: { checkout: true },
      });
    }
    // Given up long ago; one that was finished has let them in, or was refused.
    await pays(-45, 'open');
    await expect(remove(id)).resolves.toBeUndefined();
    await over();
  });

  it('is refused while a dispute keeps somebody out, who may have it back', async () => {
    const id = await emptied();
    const buyer = world.person('nobody');
    await db.insert(purchases).values({
      customerId: buyer,
      courseId: id,
      organizationId: world.orgId,
      amountPaidCents: 4000,
      organizationFeeCents: 0,
      platformFeeCents: 0,
      creatorPayoutCents: 4000,
      stripePaymentIntentId: `pi_${id}`,
      status: 'completed',
      purchasedAt: new Date(),
      disputedAt: new Date(),
    });
    await expect(remove(id)).rejects.toMatchObject({
      statusCode: 409,
      context: { inside: { bought: 1, members: 0 } },
    });
    await db.delete(purchases).where(eq(purchases.courseId, id));
    // A member who has been in, and whose own payment is in dispute.
    await db.insert(courseEnrollments).values({
      courseId: id,
      userId: world.person('memberDisputed'),
      source: 'tier',
    });
    await expect(remove(id)).rejects.toMatchObject({
      context: { inside: { bought: 0, members: 1 } },
    });
    // Nobody is counted as inside who can't go in.
    expect((await open(id)).inside).toMatchObject({ bought: 0, members: 0 });
    expect((await courseOf(id))?.deletedAt).toBeNull();
  });

  it('takes its pieces before the course, as a membership that goes does', async () => {
    const id = await emptied();
    const [piece] = await db
      .select({ id: stagePractices.contentId })
      .from(stagePractices)
      .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
      .where(eq(courseStages.courseId, id));
    let over = false;
    const came = await meanwhile(
      db,
      (tx) =>
        tx
          .select({ id: content.id })
          .from(content)
          .where(eq(content.id, piece?.id ?? ''))
          .for('no key update'),
      () =>
        remove(id).finally(() => {
          over = true;
        }),
      async (tx) => {
        // It waits for the piece, and holds up nobody who wants the course.
        expect(over).toBe(false);
        await tx
          .select({ id: courses.id })
          .from(courses)
          .where(eq(courses.id, id))
          .for('no key update');
      }
    );
    expect(came).toBeUndefined();
    expect((await courseOf(id))?.deletedAt).toBeInstanceOf(Date);
  });

  it('waits for somebody who is given it at that moment, and is refused', async () => {
    const id = await emptied();
    const refused = await meanwhile(
      db,
      async (tx) => {
        // As a payment does: it holds the course, then writes the right to it.
        await tx
          .select({ id: courses.id })
          .from(courses)
          .where(eq(courses.id, id))
          .for('share');
        await tx.insert(entitlements).values({
          userId: world.person('nobody'),
          organizationId: world.orgId,
          courseId: id,
          source: 'grant',
        });
      },
      () => remove(id)
    );
    expect(refused).toMatchObject({
      statusCode: 409,
      context: { inside: { given: 1 } },
    });
  });

  it('is only its page, for a copy that has nothing of its own yet', async () => {
    const { id } = await journey.duplicateJourneyPage(
      world.orgId,
      me,
      world.id('page live')
    );
    // The first can't go while the copy lives on what it has.
    const first = await emptied('second');
    const copy = await journey.duplicateJourneyPage(
      world.orgId,
      me,
      world.id('page second')
    );
    await expect(remove(first)).rejects.toMatchObject({
      statusCode: 409,
      message: expect.stringContaining('copy'),
    });
    await remove(id);
    await remove(copy.id);
    expect(await courseOf()).toMatchObject({
      status: 'published',
      deletedAt: null,
    });
    await expect(open(id)).rejects.toMatchObject({ statusCode: 404 });
    await remove(first);
    expect((await courseOf(first))?.deletedAt).toBeInstanceOf(Date);
  });
});
