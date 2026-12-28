/**
 * E2E: one-off purchases, of a piece and of a portal, with their refunds and
 * disputes, on real Stripe test-mode objects (Codex-2hxff.25; owner decisions
 * 2026-10-27, "Purchases and refunds", and 2026-12-28, "allow Stripe test
 * mode" for a disputed payment).
 *
 * Tests 04/05/06 deliver checkout.session.completed with invented
 * `pi_test_*` ids. The webhook's paymentIntents.retrieve 404s, the charge id
 * is null and completePurchase skips the payouts ledger, so they pass with no
 * payout rows at all. Here the PaymentIntent, its charge and the refunds are
 * real, and each delivery is signed with the secret of the route production
 * uses: checkout.session.completed on /webhooks/stripe/booking,
 * charge.refunded on /webhooks/stripe/payment, charge.dispute.* on
 * /webhooks/stripe/dispute.
 *
 * The expected numbers are the spec's, never the code's:
 * - the split: docs/payments/fees-and-splits.md, "One-off purchase of
 *   organisation content", a £10.00 sale with no agreement;
 * - refunds: docs/payments/purchases.md, "Refunds", and each slice's share:
 *   docs/payments/refund-reversal-record.md §2.
 *
 * The creator is payable when the content is published and stops being
 * payable before it sells, so its slices wait as pending rows
 * (connect-and-payouts.md, "What needs payouts set up first"). No money moves
 * to a connected account, and every amount is a ledger row this file reads.
 *
 * Like every file here it leaves its rows: run it only against a database of
 * its own (CI's service database, or a throwaway one locally; e2e/README.md).
 */

import { randomUUID } from 'node:crypto';
import { closeDbPool, dbHttp, schema } from '@codex/database';
import {
  authFixture,
  expectSuccessResponse,
  httpClient,
  unwrapApiResponse,
} from '@codex/test-utils/e2e';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
  createSellingSpace,
  jsonHeaders,
  PASSWORD,
  type SellingSpace,
  streamStatus,
  webhookSecret,
} from '../helpers/selling-space';
import {
  createCleanUp,
  DISPUTED_CARD,
  decideDispute,
  disputeOn,
  payCheckoutSession,
  refundCharge,
  type StripeClient,
  testModeStripe,
} from '../helpers/stripe-test-mode';
import {
  createStripeEvent,
  sendSignedWebhook,
} from '../helpers/stripe-webhook';
import { createScopedTestContext } from '../helpers/test-isolation';
import { WORKER_URLS } from '../helpers/worker-urls';

const PRICE_CENTS = 1000;

/**
 * fees-and-splits.md, £10.00 with no agreement: the platform takes 10% of the
 * gross, the organisation 10% of the 900p pool, the creator the rest.
 */
const SPLIT = { platform_fee: 100, organization_fee: 90, creator_payout: 810 };

/**
 * A quarter of the charge. Each slice's share is
 * floor(gross × 250 / 1000) (refund-reversal-record.md §2): 25, floor(22.5)
 * and floor(202.5). The 1p those floors leave is the platform's
 * (purchases.md: "the platform absorbs its own fee's share of the refund and
 * the rounding").
 */
const PARTIAL_REFUND_CENTS = 250;
const PARTIAL_SHARES = {
  platform_fee: 25,
  organization_fee: 22,
  creator_payout: 202,
};

type Payout = typeof schema.payouts.$inferSelect;

/** Something on sale, and the video a buyer of it opens. */
interface Item {
  target: { contentId: string } | { courseId: string };
  videoId: string;
  /** Where its checkout opens, and what buying it leaves. */
  checkout: '/checkout/create' | '/checkout/course';
  source: 'content_purchase' | 'course_purchase';
}

interface Sale {
  item: Item;
  buyerCookie: string;
  purchaseId: string;
  chargeId: string;
}

const ctx = createScopedTestContext();
const cleanUp = createCleanUp();
let stripe: StripeClient;
let space: SellingSpace;
let piece: Item;
let portal: Item;

