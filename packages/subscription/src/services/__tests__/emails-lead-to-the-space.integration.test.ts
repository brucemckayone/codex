/**
 * Every email about a membership or a portal's own plan leads to the space it
 * is of, and never to the platform.
 *
 * Each is made by the handler that sends it, from two spaces, and every address
 * in what it hands over is read. An email added to either service belongs in
 * `EMAILS` below; the last test fails for one that is not.
 *
 * The price notice is the hourly step's (`price-moves-sweep`), whose own test
 * pins its address; its words are here from two spaces too.
 *
 * Real DB, mocked Stripe. Every row hangs off this file's own spaces and users.
 */

import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as schema from '@codex/database/schema';
import {
  createMockStripe,
  createMockStripeInvoice,
  createMockStripeSubscription,
  createTestConnectAccountInput,
  createTestMoneyDeps,
  createTestOrganizationInput,
  createTestTierInput,
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setTestOrganisationPayee,
  setupTestDatabase,
  takeFirst,
  teardownTestDatabase,
} from '@codex/test-utils';
import { inArray } from 'drizzle-orm';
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
import {
  COURSE_SUBSCRIPTION_METADATA_TYPE,
  CourseSubscriptionService,
} from '../course-subscription-service';
import { priceNoticeData } from '../price-notice';
import { SubscriptionService } from '../subscription-service';

const DAY = 86_400;
const PLATFORM = 'http://lvh.me:3000';
/** What a service hands to whoever sends it. */
interface Email {
  templateName: string;
  data: Record<string, unknown>;
}

interface Space {
  id: string;
  slug: string;
  origin: string;
  tierId: string;
  course: { id: string; slug: string; planId: string; priceId: string };
}

