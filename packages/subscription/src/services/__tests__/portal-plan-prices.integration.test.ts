/**
 * A portal's monthly and yearly price, set by a publish: what is made at Stripe
 * for each change, and that a failure anywhere leaves our row as it was or as it
 * should be, and never naming a price that nobody can buy.
 *
 * Our side is a real database; Stripe is the stand-in of @codex/test-utils.
 */
import {
  courseSubscriptionPlans,
  courses,
  organizations,
  priceChanges,
  subscriptionPriceMoves,
} from '@codex/database/schema';
import { ConflictError } from '@codex/service-errors';
import {
  createUniqueSlug,
  seedTestUsers,
  setupTestDatabase,
  stripeStandIn,
  takeFirst,
  teardownTestDatabase,
} from '@codex/test-utils';
import { eq } from 'drizzle-orm';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { PortalPlanPrices } from '../portal-plan-prices';

const db = setupTestDatabase();
let organizationId: string;
let creatorId: string;
let courseId: string;
let there: ReturnType<typeof stripeStandIn>;
let prices: PortalPlanPrices;

beforeAll(async () => {
  creatorId = takeFirst(await seedTestUsers(db, 1));
  organizationId = takeFirst(
    await db
      .insert(organizations)
      .values({ name: 'Prices', slug: createUniqueSlug('prices') })
      .returning()
  ).id;
});
beforeEach(async () => {
  courseId = takeFirst(
    await db
      .insert(courses)
      .values({
        organizationId,
        creatorId,
        slug: createUniqueSlug('priced'),
        title: 'Quiet water',
      })
      .returning()
  ).id;
  there = stripeStandIn();
  prices = new PortalPlanPrices({
    db,
    stripe: there.stripe,
    environment: 'test',
  });
});
afterEach(async () => {
  vi.useRealTimers();
  // Whatever a publish does, nobody is written down to be told of a new price.
  expect(
    await db
      .select()
      .from(priceChanges)
      .where(eq(priceChanges.organizationId, organizationId))
  ).toEqual([]);
  await db.delete(courses).where(eq(courses.id, courseId));
});
afterAll(async () => {
  await db.delete(organizations).where(eq(organizations.id, organizationId));
  await teardownTestDatabase();
});

type Price = { monthly: number | null; yearly: number | null };
const NONE: Price = { monthly: null, yearly: null };
const FIRST: Price = { monthly: 700, yearly: 7000 };

const row = async () =>
  (
    await db
      .select()
      .from(courseSubscriptionPlans)
      .where(eq(courseSubscriptionPlans.courseId, courseId))
  )[0];
/** What it is sold for by our row, and whether all it names can be bought. */
const sold = async () => {
  const plan = await row();
  if (!plan?.isActive) return NONE;
  expect(there.canBeBought(plan.stripePriceMonthlyId)).toBe(true);
  expect(there.canBeBought(plan.stripePriceAnnualId)).toBe(true);
  const amounts = [plan.stripePriceMonthlyId, plan.stripePriceAnnualId].map(
    (id) => there.prices.get(id ?? '')?.unit_amount
  );
  expect(amounts).toEqual([plan.priceMonthly, plan.priceAnnual]);
  return { monthly: plan.priceMonthly, yearly: plan.priceAnnual };
};
/** As a publish does it. */
const publish = async (next: Price, rev: number) => {
  const change = {
    organizationId,
    courseId,
    title: 'Quiet water',
    next,
    key: `${courseId}/${rev}`,
  };
  const added = await prices.add(change);
  return db.transaction((tx) => prices.write(tx, change, added));
};
/** What is asked of Stripe while it is done. */
const asks = async (work: () => Promise<unknown>) => {
  const from = there.calls.length;
  await work();
  return there.calls.slice(from).sort();
};