async function purchaseOf(purchaseId: string) {
  const [purchase] = await dbHttp
    .select()
    .from(schema.purchases)
    .where(eq(schema.purchases.id, purchaseId));
  if (!purchase) throw new Error(`No purchase ${purchaseId}`);
  return purchase;
}

/** Whether the buyer can open what they bought, asked now. */
const opens = (sale: Sale) => streamStatus(sale.buyerCookie, sale.item.videoId);

/** The one entitlement the purchase granted. */
async function entitlementOf({ purchaseId, item }: Sale) {
  const rows = await dbHttp
    .select()
    .from(schema.entitlements)
    .where(
      and(
        eq(schema.entitlements.source, item.source),
        eq(schema.entitlements.sourceRef, purchaseId)
      )
    );
  expect(rows).toHaveLength(1);
  return rows[0]!;
}

/** The purchase's payout rows; each one must be keyed on the sale's charge. */
async function ledgerOf(sale: Sale): Promise<Payout[]> {
  const rows = await dbHttp
    .select()
    .from(schema.payouts)
    .where(eq(schema.payouts.purchaseId, sale.purchaseId));
  for (const row of rows) expect(row.stripeChargeId).toBe(sale.chargeId);
  return rows;
}

/** Each slice's amount and status, by slice type. */
function slices(rows: Payout[]) {
  return Object.fromEntries(
    rows.map((row) => [
      row.payoutType,
      { amountCents: row.amountCents, status: row.status },
    ])
  );
}

/** What the refund recorded against each slice, by slice type. */
async function stepsOf(refundId: string, rows: Payout[]) {
  const typeOf = new Map(rows.map((row) => [row.id, row.payoutType]));
  const steps = await dbHttp
    .select()
    .from(schema.payoutReversals)
    .where(
      and(
        eq(schema.payoutReversals.causeType, 'refund'),
        eq(schema.payoutReversals.causeId, refundId)
      )
    );
  return Object.fromEntries(
    steps.map((step) => [
      typeOf.get(step.payoutId) ?? `not this sale's: ${step.payoutId}`,
      { kind: step.kind, amountCents: step.amountCents, status: step.status },
    ])
  );
}

/**
 * Buy the item as a new buyer, the way a real checkout ends: the app
 * opens the Checkout Session, the buyer pays with a real test card, and
 * Stripe's signed checkout.session.completed arrives. Asserts the purchase,
 * the access and the ledger it leaves.
 */
