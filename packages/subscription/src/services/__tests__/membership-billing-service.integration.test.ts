/**
 * MembershipBillingService's scoping (Codex-4mxee.10.7): every Stripe read
 * starts from the viewer's own rows at ONE organisation.
 *
 * - The card read asks Stripe only for the viewer's live membership and live
 *   course plans at that org: never another person's, never another org's,
 *   never an ended one or a duplicate.
 * - The invoices read adds the ended plans (a receipt outlives its plan),
 *   still never another person's, another org's, or a duplicate.
 * - A purchase's receipt is the viewer's AND that org's, else a 404 that
 *   reads as "no such purchase".
 *
 * Real DB, mocked Stripe: the Stripe stand-in records which subscriptions
 * were asked for. Every row hangs off this file's own organisations and users
 * and is deleted in afterAll (the local database is shared).
 */

import { randomUUID } from 'node:crypto';
import * as schema from '@codex/database/schema';
import { NotFoundError } from '@codex/service-errors';
import {
  createTestSubscriptionInput,
  createTestTierInput,
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  takeFirst,
  teardownTestDatabase,
} from '@codex/test-utils';
import { inArray } from 'drizzle-orm';
import type Stripe from 'stripe';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MembershipBillingService } from '../membership-billing-service';

const DAY = 86_400_000;

