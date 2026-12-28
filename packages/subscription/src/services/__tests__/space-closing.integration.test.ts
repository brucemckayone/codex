/**
 * Closing a space, with a real database and a stand-in for Stripe that keeps
 * its own books (docs/payments/closing-a-space.md).
 *
 * What one plan gets back, and a stop at each of its steps, is
 * space-closing-plan.test.ts. Here: who is on the list, that the space closes
 * only when nothing is left, one that fails, and what is refused meanwhile.
 */
import { randomUUID } from 'node:crypto';
import { AgreementService } from '@codex/agreements';
import {
  agreementProposals,
  checkoutSessions,
  courseSubscriptionPlans,
  courseSubscriptions,
  courses,
  creatorOrganizationAgreements,
  organizationMemberships,
  organizationOwnershipOffers,
  organizations,
  spaceClosingPlans,
  stripeConnectAccounts,
  subscriptions,
  subscriptionTiers,
} from '@codex/database/schema';
import { CheckoutReservations } from '@codex/purchase';
import {
  createMockStripe,
  createMockStripeSubscription,
  createTestConnectAccountInput,
  createTestMoneyDeps,
  createTestOrganizationInput,
  createTestSubscriptionInput,
  createTestTierInput,
  createUniqueSlug,
  seedTestUsers,
  setTestOrganisationPayee,
  setupTestDatabase,
  takeFirst,
  teardownTestDatabase,
  validateDatabaseConnection,
} from '@codex/test-utils';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type Stripe from 'stripe';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { CourseSubscriptionService } from '../course-subscription-service';
import {
  CLOSING_TRIES,
  type SpaceClosingLetter,
  SpaceClosingService,
} from '../space-closing-service';
import { SubscriptionService } from '../subscription-service';

const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);
const seconds = (at: Date) => Math.floor(at.getTime() / 1000);
/** Ten days into a month of thirty: twenty are left, 667 of 1000 pence. */
const MONTH = { start: inDays(-10), end: inDays(20) };

function asMock(fn: unknown): ReturnType<typeof vi.fn> {
  return fn as ReturnType<typeof vi.fn>;
}

interface AtStripe {
  status: string;
  ended_at: number | null;
  canceled_at: number | null;
  invoices: Array<{ id: string; status: string; paid: number }>;
}