async function buy(
  label: string,
  item: Item = piece,
  card?: string
): Promise<Sale> {
  // A fresh buyer per attempt: CI retries a failed test, and a buyer who
  // already owns the content cannot check out again.
  const { cookie, user } = await authFixture.registerUser({
    email: ctx.email(`${label}-${randomUUID().slice(0, 8)}`),
    password: PASSWORD,
    name: ctx.name(`Buyer ${label}`),
    role: 'user',
  });

  // Before the sale the buyer cannot stream it, so the 200 below is the
  // purchase's doing.
  expect(await streamStatus(cookie, item.videoId)).toBe(403);

  const checkoutResponse = await httpClient.post(
    `${WORKER_URLS.ecom}${item.checkout}`,
    {
      headers: jsonHeaders(cookie, WORKER_URLS.ecom),
      data: {
        ...item.target,
        successUrl: 'http://localhost:3000/purchase/success',
        cancelUrl: 'http://localhost:3000/purchase/cancel',
      },
    }
  );
  await expectSuccessResponse(checkoutResponse);
  const { sessionId } = unwrapApiResponse(await checkoutResponse.json());

  const paid = await payCheckoutSession(stripe, sessionId, card);
  const delivery = await sendSignedWebhook(
    `${WORKER_URLS.ecom}/webhooks/stripe/booking`,
    createStripeEvent('checkout.session.completed', paid.session),
    webhookSecret('STRIPE_WEBHOOK_SECRET_BOOKING')
  );
  // Proves only that the signature passed: a permanent failure is
  // acknowledged with a 200 too (createWebhookHandler). The rows prove the rest.
  expect(delivery.status).toBe(200);

  const [purchase] = await dbHttp
    .select()
    .from(schema.purchases)
    .where(eq(schema.purchases.stripePaymentIntentId, paid.paymentIntentId));
  expect(purchase).toMatchObject({
    customerId: user.id,
    ...item.target,
    organizationId: space.organizationId,
    status: 'completed',
    amountPaidCents: PRICE_CENTS,
    currency: 'gbp',
    platformFeeCents: SPLIT.platform_fee,
    organizationFeeCents: SPLIT.organization_fee,
    creatorPayoutCents: SPLIT.creator_payout,
  });
  const sale = {
    item,
    buyerCookie: cookie,
    purchaseId: purchase!.id,
    chargeId: paid.chargeId,
  };

  expect((await entitlementOf(sale)).revokedAt).toBeNull();
  expect(await opens(sale)).toBe(200);

  // One row per slice, keyed on pi.latest_charge, summing to the price. The
  // platform keeps its fee; the creator's slice and the organisation's (the
  // creator owns the organisation) wait for an account that can be paid.
  const rows = await ledgerOf(sale);
  expect(
    rows.map((row) => ({
      payoutType: row.payoutType,
      amountCents: row.amountCents,
      status: row.status,
      reason: row.reason,
      userId: row.userId,
    }))
  ).toEqual(
    expect.arrayContaining([
      {
        payoutType: 'platform_fee',
        amountCents: SPLIT.platform_fee,
        status: 'paid',
        reason: null,
        userId: null,
      },
      {
        payoutType: 'organization_fee',
        amountCents: SPLIT.organization_fee,
        status: 'pending',
        reason: 'connect_restricted',
        userId: space.creatorId,
      },
      {
        payoutType: 'creator_payout',
        amountCents: SPLIT.creator_payout,
        status: 'pending',
        reason: 'connect_restricted',
        userId: space.creatorId,
      },
    ])
  );
  expect(rows).toHaveLength(3);
  expect(rows.reduce((sum, row) => sum + row.amountCents, 0)).toBe(PRICE_CENTS);

  return sale;
}

/**
 * Refund the sale's charge in Stripe and deliver the signed charge.refunded
 * Stripe sends for it, carrying the charge as Stripe now holds it.
 */
async function refund(sale: Sale, amountCents?: number) {
  const issued = await refundCharge(stripe, {
    chargeId: sale.chargeId,
    amountCents,
  });
  const charge = await stripe.charges.retrieve(sale.chargeId);
  const delivery = await sendSignedWebhook(
    `${WORKER_URLS.ecom}/webhooks/stripe/payment`,
    createStripeEvent('charge.refunded', charge),
    webhookSecret('STRIPE_WEBHOOK_SECRET_PAYMENT')
  );
  expect(delivery.status).toBe(200);

  const [recorded] = await dbHttp
    .select()
    .from(schema.refunds)
    .where(eq(schema.refunds.stripeRefundId, issued.id));
  expect(recorded).toMatchObject({
    stripeChargeId: sale.chargeId,
    purchaseId: sale.purchaseId,
    amountCents: issued.amount,
    currency: 'gbp',
    status: 'succeeded',
    reason: 'requested_by_customer',
  });
  return issued;
}

/** A portal on sale once, with one practice that opens nowhere else. */
async function publishPortal(): Promise<Item> {
  const videoId = await space.publishVideo('practice', {
    isFree: false,
    courseOnly: true,
  });
  const [course] = await dbHttp
    .insert(schema.courses)
    .values({
      organizationId: space.organizationId,
      creatorId: space.creatorId,
      slug: ctx.slug('refund-portal'),
      title: ctx.name('Refund Portal'),
      status: 'published',
      publishedAt: new Date(),
      priceCents: PRICE_CENTS,
    })
    .returning({ id: schema.courses.id });
  const [stage] = await dbHttp
    .insert(schema.courseStages)
    .values({ courseId: course!.id, name: 'The first stage', sortOrder: 0 })
    .returning({ id: schema.courseStages.id });
  await dbHttp
    .insert(schema.stagePractices)
    .values({ stageId: stage!.id, contentId: videoId });
  return {
    target: { courseId: course!.id },
    videoId,
    checkout: '/checkout/course',
    source: 'course_purchase',
  };
}

