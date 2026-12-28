/**
 * Payment webhook — the dispute lifecycle (`charge.dispute.*`; Codex-sxu5a,
 * Codex-2hxff.9; design in docs/payments/dispute-record.md).
 *
 * Every event records the dispute (forward only), then acts on the status the
 * RECORD has, not the event's, because Stripe delivers out of order:
 *
 * | Recorded status            | Access                         | Money                                    |
 * | -------------------------- | ------------------------------ | ---------------------------------------- |
 * | inquiry (`warning_*`)      | kept                           | nothing; the open record holds payouts   |
 * | chargeback open            | paused (processDispute)        | both sources clawed back                 |
 * | won                        | restored                       | settleWonDispute (paid back)             |
 * | lost                       | purchase refunded              | both sources clawed back, then outcome   |
 * | inquiry closed             | —                              | outcome marked                           |
 * | prevented                  | —                              | outcome marked; alert if it clawed back  |
 *
 * Strategy: mock the webhook composition root (`createWebhookServices`),
 * `@codex/subscription` (`invalidateForUser`) and `@codex/access`
 * (`AccessRevocation`), and assert on the spies. The services' own behaviour is
 * covered by their integration suites.
 */

import { STRIPE_EVENTS } from '@codex/constants';
import { createMockHonoContext, type MockHonoContext } from '@codex/test-utils';
import type { WebhookServices } from '@codex/worker-utils';
import type { Context } from 'hono';
import type Stripe from 'stripe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StripeWebhookEnv } from '../../types';