describe('MembershipBillingService scoping (Codex-4mxee.10.7)', () => {
  let db: Database;
  let me: string;
  let someoneElse: string;
  let creatorId: string;
  let here: string;
  let elsewhere: string;
  const orgIds: string[] = [];
  const userIds: string[] = [];
  const courseIds: string[] = [];
  const tierIds: string[] = [];

  /** Stripe ids by what they stand for. */
  const ids = {
    myMembership: `sub_mine_${randomUUID().slice(0, 8)}`,
    myEndedMembership: `sub_ended_${randomUUID().slice(0, 8)}`,
    myCoursePlan: `sub_course_${randomUUID().slice(0, 8)}`,
    myEndedCoursePlan: `sub_cended_${randomUUID().slice(0, 8)}`,
    myDuplicateCoursePlan: `sub_dup_${randomUUID().slice(0, 8)}`,
    myMembershipElsewhere: `sub_else_${randomUUID().slice(0, 8)}`,
    myCoursePlanElsewhere: `sub_celse_${randomUUID().slice(0, 8)}`,
    theirMembership: `sub_theirs_${randomUUID().slice(0, 8)}`,
  };
  let myPurchase: string;
  let myPurchaseElsewhere: string;
  let theirPurchase: string;

  async function org(name: string) {
    const id = takeFirst(
      await db
        .insert(schema.organizations)
        .values({ name, slug: createUniqueSlug('mb-scope') })
        .returning({ id: schema.organizations.id })
    ).id;
    orgIds.push(id);
    return id;
  }

  async function tier(orgId: string) {
    const id = takeFirst(
      await db
        .insert(schema.subscriptionTiers)
        .values(
          // Its own place in the org's order (one tier per place).
          createTestTierInput(orgId, {
            name: 'Circle',
            sortOrder: tierIds.length + 1,
          })
        )
        .returning({ id: schema.subscriptionTiers.id })
    ).id;
    tierIds.push(id);
    return id;
  }

  async function course(orgId: string) {
    const row = takeFirst(
      await db
        .insert(schema.courses)
        .values({
          organizationId: orgId,
          creatorId,
          slug: createUniqueSlug('mb-scope-course'),
          title: 'Breathwork',
          status: 'published',
          priceCents: 2000,
        })
        .returning()
    );
    courseIds.push(row.id);
    const plan = takeFirst(
      await db
        .insert(schema.courseSubscriptionPlans)
        .values({
          courseId: row.id,
          priceMonthly: 800,
          priceAnnual: 8000,
          stripeProductId: `prod_${randomUUID().slice(0, 8)}`,
          stripePriceMonthlyId: `price_m_${randomUUID().slice(0, 8)}`,
          stripePriceAnnualId: `price_a_${randomUUID().slice(0, 8)}`,
        })
        .returning()
    );
    return { course: row, plan };
  }

  async function coursePlan(
    userId: string,
    target: Awaited<ReturnType<typeof course>>,
    stripeSubscriptionId: string,
    extra: Partial<typeof schema.courseSubscriptions.$inferInsert> = {}
  ) {
    return takeFirst(
      await db
        .insert(schema.courseSubscriptions)
        .values({
          userId,
          courseId: target.course.id,
          planId: target.plan.id,
          organizationId: target.course.organizationId,
          stripeSubscriptionId,
          stripeCustomerId: 'cus_scope',
          status: 'active',
          billingInterval: 'month',
          currentPeriodStart: new Date(Date.now() - 10 * DAY),
          currentPeriodEnd: new Date(Date.now() + 20 * DAY),
          ...extra,
        })
        .returning()
    );
  }

  async function purchase(userId: string, courseId: string, orgId: string) {
    return takeFirst(
      await db
        .insert(schema.purchases)
        .values({
          customerId: userId,
          courseId,
          organizationId: orgId,
          amountPaidCents: 2000,
          currency: 'gbp',
          platformFeeCents: 200,
          organizationFeeCents: 0,
          creatorPayoutCents: 1800,
          stripePaymentIntentId: `pi_${randomUUID()}`,
          status: 'completed',
          purchasedAt: new Date(),
        })
        .returning({
          id: schema.purchases.id,
          pi: schema.purchases.stripePaymentIntentId,
        })
    );
  }

  /** A Stripe stand-in recording every subscription it was asked for. */
  function recordingStripe() {
    const asked: string[] = [];
    const stripe = {
      subscriptions: {
        retrieve: vi.fn(async (id: string) => {
          asked.push(id);
          return {
            id,
            default_payment_method: {
              type: 'card',
              card: {
                brand: 'visa',
                last4: '4242',
                exp_month: 1,
                exp_year: 2030,
              },
            },
            default_source: null,
            latest_invoice: null,
          };
        }),
      },
      invoices: {
        list: vi.fn(async ({ subscription }: { subscription: string }) => {
          asked.push(subscription);
          return { data: [], has_more: false };
        }),
      },
      paymentIntents: {
        retrieve: vi.fn(async (id: string) => ({
          id,
          latest_charge: {
            id: 'ch_1',
            receipt_url: `https://pay.stripe.com/${id}`,
          },
        })),
      },
    } as unknown as Stripe;
    return { stripe, asked };
  }

  beforeAll(async () => {
    db = setupTestDatabase();
    [me, someoneElse, creatorId] = await seedTestUsers(db, 3);
    userIds.push(me, someoneElse, creatorId);
    here = await org('Hollow Oak');
    elsewhere = await org('Elsewhere');
    const hereTier = await tier(here);
    const elsewhereTier = await tier(elsewhere);
    const hereCourse = await course(here);
    const elsewhereCourse = await course(elsewhere);

    await db.insert(schema.subscriptions).values([
      createTestSubscriptionInput(me, here, hereTier, {
        stripeSubscriptionId: ids.myMembership,
      }),
      createTestSubscriptionInput(me, here, hereTier, {
        stripeSubscriptionId: ids.myEndedMembership,
        status: 'cancelled',
        endedAt: new Date(Date.now() - 40 * DAY),
      }),
      createTestSubscriptionInput(me, elsewhere, elsewhereTier, {
        stripeSubscriptionId: ids.myMembershipElsewhere,
      }),
      createTestSubscriptionInput(someoneElse, here, hereTier, {
        stripeSubscriptionId: ids.theirMembership,
      }),
    ]);
    const live = await coursePlan(me, hereCourse, ids.myCoursePlan, {
      status: 'past_due',
    });
    await coursePlan(me, hereCourse, ids.myEndedCoursePlan, {
      status: 'cancelled',
      endedAt: new Date(Date.now() - 5 * DAY),
    });
    // As the webhook records one: cancelled at once, beside the live plan.
    await coursePlan(me, hereCourse, ids.myDuplicateCoursePlan, {
      status: 'cancelled',
      cancelledAt: new Date(),
      duplicateOfCourseSubscriptionId: live.id,
    });
    await coursePlan(me, elsewhereCourse, ids.myCoursePlanElsewhere);

    myPurchase = (await purchase(me, hereCourse.course.id, here)).id;
    myPurchaseElsewhere = (
      await purchase(me, elsewhereCourse.course.id, elsewhere)
    ).id;
    theirPurchase = (await purchase(someoneElse, hereCourse.course.id, here))
      .id;
  });

  afterAll(async () => {
    await db
      .delete(schema.purchases)
      .where(inArray(schema.purchases.customerId, userIds));
    await db
      .delete(schema.courseSubscriptions)
      .where(inArray(schema.courseSubscriptions.userId, userIds));
    await db
      .delete(schema.subscriptions)
      .where(inArray(schema.subscriptions.userId, userIds));
    await db
      .delete(schema.courseSubscriptionPlans)
      .where(inArray(schema.courseSubscriptionPlans.courseId, courseIds));
    await db
      .delete(schema.courses)
      .where(inArray(schema.courses.id, courseIds));
    await db
      .delete(schema.subscriptionTiers)
      .where(inArray(schema.subscriptionTiers.id, tierIds));
    await db
      .delete(schema.organizations)
      .where(inArray(schema.organizations.id, orgIds));
    await db.delete(schema.users).where(inArray(schema.users.id, userIds));
    await teardownTestDatabase();
  });

  it('cards: only my live membership and live course plan at this org reach Stripe', async () => {
    const { stripe, asked } = recordingStripe();
    const svc = new MembershipBillingService(
      { db, environment: 'test' },
      stripe
    );

    const cards = await svc.getPlanPaymentMethods(me, here);

    expect(asked.sort()).toEqual([ids.myCoursePlan, ids.myMembership].sort());
    expect(cards.map((c) => [c.kind, c.planName, c.status])).toEqual([
      ['membership', 'Circle', 'active'],
      ['course', 'Breathwork', 'past_due'],
    ]);
  });

  it('invoices: my ended plans here too, never another person, org or a duplicate', async () => {
    const { stripe, asked } = recordingStripe();
    const svc = new MembershipBillingService(
      { db, environment: 'test' },
      stripe
    );

    await svc.listPlanInvoices(me, here, { limit: 6 });

    expect(asked.sort()).toEqual(
      [
        ids.myMembership,
        ids.myEndedMembership,
        ids.myCoursePlan,
        ids.myEndedCoursePlan,
      ].sort()
    );
  });

  it('someone with nothing at this org: no Stripe call at all', async () => {
    const { stripe, asked } = recordingStripe();
    const svc = new MembershipBillingService(
      { db, environment: 'test' },
      stripe
    );

    expect(await svc.getPlanPaymentMethods(creatorId, here)).toEqual([]);
    expect(await svc.listPlanInvoices(creatorId, here, { limit: 6 })).toEqual({
      items: [],
      nextCursor: null,
    });
    expect(asked).toEqual([]);
  });

  it('receipt: mine at this org', async () => {
    const { stripe } = recordingStripe();
    const svc = new MembershipBillingService(
      { db, environment: 'test' },
      stripe
    );

    const receipt = await svc.getPurchaseReceipt(myPurchase, me, here);

    expect(receipt.receiptUrl).toMatch(/^https:\/\/pay\.stripe\.com\/pi_/);
  });

  it.each([
    ["someone else's purchase", () => [theirPurchase, me, here] as const],
    [
      'my purchase at another org',
      () => [myPurchaseElsewhere, me, here] as const,
    ],
    [
      'my purchase, read as someone else',
      () => [myPurchase, someoneElse, here] as const,
    ],
    ['no such purchase', () => [randomUUID(), me, here] as const],
  ])('receipt: %s is the same 404, Stripe never asked', async (_, args) => {
    const { stripe } = recordingStripe();
    const svc = new MembershipBillingService(
      { db, environment: 'test' },
      stripe
    );
    const [purchaseId, userId, orgId] = args();

    const refusal = await svc
      .getPurchaseReceipt(purchaseId, userId, orgId)
      .then(
        () => null,
        (error: unknown) => error
      );

    expect(refusal).toBeInstanceOf(NotFoundError);
    expect((refusal as NotFoundError).context?.code).toBe('PURCHASE_NOT_FOUND');
    expect(stripe.paymentIntents.retrieve).not.toHaveBeenCalled();
  });

  // ─── Change card reaches every plan (customer.updated) ──────────────────

  it("follows the card: every live plan of this customer, at every org, never another customer's or an ended one", async () => {
    const [follower] = await seedTestUsers(db, 1);
    if (!follower) throw new Error('no user seeded');
    userIds.push(follower);
    const mine = `cus_follow_${randomUUID().slice(0, 8)}`;
    const another = `cus_other_${randomUUID().slice(0, 8)}`;
    const subs = {
      membershipHere: `sub_fh_${randomUUID().slice(0, 8)}`,
      membershipElsewhere: `sub_fe_${randomUUID().slice(0, 8)}`,
      coursePlanElsewhere: `sub_fc_${randomUUID().slice(0, 8)}`,
      endedCoursePlan: `sub_fx_${randomUUID().slice(0, 8)}`,
      anotherCustomers: `sub_fo_${randomUUID().slice(0, 8)}`,
    };
    const hereTier = await tier(here);
    const elsewhereTier = await tier(elsewhere);
    await db.insert(schema.subscriptions).values([
      createTestSubscriptionInput(follower, here, hereTier, {
        stripeSubscriptionId: subs.membershipHere,
        stripeCustomerId: mine,
      }),
      createTestSubscriptionInput(follower, elsewhere, elsewhereTier, {
        stripeSubscriptionId: subs.membershipElsewhere,
        stripeCustomerId: mine,
      }),
      // Someone else's, under their own customer.
      createTestSubscriptionInput(someoneElse, elsewhere, elsewhereTier, {
        stripeSubscriptionId: subs.anotherCustomers,
        stripeCustomerId: another,
      }),
    ]);
    await coursePlan(
      follower,
      await course(elsewhere),
      subs.coursePlanElsewhere,
      {
        stripeCustomerId: mine,
        status: 'past_due',
      }
    );
    await coursePlan(follower, await course(here), subs.endedCoursePlan, {
      stripeCustomerId: mine,
      status: 'cancelled',
      endedAt: new Date(Date.now() - 5 * DAY),
    });
    const customerOf: Record<string, string> = {
      [subs.anotherCustomers]: another,
    };
    const stripe = {
      customers: {
        retrieve: vi.fn(async (id: string) => ({
          id,
          invoice_settings: { default_payment_method: 'pm_new' },
        })),
      },
      subscriptions: {
        retrieve: vi.fn(async (id: string) => ({
          id,
          customer: customerOf[id] ?? mine,
          status: 'active',
          default_payment_method: 'pm_old',
          default_source: null,
        })),
        update: vi.fn(async () => ({})),
      },
    };
    const svc = new MembershipBillingService(
      { db, environment: 'test' },
      stripe as unknown as Stripe
    );

    await svc.followCustomerCard(mine);

    const moved = stripe.subscriptions.update.mock.calls.map(
      (call) => (call as unknown[])[0]
    );
    expect(moved.sort()).toEqual(
      [
        subs.membershipHere,
        subs.membershipElsewhere,
        subs.coursePlanElsewhere,
      ].sort()
    );
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalledWith(
      subs.anotherCustomers
    );
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalledWith(
      subs.endedCoursePlan
    );

    // A replay: Stripe now has the new card on each, so nothing is written.
    stripe.subscriptions.update.mockClear();
    stripe.subscriptions.retrieve.mockImplementation(async (id: string) => ({
      id,
      customer: customerOf[id] ?? mine,
      status: 'active',
      default_payment_method: 'pm_new',
      default_source: null,
    }));
    await svc.followCustomerCard(mine);
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
  });
});
