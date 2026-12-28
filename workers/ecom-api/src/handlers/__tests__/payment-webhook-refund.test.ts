/**
 * Payment webhook — `charge.refunded` handler integration tests
 * (Codex-iozhq characterization safety net — before refactor).
 *
 * Mirrors the structure of `payment-webhook-dispute.test.ts`. The handler
 * contract for a refund event:
 *   1. extract paymentIntentId from the Stripe Charge
 *   2. call `PurchaseService.processRefund(paymentIntentId, …)`
 *   3. on success: bump COLLECTION_USER_LIBRARY via `invalidateForUser`
 *      (requires CACHE_KV + userId)
 *   4. `SubscriptionService.cancelForFullRefund` — a FULL refund of the
 *      LATEST subscription payment cancels the subscription (owner decision
 *      P-4, Codex-2hxff.10). The handler then ends it here as
 *      `customer.subscription.deleted` would, and writes
 *      `AccessRevocation.revoke(userId, orgId, 'refund')`. A one-time
 *      purchase's access ends through its entitlement: no revocation. A
 *      duplicate subscription's refund ends nothing (Codex-2hxff.15).
 *   5. send `refund-processed` email when billing_details.email or
 *      receipt_email is present on the charge, worded for a duplicate
 *      subscription when step 4 found one; a step-4 failure is rethrown
 *      after the email
 *
 * Coverage matrix (positive + negative + idempotent — feedback_security_deep_test):
 *
 * | Scenario                                                      | processRefund | invalidateForUser | revoke | sendEmail |
 * | ------------------------------------------------------------- | :-----------: | :---------------: | :----: | :-------: |
 * | positive one-time: { userId } only → cache bump, NO revocation|      yes      |        yes        |   no   |    yes    |
 * | positive full refund of latest sub payment → cancel + revoke  |      yes      |      yes x 2      |   yes  |    yes    |
 * | negative: unknown charge (processRefund returns void)         |      yes      |        no         |   no   |    yes*   |
 * | negative: missing payment_intent → no service call            |      no       |        no         |   no   |    no     |
 * | negative: no CACHE_KV binding → service runs, no KV writes    |      yes      |        no         |   no   |    yes    |
 * | idempotent: same event twice → monotonic side-effects         |    yes x 2    |      yes x 2      |   no   |   yes x 2 |
 * | fire-and-forget: revoke rejection does NOT surface            |      yes      |        yes        |   yes  |    yes    |
 * | no email addresses on charge → sendEmail NOT called           |      yes      |        yes        |   no   |    no     |
 * | refund metadata round-trip: latestRefund fields → service     |      yes      |        -          |   -    |     -     |
 *
 * *email: the handler dispatches the refund email even when processRefund
 *  returned void, because the email branch only depends on charge email
 *  fields, not on the service result. This is intentional — we always
 *  acknowledge a refund to the payer; whether the DB side found a matching
 *  purchase row is a separate concern.
 */

import { STRIPE_EVENTS } from '@codex/constants';
import { ServiceUnavailableError } from '@codex/service-errors';
import { createMockHonoContext, type MockHonoContext } from '@codex/test-utils';
import type { WebhookServices } from '@codex/worker-utils';
import type { Context } from 'hono';
import type Stripe from 'stripe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StripeWebhookEnv } from '../../types';

vi.mock('@codex/subscription', async (importOriginal) => ({
  // The real one: which refunds have no email here is what a test below proves.
  isClosingRefund: (
    await importOriginal<typeof import('@codex/subscription')>()
  ).isClosingRefund,
  invalidateForUser: vi.fn(),
}));

// The handler gets its PurchaseService and SubscriptionService from the
// webhook composition root (Codex-2hxff.54); mock that seam so each test
// hands over its own stubs. Every other export stays real.
vi.mock('@codex/worker-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/worker-utils')>();
  return {
    ...actual,
    createWebhookServices: vi.fn(),
    sendEmailToWorker: vi.fn(),
  };
});

const mockRevoke = vi.fn().mockResolvedValue(undefined);
const mockIsRevoked = vi.fn().mockResolvedValue(null);
const mockClear = vi.fn().mockResolvedValue(undefined);
vi.mock('@codex/access', () => ({
  AccessRevocation: vi.fn().mockImplementation(() => ({
    revoke: mockRevoke,
    isRevoked: mockIsRevoked,
    clear: mockClear,
  })),
}));

import { AccessRevocation } from '@codex/access';
import { invalidateForUser } from '@codex/subscription';
import { createWebhookServices, sendEmailToWorker } from '@codex/worker-utils';
import { handlePaymentWebhook } from '../payment-webhook';

type KVMock = {
  put: ReturnType<typeof vi.fn>;
  get: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  list: ReturnType<typeof vi.fn>;
};

function createKVStub(): KVMock {
  return {
    put: vi.fn().mockResolvedValue(undefined),
    get: vi.fn().mockResolvedValue(null),
    delete: vi.fn().mockResolvedValue(undefined),
    list: vi.fn().mockResolvedValue({ keys: [], list_complete: true }),
  };
}

interface ContextBundle {
  context: Context<StripeWebhookEnv>;
  mock: MockHonoContext<StripeWebhookEnv['Bindings']>;
  waitUntil: ReturnType<typeof vi.fn>;
  waitUntilPromises: Array<Promise<unknown>>;
  kv: KVMock;
}

function buildContext(
  envOverrides: Partial<StripeWebhookEnv['Bindings']> = {}
): ContextBundle {
  const kv = createKVStub();
  const mock = createMockHonoContext<StripeWebhookEnv['Bindings']>({
    env: {
      CACHE_KV: kv as unknown as StripeWebhookEnv['Bindings']['CACHE_KV'],
      ...envOverrides,
    },
  });

  const waitUntilPromises: Array<Promise<unknown>> = [];
  const waitUntil = vi.fn((promise: Promise<unknown>) => {
    waitUntilPromises.push(promise);
  });
  (mock as unknown as Record<string, unknown>).executionCtx = {
    waitUntil,
    passThroughOnException: vi.fn(),
  };

  return {
    context: mock as unknown as Context<StripeWebhookEnv>,
    mock,
    waitUntil,
    waitUntilPromises,
    kv,
  };
}

async function drainWaitUntil(bundle: ContextBundle): Promise<void> {
  await Promise.allSettled(bundle.waitUntilPromises);
}

/**
 * Build a `charge.refunded` Stripe event payload. Overrides let individual
 * tests tweak charge fields — `refunds.data[0]` is the latest refund and
 * its id/reason are what the service receives.
 */
