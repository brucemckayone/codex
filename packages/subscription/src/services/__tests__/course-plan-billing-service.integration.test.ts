/**
 * A course plan's change of billing, scoped (Codex-4mxee.10.7): the one
 * select it acts on is the caller's course plan at the org the page is
 * inside, judged by the course's own organisation. Another person's plan,
 * another org's, an ended one or a duplicate is the list's 404, before
 * Stripe is read. And what the portal sells is read from the course's live
 * plan row: switched off, it is not sold.
 *
 * Real DB, mocked Stripe (a stand-in that fails the test if it is read when
 * it must not be). Every row hangs off this file's own organisations and
 * users and is deleted in afterAll (the local database is shared).
 */

import { randomUUID } from 'node:crypto';
import * as schema from '@codex/database/schema';
import {
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  takeFirst,
  teardownTestDatabase,
} from '@codex/test-utils';
import { eq, inArray } from 'drizzle-orm';
import type Stripe from 'stripe';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CoursePlanBillingService } from '../course-plan-billing-service';

const DAY = 86_400_000;

describe('CoursePlanBillingService scoping (Codex-4mxee.10.7)', () => {
  let db: Database;
  let me: string;
  let someoneElse: string;
  let creatorId: string;
  let here: string;
  let elsewhere: string;
  const orgIds: string[] = [];
  const userIds: string[] = [];
  const courseIds: string[] = [];
  const plans: Record<string, string> = {};

  async function org(name: string) {
    const id = takeFirst(
      await db
        .insert(schema.organizations)
        .values({ name, slug: createUniqueSlug('cpb-scope') })
        .returning({ id: schema.organizations.id })
    ).id;
    orgIds.push(id);
    return id;
  }

  async function course(orgId: string) {
    const row = takeFirst(
      await db
        .insert(schema.courses)
        .values({
          organizationId: orgId,
          creatorId,
          slug: createUniqueSlug('cpb-scope-course'),
          title: 'Breathwork',
          status: 'published',
          priceCents: null,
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
    name: string,
    userId: string,
    target: Awaited<ReturnType<typeof course>>,
    extra: Partial<typeof schema.courseSubscriptions.$inferInsert> = {}
  ) {
    plans[name] = takeFirst(
      await db
        .insert(schema.courseSubscriptions)
        .values({
          userId,
          courseId: target.course.id,
          planId: target.plan.id,
          organizationId: target.course.organizationId,
          stripeSubscriptionId: `sub_${name}_${randomUUID().slice(0, 8)}`,
          stripeCustomerId: 'cus_scope',
          status: 'active',
          billingInterval: 'month',
          currentPeriodStart: new Date(Date.now() - 10 * DAY),
          currentPeriodEnd: new Date(Date.now() + 20 * DAY),
          ...extra,
        })
        .returning({ id: schema.courseSubscriptions.id })
    ).id;
  }

  /** Stripe as the live subscription: a monthly item, nothing waiting. */
  function stripeStandIn() {
    const now = Math.floor(Date.now() / 1000);
    return {
      subscriptions: {
        retrieve: vi.fn(async (id: string) => ({
          id,
          cancel_at_period_end: false,
          schedule: null,
          metadata: {},
          items: {
            data: [
              {
                id: 'si_1',
                price: {
                  id: 'price_m',
                  unit_amount: 800,
                  recurring: { interval: 'month' },
                },
                current_period_start: now - 10 * 86_400,
                current_period_end: now + 20 * 86_400,
              },
            ],
          },
        })),
      },
      invoices: {
        createPreview: vi.fn(async () => ({
          amount_due: 7467,
          lines: { data: [] },
        })),
      },
    } as unknown as Stripe & {
      subscriptions: { retrieve: ReturnType<typeof vi.fn> };
    };
  }

  beforeAll(async () => {
    db = setupTestDatabase();
    [me, someoneElse, creatorId] = await seedTestUsers(db, 3);
    userIds.push(me, someoneElse, creatorId);
    here = await org('Hollow Oak');
    elsewhere = await org('Elsewhere');
    const hereCourse = await course(here);
    const otherHereCourse = await course(here);
    const switchedOff = await course(here);
    const elsewhereCourse = await course(elsewhere);
    await db
      .update(schema.courseSubscriptionPlans)
      .set({ isActive: false })
      .where(eq(schema.courseSubscriptionPlans.id, switchedOff.plan.id));

    await coursePlan('mine', me, hereCourse);
    await coursePlan('theirs', someoneElse, otherHereCourse);
    await coursePlan('mineElsewhere', me, elsewhereCourse);
    await coursePlan('ended', me, otherHereCourse, {
      status: 'cancelled',
      endedAt: new Date(Date.now() - DAY),
    });
    await coursePlan('switchedOff', me, switchedOff);
  });

  afterAll(async () => {
    await db
      .delete(schema.courseSubscriptions)
      .where(inArray(schema.courseSubscriptions.userId, userIds));
    await db
      .delete(schema.courseSubscriptionPlans)
      .where(inArray(schema.courseSubscriptionPlans.courseId, courseIds));
    await db
      .delete(schema.courses)
      .where(inArray(schema.courses.id, courseIds));
    await db
      .delete(schema.organizations)
      .where(inArray(schema.organizations.id, orgIds));
    await db.delete(schema.users).where(inArray(schema.users.id, userIds));
    await teardownTestDatabase();
  });

  const service = (stripe: Stripe) =>
    new CoursePlanBillingService({ db, environment: 'test' }, stripe);

  it('mine, at this org: previewed', async () => {
    const stripe = stripeStandIn();

    const preview = await service(stripe).previewBillingChange(
      me,
      here,
      plans.mine ?? '',
      'year'
    );

    expect(preview).toMatchObject({
      amountDueCents: 7467,
      newRecurringAmountCents: 8000,
    });
  });

  it.each([
    ["someone else's plan", () => [me, here, plans.theirs] as const],
    [
      'my plan at another org, asked from this one',
      () => [me, here, plans.mineElsewhere] as const,
    ],
    [
      'my plan, asked as someone else',
      () => [someoneElse, here, plans.mine] as const,
    ],
    ['my ended plan', () => [me, here, plans.ended] as const],
    ['no such plan', () => [me, here, randomUUID()] as const],
  ])('%s: the 404 COURSE_SUBSCRIPTION_NOT_FOUND, Stripe never read', async (_, args) => {
    const stripe = stripeStandIn();
    const [userId, orgId, id] = args();

    const refusal = await service(stripe)
      .previewBillingChange(userId, orgId, id ?? '', 'year')
      .then(
        () => null,
        (error: unknown) =>
          error as { context?: { code?: string }; statusCode?: number }
      );

    expect(refusal?.statusCode).toBe(404);
    expect(refusal?.context?.code).toBe('COURSE_SUBSCRIPTION_NOT_FOUND');
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
  });

  it('a plan the portal switched off: not sold, Stripe never read', async () => {
    const stripe = stripeStandIn();

    const refusal = await service(stripe)
      .previewBillingChange(me, here, plans.switchedOff ?? '', 'year')
      .then(
        () => null,
        (error: unknown) => error as { context?: { code?: string } }
      );

    expect(refusal?.context?.code).toBe('COURSE_PLAN_BILLING_NOT_SOLD');
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
  });
});