/**
 * Deliver what Stripe sends when a dispute opens or is decided. A dispute
 * carries no mark of the environment that made it: ecom-api reads its
 * charge's.
 */
async function deliverDispute(
  event: 'charge.dispute.created' | 'charge.dispute.closed',
  dispute: Awaited<ReturnType<typeof disputeOn>>
): Promise<void> {
  const delivery = await sendSignedWebhook(
    `${WORKER_URLS.ecom}/webhooks/stripe/dispute`,
    createStripeEvent(event, dispute),
    webhookSecret('STRIPE_WEBHOOK_SECRET_DISPUTE')
  );
  expect(delivery.status).toBe(200);
}

/** What the creator and their space wait for from the sale, by slice type. */
async function owedFor(sale: Sale): Promise<Record<string, string>> {
  const { organization_fee, creator_payout } = slices(await ledgerOf(sale));
  return {
    organization_fee: organization_fee!.status,
    creator_payout: creator_payout!.status,
  };
}

/** A payment its bank disputes: the buyer is shut out until it is decided. */
async function disputed(label: string, item: Item) {
  const sale = await buy(label, item, DISPUTED_CARD);
  const dispute = await disputeOn(stripe, sale.chargeId);
  await deliverDispute('charge.dispute.created', dispute);

  expect(await opens(sale)).toBe(403);
  const purchase = await purchaseOf(sale.purchaseId);
  expect(purchase.status).toBe('completed');
  expect(purchase.disputedAt).not.toBeNull();
  expect((await entitlementOf(sale)).revokedAt).not.toBeNull();
  // Held where it is, neither paid out nor cancelled.
  expect(await owedFor(sale)).toEqual({
    organization_fee: 'pending',
    creator_payout: 'pending',
  });
  return { sale, disputeId: dispute.id };
}

