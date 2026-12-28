/**
 * Money that waited for a creator's bank details goes out when Stripe says
 * they can be paid.
 *
 * `connect-webhook.test.ts` holds what the handler decides, with services made
 * up. `payee-wide-drain.integration.test.ts` holds the release, called by hand
 * on rows it wrote itself. Here the money waits because of a real sale, and the
 * event is what lets it go: the real handler, the services the worker builds,
 * and the real database. Only Stripe is stood in for, so no money moves.
 *
 * The piece is sold in no space, so the sale has two parts: the platform's 10%
 * and the creator's rest (docs/payments/fees-and-splits.md).
 */

import {
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { STRIPE_EVENTS } from '@codex/constants';
import { createDbClient, eq, inArray } from '@codex/database';
import {
  content,
  contentAccess,
  entitlements,
  payouts,
  purchases,
  stripeConnectAccounts,
  users,
} from '@codex/database/schema';
import { ObservabilityClient } from '@codex/observability';
import {
  createMockStripe,
  createTestContentInput,
  createUniqueSlug,
} from '@codex/test-utils';
import { createWebhookServices } from '@codex/worker-utils';
import type { Context } from 'hono';
import type Stripe from 'stripe';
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
import type { StripeWebhookEnv } from '../../types';
import { handleConnectWebhook } from '../connect-webhook';

type Bindings = StripeWebhookEnv['Bindings'];

const bindings = env as unknown as Bindings;
const db = createDbClient(bindings);
const obs = new ObservabilityClient('ecom-api', 'test');
const tag = crypto.randomUUID().replaceAll('-', '').slice(0, 12);
const creatorId = `release-creator-${tag}`;
const buyerId = `release-buyer-${tag}`;
const account = `acct_release_${tag}`;
const stripe = createMockStripe();
let contentId = '';

/** Stripe's word on the creator's account, as `accounts.create` made it: it
 *  names the person, and no space. */
const accountUpdated = (payable: boolean) =>
  ({
    id: `evt_${crypto.randomUUID()}`,
    type: STRIPE_EVENTS.ACCOUNT_UPDATED,
    data: {
      object: {
        id: account,
        object: 'account',
        charges_enabled: payable,
        payouts_enabled: payable,
        requirements: { currently_due: payable ? [] : ['external_account'] },
        metadata: { codex_user_id: creatorId },
      },
    },
  }) as unknown as Stripe.Event;

/** The event as the worker takes it, with all it does after its answer. */
async function deliver(event: Stripe.Event): Promise<void> {
  const executionCtx = createExecutionContext();
  await handleConnectWebhook(event, stripe, {
    env: bindings,
    executionCtx,
    get: (key: string) => (key === 'obs' ? obs : undefined),
  } as unknown as Context<StripeWebhookEnv>);
  await waitOnExecutionContext(executionCtx);
}

const partsOf = async (chargeId: string) =>
  Object.fromEntries(
    (
      await db
        .select()
        .from(payouts)
        .where(eq(payouts.stripeChargeId, chargeId))
    ).map(({ payoutType, amountCents, status, reason, stripeTransferId }) => [
      payoutType,
      { amountCents, status, reason, stripeTransferId },
    ])
  );

beforeAll(async () => {
  await db.insert(users).values(
    [creatorId, buyerId].map((id) => ({
      id,
      name: 'Held Money',
      email: `${id}@example.test`,
    }))
  );
  await db.insert(stripeConnectAccounts).values({
    userId: creatorId,
    stripeAccountId: account,
    status: 'onboarding',
    chargesEnabled: false,
    payoutsEnabled: false,
  });
  const [item] = await db
    .insert(content)
    .values(
      createTestContentInput(creatorId, {
        organizationId: null,
        contentType: 'written',
        slug: createUniqueSlug('held-money'),
        status: 'published',
        publishedAt: new Date(),
      })
    )
    .returning({ id: content.id });
  contentId = item?.id ?? '';
});

afterAll(async () => {
  const people = [creatorId, buyerId];
  const sold = await db
    .select({ id: purchases.id })
    .from(purchases)
    .where(eq(purchases.customerId, buyerId));
  if (sold.length > 0) {
    await db.delete(payouts).where(
      inArray(
        payouts.purchaseId,
        sold.map(({ id }) => id)
      )
    );
  }
  await db.delete(entitlements).where(eq(entitlements.userId, buyerId));
  await db.delete(contentAccess).where(eq(contentAccess.userId, buyerId));
  await db.delete(purchases).where(eq(purchases.customerId, buyerId));
  await db.delete(content).where(eq(content.creatorId, creatorId));
  await db
    .delete(stripeConnectAccounts)
    .where(eq(stripeConnectAccounts.userId, creatorId));
  await db.delete(users).where(inArray(users.id, people));
});

let internetAgain = () => {};
beforeEach(() => {
  // The database is asked over fetch too: only our own emails stop here.
  const internet = globalThis.fetch;
  const spy = vi.spyOn(globalThis, 'fetch');
  internetAgain = () => spy.mockRestore();
  spy.mockImplementation(async (input, init) =>
    (input instanceof Request ? input.url : String(input)).includes(
      '/internal/send'
    )
      ? Response.json({ data: { success: true } })
      : internet(input, init)
  );
});
afterEach(() => internetAgain());

describe('money that waited for bank details', () => {
  it('goes out once, when Stripe says the creator can be paid', async () => {
    const chargeId = `ch_release_${tag}`;
    const executionCtx = createExecutionContext();
    const { services, release } = await createWebhookServices(
      bindings,
      executionCtx,
      { obs, stripe }
    );
    await services.purchase.completePurchase(`pi_release_${tag}`, {
      contentId,
      customerId: buyerId,
      organizationId: null,
      amountPaidCents: 10_000,
      currency: 'gbp',
      stripeChargeId: chargeId,
    });
    release();
    await waitOnExecutionContext(executionCtx);

    const waiting = {
      amountCents: 9000,
      status: 'pending',
      // They have an account; it can't take charges yet (`connect_not_ready`
      // is said of somebody who has none).
      reason: 'connect_restricted',
      stripeTransferId: null,
    };
    expect(await partsOf(chargeId)).toEqual({
      platform_fee: expect.objectContaining({
        amountCents: 1000,
        status: 'paid',
      }),
      creator_payout: waiting,
    });

    // Something about the account changed, but they still can't be paid.
    await deliver(accountUpdated(false));
    expect((await partsOf(chargeId)).creator_payout).toEqual(waiting);
    expect(stripe.transfers.create).not.toHaveBeenCalled();

    await deliver(accountUpdated(true));
    expect((await partsOf(chargeId)).creator_payout).toEqual({
      amountCents: 9000,
      status: 'paid',
      reason: null,
      stripeTransferId: expect.stringMatching(/^tr_/),
    });
    const [sent] = vi.mocked(stripe.transfers.create).mock.calls;
    expect(sent?.[0]).toMatchObject({
      amount: 9000,
      currency: 'gbp',
      destination: account,
    });

    // Stripe says so again, as it does.
    await deliver(accountUpdated(true));
    expect(stripe.transfers.create).toHaveBeenCalledTimes(1);
  });
});