describe('what each change makes', () => {
  it('the first price: a product with both, and none told', async () => {
    expect(await publish(FIRST, 1)).toBeNull();
    expect(there.calls.sort()).toEqual([
      'price month',
      'price year',
      'product',
    ]);
    expect(await sold()).toEqual(FIRST);
    const [product] = there.products.values();
    // Its site too: every site of ours that shares an account there reads that.
    const metadata = {
      codex_env: 'test',
      codex_course_id: courseId,
      codex_organization_id: organizationId,
      codex_portal_draft: `${courseId}/1`,
    };
    expect(product).toMatchObject({
      name: 'Quiet water — Subscription',
      metadata,
    });
    for (const price of there.prices.values())
      expect(price).toMatchObject({ metadata });
  });

  it('another month’s: that one price, on the same product', async () => {
    await publish(FIRST, 1);
    const before = await row();
    const next = { ...FIRST, monthly: 800 };
    expect(await asks(() => publish(next, 2))).toEqual(['price month']);
    expect(await sold()).toEqual(next);
    expect(await row()).toMatchObject({
      id: before?.id,
      stripeProductId: before?.stripeProductId,
      stripePriceAnnualId: before?.stripePriceAnnualId,
    });
    // Who pays the old one goes on paying it.
    expect(there.canBeBought(before?.stripePriceMonthlyId ?? null)).toBe(true);
  });

  it('none any more: nothing at Stripe, and the row stays', async () => {
    await publish(FIRST, 1);
    const before = await row();
    expect(await asks(() => publish(NONE, 2))).toEqual([]);
    expect(await sold()).toEqual(NONE);
    expect(await row()).toMatchObject({
      id: before?.id,
      priceMonthly: 700,
      stripePriceMonthlyId: before?.stripePriceMonthlyId,
    });
  });

  it('none, where there never was one: nothing at all', async () => {
    expect(await asks(() => publish(NONE, 1))).toEqual([]);
    expect(await row()).toBeUndefined();
  });

  it('the same again: its own prices, also where today’s builder put it away', async () => {
    await publish(FIRST, 1);
    const before = await row();
    await publish(NONE, 2);
    // What `deactivatePlan` does there.
    await there.stripe.products.update(before?.stripeProductId ?? '', {
      active: false,
    });
    expect(await asks(() => publish(FIRST, 3))).toEqual(['product on']);
    expect(await sold()).toEqual(FIRST);
    expect(await row()).toMatchObject({
      stripePriceMonthlyId: before?.stripePriceMonthlyId,
      stripePriceAnnualId: before?.stripePriceAnnualId,
    });
  });

  it('changed and changed back: a new one, never the old one again', async () => {
    await publish(FIRST, 1);
    const before = await row();
    await publish({ ...FIRST, monthly: 800 }, 2);
    await publish(FIRST, 3);
    expect(await sold()).toEqual(FIRST);
    expect((await row())?.stripePriceMonthlyId).not.toBe(
      before?.stripePriceMonthlyId
    );
  });
});

describe('the same press', () => {
  it('twice at once makes one set of prices', async () => {
    const change = {
      organizationId,
      courseId,
      title: 'Quiet water',
      next: FIRST,
      key: `${courseId}/1`,
    };
    const [one, two] = await Promise.all([
      prices.add(change),
      prices.add(change),
    ]);
    expect(one).toEqual(two);
    expect(there.prices.size).toBe(2);
    expect(there.products.size).toBe(1);
  });

  it('on either side of the hour makes two, and the row names its own', async () => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-03-01T09:59:59Z'),
    });
    const change = {
      organizationId,
      courseId,
      title: 'Quiet water',
      next: FIRST,
      key: `${courseId}/1`,
    };
    const early = await prices.add(change);
    vi.setSystemTime(new Date('2026-03-01T10:00:01Z'));
    const late = await prices.add(change);
    vi.useRealTimers();
    expect(late?.stripePriceMonthlyId).not.toBe(early?.stripePriceMonthlyId);
    await db.transaction((tx) => prices.write(tx, change, early));
    expect(await sold()).toEqual(FIRST);
    expect((await row())?.stripePriceMonthlyId).toBe(
      early?.stripePriceMonthlyId
    );
    // The other finds a row it didn't start from.
    await expect(
      db.transaction((tx) => prices.write(tx, change, late))
    ).rejects.toBeInstanceOf(ConflictError);
    expect((await row())?.stripePriceMonthlyId).toBe(
      early?.stripePriceMonthlyId
    );
  });

  it('is not held up for longer than the hour by a failure Stripe keeps', async () => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-03-01T09:10:00Z'),
    });
    there.fail(1, 'broken');
    await expect(publish(FIRST, 1)).rejects.toThrow('it broke there');
    there.works();
    await expect(publish(FIRST, 1)).rejects.toThrow('it broke there');
    vi.setSystemTime(new Date('2026-03-01T10:00:01Z'));
    await publish(FIRST, 1);
    vi.useRealTimers();
    expect(await sold()).toEqual(FIRST);
  });
});