function createRefundEvent(
  overrides: Record<string, unknown> = {}
): Stripe.Event {
  return {
    id: `evt_refund_${Math.random().toString(36).slice(2)}`,
    type: STRIPE_EVENTS.CHARGE_REFUNDED,
    data: {
      object: {
        id: 'ch_test_refund',
        object: 'charge',
        payment_intent: 'pi_test_refund',
        amount: 1999,
        amount_refunded: 1999,
        currency: 'gbp',
        billing_details: {
          email: 'buyer@example.com',
          name: 'Test Buyer',
        },
        receipt_email: null,
        refunds: {
          data: [
            {
              id: 're_test_refund',
              reason: 'requested_by_customer',
            },
          ],
        },
        metadata: {
          contentTitle: 'Test Content',
        },
        ...overrides,
      },
    },
  } as unknown as Stripe.Event;
}

describe('handlePaymentWebhook — charge.refunded', () => {
  let mockStripe: Stripe;
  let mockSpaceOfPayment: ReturnType<typeof vi.fn>;
  let mockRelease: ReturnType<typeof vi.fn>;
  let mockProcessRefund: ReturnType<typeof vi.fn>;
  let mockReverseSubscription: ReturnType<typeof vi.fn>;
  let mockCancelForFullRefund: ReturnType<typeof vi.fn>;
  let mockTierDeleted: ReturnType<typeof vi.fn>;
  let mockCourseDeleted: ReturnType<typeof vi.fn>;
  let mockRecordRefund: ReturnType<typeof vi.fn>;
  let mockRecordChargeRefunds: ReturnType<typeof vi.fn>;
  let mockClaimRefundEmails: ReturnType<typeof vi.fn>;
  let mockRestateStandingRefunds: ReturnType<typeof vi.fn>;
  let mockChargebackCarryingRefund: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRevoke.mockReset();
    mockRevoke.mockResolvedValue(undefined);
    mockIsRevoked.mockReset();
    mockIsRevoked.mockResolvedValue(null);
    mockClear.mockReset();
    mockClear.mockResolvedValue(undefined);

    mockProcessRefund = vi.fn().mockResolvedValue(undefined);
    mockReverseSubscription = vi.fn().mockResolvedValue(undefined);
    mockCancelForFullRefund = vi.fn().mockResolvedValue(undefined);
    mockTierDeleted = vi.fn().mockResolvedValue(undefined);
    mockCourseDeleted = vi.fn().mockResolvedValue(undefined);
    mockRecordRefund = vi.fn().mockResolvedValue(true);
    // The charge's refunds as Stripe lists them, newest first, and the ones
    // not emailed yet (Codex-2hxff.8: one email per refund).
    mockRecordChargeRefunds = vi.fn().mockResolvedValue([
      {
        id: 're_test_refund',
        reason: 'requested_by_customer',
        created: 1,
        status: 'succeeded',
        amount: 1999,
      },
    ]);
    mockClaimRefundEmails = vi
      .fn()
      .mockResolvedValue([
        { stripeRefundId: 're_test_refund', amountCents: 1999 },
      ]);
    mockRestateStandingRefunds = vi.fn().mockResolvedValue(undefined);
    // No blocked payment's chargeback carries the refund's debt (review r7).
    mockChargebackCarryingRefund = vi.fn().mockResolvedValue(null);
    mockSpaceOfPayment = vi.fn().mockResolvedValue(null);
    mockRelease = vi.fn();
    mockStripe = {} as Stripe;

    // The registry's services, as the composition root hands them over.
    vi.mocked(createWebhookServices).mockResolvedValue({
      services: {
        purchase: {
          processRefund: mockProcessRefund,
          processDispute: vi.fn().mockResolvedValue(undefined),
          recordRefund: mockRecordRefund,
          recordChargeRefunds: mockRecordChargeRefunds,
          claimRefundEmails: mockClaimRefundEmails,
          restateStandingRefunds: mockRestateStandingRefunds,
          chargebackCarryingRefund: mockChargebackCarryingRefund,
        },
        // charge.refunded reverses subscription payouts first (Codex-13v21),
        // and last cancels on a full refund of the latest payment (P-4).
        subscription: {
          reverseSubscriptionPayoutsForCharge: mockReverseSubscription,
          cancelForFullRefund: mockCancelForFullRefund,
          handleSubscriptionDeleted: mockTierDeleted,
          spaceOfPayment: mockSpaceOfPayment,
        },
        courseSubscription: {
          handleCourseSubscriptionDeleted: mockCourseDeleted,
        },
      } as unknown as WebhookServices['services'],
      background: (promise) => promise,
      release: mockRelease,
    });
  });

  it('positive one-time purchase: processRefund returns { userId } only → library cache bumped, NO revocation written', async () => {
    // One-time purchase refunds return userId WITHOUT orgId. Revocation is
    // org-scoped per-user, so we deliberately skip it — the library cache
    // bump is sufficient because `processRefund` already soft-deletes
    // `contentAccess` for the affected content.
    mockProcessRefund.mockResolvedValueOnce({ userId: 'user_one_time' });

    const bundle = buildContext();
    const event = createRefundEvent();

    await handlePaymentWebhook(event, mockStripe, bundle.context);
    await drainWaitUntil(bundle);

    expect(mockProcessRefund).toHaveBeenCalledTimes(1);
    expect(invalidateForUser).toHaveBeenCalledTimes(1);
    expect(invalidateForUser).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Function),
      expect.objectContaining({ userId: 'user_one_time', reason: 'refund' }),
      expect.anything()
    );

    // No orgId → no revocation.
    expect(AccessRevocation).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it('positive full refund of the latest subscription payment: cancelled, ended here, library bump + revocation written', async () => {
    // processRefund finds no purchase for a subscription charge.
    mockProcessRefund.mockResolvedValueOnce(undefined);
    const cancelled = { id: 'sub_refunded', status: 'canceled' };
    mockCancelForFullRefund.mockResolvedValueOnce({
      subscription: {
        kind: 'tier',
        id: 'local_sub',
        stripeSubscriptionId: 'sub_refunded',
        userId: 'user_sub',
        organizationId: 'org_sub',
        status: 'active',
      },
      cancelled,
    });
    // The deletion names the user's current subscription for the org ended.
    mockTierDeleted.mockResolvedValueOnce({
      userId: 'user_sub',
      orgId: 'org_sub',
    });

    const bundle = buildContext();
    const event = createRefundEvent();

    await handlePaymentWebhook(event, mockStripe, bundle.context);
    await drainWaitUntil(bundle);

    expect(mockTierDeleted.mock.calls).toEqual([[cancelled]]);
    expect(invalidateForUser).toHaveBeenCalledTimes(1);
    expect(AccessRevocation).toHaveBeenCalledTimes(1);
    expect(mockRevoke).toHaveBeenCalledTimes(1);
    expect(mockRevoke).toHaveBeenCalledWith('user_sub', 'org_sub', 'refund');
  });

  // A permanent error would otherwise end as a quiet 200 from the webhook
  // wrapper, leaving a customer refunded in full still billed.
  it('a full-refund cancel that fails is alerted with an errorId for support, then rethrown', async () => {
    mockCancelForFullRefund.mockRejectedValueOnce(new Error('Stripe said no'));
    const bundle = buildContext();

    await expect(
      handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context)
    ).rejects.toThrow('Stripe said no');

    expect(bundle.mock._obs.error).toHaveBeenCalledWith(
      expect.stringContaining('could not be ended'),
      expect.objectContaining({
        errorId: expect.any(String),
        error: 'Stripe said no',
      })
    );
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it('negative: processRefund returns void (unknown charge) → no cache bump, no revocation, email still sent', async () => {
    mockProcessRefund.mockResolvedValueOnce(undefined);
    const bundle = buildContext();
    const event = createRefundEvent({ payment_intent: 'pi_unknown' });

    await expect(
      handlePaymentWebhook(event, mockStripe, bundle.context)
    ).resolves.not.toThrow();
    await drainWaitUntil(bundle);

    expect(mockProcessRefund).toHaveBeenCalledTimes(1);
    expect(invalidateForUser).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();

    // Refund-processed email fires regardless of service result — the
    // payer gets acknowledged even if the DB row wasn't found.
    expect(sendEmailToWorker).toHaveBeenCalledTimes(1);
  });

  it('negative: missing payment_intent on charge → processRefund NOT called, no side-effects', async () => {
    const bundle = buildContext();
    const event = createRefundEvent({ payment_intent: null });

    await expect(
      handlePaymentWebhook(event, mockStripe, bundle.context)
    ).resolves.not.toThrow();

    expect(mockProcessRefund).not.toHaveBeenCalled();
    expect(invalidateForUser).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();
    expect(sendEmailToWorker).not.toHaveBeenCalled();
  });

  it('negative: no CACHE_KV binding → service runs, no KV side-effects, email still sent', async () => {
    mockProcessRefund.mockResolvedValueOnce({ userId: 'user_nokv' });
    mockCancelForFullRefund.mockResolvedValueOnce({
      subscription: {
        kind: 'tier',
        id: 'local_sub',
        stripeSubscriptionId: 'sub_nokv',
        userId: 'user_nokv',
        organizationId: 'org_nokv',
        status: 'active',
      },
      cancelled: { id: 'sub_nokv', status: 'canceled' },
    });
    const bundle = buildContext({ CACHE_KV: undefined });
    const event = createRefundEvent();

    await expect(
      handlePaymentWebhook(event, mockStripe, bundle.context)
    ).resolves.not.toThrow();

    expect(mockProcessRefund).toHaveBeenCalledTimes(1);
    expect(invalidateForUser).not.toHaveBeenCalled();
    expect(AccessRevocation).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();
    expect(sendEmailToWorker).toHaveBeenCalledTimes(1);
  });

  it('idempotent: same refund event fired twice → service + cache monotonic, the refund emailed once (no revocation without orgId)', async () => {
    mockProcessRefund.mockResolvedValue({ userId: 'user_idem' });
    // The first delivery claims the refund's email; the redelivery finds none.
    mockClaimRefundEmails
      .mockResolvedValueOnce([
        { stripeRefundId: 're_test_refund', amountCents: 1999 },
      ])
      .mockResolvedValueOnce([]);

    const bundle = buildContext();
    const event = createRefundEvent();

    await handlePaymentWebhook(event, mockStripe, bundle.context);
    await handlePaymentWebhook(event, mockStripe, bundle.context);
    await drainWaitUntil(bundle);

    expect(mockProcessRefund).toHaveBeenCalledTimes(2);
    expect(invalidateForUser).toHaveBeenCalledTimes(2);
    expect(mockRevoke).not.toHaveBeenCalled();
    expect(mockClaimRefundEmails).toHaveBeenCalledTimes(2);
    expect(sendEmailToWorker).toHaveBeenCalledTimes(1);
  });

  it('fire-and-forget: AccessRevocation.revoke rejection does NOT surface, handler resolves', async () => {
    mockCancelForFullRefund.mockResolvedValueOnce({
      subscription: {
        kind: 'tier',
        id: 'local_sub',
        stripeSubscriptionId: 'sub_fire',
        userId: 'user_fire',
        organizationId: 'org_fire',
        status: 'active',
      },
      cancelled: { id: 'sub_fire', status: 'canceled' },
    });
    mockTierDeleted.mockResolvedValueOnce({
      userId: 'user_fire',
      orgId: 'org_fire',
    });
    mockRevoke.mockRejectedValueOnce(new Error('KV unreachable'));

    const bundle = buildContext();
    const event = createRefundEvent();

    await expect(
      handlePaymentWebhook(event, mockStripe, bundle.context)
    ).resolves.not.toThrow();
    await expect(drainWaitUntil(bundle)).resolves.not.toThrow();

    expect(mockRevoke).toHaveBeenCalledTimes(1);
  });

  it('no email addresses on charge → sendEmailToWorker NOT called', async () => {
    mockProcessRefund.mockResolvedValueOnce({ userId: 'user_noemail' });
    const bundle = buildContext();
    const event = createRefundEvent({
      billing_details: { email: null, name: 'Anon' },
      receipt_email: null,
    });

    await handlePaymentWebhook(event, mockStripe, bundle.context);

    expect(sendEmailToWorker).not.toHaveBeenCalled();
  });

  it('falls back to receipt_email when billing_details.email is absent', async () => {
    mockProcessRefund.mockResolvedValueOnce({ userId: 'u' });
    const bundle = buildContext();
    const event = createRefundEvent({
      billing_details: { email: null, name: 'Fallback' },
      receipt_email: 'fallback@example.com',
    });

    await handlePaymentWebhook(event, mockStripe, bundle.context);

    expect(sendEmailToWorker).toHaveBeenCalledTimes(1);
    const call = (sendEmailToWorker as ReturnType<typeof vi.fn>).mock
      .calls[0]?.[2];
    expect(call?.to).toBe('fallback@example.com');
    expect(call?.templateName).toBe('refund-processed');
  });

  it('the email is of the space that sold the item', async () => {
    mockProcessRefund.mockResolvedValueOnce({ userId: 'u', orgId: 'org_1' });
    const bundle = buildContext();
    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(sendEmailToWorker).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ organizationId: 'org_1' })
    );
    expect(mockSpaceOfPayment).not.toHaveBeenCalled();
  });

  it('or of the space a membership is of, read before the emails are claimed', async () => {
    mockProcessRefund.mockResolvedValueOnce(undefined);
    mockSpaceOfPayment.mockResolvedValueOnce('org_2');
    const bundle = buildContext();
    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(sendEmailToWorker).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ organizationId: 'org_2' })
    );
    const [read] = mockSpaceOfPayment.mock.invocationCallOrder;
    const [claimed] = mockClaimRefundEmails.mock.invocationCallOrder;
    expect(read).toBeLessThan(claimed ?? 0);
  });

  it('refund metadata round-trip: stripeRefundId + amount_refunded + reason → processRefund', async () => {
    mockProcessRefund.mockResolvedValueOnce({ userId: 'u' });
    const bundle = buildContext();
    // The newest refund Stripe lists names the purchase's refund; the event
    // names none (charge.refunds is no longer sent).
    mockRecordChargeRefunds.mockResolvedValueOnce([
      {
        id: 're_meta',
        reason: 'fraudulent',
        created: 2,
        status: 'succeeded',
        amount: 300,
      },
      {
        id: 're_older',
        reason: 'duplicate',
        created: 1,
        status: 'succeeded',
        amount: 200,
      },
    ]);
    const event = createRefundEvent({
      payment_intent: 'pi_meta',
      amount_refunded: 500,
    });

    await handlePaymentWebhook(event, mockStripe, bundle.context);

    expect(mockRecordChargeRefunds).toHaveBeenCalledWith({
      id: 'ch_test_refund',
      paymentIntentId: 'pi_meta',
    });
    // The charge (id + amount) is the clawback's denominator for both
    // sources (Codex-2hxff.8, D1).
    const charge = { id: 'ch_test_refund', amountCents: 1999 };
    expect(mockReverseSubscription).toHaveBeenCalledWith(charge);
    expect(mockProcessRefund).toHaveBeenCalledWith('pi_meta', {
      charge,
      stripeRefundId: 're_meta',
      refundAmountCents: 500,
      refundReason: 'fraudulent',
    });
  });

  it('a stale charge.refunded counts what stands now, never its snapshot: a refund that failed since re-applies nothing (MED-2)', async () => {
    const bundle = buildContext();
    // The event still says refunded in full; Stripe's list now says the
    // £14.99 refund failed and only £5 stands.
    mockRecordChargeRefunds.mockResolvedValueOnce([
      {
        id: 're_failed_since',
        reason: 'requested_by_customer',
        created: 3,
        status: 'failed',
        amount: 1499,
      },
      {
        id: 're_part',
        reason: 'duplicate',
        created: 2,
        status: 'succeeded',
        amount: 500,
      },
    ]);

    await handlePaymentWebhook(
      createRefundEvent({ amount_refunded: 1999 }),
      mockStripe,
      bundle.context
    );

    expect(mockProcessRefund).toHaveBeenCalledWith(
      'pi_test_refund',
      expect.objectContaining({
        stripeRefundId: 're_part',
        refundAmountCents: 500,
        refundReason: 'duplicate',
      })
    );
  });

  // ── one email per refund, saying whether access is kept (Codex-2hxff.8)

  function emails() {
    return (sendEmailToWorker as ReturnType<typeof vi.fn>).mock.calls.map(
      (call) => call[2]?.data as Record<string, string>
    );
  }

  it("a partial refund's email has that refund's amount and says the buyer keeps access (P-1)", async () => {
    mockProcessRefund.mockResolvedValueOnce({
      userId: 'u',
      accessEnded: false,
    });
    mockClaimRefundEmails.mockResolvedValueOnce([
      { stripeRefundId: 're_part', amountCents: 500 },
    ]);
    const bundle = buildContext();

    await handlePaymentWebhook(
      createRefundEvent({ amount_refunded: 500 }),
      mockStripe,
      bundle.context
    );

    expect(mockClaimRefundEmails).toHaveBeenCalledWith('ch_test_refund');
    expect(emails()).toEqual([
      expect.objectContaining({
        refundAmount: '£5.00',
        originalAmount: '£19.99',
        accessNote: 'You keep access to Test Content.',
      }),
    ]);
  });

  it('two refunds not yet emailed get one email each, and the one that ends access says so', async () => {
    mockProcessRefund.mockResolvedValueOnce({ userId: 'u', accessEnded: true });
    mockClaimRefundEmails.mockResolvedValueOnce([
      { stripeRefundId: 're_a', amountCents: 999 },
      { stripeRefundId: 're_b', amountCents: 1000 },
    ]);
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails().map((data) => data.refundAmount)).toEqual([
      '£9.99',
      '£10.00',
    ]);
    expect(emails()[1]?.accessNote).toBe(
      'Your access to Test Content has ended.'
    );
  });

  it('a blocked sale’s refund email says the item is no longer available and was refunded in full (Codex-z1t3c)', async () => {
    mockProcessRefund.mockResolvedValueOnce({
      userId: 'u',
      // A blocked sale ended no access of its own; the line is the item's.
      accessEnded: true,
      duplicatePayment: false,
      itemTitle: 'Winter Light',
      lateWinKeptThrough: null,
      itemUnavailable: true,
      refundedInFull: true,
      restOwed: false,
    });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails()).toEqual([
      expect.objectContaining({
        contentTitle: 'Winter Light',
        accessNote:
          "Winter Light is no longer available, so we've refunded you in full.",
      }),
    ]);
  });

  it('a PARTIAL refund of a blocked sale never says "in full" was done: it says the rest will follow (Codex-z1t3c)', async () => {
    mockProcessRefund.mockResolvedValueOnce({
      userId: 'u',
      accessEnded: false,
      duplicatePayment: false,
      itemTitle: 'Winter Light',
      lateWinKeptThrough: null,
      itemUnavailable: true,
      refundedInFull: false,
      // Still pending: its own refund, or the hourly sweep, makes the rest.
      restOwed: true,
    });
    mockClaimRefundEmails.mockResolvedValueOnce([
      { stripeRefundId: 're_part', amountCents: 500 },
    ]);
    const bundle = buildContext();

    // Support refunded £5.00 of £19.99; the blocked sale's own refund of
    // the rest is still to come (the checkout's, or the hourly sweep's).
    await handlePaymentWebhook(
      createRefundEvent({ amount_refunded: 500 }),
      mockStripe,
      bundle.context
    );

    expect(emails()).toEqual([
      expect.objectContaining({
        contentTitle: 'Winter Light',
        refundAmount: '£5.00',
        originalAmount: '£19.99',
        accessNote:
          "Winter Light is no longer available, so we're refunding your payment in full. The rest will follow.",
      }),
    ]);
  });

  it('a part refund of a blocked sale with nothing more to come promises nothing: it says only that this refunds part (Codex-z1t3c)', async () => {
    mockProcessRefund.mockResolvedValueOnce({
      userId: 'u',
      accessEnded: false,
      duplicatePayment: false,
      itemTitle: 'Winter Light',
      lateWinKeptThrough: null,
      itemUnavailable: true,
      // The row is refunded already (its refund failed afterwards, say):
      // this hand-made part refund is all there is.
      refundedInFull: false,
      restOwed: false,
    });
    mockClaimRefundEmails.mockResolvedValueOnce([
      { stripeRefundId: 're_hand', amountCents: 500 },
    ]);
    const bundle = buildContext();

    await handlePaymentWebhook(
      createRefundEvent({ amount_refunded: 500 }),
      mockStripe,
      bundle.context
    );

    expect(emails()).toEqual([
      expect.objectContaining({
        accessNote:
          'Winter Light is no longer available. This refunds part of your payment.',
      }),
    ]);
  });

  it('out of order, the words come from the fresh total, never the event’s snapshot: a stale part refund processed after the rest landed says "in full" (Codex-z1t3c)', async () => {
    // The refunds standing now cover the charge, though this retried event's
    // snapshot still shows only the first part.
    mockProcessRefund.mockResolvedValueOnce({
      userId: 'u',
      accessEnded: false,
      duplicatePayment: false,
      itemTitle: 'Winter Light',
      lateWinKeptThrough: null,
      itemUnavailable: true,
      refundedInFull: true,
      restOwed: false,
    });
    mockClaimRefundEmails.mockResolvedValueOnce([
      { stripeRefundId: 're_part', amountCents: 500 },
      { stripeRefundId: 're_rest', amountCents: 1499 },
    ]);
    const bundle = buildContext();

    await handlePaymentWebhook(
      createRefundEvent({ amount_refunded: 500 }),
      mockStripe,
      bundle.context
    );

    expect(emails().map((data) => data.accessNote)).toEqual([
      "Winter Light is no longer available, so we've refunded you in full.",
      "Winter Light is no longer available, so we've refunded you in full.",
    ]);
  });

  it('an ordinary refund’s email never reads the no-longer-available line', async () => {
    mockProcessRefund.mockResolvedValueOnce({
      userId: 'u',
      accessEnded: true,
      duplicatePayment: false,
      itemTitle: 'Winter Light',
      lateWinKeptThrough: null,
      itemUnavailable: false,
    });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails()).toEqual([
      expect.objectContaining({
        accessNote: 'Your access to Winter Light has ended.',
      }),
    ]);
    expect(emails()[0]?.accessNote).not.toContain('no longer available');
  });

  it('a duplicate payment’s refund email says the buyer still has the item, and why (Codex-2hxff.14)', async () => {
    mockProcessRefund.mockResolvedValueOnce({
      userId: 'u',
      accessEnded: false,
      duplicatePayment: true,
      // The purchase's own title: a charge carries none of ours.
      itemTitle: 'Breathwork Basics',
    });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails()).toEqual([
      expect.objectContaining({
        contentTitle: 'Breathwork Basics',
        accessNote:
          'You still have Breathwork Basics. This refunds a second payment for it.',
      }),
    ]);
  });

  it('the late win’s refund of a first payment says the buyer keeps the item through the purchase made since (Codex-2hxff.70, Q1)', async () => {
    mockProcessRefund.mockResolvedValueOnce({
      userId: 'u',
      accessEnded: false,
      itemTitle: 'The Making of Hollow Oak',
      lateWinKeptThrough: { purchasedAt: '2026-11-22T18:40:00.000Z' },
    });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails()).toEqual([
      expect.objectContaining({
        contentTitle: 'The Making of Hollow Oak',
        accessNote:
          'You still have The Making of Hollow Oak through your purchase on 22 Nov 2026. This refunds your first payment for it.',
      }),
    ]);
  });

  it('a late-won duplicate’s refund reads the duplicate line, not the first-payment one: it refunds the second payment (Codex-2hxff.70)', async () => {
    mockProcessRefund.mockResolvedValueOnce({
      userId: 'u',
      accessEnded: false,
      itemTitle: 'Winter Light',
      duplicatePayment: true,
      lateWinKeptThrough: { purchasedAt: '2026-09-03T10:15:00.000Z' },
    });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails()[0]?.accessNote).toBe(
      'You still have Winter Light. This refunds a second payment for it.'
    );
  });

  // L6 (owner, "Refund it"): a late-won duplicate whose original purchase was
  // refunded since is refunded too, and its buyer holds nothing. processRefund
  // returns it as the purchase late-win test pins: accessEnded, a duplicate,
  // no late-win note.
  it('a late-won duplicate whose original was refunded since: the access has ended, never "You still have" (Codex-2hxff.70, L6)', async () => {
    mockProcessRefund.mockResolvedValueOnce({
      userId: 'u',
      accessEnded: true,
      itemTitle: 'Winter Light',
      duplicatePayment: true,
      lateWinKeptThrough: null,
    });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails()).toEqual([
      expect.objectContaining({
        contentTitle: 'Winter Light',
        accessNote: 'Your access to Winter Light has ended.',
      }),
    ]);
    expect(emails()[0]?.accessNote).not.toContain('You still have');
  });

  it('the late-win note dates the purchase as a London day, with a three-letter month', async () => {
    mockProcessRefund.mockResolvedValueOnce({
      userId: 'u',
      accessEnded: false,
      itemTitle: 'Winter Light',
      // 23:30 UTC in summer is the next day in London.
      lateWinKeptThrough: { purchasedAt: '2026-09-21T23:30:00.000Z' },
    });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails()[0]?.accessNote).toBe(
      'You still have Winter Light through your purchase on 22 Sep 2026. This refunds your first payment for it.'
    );
  });

  it("a subscription charge's refund email says nothing about access", async () => {
    // No purchase: processRefund finds none for the PaymentIntent.
    mockProcessRefund.mockResolvedValueOnce(undefined);
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails()).toEqual([expect.objectContaining({ accessNote: '' })]);
  });

  // ── a second subscription the buyer already had (Codex-2hxff.15) ─────
  // Owner decision 2026-10-22: one plain email, and nothing of theirs ends:
  // no cancellation applied, no streaming block, no library bump.

  function duplicateRefunded(
    duplicate:
      | {
          kind: 'tier';
          organizationName: string;
          tierName: string;
          survivingTierName: string;
          otherTier: boolean;
        }
      | { kind: 'course'; courseTitle: string }
  ) {
    mockProcessRefund.mockResolvedValueOnce(undefined);
    mockCancelForFullRefund.mockResolvedValueOnce({ duplicate });
  }

  it('a duplicate tier subscription’s refund email says the buyer was already subscribed, and ends nothing', async () => {
    duplicateRefunded({
      kind: 'tier',
      organizationName: 'Acme Studio',
      tierName: 'Gold',
      survivingTierName: 'Gold',
      otherTier: false,
    });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);
    await drainWaitUntil(bundle);

    expect(emails()).toEqual([
      expect.objectContaining({
        contentTitle: 'Gold subscription to Acme Studio',
        accessNote:
          'You were already subscribed to Acme Studio. We cancelled the second subscription and refunded it.',
      }),
    ]);
    expect(mockTierDeleted).not.toHaveBeenCalled();
    expect(invalidateForUser).not.toHaveBeenCalled();
    expect(AccessRevocation).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it('a duplicate for another tier adds that Change plan switches to it', async () => {
    duplicateRefunded({
      kind: 'tier',
      organizationName: 'Acme Studio',
      tierName: 'Platinum',
      survivingTierName: 'Gold',
      otherTier: true,
    });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails()).toEqual([
      expect.objectContaining({
        contentTitle: 'Platinum subscription to Acme Studio',
        accessNote:
          'You were already subscribed to Acme Studio. We cancelled the second subscription and refunded it. You can switch to Platinum with Change plan.',
      }),
    ]);
  });

  it('a duplicate course plan’s refund email names the course, and revokes nothing', async () => {
    duplicateRefunded({ kind: 'course', courseTitle: 'Breathwork Basics' });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails()).toEqual([
      expect.objectContaining({
        contentTitle: 'Breathwork Basics subscription',
        accessNote:
          'You were already subscribed to Breathwork Basics. We cancelled the second subscription and refunded it.',
      }),
    ]);
    expect(mockCourseDeleted).not.toHaveBeenCalled();
    expect(invalidateForUser).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  // ── an old subscription revived beside a newer one (owner decision 7) ──
  // It was ended and only the payment that revived it refunded: the buyer
  // still subscribes, and nothing of theirs ends.

  it('an ended old subscription’s refund email says the buyer still subscribes, and ends nothing', async () => {
    mockProcessRefund.mockResolvedValueOnce(undefined);
    mockCancelForFullRefund.mockResolvedValueOnce({
      superseded: {
        kind: 'tier',
        organizationName: 'Acme Studio',
        tierName: 'Silver',
      },
    });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);
    await drainWaitUntil(bundle);

    expect(emails()).toEqual([
      expect.objectContaining({
        contentTitle: 'Silver subscription to Acme Studio',
        accessNote:
          'You still subscribe to Acme Studio. This refunds a payment on your old subscription, which has ended.',
      }),
    ]);
    expect(mockTierDeleted).not.toHaveBeenCalled();
    expect(invalidateForUser).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it('an ended old course plan’s refund email names the course, and revokes nothing', async () => {
    mockProcessRefund.mockResolvedValueOnce(undefined);
    mockCancelForFullRefund.mockResolvedValueOnce({
      superseded: { kind: 'course', courseTitle: 'Breathwork Basics' },
    });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails()).toEqual([
      expect.objectContaining({
        contentTitle: 'Breathwork Basics subscription',
        accessNote:
          'You still subscribe to Breathwork Basics. This refunds a payment on your old subscription, which has ended.',
      }),
    ]);
    expect(mockCourseDeleted).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it('a plan that bought nothing says that its portal is gone, not that they still have it', async () => {
    mockProcessRefund.mockResolvedValueOnce(undefined);
    mockCancelForFullRefund.mockResolvedValueOnce({
      superseded: {
        kind: 'course',
        courseTitle: 'Breathwork Basics',
        gone: true,
      },
    });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails()).toEqual([
      expect.objectContaining({
        contentTitle: 'Breathwork Basics subscription',
        accessNote:
          "Breathwork Basics is no longer available, so we've refunded you in full.",
      }),
    ]);
    expect(mockCourseDeleted).not.toHaveBeenCalled();
  });

  it('a plan that came too late for a closing space says so, and revokes nothing', async () => {
    mockProcessRefund.mockResolvedValueOnce(undefined);
    mockCancelForFullRefund.mockResolvedValueOnce({
      superseded: {
        kind: 'space_closing',
        organizationName: 'Hollow Oak',
        planName: 'Circle',
      },
    });
    const bundle = buildContext();

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(emails()).toEqual([
      expect.objectContaining({
        contentTitle: 'Circle subscription',
        accessNote: "Hollow Oak is closing, so we've refunded you in full.",
      }),
    ]);
    expect(mockTierDeleted).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it("a closing space's own refund has no email here, and one beside it has", async () => {
    mockProcessRefund.mockResolvedValueOnce(undefined);
    mockRecordChargeRefunds.mockResolvedValueOnce([
      {
        id: 're_closing',
        status: 'succeeded',
        amount: 667,
        created: 2,
        metadata: { codex_space_closing: 'a line of its list' },
      },
      {
        id: 're_support',
        status: 'succeeded',
        amount: 100,
        created: 1,
        metadata: {},
      },
    ]);
    mockClaimRefundEmails.mockResolvedValueOnce([
      { stripeRefundId: 're_closing', amountCents: 667 },
      { stripeRefundId: 're_support', amountCents: 100 },
    ]);
    const bundle = buildContext();

    await handlePaymentWebhook(
      createRefundEvent({ amount_refunded: 767 }),
      mockStripe,
      bundle.context
    );

    expect(emails()).toEqual([
      expect.objectContaining({ refundAmount: '£1.00' }),
    ]);
  });

  it('a full-refund cancel that fails for good still lets the generic refund email go, then is rethrown', async () => {
    // Permanent: no retry would send it.
    mockCancelForFullRefund.mockRejectedValueOnce(new Error('Stripe is down'));
    const bundle = buildContext();

    await expect(
      handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context)
    ).rejects.toThrow('Stripe is down');

    expect(mockClaimRefundEmails).toHaveBeenCalledOnce();
    expect(emails()).toEqual([expect.objectContaining({ accessNote: '' })]);
    expect(mockRelease).toHaveBeenCalledOnce();
  });

  // Codex-2hxff.15 (review R2): the redelivery sends the one email, worded
  // for what it refunds; claiming it now would send the generic one.
  it('a full-refund step that fails transiently is rethrown before any email is claimed or sent', async () => {
    mockCancelForFullRefund.mockRejectedValueOnce(
      new ServiceUnavailableError('Stripe timed out')
    );
    const bundle = buildContext();

    await expect(
      handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context)
    ).rejects.toThrow('Stripe timed out');

    expect(mockClaimRefundEmails).not.toHaveBeenCalled();
    expect(sendEmailToWorker).not.toHaveBeenCalled();
    expect(mockRelease).toHaveBeenCalledOnce();
  });

  // The cancellation email's links are on the space's own address, which the
  // service builds: this worker has no address to hand it.
  it.each([
    undefined,
    'https://revelations.studio',
  ])('a full refund ends the subscription and raises no alert (WEB_APP_URL %s)', async (webAppUrl) => {
    mockCancelForFullRefund.mockResolvedValueOnce({
      subscription: {
        kind: 'tier',
        id: 'local_sub',
        stripeSubscriptionId: 'sub_url',
        userId: 'user_url',
        organizationId: 'org_url',
        status: 'active',
      },
      cancelled: { id: 'sub_url', status: 'canceled' },
    });
    const bundle = buildContext({ WEB_APP_URL: webAppUrl });

    await handlePaymentWebhook(createRefundEvent(), mockStripe, bundle.context);

    expect(mockTierDeleted.mock.calls).toEqual([
      [{ id: 'sub_url', status: 'canceled' }],
    ]);
    expect(bundle.mock._obs.error).not.toHaveBeenCalled();
  });

  // ── refund.updated / refund.failed (Codex-2hxff.8) ───────────────────
  // A refund still pending when charge.refunded arrived is clawed back once it
  // has succeeded or failed (owner decisions 2026-10-19). Its email was
  // usually sent then; one that was not is sent once it succeeds.

  function refundUpdatedEvent(refund: Record<string, unknown>): Stripe.Event {
    return {
      id: `evt_refund_updated_${Math.random().toString(36).slice(2)}`,
      type: STRIPE_EVENTS.REFUND_UPDATED,
      data: {
        object: {
          id: 're_pending_then_paid',
          object: 'refund',
          charge: 'ch_updated',
          amount: 1000,
          currency: 'gbp',
          created: 1_790_000_000,
          status: 'succeeded',
          reason: 'requested_by_customer',
          ...refund,
        },
      },
    } as unknown as Stripe.Event;
  }

  function stripeWithCharge(metadata: Record<string, string> = {}) {
    const retrieve = vi.fn().mockResolvedValue({
      id: 'ch_updated',
      amount: 3000,
      amount_refunded: 1000,
      payment_intent: 'pi_updated',
      metadata,
    });
    return {
      stripe: { charges: { retrieve } } as unknown as Stripe,
      retrieve,
    };
  }

  it('refund.updated succeeded: recorded, claws back both sources on the retrieved charge; no address, no email', async () => {
    const bundle = buildContext();
    const { stripe, retrieve } = stripeWithCharge();

    await handlePaymentWebhook(refundUpdatedEvent({}), stripe, bundle.context);

    expect(retrieve).toHaveBeenCalledWith('ch_updated');
    expect(mockRecordRefund).toHaveBeenCalledWith(
      expect.objectContaining({
        stripeRefundId: 're_pending_then_paid',
        status: 'succeeded',
      })
    );
    const charge = { id: 'ch_updated', amountCents: 3000 };
    expect(mockReverseSubscription).toHaveBeenCalledWith(charge);
    expect(mockProcessRefund).toHaveBeenCalledWith('pi_updated', {
      charge,
      stripeRefundId: 're_pending_then_paid',
      refundAmountCents: 1000,
      refundReason: 'requested_by_customer',
    });
    expect(sendEmailToWorker).not.toHaveBeenCalled();
    // A refund that succeeded still stands: nothing to restate.
    expect(mockRestateStandingRefunds).not.toHaveBeenCalled();
    expect(mockRelease).toHaveBeenCalledOnce();
  });

  it('refund.updated succeeded for a refund not emailed at charge.refunded: it is emailed now, once', async () => {
    mockClaimRefundEmails.mockResolvedValueOnce([
      { stripeRefundId: 're_pending_then_paid', amountCents: 1000 },
    ]);
    const bundle = buildContext();
    const retrieve = vi.fn().mockResolvedValue({
      id: 'ch_updated',
      amount: 3000,
      amount_refunded: 1000,
      payment_intent: 'pi_updated',
      metadata: { contentTitle: 'Test Content' },
      billing_details: { email: 'buyer@example.com', name: 'Buyer' },
    });

    await handlePaymentWebhook(
      refundUpdatedEvent({}),
      { charges: { retrieve } } as unknown as Stripe,
      bundle.context
    );

    expect(mockClaimRefundEmails).toHaveBeenCalledWith('ch_updated');
    expect(emails()).toEqual([
      expect.objectContaining({ refundAmount: '£10.00' }),
    ]);
  });

  it('refund.updated for a support refund passes its requester on, so support sees who issued it', async () => {
    // Codex-2hxff.28: a support refund that settles late reaches recordRefund
    // here, not at charge.refunded, so this is the path that names its sender.
    const bundle = buildContext();
    const { stripe } = stripeWithCharge();

    await handlePaymentWebhook(
      refundUpdatedEvent({
        status: 'pending',
        metadata: { codex_requested_by: 'support_user_1' },
      }),
      stripe,
      bundle.context
    );

    expect(mockRecordRefund).toHaveBeenCalledWith(
      expect.objectContaining({
        stripeRefundId: 're_pending_then_paid',
        requestedByUserId: 'support_user_1',
      })
    );
  });

  it('refund.updated still pending: its status is recorded and nothing is clawed back', async () => {
    const bundle = buildContext();
    const { stripe } = stripeWithCharge();

    await handlePaymentWebhook(
      refundUpdatedEvent({ status: 'pending' }),
      stripe,
      bundle.context
    );

    expect(mockRecordRefund).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'pending' })
    );
    expect(mockReverseSubscription).not.toHaveBeenCalled();
    expect(mockProcessRefund).not.toHaveBeenCalled();
    expect(mockRestateStandingRefunds).not.toHaveBeenCalled();
  });

  it('refund.updated canceled: alerted for a person, nothing clawed back, and a part-refunded purchase stops counting it', async () => {
    // Owner decision 2026-10-25, "same as failed": it returned nothing.
    const bundle = buildContext();
    const { stripe } = stripeWithCharge();

    await handlePaymentWebhook(
      refundUpdatedEvent({ status: 'canceled' }),
      stripe,
      bundle.context
    );

    expect(mockRecordRefund).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'canceled' })
    );
    expect(bundle.mock._obs.error).toHaveBeenCalledWith(
      expect.stringContaining('A refund was canceled'),
      expect.objectContaining({ refundId: 're_pending_then_paid' })
    );
    expect(mockRestateStandingRefunds).toHaveBeenCalledWith(
      'pi_updated',
      'ch_updated'
    );
    expect(mockReverseSubscription).not.toHaveBeenCalled();
    expect(mockProcessRefund).not.toHaveBeenCalled();
  });

  it('refund.updated failed: recorded for support, alerted once, and the clawback stands', async () => {
    // Owner decision 2026-10-19, "Hold it for support": Stripe returns the
    // money, but the customer must still be refunded another way.
    const bundle = buildContext();
    const { stripe } = stripeWithCharge();

    await handlePaymentWebhook(
      refundUpdatedEvent({
        status: 'failed',
        failure_reason: 'expired_or_canceled_card',
      }),
      stripe,
      bundle.context
    );

    expect(mockRecordRefund).toHaveBeenCalledWith({
      stripeRefundId: 're_pending_then_paid',
      stripeChargeId: 'ch_updated',
      paymentIntentId: 'pi_updated',
      amountCents: 1000,
      currency: 'gbp',
      status: 'failed',
      reason: 'requested_by_customer',
      failureReason: 'expired_or_canceled_card',
      stripeCreatedAt: new Date(1_790_000_000 * 1000),
      // A Dashboard refund carries no codex_requested_by.
      requestedByUserId: null,
    });
    expect(bundle.mock._obs.error).toHaveBeenCalledWith(
      expect.stringContaining('support must refund the customer another way'),
      expect.objectContaining({
        errorId: expect.any(String),
        refundId: 're_pending_then_paid',
        failureReason: 'expired_or_canceled_card',
      })
    );
    const charge = { id: 'ch_updated', amountCents: 3000 };
    expect(mockReverseSubscription).toHaveBeenCalledWith(charge);
    expect(mockProcessRefund).toHaveBeenCalledWith(
      'pi_updated',
      expect.objectContaining({
        charge,
        stripeRefundId: 're_pending_then_paid',
      })
    );
    // Recorded before the clawback, so support sees it while a step retries.
    expect(mockRecordRefund.mock.invocationCallOrder[0]).toBeLessThan(
      mockReverseSubscription.mock.invocationCallOrder[0] ?? 0
    );
    // It returned nothing: a part-refunded purchase stops counting it, after
    // processRefund, which may raise the amount from the charge's
    // (owner decision 2026-10-24).
    expect(mockRestateStandingRefunds).toHaveBeenCalledWith(
      'pi_updated',
      'ch_updated'
    );
    expect(mockProcessRefund.mock.invocationCallOrder[0]).toBeLessThan(
      mockRestateStandingRefunds.mock.invocationCallOrder[0] ?? 0
    );
    // No chargeback carries it: the ordinary wording, never the charge page's.
    expect(mockChargebackCarryingRefund).toHaveBeenCalledWith({
      stripeRefundId: 're_pending_then_paid',
      chargeId: 'ch_updated',
    });
    expect(bundle.mock._obs.error).not.toHaveBeenCalledWith(
      expect.stringContaining('support charge page'),
      expect.anything()
    );
  });

  // Owner D66, review r7: a blocked payment's failed refund whose chargeback
  // carries what is still owed is hidden from Failed refunds, so its alert
  // points at the charge page, with the charge and the dispute.
  it('refund.updated failed on a blocked payment whose chargeback carries the debt: the alert names the charge page, the charge and the dispute, read before the record', async () => {
    const bundle = buildContext();
    const { stripe } = stripeWithCharge();
    mockChargebackCarryingRefund.mockResolvedValue('dp_carries');

    await handlePaymentWebhook(
      refundUpdatedEvent({
        status: 'failed',
        failure_reason: 'charge_for_pending_refund_disputed',
      }),
      stripe,
      bundle.context
    );

    const failedAlerts = vi
      .mocked(bundle.mock._obs.error)
      .mock.calls.filter(([message]) =>
        String(message).includes('failed at Stripe')
      );
    expect(failedAlerts).toEqual([
      [
        "A blocked payment's refund failed at Stripe, and its chargeback carries what is still owed: settle it on the support charge page (Paid another way), not in Failed refunds, which doesn't list it",
        {
          errorId: expect.any(String),
          refundId: 're_pending_then_paid',
          chargeId: 'ch_updated',
          disputeId: 'dp_carries',
          amountCents: 1000,
          failureReason: 'charge_for_pending_refund_disputed',
        },
      ],
    ]);
    // Read first: a failure of the read fails the event, and its redelivery
    // still finds the record's change, so it still alerts.
    expect(
      mockChargebackCarryingRefund.mock.invocationCallOrder[0]
    ).toBeLessThan(mockRecordRefund.mock.invocationCallOrder[0] ?? 0);
  });

  it('refund.updated succeeded asks nothing about a chargeback', async () => {
    const bundle = buildContext();
    const { stripe } = stripeWithCharge();
    await handlePaymentWebhook(refundUpdatedEvent({}), stripe, bundle.context);
    expect(mockChargebackCarryingRefund).not.toHaveBeenCalled();
  });

  it('refund.failed is handled the same way, and a redelivery raises no second alert', async () => {
    const bundle = buildContext();
    const { stripe } = stripeWithCharge();
    mockRecordRefund.mockResolvedValue(false);

    await handlePaymentWebhook(
      {
        ...refundUpdatedEvent({ status: 'failed' }),
        type: STRIPE_EVENTS.REFUND_FAILED,
      } as Stripe.Event,
      stripe,
      bundle.context
    );

    expect(mockRecordRefund).toHaveBeenCalledOnce();
    expect(bundle.mock._obs.error).not.toHaveBeenCalled();
    expect(mockReverseSubscription).toHaveBeenCalledOnce();
  });

  it("refund.updated canceled: recorded, nothing is clawed back, and the buyer's access is flagged for a person once", async () => {
    const bundle = buildContext();
    const { stripe } = stripeWithCharge();

    await handlePaymentWebhook(
      refundUpdatedEvent({ status: 'canceled' }),
      stripe,
      bundle.context
    );
    mockRecordRefund.mockResolvedValue(false);
    await handlePaymentWebhook(
      refundUpdatedEvent({ status: 'canceled' }),
      stripe,
      bundle.context
    );

    expect(mockRecordRefund).toHaveBeenCalledTimes(2);
    expect(mockReverseSubscription).not.toHaveBeenCalled();
    expect(mockProcessRefund).not.toHaveBeenCalled();
    expect(bundle.mock._obs.error).toHaveBeenCalledOnce();
    expect(bundle.mock._obs.error).toHaveBeenCalledWith(
      expect.stringContaining("check the buyer's access"),
      expect.objectContaining({ errorId: expect.any(String) })
    );
  });

  it("refund.updated on another environment's charge is ignored and not recorded: the refund has no tag, so the charge's is read", async () => {
    const bundle = buildContext({ ENVIRONMENT: 'production' });
    const { stripe } = stripeWithCharge({ codex_env: 'development' });

    await handlePaymentWebhook(
      refundUpdatedEvent({ status: 'failed' }),
      stripe,
      bundle.context
    );

    expect(mockRecordRefund).not.toHaveBeenCalled();
    expect(mockReverseSubscription).not.toHaveBeenCalled();
    expect(mockProcessRefund).not.toHaveBeenCalled();
  });

  it('passes £-formatted refundAmount to the refund-processed email template', async () => {
    mockProcessRefund.mockResolvedValueOnce({ userId: 'u' });
    mockClaimRefundEmails.mockResolvedValueOnce([
      { stripeRefundId: 're_test_refund', amountCents: 2500 },
    ]);
    const bundle = buildContext();
    const event = createRefundEvent({
      amount: 2500,
      amount_refunded: 2500,
    });

    await handlePaymentWebhook(event, mockStripe, bundle.context);

    const call = (sendEmailToWorker as ReturnType<typeof vi.fn>).mock
      .calls[0]?.[2];
    expect(call?.data.refundAmount).toBe('£25.00');
    expect(call?.data.originalAmount).toBe('£25.00');
    expect(call?.data.contentTitle).toBe('Test Content');
  });
});
