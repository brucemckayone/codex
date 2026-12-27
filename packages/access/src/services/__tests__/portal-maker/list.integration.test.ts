/**
 * The portal maker's list: every portal of a space with what it is now, what
 * waits, and what it wants next; and what each brought in.
 */
import {
  courseSubscriptions,
  courses,
  landingPages,
  mediaItems,
  payouts,
  portalDrafts,
  refunds,
  subscriptionTiers,
} from '@codex/database/schema';
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import {
  dropPlansOf,
  PEOPLE,
  PORTALS,
  type Portal,
  type PortalReadersWorld,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { eq, like } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ContentAccessService } from '../../ContentAccessService';
import { CourseJourneyService } from '../../course-journey-service';
import {
  docOf,
  makerIs,
  makerOn,
  PICTURES,
  stageOf,
} from '../helpers/portal-maker';

const db = setupTestDatabase();
const maker = makerOn(db);
let world: PortalReadersWorld;

beforeEach(async () => {
  world = await portalReadersWorld(db, 'maker-list');
}, 60_000);
afterEach(() => world.clear());
afterAll(teardownTestDatabase);

const list = async (page = 1, limit = 50) =>
  maker.list(world.orgId, { page, limit }, PICTURES);
const row = async (id: string) => {
  const found = (await list()).items.find((item) => item.id === id);
  if (!found) throw new Error('not in the list');
  return found;
};
const portal = (name: Portal) => row(world.portal(name));
const duplicate = async (name: Portal) =>
  (
    await new CourseJourneyService({
      db,
      environment: 'test',
      offers: undefined,
    }).duplicateJourneyPage(
      world.orgId,
      world.person('creator'),
      world.id(`page ${name}`)
    )
  ).id;

it('has every portal that was not deleted, whatever its state', async () => {
  // Written by nobody yet, as a page that was only ever begun is.
  await db
    .update(landingPages)
    .set({ publishedAt: null })
    .where(eq(landingPages.id, world.id('page neverOut')));
  const { items, total } = await list();
  expect(total).toBe(PORTALS.length - 1);
  expect(
    Object.fromEntries(
      items.map(({ id, state, pageUp }) => [world.written(id), [state, pageUp]])
    )
  ).toEqual({
    '<portal live>': ['live', true],
    '<portal second>': ['live', true],
    '<portal empty>': ['live', true],
    '<portal takenDown>': ['off', false],
    '<portal creatorLeft>': ['off', false],
    '<portal neverOut>': ['draft', false],
  });
});

it('says of a portal what people have, and how many changes wait', async () => {
  await db.insert(portalDrafts).values({
    courseId: world.portal('live'),
    organizationId: world.orgId,
    doc: docOf({ title: 'Another name', line: 'Another line' }),
    rev: 3,
    changes: 2,
  });
  expect(await portal('live')).toMatchObject({
    title: 'portal live',
    line: 'The line of live',
    // The deleted piece has left the path; the written one counts a minute.
    minutes: [19, 38, 45],
    practices: 12,
    changes: 2,
    // Of what is being written: the draft holds nothing and sells nothing, and
    // what people pay by the month can't be taken away from here yet.
    needs: ['practice', 'way_in', 'plan'],
  });
  // A length nobody knows makes its stage's unknown.
  await db
    .update(mediaItems)
    .set({ deletedAt: new Date() })
    .where(eq(mediaItems.id, world.id('media team')));
  expect((await portal('live')).minutes).toEqual([19, null, 45]);
  expect(await portal('takenDown')).toMatchObject({
    minutes: [24, null],
    practices: 3,
    changes: 0,
    needs: ['payouts'],
  });
});

it('says of one nobody has seen what is being written', async () => {
  const { id } = await maker.make(world.orgId, world.person('team'), {
    title: 'Bone deep',
  });
  await maker.save(world.orgId, id, world.person('team'), {
    rev: 1,
    changes: 4,
    doc: docOf({
      title: 'Bone deeper',
      line: 'Begin here',
      cover: { key: `courses/${id}/cover/9x6-a`, w: 9, h: 6, drawn: null },
      stages: [stageOf(world.id('new stage'), [world.piece('paid')])],
      price: { once: 900, monthly: null, yearly: null, memberships: [] },
    }),
  });
  const { items } = await list();
  expect(items[0]).toMatchObject({
    id,
    slug: 'bone-deep',
    title: 'Bone deeper',
    line: 'Begin here',
    cover: `${PICTURES}/courses/${id}/cover/9x6-a/md.webp`,
    state: 'draft',
    pageUp: false,
    minutes: [6],
    practices: 1,
    inside: 0,
    needs: ['payouts'],
  });
});