describe('Closing a space', () => {
  let db: ReturnType<typeof setupTestDatabase>;
  let ownerId: string;
  let creatorId: string;
  let members: string[];
  let stripe: Stripe;
  let service: SpaceClosingService;
  let plans: SubscriptionService;
  const letters: SpaceClosingLetter[] = [];
  const closed: Array<{ id: string; slug: string }> = [];
  const orgIds: string[] = [];
  const atStripe = new Map<string, AtStripe>();
  const refunds: Array<{ charge: string; amount: number }> = [];
  /** Plans Stripe refuses to end, for as long as they are in here. */
  const stuck = new Set<string>();

  beforeAll(async () => {
    db = setupTestDatabase();
    await validateDatabaseConnection(db);
    const [owner, creator, ...rest] = await seedTestUsers(db, 9);
    if (!owner || !creator) throw new Error('users not seeded');
    ownerId = owner;
    creatorId = creator;
    members = rest;
    // One for each person, whatever they own.
    await db.insert(stripeConnectAccounts).values(
      createTestConnectAccountInput(null, ownerId, {
        chargesEnabled: true,
        payoutsEnabled: true,
        status: 'active',
      })
    );
  });

  beforeEach(() => {
    letters.length = 0;
    closed.length = 0;
    refunds.length = 0;
    atStripe.clear();
    stuck.clear();
    stripe = createMockStripe();
    const planOf = (id: string) => {
      const plan = atStripe.get(id);
      if (!plan) throw new Error(`Stripe has no ${id}`);
      return plan;
    };
    asMock(stripe.subscriptions.retrieve).mockImplementation(
      async (id: string) => ({ id, ...planOf(id), cancellation_details: null })
    );
    asMock(stripe.subscriptions.cancel).mockImplementation(
      async (id: string) => {
        if (stuck.has(id)) throw new Error('Stripe is having a bad day');
        const plan = planOf(id);
        plan.status = 'canceled';
        plan.ended_at = seconds(new Date());
        return { id, ...plan };
      }
    );
    asMock(stripe.invoices.list).mockImplementation(
      async (asked: { subscription: string; status: string }) => ({
        data: planOf(asked.subscription)
          .invoices.filter(({ status }) => status === asked.status)
          .map(({ id, status, paid }) => ({
            id,
            status,
            amount_paid: paid,
            total: 1000,
            starting_balance: 0,
            lines: {
              has_more: false,
              data: [
                {
                  amount: 1000,
                  period: {
                    start: seconds(MONTH.start),
                    end: seconds(MONTH.end),
                  },
                },
              ],
            },
            payments: { data: [{ payment: { charge: `ch_${id}` } }] },
          })),
      })
    );
    Object.assign(stripe.invoices, {
      voidInvoice: vi.fn(async (id: string) => {
        for (const { invoices } of atStripe.values()) {
          for (const bill of invoices) if (bill.id === id) bill.status = 'void';
        }
      }),
    });
    Object.assign(stripe.refunds, {
      list: vi.fn(async () => ({ data: [], has_more: false })),
    });
    asMock(stripe.refunds.create).mockImplementation(
      async (asked: { charge: string; amount: number }) => {
        refunds.push({ charge: asked.charge, amount: asked.amount });
        return { id: 're', status: 'succeeded', amount: asked.amount };
      }
    );

    const obs = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    service = new SpaceClosingService(
      {
        db,
        environment: 'test',
        reservations: new CheckoutReservations(db, stripe, obs),
        agreements: new AgreementService({ db, environment: 'test' }),
        mailer: (letter) => void letters.push(letter),
        onClosed: (space) => void closed.push(space),
      },
      stripe
    );
    plans = new SubscriptionService(
      { db, environment: 'test', ...createTestMoneyDeps() },
      stripe
    );
  });

  afterAll(async () => {
    // Nothing of these may be left for the hourly job's own tests to find.
    if (orgIds.length > 0) {
      await db
        .delete(spaceClosingPlans)
        .where(inArray(spaceClosingPlans.organizationId, orgIds));
    }
    await teardownTestDatabase();
  });

  async function space(name = 'MARROW') {
    const org = takeFirst(
      await db
        .insert(organizations)
        .values(
          createTestOrganizationInput({ name, slug: createUniqueSlug('close') })
        )
        .returning()
    );
    orgIds.push(org.id);
    await setTestOrganisationPayee(db, org.id, ownerId);
    await db
      .insert(organizationMemberships)
      .values({
        organizationId: org.id,
        userId: ownerId,
        role: 'owner',
        status: 'active',
      })
      .onConflictDoNothing();
    const tier = takeFirst(
      await db
        .insert(subscriptionTiers)
        .values(
          createTestTierInput(org.id, {
            name: 'Circle',
            priceMonthly: 1000,
            priceAnnual: 10000,
          })
        )
        .returning()
    );
    return { org, tier };
  }
  type Space = Awaited<ReturnType<typeof space>>;

  function putAtStripe(id: string, status: string) {
    const isDue = status === 'past_due';
    atStripe.set(id, {
      status,
      ended_at: null,
      canceled_at: null,
      invoices:
        status === 'paused'
          ? []
          : [
              {
                id: `in_${id}`,
                status: isDue ? 'open' : 'paid',
                paid: isDue ? 0 : 1000,
              },
            ],
    });
  }

  /** A membership of the n-th member, here and at Stripe. */
  async function membership(
    { org, tier }: Space,
    member: number,
    over: Partial<typeof subscriptions.$inferInsert> = {}
  ) {
    const userId = members[member];
    if (!userId) throw new Error('no such member');
    const stripeSubscriptionId = `sub_close_${randomUUID().slice(0, 12)}`;
    const row = takeFirst(
      await db
        .insert(subscriptions)
        .values(
          createTestSubscriptionInput(userId, org.id, tier.id, {
            stripeSubscriptionId,
            status: 'active',
            // The three shares add up to it: the table insists.
            amountCents: 1000,
            platformFeeCents: 100,
            organizationFeeCents: 90,
            creatorPayoutCents: 810,
            currentPeriodStart: MONTH.start,
            currentPeriodEnd: MONTH.end,
            ...over,
          })
        )
        .returning()
    );
    putAtStripe(
      stripeSubscriptionId,
      row.status === 'cancelling' ? 'active' : row.status
    );
    return row;
  }

  async function portalPlan({ org }: Space, member: number, offSaleAt?: Date) {
    const userId = members[member];
    if (!userId) throw new Error('no such member');
    const course = takeFirst(
      await db
        .insert(courses)
        .values({
          organizationId: org.id,
          creatorId,
          slug: createUniqueSlug('close-portal'),
          title: 'Bone Deep',
          status: 'published',
          offSaleAt,
        })
        .returning()
    );
    const plan = takeFirst(
      await db
        .insert(courseSubscriptionPlans)
        .values({
          courseId: course.id,
          priceMonthly: 1000,
          priceAnnual: 10000,
          stripeProductId: `prod_${randomUUID().slice(0, 8)}`,
          stripePriceMonthlyId: `price_${randomUUID().slice(0, 8)}`,
          stripePriceAnnualId: `price_${randomUUID().slice(0, 8)}`,
        })
        .returning()
    );
    const stripeSubscriptionId = `sub_close_${randomUUID().slice(0, 12)}`;
    const row = takeFirst(
      await db
        .insert(courseSubscriptions)
        .values({
          userId,
          courseId: course.id,
          planId: plan.id,
          // The plan's own copy of its space may be missing; its portal's isn't.
          organizationId: null,
          stripeSubscriptionId,
          stripeCustomerId: 'cus_close',
          status: offSaleAt ? 'cancelling' : 'active',
          cancelAtPeriodEnd: offSaleAt !== undefined,
          billingInterval: 'month',
          currentPeriodStart: MONTH.start,
          currentPeriodEnd: MONTH.end,
          amountCents: 1000,
        })
        .returning()
    );
    putAtStripe(stripeSubscriptionId, 'active');
    return row;
  }

  const spaceNow = async (id: string) =>
    takeFirst(
      await db.select().from(organizations).where(eq(organizations.id, id))
    );
  const linesOf = (id: string) =>
    db
      .select()
      .from(spaceClosingPlans)
      .where(eq(spaceClosingPlans.organizationId, id));
  const start = (org: { id: string }, typedName = 'MARROW') =>
    service.start({ organizationId: org.id, ownerId, typedName });
  const carryOn = (org: { id: string }) =>
    service.carryOn({ organizationId: org.id, limit: 50, budgetMs: 60_000 });

  it('lists the plans that go on, ends and pays back each, and only then is it gone', async () => {
    const here = await space();
    const elsewhere = await space('ELSEWHERE');
    const running = await membership(here, 0);
    const due = await membership(here, 1, { status: 'past_due' });
    const paused = await membership(here, 2, { status: 'paused' });
    const own = await membership(here, 3, {
      status: 'cancelling',
      cancelAtPeriodEnd: true,
    });
    const portal = await portalPlan(here, 0);
    const spaceEnded = await portalPlan(here, 1, inDays(-3));
    // None of these goes on, or is this space's.
    await membership(here, 4, { status: 'cancelled', endedAt: inDays(-1) });
    await membership(here, 5, { status: 'incomplete' });
    const theirs = await membership(elsewhere, 0);
    const portalAtStripe = atStripe.get(spaceEnded.stripeSubscriptionId);
    if (portalAtStripe) portalAtStripe.canceled_at = seconds(inDays(-3)) + 60;

    expect(await start(here.org, '  marrow ')).toEqual({
      plans: 6,
      left: 6,
      held: 0,
    });
    const listed = await linesOf(here.org.id);
    expect(
      listed.map((l) => l.subscriptionId ?? l.courseSubscriptionId).sort()
    ).toEqual(
      [running, due, paused, own, portal, spaceEnded].map(({ id }) => id).sort()
    );
    expect(await spaceNow(here.org.id)).toMatchObject({
      closingAt: expect.any(Date),
      closingByUserId: ownerId,
      deletedAt: null,
    });

    expect(await carryOn(here.org)).toEqual({ done: 6, failed: 0, closed: 1 });

    const said = new Map(
      letters.map(({ data, userId }) => [
        `${members.indexOf(userId)} ${data.planName}`,
        data.moneySentence,
      ])
    );
    expect(said.size).toBe(6);
    expect(said.get('0 Circle')).toContain('£6.67 is being paid back');
    expect(said.get('0 Bone Deep')).toContain('£6.67 is being paid back');
    // The space had set this one to end, and not its member.
    expect(said.get('1 Bone Deep')).toContain('£6.67 is being paid back');
    expect(said.get('1 Circle')).toContain(
      'the payment that was due is dropped'
    );
    expect(said.get('2 Circle')).toBe("You won't be charged again.");
    expect(said.get('3 Circle')).toContain('You had already cancelled');
    expect(refunds.map(({ amount }) => amount)).toEqual([667, 667, 667]);

    expect((await spaceNow(here.org.id)).deletedAt).not.toBeNull();
    expect(closed).toEqual([{ id: here.org.id, slug: here.org.slug }]);
    // Another space, and its member's plan, are as they were.
    expect(atStripe.get(theirs.stripeSubscriptionId)?.status).toBe('active');
    expect((await spaceNow(elsewhere.org.id)).closingAt).toBeNull();
  });

  it('a name that is not its own changes nothing', async () => {
    const here = await space();
    await membership(here, 0);
    await expect(start(here.org, 'MARRO')).rejects.toMatchObject({
      code: 'CONFIRM_NAME_MISMATCH',
      statusCode: 400,
    });
    expect((await spaceNow(here.org.id)).closingAt).toBeNull();
    expect(await linesOf(here.org.id)).toHaveLength(0);
  });

  it('pressed twice: the second goes on with the first', async () => {
    const here = await space();
    await membership(here, 0);
    await start(here.org);
    const { closingAt } = await spaceNow(here.org.id);
    expect(await start(here.org)).toMatchObject({ plans: 1, left: 1 });
    expect((await spaceNow(here.org.id)).closingAt).toEqual(closingAt);
  });

  it('two runs at once share the plans, and each is told once', async () => {
    const here = await space();
    for (let i = 0; i < 6; i++) await membership(here, i);
    await start(here.org);
    const [one, two] = await Promise.all([
      carryOn(here.org),
      carryOn(here.org),
    ]);
    expect(one.done + two.done).toBe(6);
    expect(one.closed + two.closed).toBeLessThanOrEqual(1);
    await carryOn(here.org);
    expect((await spaceNow(here.org.id)).deletedAt).not.toBeNull();
    expect(letters).toHaveLength(6);
    expect(refunds).toHaveLength(6);
  });

  it('one that fails keeps the space open, is held after three tries, and goes once it is let go', async () => {
    const here = await space();
    await membership(here, 0);
    const bad = await membership(here, 1);
    stuck.add(bad.stripeSubscriptionId);
    await start(here.org);

    expect(await carryOn(here.org)).toEqual({ done: 1, failed: 1, closed: 0 });
    // Not again at once: it waits for the next hour.
    expect(await carryOn(here.org)).toEqual({ done: 0, failed: 0, closed: 0 });
    for (let tries = 1; tries < CLOSING_TRIES; tries++) {
      await db
        .update(spaceClosingPlans)
        .set({ claimedUntil: inDays(-1) })
        .where(eq(spaceClosingPlans.subscriptionId, bad.id));
      expect(await carryOn(here.org)).toMatchObject({ failed: 1 });
    }
    expect(await service.read(here.org.id)).toEqual({
      state: 'closing',
      progress: { plans: 2, left: 1, held: 1 },
    });
    await db
      .update(spaceClosingPlans)
      .set({ claimedUntil: inDays(-1) })
      .where(eq(spaceClosingPlans.subscriptionId, bad.id));
    // Held: nobody tries it any more.
    expect(await carryOn(here.org)).toEqual({ done: 0, failed: 0, closed: 0 });

    stuck.clear();
    expect(await service.letGo(here.org.id)).toBe(1);
    expect(await carryOn(here.org)).toEqual({ done: 1, failed: 0, closed: 1 });
    expect(await service.read(here.org.id)).toMatchObject({ state: 'closed' });
  });

  it('with no plans it is gone at once, and what was open in it ends', async () => {
    const here = await space();
    const [creatorPlace, invited] = await db
      .insert(organizationMemberships)
      .values([
        {
          organizationId: here.org.id,
          userId: creatorId,
          role: 'creator',
          status: 'active',
        },
        {
          organizationId: here.org.id,
          userId: members[6] ?? '',
          role: 'creator',
          status: 'invited',
        },
      ])
      .returning();
    const agreement = takeFirst(
      await db
        .insert(creatorOrganizationAgreements)
        .values({
          organizationId: here.org.id,
          creatorId,
          organizationFeePercentage: 5000,
          revenueType: 'subscription',
          status: 'active',
        })
        .returning()
    );
    const proposal = takeFirst(
      await db
        .insert(agreementProposals)
        .values({
          organizationId: here.org.id,
          creatorId: members[6] ?? '',
          revenueType: 'content_purchase',
          roundNumber: 1,
          proposedByUserId: ownerId,
          proposedByRole: 'owner',
          proposedCreatorSharePercent: 7000,
          proposedEffectiveFrom: inDays(1),
          status: 'open',
        })
        .returning()
    );
    const offer = takeFirst(
      await db
        .insert(organizationOwnershipOffers)
        .values({
          organizationId: here.org.id,
          offeredByUserId: ownerId,
          recipientUserId: creatorId,
          status: 'open',
          expiresAt: inDays(7),
        })
        .returning()
    );
    const portal = takeFirst(
      await db
        .insert(courses)
        .values({
          organizationId: here.org.id,
          creatorId,
          slug: createUniqueSlug('close-open-page'),
          title: 'Bone Deep',
          status: 'published',
        })
        .returning()
    );
    const page = {
      customerId: members[0] ?? '',
      amountCents: 1000,
      expiresAt: inDays(1),
      url: 'https://checkout.test/pay',
    };
    const pages = await db
      .insert(checkoutSessions)
      .values([
        {
          ...page,
          kind: 'subscription',
          organizationId: here.org.id,
          stripePriceId: 'price_close',
          stripeSessionId: `cs_close_${randomUUID().slice(0, 12)}`,
        },
        {
          ...page,
          kind: 'purchase',
          courseId: portal.id,
          stripeSessionId: `cs_close_${randomUUID().slice(0, 12)}`,
        },
      ])
      .returning();
    await start(here.org);
    expect(await carryOn(here.org)).toEqual({ done: 0, failed: 0, closed: 1 });

    // Nobody can pay on a page that was still open: here, and at Stripe.
    expect(
      (
        await db
          .select()
          .from(checkoutSessions)
          .where(
            inArray(
              checkoutSessions.id,
              pages.map(({ id }) => id)
            )
          )
      ).map(({ status }) => status)
    ).toEqual(['expired', 'expired']);
    expect(
      asMock(stripe.checkout.sessions.expire)
        .mock.calls.map(([id]) => id)
        .sort()
    ).toEqual(pages.map(({ stripeSessionId }) => stripeSessionId).sort());

    const [ended] = await db
      .select()
      .from(creatorOrganizationAgreements)
      .where(eq(creatorOrganizationAgreements.id, agreement.id));
    // As if its owner had ended it, which is what writes the creator.
    expect(ended).toMatchObject({
      status: 'terminated',
      terminatedByUserId: ownerId,
    });
    const places = await db
      .select()
      .from(organizationMemberships)
      .where(eq(organizationMemberships.organizationId, here.org.id));
    const statusOf = (id?: string) => places.find((p) => p.id === id)?.status;
    expect(statusOf(invited?.id)).toBe('inactive');
    expect(statusOf(creatorPlace?.id)).toBe('active');
    const [answered] = await db
      .select()
      .from(agreementProposals)
      .where(eq(agreementProposals.id, proposal.id));
    expect(answered?.status).toBe('withdrawn');
    const [withdrawn] = await db
      .select()
      .from(organizationOwnershipOffers)
      .where(eq(organizationOwnershipOffers.id, offer.id));
    expect(withdrawn).toMatchObject({
      status: 'withdrawn',
      withdrawnReason: 'owner_cancelled',
    });
  });

  describe('meanwhile', () => {
    it('nothing is joined, changed or taken up again, and cancelling goes on', async () => {
      const here = await space();
      await membership(here, 0);
      await membership(here, 1, {
        status: 'cancelling',
        cancelAtPeriodEnd: true,
      });
      await membership(here, 2, { status: 'paused' });
      await start(here.org);

      const refused = {
        code: 'SPACE_CLOSING',
        statusCode: 409,
        message:
          'MARROW is closing, so nothing can be joined or bought here any more.',
      };
      const [active, ending, paused, nobody] = members;
      if (!active || !ending || !paused || !nobody) throw new Error('members');
      await expect(
        plans.createCheckoutSession(
          nobody,
          here.org.id,
          here.tier.id,
          'month',
          'https://x.test/ok',
          'https://x.test/no'
        )
      ).rejects.toMatchObject(refused);
      await expect(
        plans.previewTierChange(active, here.org.id, here.tier.id, 'year')
      ).rejects.toMatchObject(refused);
      await expect(
        plans.reactivateSubscription(ending, here.org.id)
      ).rejects.toMatchObject(refused);
      await expect(
        plans.resumeSubscription(paused, here.org.id)
      ).rejects.toMatchObject(refused);

      // It changes nothing: they had not cancelled when the space began to close.
      await plans.cancelSubscription(active, here.org.id);
      await db
        .update(subscriptions)
        .set({ cancelAtPeriodEnd: true })
        .where(
          and(
            eq(subscriptions.organizationId, here.org.id),
            eq(subscriptions.userId, active)
          )
        );
      const PAID_BACK =
        'MARROW is closing. Your plan ends by itself, and the days that are left are paid back.';
      expect(await plans.getSubscription(active, here.org.id)).toMatchObject({
        closingNote: PAID_BACK,
      });
      await carryOn(here.org);
      expect(refunds.map(({ amount }) => amount)).toEqual([667]);
      expect(
        letters.find(({ userId }) => userId === active)?.data.moneySentence
      ).toContain('£6.67 is being paid back');
    });

    it('its members read what becomes of their plan, and only then', async () => {
      const here = await space();
      const [active, ending] = members;
      if (!active || !ending) throw new Error('members');
      await membership(here, 0);
      await membership(here, 1, {
        status: 'cancelling',
        cancelAtPeriodEnd: true,
      });
      const mine = async (userId: string) =>
        (await plans.getUserSubscriptions(userId)).find(
          ({ organizationId }) => organizationId === here.org.id
        );
      const before = await plans.getSubscription(active, here.org.id);
      expect(before).not.toHaveProperty('closingNote');
      expect(before).not.toHaveProperty('organization');
      expect(await mine(active)).not.toHaveProperty('closingNote');

      await start(here.org);
      expect((await mine(active))?.closingNote).toContain(
        'the days that are left are paid back'
      );
      expect((await mine(ending))?.closingNote).toContain(
        'You had already cancelled'
      );
      expect((await mine(active))?.organization).not.toHaveProperty(
        'closingAt'
      );
    });

    it("nor a portal's own plan", async () => {
      const here = await space();
      const running = await portalPlan(here, 0);
      const ending = await portalPlan(here, 1);
      await db
        .update(courseSubscriptions)
        .set({ status: 'cancelling', cancelAtPeriodEnd: true })
        .where(eq(courseSubscriptions.id, ending.id));
      const portals = new CourseSubscriptionService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          webAppUrl: 'https://app.test',
        },
        stripe
      );
      const [asked] = (
        await portals.listForUser(ending.userId, {
          page: 1,
          limit: 50,
          organizationId: here.org.id,
        })
      ).items;
      expect(asked).toMatchObject({ canReactivate: true });
      expect(asked).not.toHaveProperty('closingNote');
      await start(here.org);

      const refused = { code: 'SPACE_CLOSING', statusCode: 409 };
      await expect(
        portals.createCheckoutSession(members[2] ?? '', {
          courseId: running.courseId,
          billingInterval: 'month',
          successUrl: 'https://x.test/ok',
          cancelUrl: 'https://x.test/no',
        })
      ).rejects.toMatchObject(refused);
      await expect(
        portals.reactivateForUser(ending.userId, ending.id)
      ).rejects.toMatchObject(refused);
      const [card] = (
        await portals.listForUser(ending.userId, {
          page: 1,
          limit: 50,
          organizationId: here.org.id,
        })
      ).items;
      expect(card).toMatchObject({
        canReactivate: false,
        closingNote: expect.stringContaining('You had already cancelled'),
      });
    });

    it('a plan that is told of too late is ended, and paid back in full', async () => {
      const here = await space();
      await start(here.org);
      const late = createMockStripeSubscription({
        metadata: {
          codex_user_id: members[0],
          codex_organization_id: here.org.id,
          codex_tier_id: here.tier.id,
          codex_env: 'test',
        },
        latest_invoice: 'in_late',
      }) as unknown as Stripe.Subscription;
      atStripe.set(late.id, {
        status: 'active',
        ended_at: null,
        canceled_at: null,
        invoices: [],
      });
      asMock(stripe.invoices.retrieve).mockResolvedValue({
        id: 'in_late',
        status: 'paid',
        amount_paid: 1000,
        total: 1000,
        starting_balance: 0,
        payments: { data: [{ payment: { charge: 'ch_late' } }] },
      });
      asMock(stripe.subscriptions.retrieve).mockImplementation(async () => ({
        ...late,
        ...atStripe.get(late.id),
      }));

      // No welcome.
      expect(await plans.handleSubscriptionCreated(late)).toEqual({});
      expect(atStripe.get(late.id)?.status).toBe('canceled');
      // In full: no amount is named.
      expect(refunds).toEqual([{ charge: 'ch_late', amount: undefined }]);
      expect(await linesOf(here.org.id)).toHaveLength(0);
      const [row] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.stripeSubscriptionId, late.id));
      expect(row).toMatchObject({ status: 'cancelled' });
      expect(row?.endedAt).not.toBeNull();
    });

    it('the end of a plan on the list is told by the space alone', async () => {
      const here = await space();
      const plan = await membership(here, 0);
      await start(here.org);
      await carryOn(here.org);
      const ended = {
        ...createMockStripeSubscription({
          id: plan.stripeSubscriptionId,
          metadata: { codex_tier_id: here.tier.id },
        }),
        status: 'canceled',
        ended_at: seconds(new Date()),
      } as unknown as Stripe.Subscription;
      const handled = await plans.handleSubscriptionDeleted(ended);
      expect(handled).toMatchObject({ orgId: here.org.id });
      expect(handled?.email).toBeUndefined();
      expect(letters).toHaveLength(1);
    });
  });

  it('the forecast counts what would be paid back, and changes nothing', async () => {
    const here = await space();
    await membership(here, 0);
    await membership(here, 1, { status: 'past_due' });
    await membership(here, 2, {
      status: 'cancelling',
      cancelAtPeriodEnd: true,
    });
    await portalPlan(here, 3);
    expect(await service.forecast(here.org.id)).toEqual({
      plans: 4,
      refundCents: 1334,
      // No payout is on record: all of it, rather too much than too little.
      fromEarningsCents: 1334,
    });
    expect(await service.read(here.org.id)).toMatchObject({ state: 'open' });
    const [{ count } = { count: 0 }] = await db
      .select({ count: sql<number>`COUNT(*)::int` })
      .from(spaceClosingPlans)
      .where(eq(spaceClosingPlans.organizationId, here.org.id));
    expect(count).toBe(0);
  });
});