// Mock modules before imports.
vi.mock('@codex/subscription', () => ({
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
import { LateWinRefundRefusedError } from '@codex/purchase';
import {
  BusinessLogicError,
  InternalServiceError,
  ServiceUnavailableError,
} from '@codex/service-errors';
import { invalidateForUser } from '@codex/subscription';
import { createWebhookServices, sendEmailToWorker } from '@codex/worker-utils';
import { isTransientError } from '../../utils/error-classification';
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
 * Build a `charge.dispute.created` Stripe event payload. Overrides let
 * individual tests tweak the dispute fields.
 */
function createDisputeEvent(
  overrides: Record<string, unknown> = {}
): Stripe.Event {
  return {
    id: `evt_dispute_${Math.random().toString(36).slice(2)}`,
    type: STRIPE_EVENTS.CHARGE_DISPUTE_CREATED,
    data: {
      object: {
        id: 'dp_test_dispute',
        object: 'dispute',
        charge: 'ch_test',
        payment_intent: 'pi_test_dispute',
        amount: 1999,
        currency: 'gbp',
        reason: 'fraudulent',
        status: 'needs_response',
        ...overrides,
      },
    },
  } as unknown as Stripe.Event;
}

describe('handlePaymentWebhook — disputes', () => {
  let mockStripe: Stripe;
  let mockRetrieve: ReturnType<typeof vi.fn>;
  /** `stripe.disputes.retrieve`: the dispute as Stripe has it now. */
  let mockDisputeRetrieve: ReturnType<typeof vi.fn>;
  let mockRelease: ReturnType<typeof vi.fn>;
  let purchase: Record<string, ReturnType<typeof vi.fn>>;
  let subscription: Record<string, ReturnType<typeof vi.fn>>;
  let mockReverseSubscription: ReturnType<typeof vi.fn>;
  /** The order the handler's steps ran in. */
  let calls: string[];

  const charge = { id: 'ch_test', amountCents: 1999 };

  beforeEach(() => {
    vi.clearAllMocks();
    mockRevoke.mockReset();
    mockRevoke.mockResolvedValue(undefined);
    mockIsRevoked.mockReset();
    mockIsRevoked.mockResolvedValue(null);
    mockClear.mockReset();
    mockClear.mockResolvedValue(undefined);

    mockRelease = vi.fn();
    mockRetrieve = vi.fn().mockResolvedValue({
      id: 'ch_test',
      amount: 1999,
      payment_intent: 'pi_test_dispute',
      metadata: {},
    });
    mockDisputeRetrieve = vi.fn();
    mockStripe = {
      charges: { retrieve: mockRetrieve },
      disputes: { retrieve: mockDisputeRetrieve },
    } as unknown as Stripe;
    calls = [];
    mockReverseSubscription = vi.fn().mockImplementation(async () => {
      calls.push('clawback');
    });
    subscription = {
      reverseSubscriptionPayoutsForCharge: mockReverseSubscription,
      // A purchase's dispute by default: no subscription to act on.
      pauseForDispute: vi.fn().mockImplementation(async () => {
        calls.push('pause');
        return undefined;
      }),
      pauseBillingForDispute: vi.fn().mockImplementation(async () => {
        calls.push('pauseBilling');
      }),
      restoreAfterDispute: vi.fn().mockImplementation(async () => {
        calls.push('restore');
        return undefined;
      }),
      cancelForLostDispute: vi.fn().mockImplementation(async () => {
        calls.push('cancel');
        return undefined;
      }),
    };
    purchase = {
      // The record echoes the event's status unless a test says otherwise.
      recordDispute: vi.fn().mockImplementation(async (d) => ({
        stripeDisputeId: d.stripeDisputeId,
        status: d.status,
        amountCents: d.amountCents,
        outcomeAppliedAt: null,
      })),
      processDispute: vi.fn().mockResolvedValue(undefined),
      clawBackPurchaseCharge: vi.fn().mockResolvedValue(undefined),
      restoreDisputedPurchase: vi.fn().mockResolvedValue(undefined),
      processLostDispute: vi.fn().mockResolvedValue(undefined),
      settleWonDispute: vi.fn().mockResolvedValue(undefined),
      markDisputeOutcomeApplied: vi.fn().mockResolvedValue(undefined),
      processRefund: vi.fn().mockResolvedValue(undefined),
      // The late win's steps (Codex-2hxff.70), faked against the contract.
      restoreAfterLateWin: vi.fn().mockResolvedValue(undefined),
      repayWonDispute: vi
        .fn()
        .mockResolvedValue({ repaid: 0, cancelled: 0, debtsClosed: 0 }),
      refundFirstPaymentAfterLateWin: vi.fn().mockResolvedValue('none'),
      claimLateWinBuyerEmail: vi.fn().mockResolvedValue(true),
      findItemLink: vi.fn().mockResolvedValue(null),
    };

    // The registry's services, as the composition root hands them over.
    vi.mocked(createWebhookServices).mockResolvedValue({
      services: {
        purchase,
        subscription,
      } as unknown as WebhookServices['services'],
      background: (promise) => promise,
      release: mockRelease,
    });
  });

  function recordedAs(status: string, extra: Record<string, unknown> = {}) {
    purchase.recordDispute?.mockResolvedValueOnce({
      stripeDisputeId: 'dp_test_dispute',
      status,
      amountCents: 1999,
      outcomeAppliedAt: null,
      ...extra,
    });
  }

  it('records the dispute from the event and its charge', async () => {
    const bundle = buildContext();

    await handlePaymentWebhook(
      createDisputeEvent({ created: 1_790_000_000 }),
      mockStripe,
      bundle.context
    );

    expect(mockRetrieve).toHaveBeenCalledWith('ch_test');
    expect(purchase.recordDispute).toHaveBeenCalledWith({
      stripeDisputeId: 'dp_test_dispute',
      stripeChargeId: 'ch_test',
      paymentIntentId: 'pi_test_dispute',
      amountCents: 1999,
      currency: 'gbp',
      status: 'needs_response',
      // The event's own status, not read live (owner D34).
      live: false,
      reason: 'fraudulent',
      stripeCreatedAt: new Date(1_790_000_000 * 1000),
    });
    expect(mockRelease).toHaveBeenCalledOnce();
  });

  it('a chargeback opens: access paused (library bumped, revocation written) and both sources clawed back', async () => {
    purchase.processDispute?.mockResolvedValueOnce({
      userId: 'user_disp',
      orgId: 'org_disp',
      accessEnded: true,
    });
    const bundle = buildContext();

    await handlePaymentWebhook(
      createDisputeEvent(),
      mockStripe,
      bundle.context
    );
    await drainWaitUntil(bundle);

    expect(purchase.processDispute).toHaveBeenCalledWith('pi_test_dispute', {
      stripeDisputeId: 'dp_test_dispute',
      disputeReason: 'fraudulent',
    });
    expect(invalidateForUser).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Function),
      expect.objectContaining({ userId: 'user_disp', reason: 'refund' }),
      expect.anything()
    );
    // Paused, not ended: the content page shows the dispute notice
    // (Codex-2hxff.60). The library bump keeps its own 'refund' reason.
    expect(mockRevoke).toHaveBeenCalledWith(
      'user_disp',
      'org_disp',
      'purchase_dispute'
    );
    expect(mockReverseSubscription).toHaveBeenCalledWith(charge);
    expect(purchase.clawBackPurchaseCharge).toHaveBeenCalledWith(
      'pi_test_dispute',
      charge
    );
    expect(purchase.markDisputeOutcomeApplied).not.toHaveBeenCalled();
  });

  it('a chargeback on an item the buyer keeps (a duplicate payment) bumps the library but writes no org-wide block (Codex-2hxff.14)', async () => {
    purchase.processDispute?.mockResolvedValueOnce({
      userId: 'user_kept',
      orgId: 'org_kept',
      accessEnded: false,
    });
    const bundle = buildContext();

    await handlePaymentWebhook(
      createDisputeEvent(),
      mockStripe,
      bundle.context
    );
    await drainWaitUntil(bundle);

    expect(invalidateForUser).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Function),
      expect.objectContaining({ userId: 'user_kept' }),
      expect.anything()
    );
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it('the RECORDED status is acted on: a stale "opened" event after the dispute was won takes the won path', async () => {
    recordedAs('won');
    const bundle = buildContext();

    await handlePaymentWebhook(
      createDisputeEvent(),
      mockStripe,
      bundle.context
    );

    expect(purchase.processDispute).not.toHaveBeenCalled();
    expect(purchase.restoreDisputedPurchase).toHaveBeenCalledWith(
      'pi_test_dispute'
    );
    expect(purchase.settleWonDispute).toHaveBeenCalledWith('dp_test_dispute');
  });

  it('an inquiry is recorded and nothing else happens: access kept, nothing clawed back (owner decision Q1)', async () => {
    const bundle = buildContext();

    await handlePaymentWebhook(
      createDisputeEvent({ status: 'warning_needs_response' }),
      mockStripe,
      bundle.context
    );

    expect(purchase.recordDispute).toHaveBeenCalledOnce();
    expect(purchase.processDispute).not.toHaveBeenCalled();
    expect(mockReverseSubscription).not.toHaveBeenCalled();
    expect(purchase.clawBackPurchaseCharge).not.toHaveBeenCalled();
    expect(purchase.markDisputeOutcomeApplied).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it('an inquiry that closes is marked applied; its record releases the held payouts', async () => {
    const bundle = buildContext();

    await handlePaymentWebhook(
      {
        ...createDisputeEvent({ status: 'warning_closed' }),
        type: STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
      } as Stripe.Event,
      mockStripe,
      bundle.context
    );

    expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledWith(
      'dp_test_dispute',
      { status: 'warning_closed' }
    );
    expect(mockReverseSubscription).not.toHaveBeenCalled();
  });

  it('won: access restored, the clawback paid back, nothing clawed again', async () => {
    purchase.restoreDisputedPurchase?.mockResolvedValueOnce({
      userId: 'user_won',
      orgId: 'org_won',
    });
    const bundle = buildContext();

    await handlePaymentWebhook(
      {
        ...createDisputeEvent({ status: 'won' }),
        type: STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
      } as Stripe.Event,
      mockStripe,
      bundle.context
    );
    await drainWaitUntil(bundle);

    expect(purchase.restoreDisputedPurchase).toHaveBeenCalledWith(
      'pi_test_dispute'
    );
    expect(invalidateForUser).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Function),
      expect.objectContaining({ userId: 'user_won' }),
      expect.anything()
    );
    expect(purchase.settleWonDispute).toHaveBeenCalledWith('dp_test_dispute');
    expect(mockReverseSubscription).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();
    // The streaming block the chargeback wrote is lifted.
    expect(mockClear).toHaveBeenCalledWith('user_won', 'org_won');
  });

  it('won: a re-pay that rejects is rethrown for Stripe to redeliver, and the webhook marks no outcome itself', async () => {
    // `repayDispute` can reject with the clawback's error once it re-runs a
    // refund against the new re-pay rows; `settleWonDispute` marks the
    // outcome only after it succeeds.
    const failure = new Error('clawback after re-pay failed (test)');
    purchase.settleWonDispute?.mockRejectedValueOnce(failure);
    const bundle = buildContext();

    await expect(
      handlePaymentWebhook(
        {
          ...createDisputeEvent({ status: 'won' }),
          type: STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
        } as Stripe.Event,
        mockStripe,
        bundle.context
      )
    ).rejects.toBe(failure);

    expect(purchase.markDisputeOutcomeApplied).not.toHaveBeenCalled();
    expect(mockRelease).toHaveBeenCalledOnce();
  });

  it('lost: the purchase is refunded, both sources clawed back (held slices cancelled), THEN the outcome marked', async () => {
    purchase.processLostDispute?.mockResolvedValueOnce({
      userId: 'user_lost',
      orgId: 'org_lost',
      accessEnded: true,
    });
    const bundle = buildContext();

    await handlePaymentWebhook(
      {
        ...createDisputeEvent({ status: 'lost' }),
        type: STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
      } as Stripe.Event,
      mockStripe,
      bundle.context
    );

    expect(purchase.processLostDispute).toHaveBeenCalledWith(
      'pi_test_dispute',
      1999,
      'dp_test_dispute',
      { chargeId: 'ch_test' }
    );
    expect(mockReverseSubscription).toHaveBeenCalledWith(charge);
    expect(purchase.clawBackPurchaseCharge).toHaveBeenCalledWith(
      'pi_test_dispute',
      charge
    );
    expect(
      purchase.markDisputeOutcomeApplied?.mock.invocationCallOrder[0]
    ).toBeGreaterThan(
      purchase.clawBackPurchaseCharge?.mock.invocationCallOrder[0] ?? Infinity
    );
    // Marked as lost only: a late win recorded meanwhile is not marked (§4.8).
    expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledExactlyOnceWith(
      'dp_test_dispute',
      { status: 'lost' }
    );
    // A dispute that opened already lost never paused access: block it now.
    expect(mockRevoke).toHaveBeenCalledWith('user_lost', 'org_lost', 'refund');
    expect(bundle.mock._obs.warn).not.toHaveBeenCalled();
    expect(bundle.mock._obs.info).toHaveBeenCalledWith(
      'Dispute lost: purchase refunded, held slices cancelled',
      { disputeId: 'dp_test_dispute', chargeId: 'ch_test' }
    );
  });

  it('lost, but a late win overtook the run: nothing is marked, and it is logged at warn with ids, not as a loss applied (§4.8)', async () => {
    recordedAs('lost', {
      purchaseId: 'purchase_lost',
      subscriptionId: null,
      courseSubscriptionId: null,
    });
    purchase.markDisputeOutcomeApplied?.mockResolvedValueOnce('moved');
    const bundle = buildContext();

    await handlePaymentWebhook(
      {
        ...createDisputeEvent({ status: 'lost' }),
        type: STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
      } as Stripe.Event,
      mockStripe,
      bundle.context
    );

    expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledExactlyOnceWith(
      'dp_test_dispute',
      { status: 'lost' }
    );
    expect(bundle.mock._obs.warn).toHaveBeenCalledExactlyOnceWith(
      'Dispute lost run found it no longer lost (a late win overtook it): its outcome is left for the late win to mark',
      {
        disputeId: 'dp_test_dispute',
        chargeId: 'ch_test',
        purchaseId: 'purchase_lost',
        subscriptionId: null,
        courseSubscriptionId: null,
      }
    );
    expect(bundle.mock._obs.info).not.toHaveBeenCalledWith(
      'Dispute lost: purchase refunded, held slices cancelled',
      expect.anything()
    );
    expect(bundle.mock._obs.error).not.toHaveBeenCalled();
  });

  it('an outcome already applied stops at the record: a redelivered won or lost does nothing more', async () => {
    recordedAs('lost', { outcomeAppliedAt: new Date() });
    const bundle = buildContext();

    await handlePaymentWebhook(
      createDisputeEvent({ status: 'lost' }),
      mockStripe,
      bundle.context
    );

    expect(purchase.processLostDispute).not.toHaveBeenCalled();
    expect(mockReverseSubscription).not.toHaveBeenCalled();
    expect(purchase.markDisputeOutcomeApplied).not.toHaveBeenCalled();
  });

  it("a late win (a won event on a lost record) acts on the record: it moved lost → won, so the loss is undone, not a normal win's steps run", async () => {
    // Was "alert only" (owner decision 2026-10-25): the row stayed lost.
    // Codex-2hxff.70 records the win (lateWonAt, the outcome cleared) and
    // undoes the loss; the late-win suite below pins its steps.
    recordedAs('won', { lateWonAt: new Date(), lostAppliedAt: new Date() });
    const bundle = buildContext();

    await handlePaymentWebhook(
      createDisputeEvent({ status: 'won' }),
      mockStripe,
      bundle.context
    );

    expect(purchase.restoreAfterLateWin).toHaveBeenCalledWith(
      'dp_test_dispute'
    );
    expect(purchase.repayWonDispute).toHaveBeenCalledWith('dp_test_dispute');
    expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledWith(
      'dp_test_dispute',
      { status: 'won' }
    );
    // The normal win's restore and settle (re-pay plus mark) do not run.
    expect(purchase.restoreDisputedPurchase).not.toHaveBeenCalled();
    expect(purchase.settleWonDispute).not.toHaveBeenCalled();
    expect(purchase.processLostDispute).not.toHaveBeenCalled();
  });

  it("a subscription invoice's chargeback (no purchase for the PaymentIntent) still claws back the subscription's slices", async () => {
    purchase.processDispute?.mockResolvedValueOnce(undefined);
    const bundle = buildContext();

    await handlePaymentWebhook(
      createDisputeEvent(),
      mockStripe,
      bundle.context
    );
    await drainWaitUntil(bundle);

    expect(invalidateForUser).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();
    expect(mockReverseSubscription).toHaveBeenCalledWith(charge);
  });

  it('no PaymentIntent on the charge or the dispute: no purchase step, the subscription source still runs', async () => {
    mockRetrieve.mockResolvedValueOnce({
      id: 'ch_test',
      amount: 1999,
      payment_intent: null,
      metadata: {},
    });
    const bundle = buildContext();

    await handlePaymentWebhook(
      createDisputeEvent({ payment_intent: null }),
      mockStripe,
      bundle.context
    );

    expect(purchase.processDispute).not.toHaveBeenCalled();
    expect(purchase.clawBackPurchaseCharge).not.toHaveBeenCalled();
    expect(mockReverseSubscription).toHaveBeenCalledWith(charge);
  });

  it("another environment's charge is ignored and not recorded", async () => {
    mockRetrieve.mockResolvedValueOnce({
      id: 'ch_test',
      amount: 1999,
      payment_intent: 'pi_test_dispute',
      metadata: { codex_env: 'development' },
    });
    const bundle = buildContext({ ENVIRONMENT: 'production' });

    await handlePaymentWebhook(
      createDisputeEvent(),
      mockStripe,
      bundle.context
    );

    expect(purchase.recordDispute).not.toHaveBeenCalled();
    expect(purchase.processDispute).not.toHaveBeenCalled();
  });

  it('a status the record does not know is recorded as nothing, and nothing happens', async () => {
    purchase.recordDispute?.mockResolvedValueOnce(undefined);
    const bundle = buildContext();

    await handlePaymentWebhook(
      createDisputeEvent(),
      mockStripe,
      bundle.context
    );

    expect(purchase.processDispute).not.toHaveBeenCalled();
    expect(mockReverseSubscription).not.toHaveBeenCalled();
  });

  it.each([
    STRIPE_EVENTS.CHARGE_DISPUTE_CREATED,
    STRIPE_EVENTS.CHARGE_DISPUTE_UPDATED,
    STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
    STRIPE_EVENTS.CHARGE_DISPUTE_FUNDS_WITHDRAWN,
    STRIPE_EVENTS.CHARGE_DISPUTE_FUNDS_REINSTATED,
  ])('%s is handled: the dispute is recorded', async (type) => {
    const bundle = buildContext();

    await handlePaymentWebhook(
      { ...createDisputeEvent(), type } as Stripe.Event,
      mockStripe,
      bundle.context
    );

    expect(purchase.recordDispute).toHaveBeenCalledOnce();
  });

  it('no CACHE_KV binding: the services still run, with no cache or revocation side-effects', async () => {
    purchase.processDispute?.mockResolvedValueOnce({
      userId: 'user_nokv',
      orgId: 'org_nokv',
    });
    const bundle = buildContext({ CACHE_KV: undefined });

    await handlePaymentWebhook(
      createDisputeEvent(),
      mockStripe,
      bundle.context
    );

    expect(purchase.processDispute).toHaveBeenCalledOnce();
    expect(invalidateForUser).not.toHaveBeenCalled();
    expect(AccessRevocation).not.toHaveBeenCalled();
  });

  it('fire-and-forget: an AccessRevocation.revoke rejection does NOT surface', async () => {
    purchase.processDispute?.mockResolvedValueOnce({
      userId: 'user_fire',
      orgId: 'org_fire',
      accessEnded: true,
    });
    mockRevoke.mockRejectedValueOnce(new Error('KV unreachable'));
    const bundle = buildContext();

    await expect(
      handlePaymentWebhook(createDisputeEvent(), mockStripe, bundle.context)
    ).resolves.not.toThrow();
    await expect(drainWaitUntil(bundle)).resolves.not.toThrow();
    expect(mockRevoke).toHaveBeenCalledTimes(1);
    // A warning: the database mark still refuses, with the same reason.
    expect(bundle.mock._obs.warn).toHaveBeenCalledWith(
      'payment-webhook: AccessRevocation.revoke failed',
      expect.objectContaining({ userId: 'user_fire', error: 'KV unreachable' })
    );
    expect(bundle.mock._obs.error).not.toHaveBeenCalledWith(
      'payment-webhook: AccessRevocation.revoke failed',
      expect.anything()
    );
  });

  it('won: a failed clear of the block does not surface, and is logged at error (it refuses a settled buyer)', async () => {
    purchase.restoreDisputedPurchase?.mockResolvedValueOnce({
      userId: 'user_clear',
      orgId: 'org_clear',
    });
    mockClear.mockRejectedValueOnce(new Error('KV unreachable'));
    const bundle = buildContext();

    await expect(
      handlePaymentWebhook(
        {
          ...createDisputeEvent({ status: 'won' }),
          type: STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
        } as Stripe.Event,
        mockStripe,
        bundle.context
      )
    ).resolves.not.toThrow();
    await expect(drainWaitUntil(bundle)).resolves.not.toThrow();

    expect(mockClear).toHaveBeenCalledWith('user_clear', 'org_clear');
    expect(bundle.mock._obs.error).toHaveBeenCalledWith(
      'payment-webhook: AccessRevocation.clear failed',
      { userId: 'user_clear', orgId: 'org_clear', error: 'KV unreachable' }
    );
    expect(purchase.settleWonDispute).toHaveBeenCalledWith('dp_test_dispute');
  });

  // ── a subscription invoice's dispute (docs/payments/subscription-disputes.md)

  const disputedSubscription = {
    kind: 'tier',
    id: 'sub_row',
    stripeSubscriptionId: 'sub_stripe',
    userId: 'user_sub',
    organizationId: 'org_sub',
    status: 'active',
  };
  const disputeInput = {
    stripeDisputeId: 'dp_test_dispute',
    chargeId: 'ch_test',
    paymentIntentId: 'pi_test_dispute',
  };

  it('a chargeback on a subscription invoice pauses its access first, and its billing only after the clawback', async () => {
    subscription.pauseForDispute?.mockImplementationOnce(async () => {
      calls.push('pause');
      return disputedSubscription;
    });
    const bundle = buildContext();

    await handlePaymentWebhook(
      createDisputeEvent(),
      mockStripe,
      bundle.context
    );
    await drainWaitUntil(bundle);

    expect(subscription.pauseForDispute).toHaveBeenCalledWith(disputeInput);
    expect(mockRevoke).toHaveBeenCalledWith(
      'user_sub',
      'org_sub',
      'subscription_dispute'
    );
    expect(subscription.pauseBillingForDispute).toHaveBeenCalledWith(
      disputedSubscription,
      'dp_test_dispute'
    );
    expect(calls).toEqual(['pause', 'clawback', 'pauseBilling']);
  });

  it.each([
    ['pausing the purchase', 'processDispute'],
    ['the clawback', 'clawBackPurchaseCharge'],
  ] as const)('a chargeback whose opening fails at %s is alerted at error with an errorId, then rethrown for Stripe to redeliver', async (_step, method) => {
    const failure = new Error('database unavailable (test)');
    purchase[method]?.mockRejectedValueOnce(failure);
    recordedAs('needs_response', {
      purchaseId: 'purchase_open',
      subscriptionId: null,
      courseSubscriptionId: null,
    });
    const bundle = buildContext();

    await expect(
      handlePaymentWebhook(createDisputeEvent(), mockStripe, bundle.context)
    ).rejects.toBe(failure);

    expect(bundle.mock._obs.error).toHaveBeenCalledWith(
      expect.stringContaining(
        'A chargeback was recorded but opening it failed'
      ),
      {
        errorId: expect.any(String),
        disputeId: 'dp_test_dispute',
        chargeId: 'ch_test',
        purchaseId: 'purchase_open',
        subscriptionId: null,
        courseSubscriptionId: null,
        error: 'database unavailable (test)',
      }
    );
    expect(mockRelease).toHaveBeenCalledOnce();
  });

  it('a chargeback whose subscription billing pause fails at Stripe is alerted and rethrown, after its access pause and clawback', async () => {
    subscription.pauseForDispute?.mockImplementationOnce(async () => {
      calls.push('pause');
      return disputedSubscription;
    });
    const refused = new Error('No such subscription (test)');
    subscription.pauseBillingForDispute?.mockRejectedValueOnce(refused);
    const bundle = buildContext();

    await expect(
      handlePaymentWebhook(createDisputeEvent(), mockStripe, bundle.context)
    ).rejects.toBe(refused);

    expect(calls).toEqual(['pause', 'clawback']);
    expect(bundle.mock._obs.error).toHaveBeenCalledWith(
      expect.stringContaining(
        'A chargeback was recorded but opening it failed'
      ),
      expect.objectContaining({
        errorId: expect.any(String),
        disputeId: 'dp_test_dispute',
        error: 'No such subscription (test)',
      })
    );
  });

  it('a chargeback on a purchase pauses no subscription billing', async () => {
    const bundle = buildContext();

    await handlePaymentWebhook(
      createDisputeEvent(),
      mockStripe,
      bundle.context
    );

    expect(subscription.pauseBillingForDispute).not.toHaveBeenCalled();
  });

  it('won: the subscription is restored before the outcome is marked, and its block cleared', async () => {
    recordedAs('won');
    subscription.restoreAfterDispute?.mockImplementationOnce(async () => {
      calls.push('restore');
      return { subscription: disputedSubscription, restored: true };
    });
    purchase.settleWonDispute?.mockImplementationOnce(async () => {
      calls.push('settle');
    });
    const bundle = buildContext();

    await handlePaymentWebhook(
      {
        ...createDisputeEvent({ status: 'won' }),
        type: STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
      } as Stripe.Event,
      mockStripe,
      bundle.context
    );
    await drainWaitUntil(bundle);

    expect(subscription.restoreAfterDispute).toHaveBeenCalledWith(disputeInput);
    expect(mockClear).toHaveBeenCalledWith('user_sub', 'org_sub');
    expect(calls).toEqual(['restore', 'settle']);
  });

  it('won while another chargeback keeps the subscription paused: its block stays', async () => {
    recordedAs('won');
    subscription.restoreAfterDispute?.mockResolvedValueOnce({
      subscription: disputedSubscription,
      restored: false,
    });
    const bundle = buildContext();

    await handlePaymentWebhook(
      {
        ...createDisputeEvent({ status: 'won' }),
        type: STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
      } as Stripe.Event,
      mockStripe,
      bundle.context
    );
    await drainWaitUntil(bundle);

    expect(mockClear).not.toHaveBeenCalledWith('user_sub', 'org_sub');
  });

  it('lost: the subscription access ends first, the clawback runs, then it is cancelled at Stripe, then the outcome is marked', async () => {
    recordedAs('lost');
    subscription.pauseForDispute?.mockImplementationOnce(async () => {
      calls.push('pause');
      return disputedSubscription;
    });
    purchase.markDisputeOutcomeApplied?.mockImplementationOnce(async () => {
      calls.push('mark');
    });
    const bundle = buildContext();

    await handlePaymentWebhook(
      {
        ...createDisputeEvent({ status: 'lost' }),
        type: STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
      } as Stripe.Event,
      mockStripe,
      bundle.context
    );
    await drainWaitUntil(bundle);

    expect(subscription.cancelForLostDispute).toHaveBeenCalledWith(
      disputeInput
    );
    expect(mockRevoke).toHaveBeenCalledWith('user_sub', 'org_sub', 'refund');
    expect(calls).toEqual(['pause', 'clawback', 'cancel', 'mark']);
  });

  // ── `prevented` (Codex-2hxff.59 item 5) ──────────────────────────────────
  // Stripe defines it as a dispute "prevented from becoming a formal
  // chargeback": a closed inquiry, with nothing to restore or re-pay.

  function preventedEvent(): Stripe.Event {
    return {
      ...createDisputeEvent({ status: 'prevented' }),
      type: STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
    } as Stripe.Event;
  }

  it('prevented is a closed inquiry: marked applied, nothing restored, re-paid or clawed back, and no alert', async () => {
    purchase.countDisputeReversalSteps = vi.fn().mockResolvedValue(0);
    const bundle = buildContext();

    await handlePaymentWebhook(preventedEvent(), mockStripe, bundle.context);

    expect(purchase.countDisputeReversalSteps).toHaveBeenCalledWith(
      'dp_test_dispute'
    );
    expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledWith(
      'dp_test_dispute',
      { status: 'prevented' }
    );
    expect(purchase.restoreDisputedPurchase).not.toHaveBeenCalled();
    expect(purchase.settleWonDispute).not.toHaveBeenCalled();
    expect(mockReverseSubscription).not.toHaveBeenCalled();
    expect(bundle.mock._obs.error).not.toHaveBeenCalled();
  });

  it('a prevented dispute that has a dispute reversal step anyway is alerted at error with an errorId, and still marked applied', async () => {
    purchase.countDisputeReversalSteps = vi.fn().mockResolvedValue(2);
    recordedAs('prevented', {
      purchaseId: 'purchase_prev',
      subscriptionId: null,
      courseSubscriptionId: null,
    });
    const bundle = buildContext();

    await handlePaymentWebhook(preventedEvent(), mockStripe, bundle.context);

    // The chargeback handling ran too, so access and billing may be paused.
    expect(bundle.mock._obs.error).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(
        /ended 'prevented' after money was clawed back.*access and the subscription's billing may still be paused/
      ),
      {
        errorId: expect.any(String),
        disputeId: 'dp_test_dispute',
        chargeId: 'ch_test',
        purchaseId: 'purchase_prev',
        subscriptionId: null,
        courseSubscriptionId: null,
        reversalSteps: 2,
      }
    );
    expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledWith(
      'dp_test_dispute',
      { status: 'prevented' }
    );
    expect(purchase.settleWonDispute).not.toHaveBeenCalled();
  });

  // ── a late win: lost, then decided for us after all (Codex-2hxff.70;
  // late-win data design §4, §7, §11). recordDispute's lost → won move
  // hands back the row won, with lateWonAt set and the outcome cleared.

  describe('a late win (Codex-2hxff.70)', () => {
    const WEB = 'https://revelations.studio';
    const WINTER_LIGHT = {
      contentTitle: 'Winter Light',
      amountCents: 2400,
      paidAt: '2026-09-03T10:15:00.000Z',
      isCourse: false,
    };
    // Where `findItemLink` finds each kind of item (Codex-0u7kb).
    const WINTER_LIGHT_PAGE = {
      kind: 'org_content',
      contentId: 'content_wl',
      slug: 'winter-light',
      organizationSlug: 'hollow-oak',
    };
    const FIELD_NOTES_PAGE = {
      kind: 'personal_content',
      contentId: 'content_fn',
      slug: 'field-notes',
      creatorUsername: 'alex-creator',
    };
    const COLOUR_GRADING_PAGE = {
      kind: 'course',
      courseId: 'course_cg',
      slug: 'colour-grading',
      organizationSlug: 'northlight',
    };

    function recordedLateWin(extra: Record<string, unknown> = {}) {
      recordedAs('won', {
        lateWonAt: new Date('2026-12-14T09:00:00Z'),
        lostAppliedAt: new Date('2026-11-16T10:00:00Z'),
        purchaseId: 'purchase_late',
        subscriptionId: null,
        courseSubscriptionId: null,
        ...extra,
      });
    }

    function restoredAs(
      outcome: string,
      email: Record<string, unknown> | null = null
    ) {
      purchase.restoreAfterLateWin?.mockImplementationOnce(async () => {
        calls.push('restore purchase');
        return {
          outcome,
          userId: 'user_late',
          orgId: 'org_late',
          purchaseId: 'purchase_late',
          email,
        };
      });
    }

    const wonEvent = () =>
      ({
        ...createDisputeEvent({ status: 'won' }),
        type: STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
      }) as Stripe.Event;

    async function deliver(bundle = buildContext({ WEB_APP_URL: WEB })) {
      await handlePaymentWebhook(wonEvent(), mockStripe, bundle.context);
      await drainWaitUntil(bundle);
      return bundle;
    }

    const sent = () =>
      vi.mocked(sendEmailToWorker).mock.calls.map((call) => call[2]);

    beforeEach(() => {
      mockRetrieve.mockResolvedValue({
        id: 'ch_test',
        amount: 1999,
        payment_intent: 'pi_test_dispute',
        metadata: {},
        billing_details: { email: 'ellen@example.com', name: 'Ellen Marsh' },
      });
      purchase.repayWonDispute?.mockImplementation(async () => {
        calls.push('repay');
        return { repaid: 2, cancelled: 1, debtsClosed: 0 };
      });
      purchase.refundFirstPaymentAfterLateWin?.mockImplementation(async () => {
        calls.push('refund');
        return 'done';
      });
      purchase.markDisputeOutcomeApplied?.mockImplementation(async () => {
        calls.push('mark');
      });
      purchase.claimLateWinBuyerEmail?.mockImplementation(async () => {
        calls.push('claim');
        return true;
      });
      purchase.findItemLink?.mockImplementation(async () => {
        calls.push('link');
        return WINTER_LIGHT_PAGE;
      });
      vi.mocked(sendEmailToWorker).mockImplementation(() => {
        calls.push('send');
      });
    });

    /** The one access-restored email sent, and its link. */
    function emailLink(): unknown {
      const emails = sent().filter(
        (email) => email.templateName === 'purchase-access-restored'
      );
      expect(emails).toHaveLength(1);
      return emails[0]?.data.itemUrl;
    }

    it("undoes the loss in order: the buyer, the subscription, the money, the email's link, then the outcome; then the buyer is told, once", async () => {
      recordedLateWin();
      restoredAs('restored', WINTER_LIGHT);

      const bundle = await deliver();

      // The link is read before the mark: from the mark to the send, only
      // the email's claim is awaited.
      expect(calls).toEqual([
        'restore purchase',
        'restore',
        'repay',
        'link',
        'mark',
        'claim',
        'send',
      ]);
      expect(purchase.findItemLink).toHaveBeenCalledExactlyOnceWith(
        'purchase_late'
      );
      expect(purchase.restoreAfterLateWin).toHaveBeenCalledWith(
        'dp_test_dispute'
      );
      expect(subscription.restoreAfterDispute).toHaveBeenCalledWith(
        disputeInput
      );
      expect(purchase.refundFirstPaymentAfterLateWin).not.toHaveBeenCalled();
      expect(invalidateForUser).toHaveBeenCalledWith(
        expect.anything(),
        expect.any(Function),
        expect.objectContaining({ userId: 'user_late' }),
        expect.anything()
      );
      // The loss's block expired long ago; cleared anyway for a restore.
      expect(mockClear).toHaveBeenCalledWith('user_late', 'org_late');
      // Q6: one info line, ids and counts only.
      expect(bundle.mock._obs.info).toHaveBeenCalledWith(
        'Late win: loss undone',
        {
          disputeId: 'dp_test_dispute',
          chargeId: 'ch_test',
          purchaseId: 'purchase_late',
          subscriptionId: null,
          courseSubscriptionId: null,
          outcome: 'restored',
          repaid: 2,
          cancelled: 1,
          debtsClosed: 0,
          refund: 'none',
        }
      );
      expect(bundle.mock._obs.error).not.toHaveBeenCalled();
      expect(sendEmailToWorker).toHaveBeenCalledWith(
        bundle.context.env,
        bundle.context.executionCtx,
        {
          to: 'ellen@example.com',
          templateName: 'purchase-access-restored',
          category: 'transactional',
          userId: 'user_late',
          organizationId: 'org_late',
          data: {
            userName: 'Ellen Marsh',
            contentTitle: 'Winter Light',
            accessSentence: "so it's back in your library and ready to watch.",
            amount: '£24.00',
            paidOn: '03/09/2026',
            itemUrl:
              'https://hollow-oak.revelations.studio/content/winter-light',
            buttonLabel: 'Watch now',
          },
        }
      );
    });

    const COLOUR_GRADING = {
      contentTitle: 'Colour Grading Masterclass',
      amountCents: 9900,
      paidAt: '2026-09-02T08:00:00.000Z',
      isCourse: true,
    };

    it("a course's email names the course in its sentence and its button", async () => {
      recordedLateWin();
      restoredAs('restored', COLOUR_GRADING);
      purchase.findItemLink?.mockResolvedValueOnce(COLOUR_GRADING_PAGE);

      await deliver();

      expect(sent()[0]?.data).toMatchObject({
        contentTitle: 'Colour Grading Masterclass',
        accessSentence: 'so the course is open to you again.',
        amount: '£99.00',
        paidOn: '02/09/2026',
        buttonLabel: 'Go to the course',
      });
    });

    // ── the email's button (Codex-0u7kb's link, review C1): the item's own
    // page, found by the purchase, as the receipt links it.

    it.each([
      [
        'org content',
        WINTER_LIGHT,
        WINTER_LIGHT_PAGE,
        'https://hollow-oak.revelations.studio/content/winter-light',
      ],
      [
        'personal content',
        WINTER_LIGHT,
        FIELD_NOTES_PAGE,
        'https://creators.revelations.studio/@alex-creator/content/field-notes',
      ],
      [
        'a course (its journey dashboard)',
        COLOUR_GRADING,
        COLOUR_GRADING_PAGE,
        'https://northlight.revelations.studio/journeys/colour-grading/dashboard',
      ],
    ])("%s: the button opens the item's own page", async (_kind, email, page, expected) => {
      recordedLateWin();
      restoredAs('restored', email);
      purchase.findItemLink?.mockResolvedValueOnce(page);

      await deliver();

      expect(purchase.findItemLink).toHaveBeenCalledExactlyOnceWith(
        'purchase_late'
      );
      expect(emailLink()).toBe(expected);
    });

    it('in development: the same pages on the dev host', async () => {
      recordedLateWin();
      restoredAs('restored', WINTER_LIGHT);

      await deliver(buildContext({ WEB_APP_URL: 'http://lvh.me:3000' }));

      expect(emailLink()).toBe(
        'http://hollow-oak.lvh.me:3000/content/winter-light'
      );
    });

    // The old link, pinned as WRONG so it cannot come back: the platform
    // host has no `/content/<id>` or `/courses/<id>` route.
    it.each([
      ['content', WINTER_LIGHT, WINTER_LIGHT_PAGE, '/content/content_wl'],
      ['course', COLOUR_GRADING, COLOUR_GRADING_PAGE, '/courses/course_cg'],
    ])('a %s email never links the item id on the platform host', async (_kind, email, page, oldPath) => {
      recordedLateWin();
      restoredAs('restored', email);
      purchase.findItemLink?.mockResolvedValueOnce(page);

      await deliver();

      const link = String(emailLink());
      expect(link).not.toBe(`${WEB}${oldPath}`);
      expect(new URL(link).host).not.toBe(new URL(WEB).host);
    });

    it('an item with no page: the button opens the library on the platform, with a warn of ids, and the email still goes', async () => {
      recordedLateWin();
      restoredAs('restored', WINTER_LIGHT);
      purchase.findItemLink?.mockResolvedValueOnce(null);

      const bundle = await deliver();

      expect(emailLink()).toBe('https://revelations.studio/library');
      expect(bundle.mock._obs.warn).toHaveBeenCalledExactlyOnceWith(
        "A purchase's item has no page to link to, so its email links the library",
        { purchaseId: 'purchase_late' }
      );
      expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledOnce();
    });

    it('a lookup that fails: the library link, alerted with an errorId; the undo is neither failed nor retried', async () => {
      recordedLateWin();
      restoredAs('restored', WINTER_LIGHT);
      purchase.findItemLink?.mockRejectedValueOnce(
        Object.assign(new Error('Connection terminated'), {
          code: 'ECONNRESET',
        })
      );

      const bundle = await deliver();

      expect(emailLink()).toBe('https://revelations.studio/library');
      expect(bundle.mock._obs.error).toHaveBeenCalledExactlyOnceWith(
        "A purchase's item page could not be looked up, so its email links the library",
        expect.objectContaining({
          errorId: expect.any(String),
          purchaseId: 'purchase_late',
        })
      );
      expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledOnce();
    });

    // Once the outcome is marked nothing comes back for the email (the next
    // delivery stops at the record), so a request cancelled from the mark on
    // must still have handed it to the mailer: from the mark, no read
    // returns.
    it('a request cancelled once the outcome is marked still hands its email to the mailer', async () => {
      let marked = false;
      purchase.markDisputeOutcomeApplied?.mockImplementationOnce(async () => {
        marked = true;
      });
      purchase.findItemLink?.mockImplementation(() =>
        marked ? new Promise(() => {}) : Promise.resolve(WINTER_LIGHT_PAGE)
      );
      recordedLateWin();
      restoredAs('restored', WINTER_LIGHT);
      const bundle = buildContext({ WEB_APP_URL: WEB });

      const delivery = handlePaymentWebhook(
        wonEvent(),
        mockStripe,
        bundle.context
      );
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(marked).toBe(true);
      expect(emailLink()).toBe(
        'https://hollow-oak.revelations.studio/content/winter-light'
      );
      await delivery;
    });

    it('no read where no email would be sent: bought again, a duplicate, refunds standing, another dispute, or a pending refund', async () => {
      for (const outcome of [
        'rebought',
        'duplicate',
        'still_refunded',
        'dispute_holds',
      ]) {
        recordedLateWin();
        restoredAs(outcome);
        await deliver();
      }
      recordedLateWin();
      restoredAs('rebought');
      purchase.refundFirstPaymentAfterLateWin?.mockResolvedValueOnce('pending');
      await deliver();

      expect(purchase.findItemLink).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
    });

    it('bought again: the first payment is refunded after the re-pay, for this dispute and charge, then marked; nobody is emailed (Q1)', async () => {
      recordedLateWin();
      restoredAs('rebought');

      const bundle = await deliver();

      expect(calls).toEqual([
        'restore purchase',
        'restore',
        'repay',
        'refund',
        'mark',
      ]);
      // The dispute and the amount key the refund
      // (late_win_refund_<dispute>_<amount>), and its id is written once, so
      // a rerun makes no second one (owner D69).
      expect(purchase.refundFirstPaymentAfterLateWin).toHaveBeenCalledWith(
        'dp_test_dispute',
        { id: 'ch_test', amountCents: 1999 },
        'test'
      );
      expect(purchase.claimLateWinBuyerEmail).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
      // Their access is through the new purchase: no block to clear.
      expect(mockClear).not.toHaveBeenCalled();
      expect(bundle.mock._obs.info).toHaveBeenCalledWith(
        'Late win: loss undone',
        expect.objectContaining({ outcome: 'rebought', refund: 'done' })
      );
    });

    it('a late-won duplicate payment is refunded too (owner, "Refund it"): after the re-pay, for this dispute and charge, then marked; nobody is emailed', async () => {
      recordedLateWin();
      restoredAs('duplicate');

      const bundle = await deliver();

      expect(calls).toEqual([
        'restore purchase',
        'restore',
        'repay',
        'refund',
        'mark',
      ]);
      expect(purchase.refundFirstPaymentAfterLateWin).toHaveBeenCalledWith(
        'dp_test_dispute',
        { id: 'ch_test', amountCents: 1999 },
        'test'
      );
      expect(purchase.claimLateWinBuyerEmail).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
      expect(mockClear).not.toHaveBeenCalled();
      expect(bundle.mock._obs.info).toHaveBeenCalledWith(
        'Late win: loss undone',
        expect.objectContaining({ outcome: 'duplicate', refund: 'done' })
      );
    });

    it('a late-won blocked sale of unavailable content is refunded as a duplicate is: it granted nothing (Codex-z1t3c)', async () => {
      recordedLateWin();
      restoredAs('unavailable');

      const bundle = await deliver();

      expect(calls).toEqual([
        'restore purchase',
        'restore',
        'repay',
        'refund',
        'mark',
      ]);
      expect(purchase.refundFirstPaymentAfterLateWin).toHaveBeenCalledWith(
        'dp_test_dispute',
        { id: 'ch_test', amountCents: 1999 },
        'test'
      );
      expect(purchase.claimLateWinBuyerEmail).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
      expect(mockClear).not.toHaveBeenCalled();
      expect(bundle.mock._obs.info).toHaveBeenCalledWith(
        'Late win: loss undone',
        expect.objectContaining({ outcome: 'unavailable', refund: 'done' })
      );
    });

    it("nothing is marked while the refund is pending at Stripe: its re-pay rows stay held for the hourly reconcile's next run", async () => {
      recordedLateWin();
      restoredAs('rebought');
      purchase.refundFirstPaymentAfterLateWin?.mockResolvedValueOnce('pending');

      const bundle = await deliver();

      expect(purchase.markDisputeOutcomeApplied).not.toHaveBeenCalled();
      expect(bundle.mock._obs.info).not.toHaveBeenCalledWith(
        'Late win: loss undone',
        expect.anything()
      );
      // Waiting is not a fault (§11).
      expect(bundle.mock._obs.error).not.toHaveBeenCalled();
    });

    it("a refund Stripe refuses is alerted at error with Stripe's code, type and status on every try, rethrown, and nothing is marked", async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        recordedLateWin();
        restoredAs('rebought');
        const refusal = new LateWinRefundRefusedError({
          disputeId: 'dp_test_dispute',
          purchaseId: 'purchase_late',
          stripeCode: 'charge_disputed',
          stripeType: 'StripeInvalidRequestError',
          stripeStatusCode: 400,
        });
        purchase.refundFirstPaymentAfterLateWin?.mockRejectedValueOnce(refusal);
        const bundle = buildContext({ WEB_APP_URL: WEB });

        await expect(
          handlePaymentWebhook(wonEvent(), mockStripe, bundle.context)
        ).rejects.toBe(refusal);

        expect(bundle.mock._obs.error).toHaveBeenCalledExactlyOnceWith(
          'Late win: Stripe refused the refund of a payment the buyer made twice (bought again, or a duplicate). Nothing is marked; it is retried hourly',
          {
            errorId: expect.any(String),
            disputeId: 'dp_test_dispute',
            purchaseId: 'purchase_late',
            stripeCode: 'charge_disputed',
            stripeType: 'StripeInvalidRequestError',
            stripeStatusCode: 400,
          }
        );
      }
      expect(purchase.markDisputeOutcomeApplied).not.toHaveBeenCalled();
    });

    it('a refund Stripe could not be asked for (an outage, a rate limit, a key without the right) is alerted as could not be refunded, never as refused, with what Stripe answered', async () => {
      for (const [stripeType, stripeStatusCode] of [
        ['StripeConnectionError', null],
        ['StripeAPIError', 500],
        ['StripePermissionError', 403],
        [null, null],
      ] as const) {
        recordedLateWin();
        restoredAs('rebought');
        const failure = new LateWinRefundRefusedError({
          disputeId: 'dp_test_dispute',
          purchaseId: 'purchase_late',
          stripeCode: null,
          stripeType,
          stripeStatusCode,
        });
        purchase.refundFirstPaymentAfterLateWin?.mockRejectedValueOnce(failure);
        const bundle = buildContext({ WEB_APP_URL: WEB });

        await expect(
          handlePaymentWebhook(wonEvent(), mockStripe, bundle.context)
        ).rejects.toBe(failure);

        expect(bundle.mock._obs.error).toHaveBeenCalledExactlyOnceWith(
          'Late win: a payment the buyer made twice (bought again, or a duplicate) could not be refunded. Nothing is marked; it is retried hourly',
          {
            errorId: expect.any(String),
            disputeId: 'dp_test_dispute',
            purchaseId: 'purchase_late',
            stripeCode: null,
            stripeType,
            stripeStatusCode,
          }
        );
      }
      expect(purchase.markDisputeOutcomeApplied).not.toHaveBeenCalled();
    });

    it('another error from the refund step is rethrown without the refusal alert, even one carrying a stripeCode', async () => {
      recordedLateWin();
      restoredAs('rebought');
      const other = new BusinessLogicError('not a refusal (test)', {
        stripeCode: 'charge_disputed',
      });
      purchase.refundFirstPaymentAfterLateWin?.mockRejectedValueOnce(other);
      const bundle = buildContext({ WEB_APP_URL: WEB });

      await expect(
        handlePaymentWebhook(wonEvent(), mockStripe, bundle.context)
      ).rejects.toBe(other);

      for (const alert of [
        'Stripe refused the refund',
        'could not be refunded',
      ]) {
        expect(bundle.mock._obs.error).not.toHaveBeenCalledWith(
          expect.stringContaining(alert),
          expect.anything()
        );
      }
      expect(purchase.markDisputeOutcomeApplied).not.toHaveBeenCalled();
    });

    it('refunds that still stand, or another dispute holding it: the loss is undone and marked, and nobody is refunded or emailed', async () => {
      for (const outcome of ['still_refunded', 'dispute_holds']) {
        recordedLateWin();
        restoredAs(outcome);

        await deliver();
      }

      expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledTimes(2);
      expect(purchase.refundFirstPaymentAfterLateWin).not.toHaveBeenCalled();
      expect(purchase.claimLateWinBuyerEmail).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
      expect(mockClear).not.toHaveBeenCalled();
    });

    it('the email is claimed before it is sent: a claim already taken sends nothing', async () => {
      recordedLateWin();
      restoredAs('restored', WINTER_LIGHT);
      purchase.claimLateWinBuyerEmail?.mockResolvedValueOnce(false);

      await deliver();

      expect(purchase.claimLateWinBuyerEmail).toHaveBeenCalledExactlyOnceWith(
        'dp_test_dispute'
      );
      expect(sendEmailToWorker).not.toHaveBeenCalled();
    });

    it('no address on the charge: nothing is read, claimed or sent, and the loss is still undone; logged at warn with ids', async () => {
      recordedLateWin();
      restoredAs('restored', WINTER_LIGHT);
      mockRetrieve.mockResolvedValueOnce({
        id: 'ch_test',
        amount: 1999,
        payment_intent: 'pi_test_dispute',
        metadata: {},
        billing_details: { email: null, name: null },
        receipt_email: null,
      });

      const bundle = await deliver();

      expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledOnce();
      expect(purchase.findItemLink).not.toHaveBeenCalled();
      expect(purchase.claimLateWinBuyerEmail).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
      expect(bundle.mock._obs.warn).toHaveBeenCalledExactlyOnceWith(
        "Late win: the buyer's access-restored email was not sent: the charge has no email address",
        {
          errorId: expect.any(String),
          disputeId: 'dp_test_dispute',
          userId: 'user_late',
        }
      );
    });

    it.each([
      ['unset', undefined],
      ['not a URL', 'revelations.studio'],
      ['host:port with no scheme', 'lvh.me:3000'],
    ])('WEB_APP_URL %s: alerted with ids; nothing is read, claimed or sent, and the loss is still undone', async (_case, webAppUrl) => {
      recordedLateWin();
      restoredAs('restored', WINTER_LIGHT);

      const bundle = await deliver(buildContext({ WEB_APP_URL: webAppUrl }));

      expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledOnce();
      expect(purchase.findItemLink).not.toHaveBeenCalled();
      expect(purchase.claimLateWinBuyerEmail).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
      expect(bundle.mock._obs.error).toHaveBeenCalledExactlyOnceWith(
        "WEB_APP_URL is unset or not a URL: the late win's access-restored email has no working link, so it was not sent",
        { errorId: expect.any(String), disputeId: 'dp_test_dispute' }
      );
    });

    it('an item whose title cannot be read: the loss is undone and nothing is read or sent, logged at warn with ids', async () => {
      recordedLateWin();
      restoredAs('restored', null);

      const bundle = await deliver();

      expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledOnce();
      expect(purchase.findItemLink).not.toHaveBeenCalled();
      expect(purchase.claimLateWinBuyerEmail).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
      expect(bundle.mock._obs.warn).toHaveBeenCalledExactlyOnceWith(
        "Late win: the buyer's access-restored email was not sent: the item's title could not be read",
        {
          errorId: expect.any(String),
          disputeId: 'dp_test_dispute',
          userId: 'user_late',
        }
      );
      expect(bundle.mock._obs.error).not.toHaveBeenCalled();
    });

    it('a claim that fails is alerted at error with ids and its root cause, never the address: the outcome is marked, so nothing retries the email', async () => {
      recordedLateWin();
      restoredAs('restored', WINTER_LIGHT);
      // As the service's handleError wraps it: a generic message, the
      // driver's error underneath.
      purchase.claimLateWinBuyerEmail?.mockRejectedValueOnce(
        new InternalServiceError('An unexpected error occurred', undefined, {
          cause: Object.assign(new Error('connection reset (test)'), {
            code: 'ECONNRESET',
          }),
        })
      );

      const bundle = await deliver();

      expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledOnce();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
      expect(bundle.mock._obs.error).toHaveBeenCalledExactlyOnceWith(
        "Late win: the buyer's access-restored email could not be claimed, so it was not sent, and it is not retried",
        {
          errorId: expect.any(String),
          disputeId: 'dp_test_dispute',
          userId: 'user_late',
          error: 'An unexpected error occurred',
          cause: {
            name: 'Error',
            message: 'connection reset (test)',
            code: 'ECONNRESET',
          },
        }
      );
      expect(JSON.stringify(bundle.mock._obs.error.mock.calls)).not.toContain(
        'ellen@example.com'
      );
      expect(bundle.mock._obs.warn).not.toHaveBeenCalled();
    });

    it("a subscription invoice's late win: no purchase; the subscription is restored as a win restores it, re-paid, marked, and not emailed (Q2)", async () => {
      recordedLateWin({ purchaseId: null, subscriptionId: 'sub_row' });
      // Ended by the loss: it grants nothing and is not live at Stripe.
      subscription.restoreAfterDispute?.mockImplementationOnce(async () => {
        calls.push('restore');
        return { subscription: disputedSubscription, restored: false };
      });

      await deliver();

      expect(calls).toEqual(['restore', 'repay', 'mark']);
      expect(mockClear).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
    });

    it('a late win already applied (settled by hand under release step R18) stops at the record: nothing restored, re-paid, refunded or sent', async () => {
      recordedLateWin({ outcomeAppliedAt: new Date('2026-12-15T10:00:00Z') });

      await deliver();

      expect(purchase.restoreAfterLateWin).not.toHaveBeenCalled();
      expect(subscription.restoreAfterDispute).not.toHaveBeenCalled();
      expect(purchase.repayWonDispute).not.toHaveBeenCalled();
      expect(purchase.refundFirstPaymentAfterLateWin).not.toHaveBeenCalled();
      expect(purchase.markDisputeOutcomeApplied).not.toHaveBeenCalled();
      expect(purchase.claimLateWinBuyerEmail).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
    });

    it('a refused won → lost is alerted at error only when Stripe says the dispute is lost now; nothing changes', async () => {
      const lostEvent = () =>
        ({
          ...createDisputeEvent({ status: 'lost' }),
          type: STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
        }) as Stripe.Event;

      // A late `lost` event the win overtook: Stripe says won. No fault.
      recordedAs('won', {
        refusedLost: true,
        outcomeAppliedAt: new Date(),
      });
      mockDisputeRetrieve.mockResolvedValueOnce({
        id: 'dp_test_dispute',
        status: 'won',
      });
      const overtaken = buildContext();
      await handlePaymentWebhook(lostEvent(), mockStripe, overtaken.context);
      expect(overtaken.mock._obs.error).not.toHaveBeenCalled();

      // Stripe itself says lost now.
      recordedAs('won', {
        refusedLost: true,
        outcomeAppliedAt: new Date(),
      });
      mockDisputeRetrieve.mockResolvedValueOnce({
        id: 'dp_test_dispute',
        status: 'lost',
      });
      const reported = buildContext();
      await handlePaymentWebhook(lostEvent(), mockStripe, reported.context);
      expect(reported.mock._obs.error).toHaveBeenCalledExactlyOnceWith(
        'A won dispute was reported lost: nothing changed, check it in Stripe',
        { errorId: expect.any(String), disputeId: 'dp_test_dispute' }
      );

      expect(mockDisputeRetrieve).toHaveBeenCalledTimes(2);
      expect(mockDisputeRetrieve).toHaveBeenCalledWith('dp_test_dispute');
      expect(purchase.processLostDispute).not.toHaveBeenCalled();
      expect(purchase.markDisputeOutcomeApplied).not.toHaveBeenCalled();
    });

    it('any other refused move reads nothing from Stripe and raises nothing', async () => {
      recordedAs('lost', { outcomeAppliedAt: new Date() });
      const bundle = buildContext();

      await handlePaymentWebhook(
        createDisputeEvent({ status: 'warning_closed' }),
        mockStripe,
        bundle.context
      );

      expect(mockDisputeRetrieve).not.toHaveBeenCalled();
      expect(bundle.mock._obs.error).not.toHaveBeenCalled();
    });
  });

  describe('an appeal of a lost chargeback (Codex-wzaoh; owner D34)', () => {
    const appealEvent = (status: string) =>
      ({
        ...createDisputeEvent({ status }),
        type: STRIPE_EVENTS.CHARGE_DISPUTE_UPDATED,
      }) as Stripe.Event;
    /** The dispute as Stripe has it now. */
    const liveAs = (status: string) =>
      mockDisputeRetrieve.mockResolvedValueOnce({
        id: 'dp_test_dispute',
        object: 'dispute',
        charge: 'ch_test',
        payment_intent: 'pi_test_dispute',
        amount: 1999,
        currency: 'gbp',
        reason: 'fraudulent',
        status,
        created: 1_790_000_000,
      });
    const outcomeSteps = () => [
      purchase.processDispute,
      purchase.processLostDispute,
      purchase.settleWonDispute,
      purchase.restoreAfterLateWin,
      purchase.clawBackPurchaseCharge,
      purchase.markDisputeOutcomeApplied,
      subscription.pauseForDispute,
      subscription.cancelForLostDispute,
      subscription.restoreAfterDispute,
      mockReverseSubscription,
    ];

    const appliedAt = new Date('2026-11-01T09:00:00Z');
    const lostEvent = () =>
      ({
        ...createDisputeEvent({ status: 'lost' }),
        type: STRIPE_EVENTS.CHARGE_DISPUTE_CLOSED,
      }) as Stripe.Event;
    const stripeDown = () =>
      Object.assign(new Error('socket hang up (test)'), {
        type: 'StripeConnectionError',
      });
    /** What the handler threw, or undefined. */
    const thrownBy = (run: Promise<unknown>) =>
      run.then(
        () => undefined,
        (error: unknown) => error
      );

    it("records the LIVE appeal, never the event's, as lost with its appeal; an applied loss stops at the record", async () => {
      liveAs('appeal_under_review');
      recordedAs('lost', {
        appealStatus: 'appeal_under_review',
        outcomeAppliedAt: appliedAt,
      });
      const bundle = buildContext();

      await handlePaymentWebhook(
        appealEvent('appeal_needs_response'),
        mockStripe,
        bundle.context
      );

      expect(mockDisputeRetrieve).toHaveBeenCalledExactlyOnceWith(
        'dp_test_dispute'
      );
      // Stripe's raw status: the record reads an appeal as lost.
      expect(purchase.recordDispute).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          stripeDisputeId: 'dp_test_dispute',
          status: 'appeal_under_review',
          live: true,
        })
      );
      for (const step of outcomeSteps()) {
        expect(step).not.toHaveBeenCalled();
      }
      expect(mockRevoke).not.toHaveBeenCalled();
      expect(mockRelease).toHaveBeenCalledOnce();
    });

    it('a loss never applied is applied through its appeal: the lost path runs and marks it lost', async () => {
      liveAs('appeal_under_review');
      recordedAs('lost', {
        appealStatus: 'appeal_under_review',
        outcomeAppliedAt: null,
      });
      const bundle = buildContext();

      await handlePaymentWebhook(
        appealEvent('appeal_under_review'),
        mockStripe,
        bundle.context
      );

      expect(purchase.recordDispute).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ status: 'appeal_under_review', live: true })
      );
      expect(purchase.processLostDispute).toHaveBeenCalledWith(
        'pi_test_dispute',
        1999,
        'dp_test_dispute',
        { chargeId: 'ch_test' }
      );
      expect(
        purchase.markDisputeOutcomeApplied
      ).toHaveBeenCalledExactlyOnceWith('dp_test_dispute', { status: 'lost' });
    });

    it('an old appeal event after the bank decided records the decision Stripe has now, and that runs as usual', async () => {
      liveAs('lost');
      const bundle = buildContext();

      await handlePaymentWebhook(
        appealEvent('appeal_needs_response'),
        mockStripe,
        bundle.context
      );

      expect(purchase.recordDispute).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ status: 'lost', live: true })
      );
      expect(purchase.processLostDispute).toHaveBeenCalledWith(
        'pi_test_dispute',
        1999,
        'dp_test_dispute',
        { chargeId: 'ch_test' }
      );
      expect(purchase.markDisputeOutcomeApplied).toHaveBeenCalledWith(
        'dp_test_dispute',
        { status: 'lost' }
      );
    });

    it("a failed live read of an appeal throws a retryable 503 carrying Stripe's error, and nothing is recorded", async () => {
      const down = stripeDown();
      mockDisputeRetrieve.mockRejectedValueOnce(down);
      const bundle = buildContext();

      const failure = await thrownBy(
        handlePaymentWebhook(
          appealEvent('appeal_under_review'),
          mockStripe,
          bundle.context
        )
      );

      expect(failure).toBeInstanceOf(ServiceUnavailableError);
      expect(failure).toMatchObject({
        statusCode: 503,
        context: { disputeId: 'dp_test_dispute' },
      });
      expect((failure as Error).cause).toBe(down);
      expect(isTransientError(failure)).toBe(true);
      expect(purchase.recordDispute).not.toHaveBeenCalled();
      expect(mockRelease).toHaveBeenCalledOnce();
    });

    it("a stale `lost` event during an appeal records Stripe's live status instead: the appeal runs on, and its mark stays", async () => {
      recordedAs('lost', {
        appealStatus: 'appeal_under_review',
        appealCheck: true,
        outcomeAppliedAt: appliedAt,
      });
      liveAs('appeal_under_review');
      recordedAs('lost', {
        appealStatus: 'appeal_under_review',
        outcomeAppliedAt: appliedAt,
      });
      const bundle = buildContext();

      await handlePaymentWebhook(lostEvent(), mockStripe, bundle.context);

      expect(mockDisputeRetrieve).toHaveBeenCalledExactlyOnceWith(
        'dp_test_dispute'
      );
      expect(purchase.recordDispute).toHaveBeenCalledTimes(2);
      expect(purchase.recordDispute).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ status: 'lost', live: false })
      );
      expect(purchase.recordDispute).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ status: 'appeal_under_review', live: true })
      );
      for (const step of outcomeSteps()) {
        expect(step).not.toHaveBeenCalled();
      }
    });

    it.each([
      'lost',
      'won',
    ])("a `lost` event after an appeal, once the bank decided %s: Stripe's live decision is recorded, read once, and runs", async (decision) => {
      recordedAs('lost', {
        appealStatus: 'appeal_under_review',
        appealCheck: true,
        outcomeAppliedAt: appliedAt,
      });
      liveAs(decision);
      const bundle = buildContext();

      await handlePaymentWebhook(lostEvent(), mockStripe, bundle.context);

      expect(mockDisputeRetrieve).toHaveBeenCalledExactlyOnceWith(
        'dp_test_dispute'
      );
      expect(purchase.recordDispute).toHaveBeenCalledTimes(2);
      expect(purchase.recordDispute).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ status: decision, live: true })
      );
      // The record echoes it, unapplied: its own path runs.
      expect(
        decision === 'lost'
          ? purchase.processLostDispute
          : purchase.settleWonDispute
      ).toHaveBeenCalled();
    });

    it('a failed live read for a stale-or-not `lost` under appeal throws a retryable 503, and nothing more is recorded or done', async () => {
      recordedAs('lost', {
        appealStatus: 'appeal_under_review',
        appealCheck: true,
        outcomeAppliedAt: null,
      });
      const down = stripeDown();
      mockDisputeRetrieve.mockRejectedValueOnce(down);
      const bundle = buildContext();

      const failure = await thrownBy(
        handlePaymentWebhook(lostEvent(), mockStripe, bundle.context)
      );

      expect(failure).toBeInstanceOf(ServiceUnavailableError);
      expect((failure as Error).cause).toBe(down);
      expect(isTransientError(failure)).toBe(true);
      expect(purchase.recordDispute).toHaveBeenCalledOnce();
      for (const step of outcomeSteps()) {
        expect(step).not.toHaveBeenCalled();
      }
    });

    it.each([
      ['a `lost` event, read once for the alert', () => lostEvent()],
      [
        'an appeal event, read live once and not again for the alert',
        () => appealEvent('appeal_needs_response'),
      ],
    ])('a won dispute Stripe now has under appeal is a won reported lost: alerted at error, nothing changes; %s', async (_case, eventOf) => {
      recordedAs('won', { refusedLost: true, outcomeAppliedAt: appliedAt });
      liveAs('appeal_under_review');
      const bundle = buildContext();

      await handlePaymentWebhook(eventOf(), mockStripe, bundle.context);

      expect(mockDisputeRetrieve).toHaveBeenCalledExactlyOnceWith(
        'dp_test_dispute'
      );
      expect(bundle.mock._obs.error).toHaveBeenCalledExactlyOnceWith(
        'A won dispute was reported lost: nothing changed, check it in Stripe',
        { errorId: expect.any(String), disputeId: 'dp_test_dispute' }
      );
      for (const step of outcomeSteps()) {
        expect(step).not.toHaveBeenCalled();
      }
    });

    it("a permanent failure reading an appeal (Stripe's 404) is left as it is: acknowledged, never a 503, and nothing is recorded", async () => {
      const missing = Object.assign(new Error('No such dispute (test)'), {
        type: 'StripeInvalidRequestError',
        statusCode: 404,
        code: 'resource_missing',
      });
      mockDisputeRetrieve.mockRejectedValueOnce(missing);
      const bundle = buildContext();

      const failure = await thrownBy(
        handlePaymentWebhook(
          appealEvent('appeal_under_review'),
          mockStripe,
          bundle.context
        )
      );

      expect(failure).toBe(missing);
      expect(isTransientError(failure)).toBe(false);
      expect(purchase.recordDispute).not.toHaveBeenCalled();
    });

    it.each([
      'appeal_needs_response',
      'appeal_under_review',
    ])("an %s event for another environment's charge reads no dispute and records nothing", async (status) => {
      mockRetrieve.mockResolvedValueOnce({
        id: 'ch_test',
        amount: 1999,
        payment_intent: 'pi_test_dispute',
        metadata: { codex_env: 'development' },
      });
      const bundle = buildContext({ ENVIRONMENT: 'production' });

      await handlePaymentWebhook(
        appealEvent(status),
        mockStripe,
        bundle.context
      );

      expect(mockDisputeRetrieve).not.toHaveBeenCalled();
      expect(purchase.recordDispute).not.toHaveBeenCalled();
    });

    it("any other status records the event's own and reads no live dispute", async () => {
      for (const status of ['needs_response', 'lost', 'won']) {
        const bundle = buildContext();
        await handlePaymentWebhook(
          appealEvent(status),
          mockStripe,
          bundle.context
        );
        expect(purchase.recordDispute).toHaveBeenLastCalledWith(
          expect.objectContaining({ status })
        );
      }
      expect(mockDisputeRetrieve).not.toHaveBeenCalled();
    });
  });
});
