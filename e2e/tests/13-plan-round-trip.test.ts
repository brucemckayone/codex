/**
 * E2E: a plan, from joining it to its end, on real Stripe test-mode objects
 * (owner decision 2026-12-28, "allow Stripe test mode": a test plan and a test
 * member on each run, ended by the run that made them).
 *
 * The plan is made by the studio's own request, so its product and prices are
 * real; the member's subscription, the renewal its card refuses and the one
 * that is paid are real too: the member has a clock at Stripe that is moved a
 * month on. Each event is signed with the secret of the route
 * production uses, /webhooks/stripe/subscription, and after each one the
 * question is a member's: does it open, and is my place kept?
 *
 * Two states cannot be made at Stripe in a test's time, its giving up on a
 * card (`unpaid`) and a pause: there the event carries the real subscription
 * with that one status changed.
 *
 * Under `wrangler dev` each worker keeps a KV of its own, so what is asked
 * here is the plan's row. The streaming block beside it, which ecom-api writes
 * for content-api, has its own tests (`subscription-webhook-revocation`,
 * `ContentAccessService`).
 *
 * Like every file here it leaves its rows: run it only against a database of
 * its own (e2e/README.md).
 */

import { randomUUID } from 'node:crypto';
import { STRIPE_ENV_METADATA_KEY } from '@codex/constants';
import { closeDbPool, dbHttp, schema } from '@codex/database';
import {
  authFixture,
  expectSuccessResponse,
  httpClient,
  unwrapApiResponse,
} from '@codex/test-utils/e2e';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
  createSellingSpace,
  jsonHeaders,
  PASSWORD,
  type SellingSpace,
  saveStatus,
  streamStatus,
  webhookSecret,
} from '../helpers/selling-space';
import {
  createCleanUp,
  failRenewal,
  joinPlan,
  payRenewal,
  type StripeClient,
  testModeStripe,
} from '../helpers/stripe-test-mode';
import {
  createStripeEvent,
  sendSignedWebhook,
} from '../helpers/stripe-webhook';
import { createScopedTestContext } from '../helpers/test-isolation';
import { WORKER_URLS } from '../helpers/worker-urls';

const ctx = createScopedTestContext();
const cleanUp = createCleanUp();
let stripe: StripeClient;
let space: SellingSpace;
let tierId: string;
/** Opens for the plan's members and for nobody else. */
let videoId: string;

async function deliver(event: string, object: unknown): Promise<void> {
  const delivery = await sendSignedWebhook(
    `${WORKER_URLS.ecom}/webhooks/stripe/subscription`,
    createStripeEvent(event, object),
    webhookSecret('STRIPE_WEBHOOK_SECRET_SUBSCRIPTION')
  );
  // The signature passed; a permanent failure is a 200 too. What the member
  // can do afterwards proves the rest.
  expect(delivery.status).toBe(200);
}

/** Make the plan as the studio does. */
async function createPlan(): Promise<string> {
  const made = await httpClient.post(
    `${WORKER_URLS.organization}/api/organizations/${space.organizationId}/tiers`,
    {
      headers: jsonHeaders(space.creatorCookie, WORKER_URLS.organization),
      data: {
        name: ctx.name('Plan'),
        priceMonthly: 900,
        priceAnnual: 9000,
        submissionId: randomUUID(),
      },
    }
  );
  await expectSuccessResponse(made, 201);
  const { id } = unwrapApiResponse(await made.json());

  const [tier] = await dbHttp
    .select()
    .from(schema.subscriptionTiers)
    .where(eq(schema.subscriptionTiers.id, id));
  const product = tier?.stripeProductId;
  if (!product) throw new Error(`The plan ${id} has no product at Stripe`);
  cleanUp.later(() => stripe.products.update(product, { active: false }));
  for (const price of [tier.stripePriceMonthlyId, tier.stripePriceAnnualId]) {
    if (price) {
      cleanUp.later(() => stripe.prices.update(price, { active: false }));
    }
  }

  return id;
}