it('puts the last written first, a page at a time', async () => {
  await maker.save(
    world.orgId,
    world.portal('takenDown'),
    world.person('team'),
    { rev: 0, changes: 1, doc: docOf() }
  );
  await db
    .update(courses)
    .set({ lede: 'Changed' })
    .where(eq(courses.id, world.portal('second')));
  const { items } = await list();
  expect(world.written(items.slice(0, 2).map(({ id }) => id))).toEqual([
    '<portal second>',
    '<portal takenDown>',
  ]);
  const second = await list(2, 4);
  expect(second.total).toBe(items.length);
  expect(second.items.map(({ id }) => id)).toEqual(
    items.slice(4).map(({ id }) => id)
  );
});

it('counts as inside whoever can open it, and has gone in', async () => {
  const access = new ContentAccessService({
    db,
    environment: 'test',
    r2: { generateSignedUrl: vi.fn(), getObjectText: vi.fn() },
    contentApiBaseUrl: 'https://api.test',
    hlsTokenSecret: 'test-worker-shared-secret',
    r2PublicUrlBase: PICTURES,
    purchaseService: { verifyPurchase: vi.fn() },
  } as unknown as ConstructorParameters<typeof ContentAccessService>[0]);
  for (const name of ['live', 'second', 'takenDown', 'creatorLeft'] as const) {
    const can = await Promise.all(
      PEOPLE.map(async (person) =>
        (await access.canEnterCourse(world.person(person), world.portal(name)))
          ? person
          : null
      )
    );
    // Those who make it come in by their work, and one member never looked.
    const inside = can.filter(
      (person) => person && !['creator', 'team', 'memberNotIn'].includes(person)
    );
    expect(inside.length, name).toBeGreaterThan(3);
    expect((await portal(name)).inside, name).toBe(inside.length);
  }
});

it('a second page of a course is a portal of its own, with nobody in', async () => {
  const copy = await duplicate('live');
  expect(await row(copy)).toMatchObject({
    state: 'draft',
    inside: 0,
    practices: 12,
    needs: ['way_in'],
  });
  // The course's own page is still the portal it was.
  expect((await portal('live')).inside).toBeGreaterThan(0);
});

it('says of a price that somebody pays whether it can be another', async () => {
  const id = world.portal('live');
  const ready = makerOn(db, { plansReady: true });
  const wants = async (price: Partial<ReturnType<typeof docOf>['price']>) => {
    const { rev } = await maker.open(
      world.orgId,
      id,
      world.person('team'),
      PICTURES
    );
    await maker.save(world.orgId, id, world.person('team'), {
      rev,
      changes: 1,
      doc: docOf({
        stages: [stageOf(world.id('new stage'), [world.piece('paid')])],
        price: {
          once: 900,
          monthly: 700,
          yearly: 7000,
          memberships: [],
          ...price,
        },
      }),
    });
    const { items } = await ready.list(
      world.orgId,
      { page: 1, limit: 50 },
      PICTURES
    );
    return items.find((item) => item.id === id)?.needs;
  };
  expect(await wants({ monthly: 800 })).toEqual(['plan', 'payouts']);
  expect(await wants({ yearly: 8000 })).toEqual(['payouts']);
  expect(await wants({ monthly: null, yearly: null })).toEqual(['payouts']);
});

it('says first that whoever made it has left', async () => {
  await makerIs(db, world, { status: 'inactive' });
  expect((await portal('live')).needs).toEqual([
    'maker_left',
    // They own this space as well.
    'payouts_space',
  ]);
  await makerIs(db, world, { status: 'active', role: 'owner' });
  expect((await portal('live')).needs).toEqual(['payouts']);
});

it('a membership that is hidden is no way in', async () => {
  const id = world.portal('takenDown');
  await dropPlansOf(db, [id]);
  await maker.save(world.orgId, id, world.person('team'), {
    rev: 0,
    changes: 1,
    doc: docOf({
      stages: [stageOf(world.id('new stage'), [world.piece('paid')])],
      price: {
        once: null,
        monthly: null,
        yearly: null,
        memberships: [world.tierAll],
      },
    }),
  });
  expect((await row(id)).needs).toEqual(['payouts']);
  await db
    .update(subscriptionTiers)
    .set({ isActive: false })
    .where(eq(subscriptionTiers.id, world.tierAll));
  expect((await row(id)).needs).toEqual(['way_in']);
});

it('adds up what each brought in, and who pays by the month', async () => {
  const copy = await duplicate('live');
  const all = await maker.earnings(world.orgId, 'all');
  expect(all.map(({ id }) => id)).not.toContain(copy);
  expect(all.find(({ id }) => id === world.portal('live'))).toEqual({
    id: world.portal('live'),
    // Three bought it. The fourth had their money back.
    pence: 12_000,
    payments: 3,
    monthly: 2,
  });
  const week = await maker.earnings(world.orgId, '7d');
  expect(week.every(({ pence }) => pence === 0)).toBe(true);
});

