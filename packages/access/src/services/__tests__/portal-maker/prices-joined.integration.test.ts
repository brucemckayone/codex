/**
 * A publish that sets a monthly and a yearly price, with both halves as they are:
 * the maker, and what sets such prices (`PortalPlanPrices`), against a Stripe
 * that is made up. Each half is tried alone beside its own code. What is asked
 * here is what neither can say by itself: that the price a portal is live with
 * can be paid, and that a publish which failed left nothing behind.
 */
import {
  checkoutSessions,
  courseSubscriptionPlans,
  courses,
  landingPages,
  portalDrafts,
  priceChanges,
  stripeConnectAccounts,
  subscriptionPriceMoves,
} from '@codex/database/schema';
import type { OrphanedFileService } from '@codex/image-processing';
import type { PortalDoc } from '@codex/shared-types';
import {
  CourseSubscriptionService,
  PortalPlanPrices,
} from '@codex/subscription';
import {
  createTestMoneyDeps,
  type Database,
  setupTestDatabase,
  stripeStandIn,
  teardownTestDatabase,
} from '@codex/test-utils';
import {
  dropPlansOf,
  type PortalReadersWorld,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { eq } from 'drizzle-orm';
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { PortalNotPublishedError } from '../../../errors';
import {
  canBePaid,
  dbWith,
  docOf,
  makerOn,
  meanwhile,
  PICTURES,
  stageOf,
  stopsAt,
} from '../helpers/portal-maker';

type Price = Pick<PortalDoc['price'], 'monthly' | 'yearly'>;
const FIRST: Price = { monthly: 900, yearly: 9000 };
const NONE: Price = { monthly: null, yearly: null };

const db = setupTestDatabase();
const orphanedFileService = {
  recordForDraft: async () => undefined,
  waitOutDraft: async () => undefined,
} as unknown as OrphanedFileService;
let world: PortalReadersWorld;
let me: string;
let live: string;
let there: ReturnType<typeof stripeStandIn>;

/** The maker on this database, with prices that are set at the made-up Stripe. */
const on = (its: Database = db) =>
  makerOn(its, {
    orphanedFileService,
    plans: new PortalPlanPrices({
      db,
      stripe: there.stripe,
      environment: 'test',
    }),
  });

beforeEach(async () => {
  world = await portalReadersWorld(db, 'prices-joined');
  me = world.person('team');
  live = world.portal('live');
  there = stripeStandIn();
  await canBePaid(db, world.person('creator'), world.orgId);
  // Never sold by the month or the year, and nobody pays it so.
  await dropPlansOf(db, [live]);
}, 60_000);
afterEach(async () => {
  vi.useRealTimers();
  // Of whatever was published here, nobody has to be told, nor moved.
  expect(
    await db
      .select({ id: priceChanges.id })
      .from(priceChanges)
      .where(eq(priceChanges.organizationId, world.orgId))
  ).toEqual([]);
  expect(
    await db
      .select({ id: subscriptionPriceMoves.id })
      .from(subscriptionPriceMoves)
      .innerJoin(
        priceChanges,
        eq(priceChanges.id, subscriptionPriceMoves.priceChangeId)
      )
      .where(eq(priceChanges.organizationId, world.orgId))
  ).toEqual([]);
  await db.delete(checkoutSessions).where(eq(checkoutSessions.courseId, live));
  await db
    .delete(stripeConnectAccounts)
    .where(eq(stripeConnectAccounts.userId, world.person('creator')));
  await world.clear();
});
afterAll(teardownTestDatabase);

const open = () => on().open(world.orgId, live, me, PICTURES);
const save = async (price: Price) => {
  const { rev, liveRev } = await open();
  const doc = docOf({
    stages: [stageOf(world.stage('live', 'one'), [world.piece('paid')])],
    price: { once: 4000, memberships: [], ...price },
  });
  const saved = await on().save(world.orgId, live, me, {
    rev,
    doc,
    changes: 1,
  });
  return { rev: saved.rev, liveRev };
};
type Asked = Awaited<ReturnType<typeof save>>;
const press = (asked: Asked, maker = on()) =>
  maker.publish(world.orgId, live, me, asked);
const goLive = async (price: Price) => press(await save(price));

const planOf = async () => {
  const plans = await db
    .select()
    .from(courseSubscriptionPlans)
    .where(eq(courseSubscriptionPlans.courseId, live));
  expect(plans.length).toBeLessThan(2);
  return plans[0];
};
/** What a publish writes, as far as a price has to do with it. */
const rows = async () => ({
  plan: await planOf(),
  course: await db.select().from(courses).where(eq(courses.id, live)),
  page: await db
    .select()
    .from(landingPages)
    .where(eq(landingPages.subjectId, live)),
  draft: await db
    .select()
    .from(portalDrafts)
    .where(eq(portalDrafts.courseId, live)),
});

/** Somebody who begins to pay for it, as they do on its page. */
const checkout = (billingInterval: 'month' | 'year') =>
  new CourseSubscriptionService(
    {
      db,
      environment: 'test',
      ...createTestMoneyDeps(),
      offers: undefined,
      webAppUrl: 'https://app.test',
    },
    there.stripe
  ).createCheckoutSession(world.person('nobody'), {
    courseId: live,
    billingInterval,
    successUrl: 'https://shop.test/yes',
    cancelUrl: 'https://shop.test/no',
  });
/** What they are asked to pay there. */
const asksFor = async (billingInterval: 'month' | 'year') => {
  const { sessionId } = await checkout(billingInterval);
  const price = there.prices.get(there.sessions.get(sessionId)?.price ?? '');
  await db.delete(checkoutSessions).where(eq(checkoutSessions.courseId, live));
  return [price?.unit_amount, price?.recurring.interval];
};
const isSoldAt = async ({ monthly, yearly }: Price) => {
  expect((await open()).live?.price).toMatchObject({ monthly, yearly });
  expect(await asksFor('month')).toEqual([monthly, 'month']);
  expect(await asksFor('year')).toEqual([yearly, 'year']);
};

it('what it is live with is what somebody is asked to pay', async () => {
  await goLive(FIRST);
  await isSoldAt(FIRST);
  const first = await planOf();

  await goLive({ ...FIRST, yearly: 8000 });
  await isSoldAt({ ...FIRST, yearly: 8000 });
  const second = await planOf();
  expect(second).toMatchObject({
    id: first?.id,
    stripeProductId: first?.stripeProductId,
    stripePriceMonthlyId: first?.stripePriceMonthlyId,
  });
  // Who pays the old one goes on paying it.
  expect(there.canBeBought(first?.stripePriceAnnualId ?? null)).toBe(true);

  await goLive(NONE);
  expect((await open()).live?.price).toMatchObject(NONE);
  await expect(checkout('month')).rejects.toMatchObject({ statusCode: 404 });

  // Put back as it was, it is the same one again.
  const made = there.prices.size;
  await goLive({ ...FIRST, yearly: 8000 });
  await isSoldAt({ ...FIRST, yearly: 8000 });
  expect(there.prices.size).toBe(made);
});

it.each([
  'refused',
  'lost before',
  'lost after',
  'broken',
] as const)('a call that is %s there changes nothing here, and the next press goes', async (how) => {
  const asked = await save(FIRST);
  const before = await rows();
  vi.useFakeTimers({ toFake: ['Date'] });
  // The keys are the hour's: within it, what was made is given again.
  const anHourOn = () => vi.setSystemTime(Date.now() + 3_600_000);
  for (const call of [1, 2, 3]) {
    anHourOn();
    there.fail(call, how);
    await expect(press(asked), `call ${call}`).rejects.toBeInstanceOf(
      PortalNotPublishedError
    );
    there.works();
    expect(await rows(), `call ${call}`).toEqual(before);
  }
  // What Stripe keeps of a failure is over within the hour. The others are at once.
  if (how === 'broken') anHourOn();
  await press(asked);
  await isSoldAt(FIRST);
});

it('a write of ours that fails takes the price back with all the rest', async () => {
  const asked = await save(FIRST);
  const before = await rows();
  let stops = 0;
  for (let n = 1; ; n++) {
    const count = { writes: 0 };
    const went = await press(asked, on(stopsAt(db, n, count))).catch(
      (error) => error
    );
    if (count.writes < n) break;
    stops += 1;
    expect(went, `stopped at ${n}`).toBeInstanceOf(PortalNotPublishedError);
    expect(await rows(), `stopped at ${n}`).toEqual(before);
  }
  // The plan's row is one of them, and not the last.
  expect(stops).toBeGreaterThan(3);
  await isSoldAt(FIRST);
  // However often it was pressed.
  expect([there.products.size, there.prices.size]).toEqual([1, 2]);
});

it('pressed twice at one moment it is live, with one set of prices', async () => {
  const asked = await save(FIRST);
  const second = await meanwhile(
    db,
    (tx) => press(asked, on(dbWith(db, (work) => work(tx)))),
    () => press(asked)
  );
  expect(second).toEqual({ notice: null });
  await isSoldAt(FIRST);
  expect([there.products.size, there.prices.size]).toEqual([1, 2]);
});

describe('somebody who begins to pay', () => {
  beforeEach(async () => {
    await goLive(FIRST);
  });

  it('before it is pressed holds the price they were shown, and only that', async () => {
    await checkout('month');
    const calls = there.calls.length;
    await expect(goLive({ ...FIRST, monthly: 800 })).rejects.toMatchObject({
      context: { needs: ['plan_checkout'] },
    });
    // Refused before anything was made there.
    expect(there.calls.length).toBe(calls);
    await goLive({ ...FIRST, yearly: 8000 });
    expect([...there.sessions.values()].map((s) => s.status)).toEqual(['open']);
  });

  it('while it is under way isn’t sent to pay the old price', async () => {
    const asked = await save({ ...FIRST, monthly: 800 });
    const came = await meanwhile(
      db,
      (tx) => press(asked, on(dbWith(db, (work) => work(tx)))),
      () => checkout('month')
    );
    expect(came).toMatchObject({ context: { code: 'COURSE_PRICE_CHANGED' } });
    expect(there.sessions.size).toBe(0);
    // And they stand in nobody's way: they come again, and it can be changed.
    await isSoldAt({ ...FIRST, monthly: 800 });
    await goLive({ ...FIRST, monthly: 850 });
  });
});