describe('A plan, by the events Stripe sends for it (real Stripe test mode)', () => {
  beforeAll(async () => {
    stripe = testModeStripe();
    space = await createSellingSpace(ctx, stripe, cleanUp, 'plan');
    // The plan first: a members' piece in no plan can't be published.
    tierId = await createPlan();
    videoId = await space.publishVideo('plan', {
      isFree: false,
      isTierGated: true,
      includedInTierIds: [tierId],
    });
  }, 120_000);

  afterAll(async () => {
    try {
      await cleanUp.run();
    } finally {
      await closeDbPool();
    }
  });

  test('opens for its member while it runs, and for nobody after its end', async () => {
    // A fresh member per attempt: CI retries a failed test.
    const { cookie } = await authFixture.registerUser({
      email: ctx.email(`member-${randomUUID().slice(0, 8)}`),
      password: PASSWORD,
      name: ctx.name('Member'),
      role: 'user',
    });
    expect(await streamStatus(cookie, videoId)).toBe(403);
    expect(await saveStatus(cookie, videoId, 5)).toBe(403);

    await space.setPayable(true);
    const checkout = await httpClient.post(
      `${WORKER_URLS.ecom}/subscriptions/checkout`,
      {
        headers: jsonHeaders(cookie, WORKER_URLS.ecom),
        data: {
          organizationId: space.organizationId,
          tierId,
          billingInterval: 'month',
          successUrl: 'http://localhost:3000/subscription/success',
          cancelUrl: 'http://localhost:3000/pricing',
        },
      }
    );
    await expectSuccessResponse(checkout, 201);
    const { sessionId } = unwrapApiResponse(await checkout.json());
    await space.setPayable(false);
    const { session, subscription, invoice } = await joinPlan(
      stripe,
      sessionId,
      cleanUp
    );

    /** The plan's status, and whether its member can watch and be remembered. */
    let place = 10;
    const now = async () => {
      const [row] = await dbHttp
        .select({ status: schema.subscriptions.status })
        .from(schema.subscriptions)
        .where(eq(schema.subscriptions.stripeSubscriptionId, subscription.id));
      place += 1;
      return {
        status: row?.status,
        stream: await streamStatus(cookie, videoId),
        save: await saveStatus(cookie, videoId, place),
      };
    };
    const open = (status: string) => ({ status, stream: 200, save: 200 });
    const shut = (status: string) => ({ status, stream: 403, save: 403 });

    // Paid at Stripe, and nothing of it known here yet.
    expect(await now()).toEqual({ ...shut(''), status: undefined });
    await deliver('checkout.session.completed', session);
    await deliver('invoice.payment_succeeded', invoice);
    expect(await now()).toEqual(open('active'));

    // An end that is another environment's: production and local development
    // share this sandbox, and each gets the other's events.
    const canceled = { ...subscription, status: 'canceled' };
    await deliver('customer.subscription.deleted', {
      ...canceled,
      metadata: {
        ...subscription.metadata,
        [STRIPE_ENV_METADATA_KEY]: 'development',
      },
    });
    expect(await now()).toEqual(open('active'));

    // The card is refused: access stays while Stripe tries again (P-3).
    const overdue = await failRenewal(stripe, subscription);
    await deliver('invoice.payment_failed', overdue);
    expect(await now()).toEqual(open('past_due'));

    // Stripe gives up on the card, then the member pays after all.
    await deliver('customer.subscription.updated', {
      ...(await stripe.subscriptions.retrieve(subscription.id)),
      status: 'unpaid',
    });
    expect(await now()).toEqual(shut('cancelled'));
    const paid = await payRenewal(stripe, subscription, overdue);
    await deliver('invoice.payment_succeeded', paid);
    expect(await now()).toEqual(open('active'));

    // Paused, and taken up again.
    const running = await stripe.subscriptions.retrieve(subscription.id);
    await deliver('customer.subscription.paused', {
      ...running,
      status: 'paused',
    });
    expect(await now()).toEqual(shut('paused'));
    await deliver('customer.subscription.resumed', running);
    expect(await now()).toEqual(open('active'));

    // Cancelled by the member: what is paid for stays open.
    const ending = await stripe.subscriptions.update(subscription.id, {
      cancel_at_period_end: true,
    });
    await deliver('customer.subscription.updated', ending);
    expect(await now()).toEqual(open('cancelling'));

    // Ended. An older event that comes late does not bring it back.
    const ended = await stripe.subscriptions.cancel(subscription.id);
    await deliver('customer.subscription.deleted', ended);
    expect(await now()).toEqual(shut('cancelled'));
    await deliver('customer.subscription.updated', running);
    expect(await now()).toEqual(shut('cancelled'));
    // The clock's month takes Stripe up to two minutes.
  }, 300_000);
});