describe('One-off purchase and refund round trips (real Stripe test mode)', () => {
  beforeAll(async () => {
    stripe = testModeStripe();
    space = await createSellingSpace(ctx, stripe, cleanUp, 'refund');
    const contentId = await space.publishVideo('refund', {
      isFree: false,
      isPurchasable: true,
      priceCents: PRICE_CENTS,
    });
    piece = {
      target: { contentId },
      videoId: contentId,
      checkout: '/checkout/create',
      source: 'content_purchase',
    };
    portal = await publishPortal();
    await space.setPayable(false);
  }, 120_000);

  afterAll(async () => {
    try {
      await cleanUp.run();
    } finally {
      await closeDbPool();
    }
  });

  test('a full refund ends access, cancels the unpaid slices and keeps the platform fee', async () => {
    const sale = await buy('full');
    const issued = await refund(sale);

    expect(await purchaseOf(sale.purchaseId)).toMatchObject({
      status: 'refunded',
      refundAmountCents: PRICE_CENTS,
      stripeRefundId: issued.id,
      refundReason: 'requested_by_customer',
    });
    expect((await purchaseOf(sale.purchaseId)).refundedAt).not.toBeNull();

    // Access ends: the entitlement is revoked and no new stream is issued.
    expect((await entitlementOf(sale)).revokedAt).not.toBeNull();
    expect(await opens(sale)).toBe(403);

    // Rows keep their gross; the unpaid slices are cancelled whole, and the
    // fee's whole share is retained, which reverses its row.
    const rows = await ledgerOf(sale);
    expect(slices(rows)).toEqual({
      platform_fee: { amountCents: SPLIT.platform_fee, status: 'reversed' },
      organization_fee: {
        amountCents: SPLIT.organization_fee,
        status: 'cancelled_by_refund',
      },
      creator_payout: {
        amountCents: SPLIT.creator_payout,
        status: 'cancelled_by_refund',
      },
    });
    expect(await stepsOf(issued.id, rows)).toEqual({
      platform_fee: {
        kind: 'retained_fee',
        amountCents: SPLIT.platform_fee,
        status: 'done',
      },
      organization_fee: {
        kind: 'cancellation',
        amountCents: SPLIT.organization_fee,
        status: 'done',
      },
      creator_payout: {
        kind: 'cancellation',
        amountCents: SPLIT.creator_payout,
        status: 'done',
      },
    });
  }, 180_000);

  test('a partial refund keeps access and reduces each unpaid slice by its share, rounded down', async () => {
    const sale = await buy('partial');
    const issued = await refund(sale, PARTIAL_REFUND_CENTS);

    expect(await purchaseOf(sale.purchaseId)).toMatchObject({
      status: 'completed',
      refundAmountCents: PARTIAL_REFUND_CENTS,
      stripeRefundId: issued.id,
      refundReason: 'requested_by_customer',
    });

    // The buyer keeps access (owner decision P-1).
    expect((await entitlementOf(sale)).revokedAt).toBeNull();
    expect(await opens(sale)).toBe(200);

    // Rows keep their gross and their status; each share is recorded
    // against its slice, and a drain pays a pending slice less its reductions.
    const rows = await ledgerOf(sale);
    expect(slices(rows)).toEqual({
      platform_fee: { amountCents: SPLIT.platform_fee, status: 'paid' },
      organization_fee: {
        amountCents: SPLIT.organization_fee,
        status: 'pending',
      },
      creator_payout: { amountCents: SPLIT.creator_payout, status: 'pending' },
    });
    const steps = await stepsOf(issued.id, rows);
    expect(steps).toEqual({
      platform_fee: {
        kind: 'retained_fee',
        amountCents: PARTIAL_SHARES.platform_fee,
        status: 'done',
      },
      organization_fee: {
        kind: 'pending_reduction',
        amountCents: PARTIAL_SHARES.organization_fee,
        status: 'done',
      },
      creator_payout: {
        kind: 'pending_reduction',
        amountCents: PARTIAL_SHARES.creator_payout,
        status: 'done',
      },
    });
    const taken = Object.values(steps).reduce(
      (sum, step) => sum + step.amountCents,
      0
    );
    expect(PARTIAL_REFUND_CENTS - taken).toBe(1);
  }, 180_000);

  test('a portal bought once opens its practice; refunded, it shuts', async () => {
    const sale = await buy('portal', portal);
    await refund(sale);

    expect(await opens(sale)).toBe(403);
    expect((await entitlementOf(sale)).revokedAt).not.toBeNull();
    expect(await purchaseOf(sale.purchaseId)).toMatchObject({
      status: 'refunded',
      refundAmountCents: PRICE_CENTS,
    });
  }, 180_000);

  test('a dispute shuts the buyer out; lost, it stays so and nobody is paid', async () => {
    const { sale, disputeId } = await disputed('lost', piece);

    const lost = await decideDispute(stripe, disputeId, 'lost', cleanUp);
    await deliverDispute('charge.dispute.closed', lost);

    expect(await opens(sale)).toBe(403);
    expect(await purchaseOf(sale.purchaseId)).toMatchObject({
      status: 'refunded',
      refundAmountCents: PRICE_CENTS,
    });
    expect(await owedFor(sale)).toEqual({
      organization_fee: 'cancelled_by_dispute',
      creator_payout: 'cancelled_by_dispute',
    });
  }, 240_000);

  // On the portal: its practice opens by the entitlement alone, which the win
  // has to give back. A piece also opens, and is in the library, by its
  // purchase, so it would open again without.
  test('a dispute that is won lets the buyer back into the portal, and the pay goes on waiting', async () => {
    const { sale, disputeId } = await disputed('won', portal);

    const won = await decideDispute(stripe, disputeId, 'won', cleanUp);
    await deliverDispute('charge.dispute.closed', won);

    expect(await opens(sale)).toBe(200);
    expect((await entitlementOf(sale)).revokedAt).toBeNull();
    const purchase = await purchaseOf(sale.purchaseId);
    expect(purchase.status).toBe('completed');
    expect(purchase.disputedAt).toBeNull();
    expect(await owedFor(sale)).toEqual({
      organization_fee: 'pending',
      creator_payout: 'pending',
    });
  }, 240_000);
});