it.each([
  ['is ending', { cancelAtPeriodEnd: true }, 1],
  ['is paused', { status: 'paused' }, 1],
  ['is late', { status: 'past_due' }, 2],
] as const)('counts who pays by the month: one who %s', async (_, over, monthly) => {
  await db
    .update(courseSubscriptions)
    .set(over)
    .where(eq(courseSubscriptions.id, world.id('monthly monthly live')));
  const all = await maker.earnings(world.orgId, 'all');
  expect(all.find(({ id }) => id === world.portal('live'))).toMatchObject({
    monthly,
  });
});

it('says what people paid before any fee, less what went back', async () => {
  const live = world.portal('live');
  const start = await maker.earnings(world.orgId, 'all');
  const before = start.find(({ id }) => id === live)?.pence ?? 0;
  const paid = async () =>
    (await maker.earnings(world.orgId, 'all')).find(({ id }) => id === live);
  const refund = (charge: string, amountCents: number, status = 'succeeded') =>
    db.insert(refunds).values({
      stripeRefundId: world.slug(`re-${charge}-${amountCents}-${status}`),
      stripeChargeId: world.slug(charge),
      purchaseId: charge === 'ch-once' ? once : null,
      amountCents,
      currency: 'gbp',
      status: status as 'succeeded',
      stripeCreatedAt: new Date(),
    });
  const once = world.id('purchase bought live');
  const share = (charge: string, amountCents: number, over = {}) => ({
    organizationId: world.orgId,
    userId: world.person('creator'),
    courseSubscriptionId: world.id('monthly monthly live'),
    stripeChargeId: world.slug(charge),
    amountCents,
    payoutType: 'creator_payout',
    status: 'paid',
    resolvedAt: new Date(),
    stripeTransferId: world.slug(`tr-${charge}-${amountCents}`),
    sourceType: 'subscription',
    ...over,
  });
  try {
    // One month: ours, the space's, and the creator's, which couldn't be sent.
    await db.insert(payouts).values([
      share('ch-1', 70, { payoutType: 'platform_fee', userId: null }),
      share('ch-1', 95, { payoutType: 'organization_fee' }),
      share('ch-1', 535, {
        status: 'failed',
        reason: 'transfer_failed',
        resolvedAt: null,
        stripeTransferId: null,
      }),
      share('ch-2', 700),
    ]);
    expect(await paid()).toMatchObject({ pence: before + 1400, payments: 5 });
    // One month given back whole, and part of the other.
    await refund('ch-2', 700);
    await refund('ch-1', 200);
    expect(await paid()).toMatchObject({ pence: before + 500, payments: 4 });
    // A refund that failed gave nobody anything.
    await refund('ch-1', 300, 'failed');
    expect(await paid()).toMatchObject({ pence: before + 500 });
    // Part of what was paid once.
    await refund('ch-once', 1500);
    expect(await paid()).toMatchObject({ pence: before - 1000, payments: 4 });
    // The people inside are asked the same.
    expect((await maker.people(world.orgId, live, 'all')).earned).toBe(
      before - 1000
    );
  } finally {
    await db
      .delete(refunds)
      .where(like(refunds.stripeChargeId, world.slug('ch-%')));
    await db.delete(payouts).where(eq(payouts.organizationId, world.orgId));
  }
});

it('knows no other space', async () => {
  const other = await portalReadersWorld(db, 'maker-list-other');
  try {
    const { items } = await list();
    expect(items.map(({ id }) => id)).not.toContain(other.portal('live'));
    const { organizationId } = { organizationId: world.orgId };
    const theirs = other.portal('live');
    const me = world.person('creator');
    const save = { rev: 0, changes: 0, doc: docOf() };
    for (const [name, ask] of Object.entries({
      open: () => maker.open(organizationId, theirs, me, PICTURES),
      save: () => maker.save(organizationId, theirs, me, save),
      discard: () => maker.discard(organizationId, theirs, me, 0, PICTURES),
      moveTo: () => maker.moveTo(organizationId, theirs, 'mine-now'),
      people: () => maker.people(organizationId, theirs, 'all'),
      spotFor: () => maker.spotFor(organizationId, theirs, { for: 'cover' }),
      byPage: () =>
        maker.open(organizationId, other.id('page live'), me, PICTURES),
    })) {
      await expect(ask(), name).rejects.toMatchObject({ statusCode: 404 });
    }
  } finally {
    await other.clear();
  }
});
