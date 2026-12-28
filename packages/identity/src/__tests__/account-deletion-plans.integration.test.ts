/**
 * An account isn't deleted while a plan of its own would still renew, against
 * a real database: a space's membership and a portal's own plan, each refused
 * while it runs and let go once it is set to end.
 *
 * DB-backed: run on a throwaway database. The file seeds and removes only its
 * own rows (never `cleanupDatabase`), as org-visits.integration.test.ts does.
 */

import type { R2Service } from '@codex/cloudflare-clients';
import { dbWs } from '@codex/database';
import {
  courseSubscriptionPlans,
  courseSubscriptions,
  courses,
  organizations,
  subscriptions,
  subscriptionTiers,
  users,
} from '@codex/database/schema';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AccountHasRenewingPlansError } from '../errors';
import { IdentityService } from '../services/identity-service';

const db = dbWs;
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const CREATOR = `test-plans-creator-${SUFFIX}`;
const MEMBER = `test-plans-member-${SUFFIX}`;
const BUYER = `test-plans-buyer-${SUFFIX}`;
const NOBODY = `test-plans-nobody-${SUFFIX}`;
const PEOPLE = [CREATOR, MEMBER, BUYER, NOBODY];
const IN_A_MONTH = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

describe('deleting an account that pays for something', () => {
  let service: IdentityService;
  let orgId: string;
  let tierId: string;
  let membershipId: string;
  let portalPlanId: string;

  const billed = (what: string) => ({
    stripeSubscriptionId: `sub_test_${what}_${SUFFIX}`,
    stripeCustomerId: `cus_test_${what}_${SUFFIX}`,
    status: 'active',
    billingInterval: 'month',
    currentPeriodStart: new Date(),
    currentPeriodEnd: IN_A_MONTH,
  });
  const isDeleted = async (id: string) => {
    const [row] = await db
      .select({ deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.id, id));
    return row?.deletedAt != null;
  };

  beforeAll(async () => {
    service = new IdentityService({
      // The WS client is a superset of the HTTP one the service is typed for.
      db: db as unknown as ConstructorParameters<
        typeof IdentityService
      >[0]['db'],
      environment: 'test',
      r2Service: { put: vi.fn(), delete: vi.fn() } as unknown as R2Service,
      r2PublicUrlBase: 'https://cdn.test',
    });
    const now = new Date();
    await db.insert(users).values(
      PEOPLE.map((id) => ({
        id,
        name: id,
        email: `${id}@test.invalid`,
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      }))
    );
    const [org] = await db
      .insert(organizations)
      .values({ name: 'Bone Deep', slug: `plans-org-${SUFFIX}` })
      .returning({ id: organizations.id });
    if (!org) throw new Error('Failed to seed the space');
    orgId = org.id;
    const [tier] = await db
      .insert(subscriptionTiers)
      .values({
        organizationId: orgId,
        name: 'Gold',
        sortOrder: 1,
        priceMonthly: 1000,
        priceAnnual: 10000,
      })
      .returning({ id: subscriptionTiers.id });
    const [portal] = await db
      .insert(courses)
      .values({
        organizationId: orgId,
        creatorId: CREATOR,
        slug: `gathering-${SUFFIX}`,
        title: 'The gathering',
      })
      .returning({ id: courses.id });
    if (!tier || !portal) throw new Error('Failed to seed the plan or portal');
    tierId = tier.id;
    const [portalPlan] = await db
      .insert(courseSubscriptionPlans)
      .values({ courseId: portal.id, priceMonthly: 500, priceAnnual: 5000 })
      .returning({ id: courseSubscriptionPlans.id });
    if (!portalPlan) throw new Error("Failed to seed the portal's plan");
    const [membership] = await db
      .insert(subscriptions)
      .values({
        ...billed('membership'),
        userId: MEMBER,
        organizationId: orgId,
        tierId,
        amountCents: 1000,
        platformFeeCents: 100,
        organizationFeeCents: 200,
        creatorPayoutCents: 700,
      })
      .returning({ id: subscriptions.id });
    const [bought] = await db
      .insert(courseSubscriptions)
      .values({
        ...billed('portal'),
        userId: BUYER,
        organizationId: orgId,
        courseId: portal.id,
        planId: portalPlan.id,
      })
      .returning({ id: courseSubscriptions.id });
    if (!membership || !bought) throw new Error('Failed to seed what they pay');
    membershipId = membership.id;
    portalPlanId = bought.id;
  });

  afterAll(async () => {
    // Only this file's rows. The plans hold their people and their space, so
    // they go first; the space takes its tier and its portal along.
    await db.delete(subscriptions).where(inArray(subscriptions.userId, PEOPLE));
    await db
      .delete(courseSubscriptions)
      .where(inArray(courseSubscriptions.userId, PEOPLE));
    if (orgId)
      await db.delete(organizations).where(eq(organizations.id, orgId));
    await db.delete(users).where(inArray(users.id, PEOPLE));
  });

  it("refuses while a space's plan renews, and lets go once it is set to end", async () => {
    await expect(service.deleteAccount(MEMBER)).rejects.toThrow(
      AccountHasRenewingPlansError
    );
    expect(await isDeleted(MEMBER)).toBe(false);
    expect(await service.listAccountPlans(MEMBER)).toEqual([
      {
        id: membershipId,
        kind: 'membership',
        name: 'Gold',
        interval: 'month',
        state: 'renews',
        renewsAt: IN_A_MONTH.toISOString(),
        openUntil: null,
        space: {
          name: 'Bone Deep',
          slug: `plans-org-${SUFFIX}`,
          closed: false,
        },
      },
    ]);

    await db
      .update(subscriptions)
      .set({ status: 'cancelling' })
      .where(eq(subscriptions.id, membershipId));
    await service.deleteAccount(MEMBER);
    expect(await isDeleted(MEMBER)).toBe(true);
  });

  it("refuses while a portal's own plan renews, and lets go once it is set to end", async () => {
    await expect(service.deleteAccount(BUYER)).rejects.toThrow(
      /The gathering at Bone Deep still renews/
    );
    expect(await isDeleted(BUYER)).toBe(false);

    // As the member's cancel leaves one with a payment due.
    await db
      .update(courseSubscriptions)
      .set({ status: 'past_due', cancelAtPeriodEnd: true })
      .where(eq(courseSubscriptions.id, portalPlanId));
    await service.deleteAccount(BUYER);
    expect(await isDeleted(BUYER)).toBe(true);
  });

  it('a plan that has ended, or was a paid-back double, keeps nobody', async () => {
    const ended = {
      userId: NOBODY,
      organizationId: orgId,
      tierId,
      amountCents: 1000,
      platformFeeCents: 100,
      organizationFeeCents: 200,
      creatorPayoutCents: 700,
      status: 'cancelled',
    };
    await db.insert(subscriptions).values([
      { ...billed('ended'), ...ended, endedAt: new Date() },
      {
        ...billed('double'),
        ...ended,
        duplicateOfSubscriptionId: membershipId,
      },
    ]);

    expect(await service.listAccountPlans(NOBODY)).toEqual([]);
    await service.deleteAccount(NOBODY);
    expect(await isDeleted(NOBODY)).toBe(true);
  });
});