describe('emails about something of a space', () => {
  let db: Database;
  let stripe: Stripe;
  let memberships: SubscriptionService;
  let portals: CourseSubscriptionService;
  const offSale = vi.fn();
  let spaces: Space[] = [];
  const owners: string[] = [];
  const members: string[] = [];

  async function makeSpace(name: string, ownerId: string): Promise<Space> {
    const org = takeFirst(
      await db
        .insert(schema.organizations)
        .values(createTestOrganizationInput({ slug: createUniqueSlug(name) }))
        .returning()
    );
    await db.insert(schema.stripeConnectAccounts).values(
      createTestConnectAccountInput(org.id, ownerId, {
        chargesEnabled: true,
        payoutsEnabled: true,
        status: 'active',
      })
    );
    await setTestOrganisationPayee(db, org.id, ownerId);
    const tier = takeFirst(
      await db
        .insert(schema.subscriptionTiers)
        .values(createTestTierInput(org.id, { name: 'Soul', sortOrder: 1 }))
        .returning()
    );
    const course = takeFirst(
      await db
        .insert(schema.courses)
        .values({
          organizationId: org.id,
          creatorId: ownerId,
          slug: createUniqueSlug(`${name}-portal`),
          title: 'Bone Deep',
          status: 'published',
          priceCents: null,
        })
        .returning()
    );
    const priceId = `price_m_${randomUUID().slice(0, 8)}`;
    const plan = takeFirst(
      await db
        .insert(schema.courseSubscriptionPlans)
        .values({
          courseId: course.id,
          priceMonthly: 800,
          priceAnnual: 8000,
          stripeProductId: `prod_${randomUUID().slice(0, 8)}`,
          stripePriceMonthlyId: priceId,
          stripePriceAnnualId: `price_a_${randomUUID().slice(0, 8)}`,
        })
        .returning()
    );
    return {
      id: org.id,
      slug: org.slug,
      origin: `http://${org.slug}.lvh.me:3000`,
      tierId: tier.id,
      course: { id: course.id, slug: course.slug, planId: plan.id, priceId },
    };
  }

  beforeAll(async () => {
    db = setupTestDatabase();
    owners.push(...(await seedTestUsers(db, 2)));
    const [first, second] = owners;
    if (!first || !second) throw new Error('owners not seeded');
    spaces = [
      await makeSpace('marrow', first),
      await makeSpace('yoga', second),
    ];
  });

  beforeEach(() => {
    offSale.mockReset();
    stripe = createMockStripe();
    const deps = createTestMoneyDeps();
    memberships = new SubscriptionService(
      { db, environment: 'test', ...deps },
      stripe
    );
    portals = new CourseSubscriptionService(
      {
        db,
        environment: 'test',
        ...deps,
        offSaleMailer: offSale,
        webAppUrl: PLATFORM,
      },
      stripe
    );
  });

  afterAll(async () => {
    const ids = spaces.map(({ id }) => id);
    const courseIds = spaces.map(({ course }) => course.id);
    const people = [...owners, ...members];
    await db
      .delete(schema.payouts)
      .where(inArray(schema.payouts.organizationId, ids));
    for (const table of [
      schema.entitlements,
      schema.courseEnrollments,
      schema.courseSubscriptions,
      schema.subscriptions,
      schema.stripeConnectAccounts,
      schema.stripeConnectAccountHistory,
      schema.organizationMemberships,
    ]) {
      await db.delete(table).where(inArray(table.userId, people));
    }
    await db
      .delete(schema.courseSubscriptionPlans)
      .where(inArray(schema.courseSubscriptionPlans.courseId, courseIds));
    await db
      .delete(schema.courses)
      .where(inArray(schema.courses.id, courseIds));
    await db
      .delete(schema.subscriptionTiers)
      .where(inArray(schema.subscriptionTiers.organizationId, ids));
    await db
      .delete(schema.organizations)
      .where(inArray(schema.organizations.id, ids));
    await db.delete(schema.users).where(inArray(schema.users.id, people));
    await teardownTestDatabase();
  });

  async function member(): Promise<string> {
    const id = takeFirst(await seedTestUsers(db, 1), 'member');
    members.push(id);
    return id;
  }

  /** A subscription at Stripe, to the space or to its portal's own plan. */
  async function subscribed(
    space: Space,
    to: 'space' | 'portal'
  ): Promise<Stripe.Subscription> {
    const userId = await member();
    const now = Math.floor(Date.now() / 1000);
    const sub = createMockStripeSubscription({
      id: `sub_lead_${randomUUID().slice(0, 8)}`,
      metadata: {
        codex_user_id: userId,
        codex_organization_id: space.id,
        ...(to === 'space'
          ? { codex_tier_id: space.tierId, codex_env: 'test' }
          : {
              type: COURSE_SUBSCRIPTION_METADATA_TYPE,
              codex_course_id: space.course.id,
              codex_plan_id: space.course.planId,
            }),
      },
      items: {
        data: [
          {
            id: `si_lead_${randomUUID().slice(0, 8)}`,
            price: {
              id: space.course.priceId,
              unit_amount: 800,
              currency: 'gbp',
              recurring: { interval: 'month' },
            },
            current_period_start: now,
            current_period_end: now + 30 * DAY,
          },
        ],
      },
    }) as unknown as Stripe.Subscription;
    vi.mocked(stripe.subscriptions.retrieve).mockResolvedValue(sub as never);
    return sub;
  }

  const invoiceOf = (
    sub: Stripe.Subscription,
    over: Record<string, unknown>
  ): Stripe.Invoice =>
    createMockStripeInvoice({
      id: `in_lead_${randomUUID().slice(0, 8)}`,
      amount_paid: 0,
      total: 800,
      amount_due: 800,
      currency: 'gbp',
      billing_reason: 'subscription_cycle',
      customer_email: 'member@example.test',
      payments: { data: [] },
      parent: {
        subscription_details: { subscription: sub.id, metadata: sub.metadata },
      },
      ...over,
    }) as unknown as Stripe.Invoice;

  const retrying = () => ({
    next_payment_attempt: Math.floor(Date.now() / 1000) + 3 * DAY,
  });
  const ended = (sub: Stripe.Subscription) =>
    ({ ...sub, status: 'canceled' }) as Stripe.Subscription;

  /**
   * Each email, by who sends it: how it comes about, and where it leads on the
   * space's own address.
   */
  const EMAILS: Array<{
    of: 'space' | 'portal';
    template: string;
    leads: (space: Space) => string;
    send: (space: Space) => Promise<Email | null | undefined>;
  }> = [
    {
      of: 'space',
      template: 'subscription-created',
      leads: () => '/account/subscriptions',
      send: async (space) =>
        (
          await memberships.handleSubscriptionCreated(
            await subscribed(space, 'space')
          )
        )?.email,
    },
    {
      of: 'space',
      template: 'subscription-renewed',
      leads: () => '/account/subscriptions',
      send: async (space) => {
        const sub = await subscribed(space, 'space');
        await memberships.handleSubscriptionCreated(sub);
        return (
          await memberships.handleInvoicePaymentSucceeded(invoiceOf(sub, {}))
        )?.email;
      },
    },
    {
      of: 'space',
      template: 'payment-failed',
      leads: () => '/account/subscriptions',
      send: async (space) => {
        const sub = await subscribed(space, 'space');
        await memberships.handleSubscriptionCreated(sub);
        return (
          await memberships.handleInvoicePaymentFailed(
            invoiceOf(sub, retrying())
          )
        )?.email;
      },
    },
    {
      of: 'space',
      template: 'trial-ending-soon',
      leads: () => '/account/subscriptions',
      send: async (space) =>
        (await memberships.handleTrialWillEnd(await subscribed(space, 'space')))
          ?.email,
    },
    {
      of: 'space',
      template: 'subscription-cancelled',
      // Nothing is left to look after: the plans, open to anybody.
      leads: () => '/pricing',
      send: async (space) => {
        const sub = await subscribed(space, 'space');
        await memberships.handleSubscriptionCreated(sub);
        return (await memberships.handleSubscriptionDeleted(ended(sub))).email;
      },
    },
    {
      of: 'portal',
      template: 'subscription-created',
      leads: () => '/account/subscriptions',
      send: async (space) =>
        (
          await portals.handleCourseSubscriptionCreated(
            await subscribed(space, 'portal')
          )
        )?.email,
    },
    {
      of: 'portal',
      template: 'subscription-renewed',
      leads: () => '/account/subscriptions',
      send: async (space) => {
        const sub = await subscribed(space, 'portal');
        await portals.handleCourseSubscriptionCreated(sub);
        return (
          await portals.handleCourseInvoicePaymentSucceeded(
            invoiceOf(sub, {}),
            sub
          )
        )?.email;
      },
    },
    {
      of: 'portal',
      template: 'payment-failed',
      leads: () => '/account/subscriptions',
      send: async (space) => {
        const sub = await subscribed(space, 'portal');
        await portals.handleCourseSubscriptionCreated(sub);
        return (
          await portals.handleCourseInvoicePaymentFailed(
            invoiceOf(sub, retrying()),
            sub.id
          )
        )?.email;
      },
    },
    {
      of: 'portal',
      template: 'subscription-cancelled',
      // Its own page, where its plan is sold.
      leads: (space) => `/journeys/${space.course.slug}`,
      send: async (space) => {
        const sub = await subscribed(space, 'portal');
        await portals.handleCourseSubscriptionCreated(sub);
        return (await portals.handleCourseSubscriptionDeleted(ended(sub)))
          ?.email;
      },
    },
    {
      of: 'portal',
      template: 'course-no-longer-offered',
      leads: () => '/account/subscriptions',
      send: async (space) => {
        const sub = await subscribed(space, 'portal');
        await portals.handleCourseSubscriptionCreated(sub);
        await db
          .update(schema.courses)
          .set({ offSaleAt: new Date() })
          .where(inArray(schema.courses.id, [space.course.id]));
        try {
          await portals.cancelForCoursesOffSale({
            courseIds: [space.course.id],
            limit: 50,
          });
        } finally {
          await db
            .update(schema.courses)
            .set({ offSaleAt: null })
            .where(inArray(schema.courses.id, [space.course.id]));
        }
        return offSale.mock.calls.at(-1)?.[0];
      },
    },
  ];

  /** Every address in an email, whichever of its fields holds it. */
  const addressesIn = (data: Record<string, unknown>): string[] =>
    Object.values(data).filter(
      (value): value is string =>
        typeof value === 'string' && /^https?:|^\//.test(value)
    );

  it.each(
    EMAILS
  )('$of: $template leads to its own space, from each of two', async ({
    template,
    leads,
    send,
  }) => {
    expect(spaces).toHaveLength(2);
    for (const space of spaces) {
      const email = await send(space);
      expect(email?.templateName).toBe(template);
      expect(addressesIn(email?.data ?? {})).toEqual([
        `${space.origin}${leads(space)}`,
      ]);
    }
  });

  describe('the space could not be read', () => {
    /** Its address, unreadable once: the database was away for a moment. */
    const awayOnce = () =>
      vi
        .spyOn(
          memberships as unknown as { linksOf: () => Promise<unknown> },
          'linksOf'
        )
        .mockRejectedValueOnce(new Error('connection lost'));
    const firstSpace = () => {
      const [space] = spaces;
      if (!space) throw new Error('no space');
      return space;
    };

    it('a renewal pays nobody yet, and the redelivery does it all', async () => {
      const sub = await subscribed(firstSpace(), 'space');
      await memberships.handleSubscriptionCreated(sub);
      // With the charge that `invoiceOf` leaves out, so there is money to move.
      const invoice = createMockStripeInvoice({
        id: `in_lead_${randomUUID().slice(0, 8)}`,
        amount_paid: 800,
        total: 800,
        currency: 'gbp',
        billing_reason: 'subscription_cycle',
        customer_email: 'member@example.test',
        parent: { subscription_details: { subscription: sub.id } },
      }) as unknown as Stripe.Invoice;

      awayOnce();
      await expect(
        memberships.handleInvoicePaymentSucceeded(invoice)
      ).rejects.toThrow('connection lost');
      expect(stripe.transfers.create).not.toHaveBeenCalled();

      const again = await memberships.handleInvoicePaymentSucceeded(invoice);
      expect(stripe.transfers.create).toHaveBeenCalled();
      expect(again?.email?.templateName).toBe('subscription-renewed');
    });

    it('an end is not written yet, and the redelivery ends it and says so', async () => {
      const sub = await subscribed(firstSpace(), 'space');
      await memberships.handleSubscriptionCreated(sub);

      awayOnce();
      await expect(
        memberships.handleSubscriptionDeleted(ended(sub))
      ).rejects.toThrow('connection lost');

      const again = await memberships.handleSubscriptionDeleted(ended(sub));
      expect(again.userId).toBeDefined();
      expect(again.email?.templateName).toBe('subscription-cancelled');
    });
  });

  describe('a refund of a payment', () => {
    /** Stripe says the payment paid this subscription's invoice, or none. */
    const paid = (stripeSubscriptionId: string | null) => {
      vi.mocked(stripe.invoicePayments.list).mockResolvedValue({
        data: stripeSubscriptionId ? [{ invoice: 'in_paid' }] : [],
      } as never);
      vi.mocked(stripe.invoices.retrieve).mockResolvedValue({
        id: 'in_paid',
        parent: {
          subscription_details: { subscription: stripeSubscriptionId },
        },
      } as never);
    };

    it('is of the space it was to, for a membership and for a portal', async () => {
      for (const space of spaces) {
        const membership = await subscribed(space, 'space');
        await memberships.handleSubscriptionCreated(membership);
        paid(membership.id);
        expect(await memberships.spaceOfPayment('ch_none', 'pi_1')).toBe(
          space.id
        );
        const plan = await subscribed(space, 'portal');
        await portals.handleCourseSubscriptionCreated(plan);
        paid(plan.id);
        expect(await memberships.spaceOfPayment('ch_none', 'pi_1')).toBe(
          space.id
        );
      }
    });

    it('is read from the payouts first, which asks Stripe nothing', async () => {
      const [space] = spaces;
      if (!space) throw new Error('no space');
      const sub = await subscribed(space, 'space');
      await memberships.handleSubscriptionCreated(sub);
      const row = takeFirst(
        await db
          .select({ id: schema.subscriptions.id })
          .from(schema.subscriptions)
          .where(inArray(schema.subscriptions.stripeSubscriptionId, [sub.id]))
      );
      const chargeId = `ch_${randomUUID()}`;
      await db.insert(schema.payouts).values({
        organizationId: space.id,
        subscriptionId: row.id,
        stripeChargeId: chargeId,
        sourceType: 'subscription',
        payoutType: 'platform_fee',
        amountCents: 80,
        status: 'paid',
        transferGroup: `sub_${row.id}`,
        resolvedAt: new Date(),
      });
      expect(await memberships.spaceOfPayment(chargeId, 'pi_1')).toBe(space.id);
      expect(stripe.invoicePayments.list).not.toHaveBeenCalled();
    });

    it('is of none for a payment that is no subscription’s', async () => {
      paid(null);
      expect(await memberships.spaceOfPayment('ch_none', 'pi_1')).toBeNull();
      expect(await memberships.spaceOfPayment('ch_none', null)).toBeNull();
    });
  });

  it('the price notice leads to the space that sells the plan', () => {
    for (const space of spaces) {
      const data = priceNoticeData(
        { environment: 'test', obs: { error: vi.fn() } },
        {
          id: 'move',
          priceChangeId: 'change',
          name: null,
          planName: 'Soul',
          interval: 'month',
          fromAmountCents: 1000,
          newAmountCents: 1400,
          orgSlug: space.slug,
        },
        {
          kind: 'pending',
          effectiveAt: new Date('2027-02-01T00:00:00Z'),
          currentAmountCents: 1000,
        } as Parameters<typeof priceNoticeData>[2]
      );
      expect(addressesIn(data)).toEqual([
        `${space.origin}/account/subscriptions`,
      ]);
    }
  });

  it('no email of either service is missing above, and none is built on the platform', () => {
    const dir = join(import.meta.dirname, '..');
    const sources = readdirSync(dir)
      .filter((file) => file.endsWith('.ts'))
      .map((file) => ({ file, text: readFileSync(join(dir, file), 'utf8') }));
    const templatesIn = (isRead: (file: string) => boolean) => {
      const built = sources
        .filter(({ file }) => isRead(file))
        .flatMap(({ text }) => [
          ...text.matchAll(/^\s+templateName: '([a-z-]+)',$/gm),
        ]);
      return [...new Set(built.map(([, template]) => template))].sort();
    };
    const listed = (of: 'space' | 'portal') =>
      EMAILS.filter((email) => email.of === of).map(({ template }) => template);
    // Not above, and why.
    const toACreator = 'payout-released'; // leads to their studio
    const toTheSpace = 'course-subscription-ended'; // course-subscription-account.integration.test.ts has its address
    const toNowhere = 'space-closing'; // the space is gone
    expect(templatesIn((file) => file === 'subscription-service.ts')).toEqual(
      [...listed('space'), toACreator].sort()
    );
    expect(
      templatesIn((file) =>
        ['course-subscription-service.ts', 'course-plan-emails.ts'].includes(
          file
        )
      )
    ).toEqual([...listed('portal'), toTheSpace].sort());
    // Whatever file builds it: one that moves can't drop out of this unseen.
    expect(templatesIn(() => true)).toEqual(
      [
        ...new Set([
          ...listed('space'),
          ...listed('portal'),
          toACreator,
          toTheSpace,
          toNowhere,
        ]),
      ].sort()
    );
    // One place knows the platform's page: for a course that is of no space.
    const code = (text: string) =>
      text.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    expect(
      sources
        .filter(({ text }) =>
          /account\/subscriptions|MANAGE_PATH/.test(code(text))
        )
        .map(({ file }) => file)
    ).toEqual(['space-links.ts']);
  });
});