describe('a failure', () => {
  /** What was there, what is wanted, and how many calls that takes. */
  const CASES: [string, Price | null, Price, number][] = [
    ['the first price', null, FIRST, 3],
    ['another month’s', FIRST, { ...FIRST, monthly: 800 }, 1],
    ['both others', FIRST, { monthly: 800, yearly: 8000 }, 2],
    ['the same again', NONE, FIRST, 1],
    ['another after none', NONE, { monthly: 800, yearly: 8000 }, 3],
  ];
  const all = CASES.flatMap(([name, had, next, calls]) =>
    Array.from({ length: calls }, (_, i) => i + 1).flatMap((call) =>
      (['refused', 'lost before', 'lost after', 'broken'] as const).map(
        (how) => ({ name, had, next, call, how })
      )
    )
  );

  it.each(
    all
  )('of call $call ($how) for $name changes nothing here, and the next press goes', async ({
    had,
    next,
    call,
    how,
  }) => {
    if (had) await publish(FIRST, 1);
    if (had === NONE) await publish(NONE, 2);
    const before = await row();
    there.fail(call, how);
    await expect(publish(next, 3)).rejects.toThrow();
    there.works();
    expect(await row()).toEqual(before);
    expect(await sold()).toEqual(had ?? NONE);
    // A stored failure is over within the hour.
    if (how === 'broken')
      vi.useFakeTimers({
        toFake: ['Date'],
        now: new Date(Date.now() + 3_600_000),
      });
    await publish(next, 3);
    vi.useRealTimers();
    expect(await sold()).toEqual(next);
  });

  it('of our own, after the prices are made, leaves the row as it was', async () => {
    await publish(FIRST, 1);
    const before = await row();
    const change = {
      organizationId,
      courseId,
      title: 'Quiet water',
      next: { ...FIRST, monthly: 800 },
      key: `${courseId}/2`,
    };
    const added = await prices.add(change);
    await expect(
      db.transaction(async (tx) => {
        await prices.write(tx, change, added);
        throw new Error('something after it');
      })
    ).rejects.toThrow('something after it');
    expect(await row()).toEqual(before);
    expect(await sold()).toEqual(FIRST);
  });

  it('is what a price set by today’s builder in between comes to', async () => {
    const change = {
      organizationId,
      courseId,
      title: 'Quiet water',
      next: FIRST,
      key: `${courseId}/1`,
    };
    const added = await prices.add(change);
    await db.insert(courseSubscriptionPlans).values({
      courseId,
      priceMonthly: 900,
      priceAnnual: 9000,
      stripeProductId: 'prod_theirs',
      stripePriceMonthlyId: 'price_theirs_month',
      stripePriceAnnualId: 'price_theirs_year',
    });
    await expect(
      db.transaction((tx) => prices.write(tx, change, added))
    ).rejects.toBeInstanceOf(ConflictError);
    expect(await row()).toMatchObject({ priceMonthly: 900 });
  });

  it.each([
    'stripePriceMonthlyId',
    'stripePriceAnnualId',
  ] as const)('is what another %s alone comes to', async (which) => {
    await publish(FIRST, 1);
    const change = {
      organizationId,
      courseId,
      title: 'Quiet water',
      next: { monthly: 800, yearly: 8000 },
      key: `${courseId}/2`,
    };
    const added = await prices.add(change);
    await db
      .update(courseSubscriptionPlans)
      .set({ [which]: 'price_theirs' })
      .where(eq(courseSubscriptionPlans.courseId, courseId));
    await expect(
      db.transaction((tx) => prices.write(tx, change, added))
    ).rejects.toBeInstanceOf(ConflictError);
    expect(await row()).toMatchObject({
      priceMonthly: 700,
      [which]: 'price_theirs',
    });
  });
});

it('writes nobody down to be moved', async () => {
  await publish(FIRST, 1);
  await publish({ monthly: 800, yearly: 8000 }, 2);
  await publish(NONE, 3);
  const moves = await db.select().from(subscriptionPriceMoves);
  expect(
    moves.filter((move) => JSON.stringify(move).includes(courseId))
  ).toEqual([]);
});
