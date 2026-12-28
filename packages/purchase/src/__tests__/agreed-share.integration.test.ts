/**
 * The share two people agree on is the share the next sale is split by.
 *
 * Each half has its own tests: `agreement-service.test.ts` makes and accepts
 * agreements, `purchase-service.test.ts` splits a sale by one it wrote into
 * the table itself. Here both are the real services on one database, so what
 * accepting writes is what the sale reads.
 *
 * Expected amounts are the rule's (docs/payments/fees-and-splits.md), never
 * the code's: the platform takes 10% of a £100.00 sale, and of the 9000p left
 * the creator gets their agreed share, or 90% with no agreement.
 *
 * Real DB, mocked Stripe. Every row hangs off this file's own people and is
 * deleted in afterAll: payout rows feed global drains.
 */

import { AgreementService } from '@codex/agreements';
import {
  agreementProposals,
  content,
  contentAccess,
  creatorOrganizationAgreements,
  entitlements,
  organizationMemberships,
  organizationOwnershipPeriods,
  organizations,
  payouts,
  purchases,
  stripeConnectAccounts,
  users,
} from '@codex/database/schema';
import {
  createMockStripe,
  createTestConnectAccountInput,
  createTestContentInput,
  createTestMoneyDeps,
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setTestOrganisationPayee,
  setupTestDatabase,
  takeFirst,
  teardownTestDatabase,
} from '@codex/test-utils';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FeeConfigService } from '../services/fee-config-service';
import { PurchaseService } from '../services/purchase-service';

const PRICE = 10_000;
const FEES = {
  platformFeePercent: 1000,
  orgFeePercent: 1000,
  minPlatformFeeCents: 0,
  minTransferCents: 0,
};

describe('an agreed share, in the next sale', () => {
  let db: Database;
  let agreements: AgreementService;
  let selling: PurchaseService;
  let ownerId: string;
  let creatorId: string;
  let buyerId: string;
  let organizationId: string;
  const contentIds: string[] = [];

  beforeAll(async () => {
    db = setupTestDatabase();
    [ownerId, creatorId, buyerId] = (await seedTestUsers(db, 3)) as [
      string,
      string,
      string,
    ];
    // Only a creator's account can hold an agreement.
    await db
      .update(users)
      .set({ role: 'creator' })
      .where(eq(users.id, creatorId));
    organizationId = takeFirst(
      await db
        .insert(organizations)
        .values({
          name: 'Agreed Share',
          slug: createUniqueSlug('agreed-share'),
        })
        .returning()
    ).id;
    await db.insert(organizationMemberships).values([
      { organizationId, userId: ownerId, role: 'owner', status: 'active' },
      { organizationId, userId: creatorId, role: 'creator', status: 'active' },
    ]);
    await setTestOrganisationPayee(db, organizationId, ownerId);
    await db
      .insert(stripeConnectAccounts)
      .values([
        createTestConnectAccountInput(null, ownerId),
        createTestConnectAccountInput(null, creatorId),
      ]);

    agreements = new AgreementService({ db, environment: 'test' });
    selling = new PurchaseService(
      {
        db,
        environment: 'test',
        ...createTestMoneyDeps(),
        feeConfig: {
          getFeesForCreator: vi.fn(async () => FEES),
          getFeesForOrg: vi.fn(async () => FEES),
          getFeesPlatform: vi.fn(async () => FEES),
        } as unknown as FeeConfigService,
      },
      createMockStripe()
    );
  });

  afterAll(async () => {
    const sold = (
      await db
        .select({ id: purchases.id })
        .from(purchases)
        .where(eq(purchases.customerId, buyerId))
    ).map(({ id }) => id);
    if (sold.length > 0) {
      await db.delete(payouts).where(inArray(payouts.purchaseId, sold));
    }
    await db.delete(entitlements).where(eq(entitlements.userId, buyerId));
    await db.delete(contentAccess).where(eq(contentAccess.userId, buyerId));
    await db.delete(purchases).where(eq(purchases.customerId, buyerId));
    if (contentIds.length > 0) {
      await db.delete(content).where(inArray(content.id, contentIds));
    }
    await db
      .delete(creatorOrganizationAgreements)
      .where(eq(creatorOrganizationAgreements.organizationId, organizationId));
    await db
      .delete(agreementProposals)
      .where(eq(agreementProposals.organizationId, organizationId));
    await db
      .delete(stripeConnectAccounts)
      .where(inArray(stripeConnectAccounts.userId, [ownerId, creatorId]));
    await db
      .delete(organizationOwnershipPeriods)
      .where(eq(organizationOwnershipPeriods.organizationId, organizationId));
    await db
      .delete(organizationMemberships)
      .where(eq(organizationMemberships.organizationId, organizationId));
    await db.delete(organizations).where(eq(organizations.id, organizationId));
    await db
      .delete(users)
      .where(inArray(users.id, [ownerId, creatorId, buyerId]));
    await teardownTestDatabase();
  });

  /** Somebody buys a new piece of the creator's: who gets what of it. */
  async function sale() {
    const item = takeFirst(
      await db
        .insert(content)
        .values(
          createTestContentInput(creatorId, {
            organizationId,
            contentType: 'written',
            slug: createUniqueSlug('agreed-share-piece'),
            status: 'published',
            publishedAt: new Date(),
          })
        )
        .returning()
    );
    contentIds.push(item.id);
    const purchase = await selling.completePurchase(
      `pi_agreed_${crypto.randomUUID()}`,
      {
        contentId: item.id,
        customerId: buyerId,
        organizationId,
        amountPaidCents: PRICE,
        currency: 'gbp',
        stripeChargeId: `ch_agreed_${crypto.randomUUID()}`,
      }
    );
    const rows = await db
      .select()
      .from(payouts)
      .where(eq(payouts.purchaseId, purchase.id));
    return {
      agreement: purchase.creatorOrgAgreementId,
      parts: Object.fromEntries(
        rows.map((row) => [row.payoutType, [row.amountCents, row.userId]])
      ),
    };
  }

  it('is the one they ended on, and only once it is accepted', async () => {
    const offer = await agreements.proposeAgreement({
      organizationId,
      creatorId,
      revenueType: 'content_purchase',
      sharePercent: 6000,
      termMonths: 6,
      proposedByUserId: ownerId,
    });
    const answer = await agreements.counterPropose({
      proposalId: offer.id,
      sharePercent: 7000,
      termMonths: 6,
      counteredByUserId: creatorId,
    });

    // Still talking: the creator has their usual 90% of what is left.
    expect(await sale()).toEqual({
      agreement: null,
      parts: {
        platform_fee: [1000, null],
        organization_fee: [900, ownerId],
        creator_payout: [8100, creatorId],
      },
    });

    const agreed = await agreements.acceptProposal({
      proposalId: answer.id,
      acceptedByUserId: ownerId,
    });

    // 70%, the creator's answer. By the first offer it would be 5400.
    expect(await sale()).toEqual({
      agreement: agreed.id,
      parts: {
        platform_fee: [1000, null],
        organization_fee: [2700, ownerId],
        creator_payout: [6300, creatorId],
      },
    });
  });
});
