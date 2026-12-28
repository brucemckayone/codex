/**
 * Checkout Webhook Handler Tests
 *
 * Tests the handleCheckoutCompleted function which processes
 * checkout.session.completed Stripe webhook events.
 *
 * Key test scenarios:
 * - Successful purchase completion
 * - Payment status validation (skips non-paid)
 * - Metadata validation (handles invalid gracefully)
 * - Error handling (logs errors, doesn't throw)
 * - Idempotency (duplicate events handled safely)
 */

import type { KVNamespace } from '@cloudflare/workers-types';
import { CURRENCY } from '@codex/constants';
import {
  AfterCommitError,
  ServiceUnavailableError,
  UnsupportedCurrencyError,
  wrapError,
} from '@codex/service-errors';
import {
  createMockHonoContext,
  createMockStripeCheckoutEvent,
  type MockHonoContext,
} from '@codex/test-utils';
import type { WebhookServices } from '@codex/worker-utils';
import type { Context } from 'hono';
import type Stripe from 'stripe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StripeWebhookEnv } from '../../types';

// Mock modules before imports
// The handler gets its PurchaseService from the webhook composition root
// (Codex-2hxff.54). Mock that seam so each test hands over its own stub;
// every other export stays real.
vi.mock('@codex/worker-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/worker-utils')>();
  return {
    ...actual,
    createWebhookServices: vi.fn(),
    // The receipt: observed, never sent.
    sendEmailToWorker: vi.fn(),
  };
});

vi.mock('@codex/validation', () => ({
  courseCheckoutSessionMetadataSchema: {
    parse: vi.fn((data) => ({
      kind: 'course',
      customerId: data.customerId,
      courseId: data.courseId,
      organizationId: data.organizationId || null,
    })),
  },
  checkoutSessionMetadataSchema: {
    parse: vi.fn((data) => {
      if (!data?.customerId || !data?.contentId) {
        throw new Error('Invalid metadata');
      }
      return {
        customerId: data.customerId,
        contentId: data.contentId,
        organizationId: data.organizationId || null,
      };
    }),
  },
}));

import { checkoutSessionMetadataSchema } from '@codex/validation';
import { createWebhookServices, sendEmailToWorker } from '@codex/worker-utils';
import { isTransientError } from '../../utils/error-classification';
// Import after mocks
import { handleCheckoutCompleted } from '../checkout';

/**
 * Helper to create context with StripeWebhookEnv bindings.
 * Returns both the typed context for the handler and the mock for assertions.
 *
 * We cast through `unknown` because MockHonoContext implements only the subset
 * of Hono's Context methods actually used by the handler (get, env).
 */
function createContext(
  envOverrides: Partial<StripeWebhookEnv['Bindings']> = {}
): {
  context: Context<StripeWebhookEnv>;
  mock: MockHonoContext<StripeWebhookEnv['Bindings']>;
} {
  const mock = createMockHonoContext<StripeWebhookEnv['Bindings']>({
    // The web app's origin, as wrangler.jsonc's test env sets it: the
    // receipt's link is built on it (Codex-0u7kb).
    env: { WEB_APP_URL: 'http://lvh.me:3000', ...envOverrides },
  });
  return {
    context: mock as unknown as Context<StripeWebhookEnv>,
    mock,
  };
}

/**
 * Attach an `executionCtx` — createMockHonoContext omits it. Only the
 * service-initialisation tests need one, to prove the handler hands the
 * request's own context to `createWebhookServices`.
 */
function attachExecutionCtx(
  mock: MockHonoContext<StripeWebhookEnv['Bindings']>
): ExecutionContext {
  const executionCtx = {
    waitUntil: vi.fn(),
    passThroughOnException: vi.fn(),
  } as unknown as ExecutionContext;
  (mock as unknown as Record<string, unknown>).executionCtx = executionCtx;
  return executionCtx;
}

describe('handleCheckoutCompleted', () => {
  let mockStripe: Stripe;
  let mockCompletePurchase: ReturnType<typeof vi.fn>;
  let mockMarkCheckoutSessionCompleted: ReturnType<typeof vi.fn>;
  let mockClaimReceipt: ReturnType<typeof vi.fn>;
  let mockFindItemLink: ReturnType<typeof vi.fn>;
  let mockRelease: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();

    mockStripe = {} as Stripe;
    mockCompletePurchase = vi.fn().mockResolvedValue({
      organizationId: 'org_sold_it',
      id: 'purchase_123',
      customerId: 'user_123',
      contentId: 'content_456',
      status: 'completed',
      duplicateOfPurchaseId: null,
    });
    mockMarkCheckoutSessionCompleted = vi.fn().mockResolvedValue(undefined);
    // As the database claim answers for a live purchase: true once per
    // purchase, false after (Codex-mat01). Its SQL has its own test in
    // @codex/purchase (purchase-receipt-claim.integration.test.ts).
    const receiptsClaimed = new Set<string>();
    mockClaimReceipt = vi.fn(async (purchaseId: string) => {
      if (receiptsClaimed.has(purchaseId)) return false;
      receiptsClaimed.add(purchaseId);
      return true;
    });
    // Where the purchase's item lives. Its joins have their own test in
    // @codex/purchase (purchase-item-link.integration.test.ts).
    mockFindItemLink = vi.fn().mockResolvedValue({
      kind: 'org_content',
      contentId: 'content_456',
      slug: 'breathwork-basics',
      organizationSlug: 'studio-alpha',
    });
    mockRelease = vi.fn();

    // The registry's services, as the composition root hands them over.
    vi.mocked(createWebhookServices).mockResolvedValue({
      services: {
        purchase: {
          completePurchase: mockCompletePurchase,
          completeCoursePurchase: mockCompletePurchase,
          markCheckoutSessionCompleted: mockMarkCheckoutSessionCompleted,
          claimReceipt: mockClaimReceipt,
          findItemLink: mockFindItemLink,
        },
      } as unknown as WebhookServices['services'],
      background: (promise) => promise,
      release: mockRelease,
    });
  });

  describe('successful purchase completion', () => {
    it('should process valid checkout.session.completed event', async () => {
      const event = createMockStripeCheckoutEvent({
        eventId: 'evt_test_123',
        sessionId: 'cs_test_abc',
        paymentIntentId: 'pi_test_xyz',
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
        },
      }) as unknown as Stripe.Event;
      const { context, mock } = createContext();

      await handleCheckoutCompleted(event, mockStripe, context);

      // Verify the registry's services were built (once) for this event
      expect(createWebhookServices).toHaveBeenCalledOnce();

      // Verify completePurchase was called with correct params
      expect(mockCompletePurchase).toHaveBeenCalledWith(
        'pi_test_xyz',
        expect.objectContaining({
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
          amountPaidCents: 2999,
          currency: CURRENCY.GBP,
        })
      );

      // Verify success was logged
      expect(mock._obs.info).toHaveBeenCalledWith(
        'Purchase completed successfully',
        expect.objectContaining({
          purchaseId: 'purchase_123',
          customerId: 'user_123',
          contentId: 'content_456',
        })
      );

      // Verify the services' pool was released
      expect(mockRelease).toHaveBeenCalledOnce();
    });

    // Codex-2hxff.2 review (H5): the sale time is the event's `created` (kept
    // on every redelivery), never the time the webhook happens to run.
    it("passes the event's created time as paidAt", async () => {
      const event = createMockStripeCheckoutEvent({
        eventId: 'evt_test_paid_at',
        sessionId: 'cs_test_paid_at',
        paymentIntentId: 'pi_test_paid_at',
        metadata: { customerId: 'user_123', contentId: 'content_456' },
      }) as unknown as Stripe.Event;
      const created = 1_760_000_000;
      (event as { created: number }).created = created;
      const { context } = createContext();

      await handleCheckoutCompleted(event, mockStripe, context);

      expect(mockCompletePurchase).toHaveBeenCalledWith(
        'pi_test_paid_at',
        expect.objectContaining({ paidAt: new Date(created * 1000) })
      );
    });

    // Codex-2hxff.64 Q1: the agreement resolves when the checkout STARTED, so
    // a checkout opened before a creator's removal completes at the old split.
    it.each([
      ['content', { customerId: 'user_123', contentId: 'content_456' }],
      ['course', { kind: 'course', customerId: 'user_123', courseId: 'c_1' }],
    ])("passes the %s session's own created time as offerAt, apart from paidAt", async (_kind, metadata) => {
      const event = createMockStripeCheckoutEvent({
        paymentIntentId: 'pi_test_offer_at',
        metadata,
      }) as unknown as Stripe.Event;
      const sessionCreated = 1_759_999_000;
      const paid = 1_760_000_000;
      (event as { created: number }).created = paid;
      (event.data.object as { created?: number }).created = sessionCreated;

      await handleCheckoutCompleted(event, mockStripe, createContext().context);

      expect(mockCompletePurchase).toHaveBeenCalledWith(
        'pi_test_offer_at',
        expect.objectContaining({
          offerAt: new Date(sessionCreated * 1000),
          paidAt: new Date(paid * 1000),
        })
      );
    });

    it('should handle payment_intent as string', async () => {
      const event = createMockStripeCheckoutEvent({
        paymentIntentId: 'pi_string_123',
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
        },
      }) as unknown as Stripe.Event;
      const { context } = createContext();

      await handleCheckoutCompleted(event, mockStripe, context);

      expect(mockCompletePurchase).toHaveBeenCalledWith(
        'pi_string_123',
        expect.anything()
      );
    });
  });

  // Only a paid session completes a purchase (owner decision, Codex-2hxff.14).
  // A session completes `unpaid` when a delayed method is used: it is paid
  // later, if at all, so completing it now would grant what was not paid for.
  describe('payment status', () => {
    const metadata = {
      customerId: 'user_123',
      contentId: 'content_456',
      organizationId: 'org_789',
    };

    it('completes a paid session and marks its checkout completed', async () => {
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_paid',
        paymentStatus: 'paid',
        metadata,
      }) as unknown as Stripe.Event;
      const { context, mock } = createContext();

      await handleCheckoutCompleted(event, mockStripe, context);

      expect(mockCompletePurchase).toHaveBeenCalled();
      expect(mockMarkCheckoutSessionCompleted).toHaveBeenCalledWith('cs_paid');
      expect(mock._obs.error).not.toHaveBeenCalled();
    });

    it.each([
      'unpaid',
      'no_payment_required',
    ])('skips a %s session: nothing is completed or marked', async (paymentStatus) => {
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_not_paid',
        paymentStatus,
        metadata,
      }) as unknown as Stripe.Event;
      const { context, mock } = createContext();

      await handleCheckoutCompleted(event, mockStripe, context);

      expect(mockCompletePurchase).not.toHaveBeenCalled();
      expect(mockMarkCheckoutSessionCompleted).not.toHaveBeenCalled();
      expect(mock._obs.error).toHaveBeenCalledWith(
        'Skipping unpaid checkout session',
        expect.objectContaining({ sessionId: 'cs_not_paid', paymentStatus })
      );
    });

    it('a failure to record the session paid is logged, not thrown: the purchase stands and the receipt still goes', async () => {
      mockMarkCheckoutSessionCompleted.mockRejectedValueOnce(
        new Error('connection reset')
      );
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_mark_fails',
        paymentStatus: 'paid',
        metadata,
      }) as unknown as Stripe.Event;
      const { context, mock } = createContext();

      await expect(
        handleCheckoutCompleted(event, mockStripe, context)
      ).resolves.toBeUndefined();

      expect(mockCompletePurchase).toHaveBeenCalled();
      expect(mock._obs.error).toHaveBeenCalledWith(
        'Paid checkout session could not be marked completed',
        expect.objectContaining({ sessionId: 'cs_mark_fails' })
      );
      // The handler carries on to the library bump and the receipt.
      expect(mock._obs.info).toHaveBeenCalledWith(
        'Purchase completed successfully',
        expect.anything()
      );
    });

    it('a duplicate payment sends no receipt and bumps no library: its refund email says why', async () => {
      mockCompletePurchase.mockResolvedValueOnce({
        id: 'purchase_dup',
        customerId: 'user_123',
        contentId: 'content_456',
        status: 'refunded',
        duplicateOfPurchaseId: 'purchase_first',
      });
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_dup',
        paymentStatus: 'paid',
        metadata,
      }) as unknown as Stripe.Event;
      // A buyer email, so a receipt or its link's read could happen.
      (event.data.object as Stripe.Checkout.Session).customer_details = {
        email: 'buyer@example.com',
        name: 'Buyer',
      } as Stripe.Checkout.Session.CustomerDetails;
      const { context, mock } = createContext();
      const executionCtx = attachExecutionCtx(mock);

      await handleCheckoutCompleted(event, mockStripe, context);

      expect(mockMarkCheckoutSessionCompleted).toHaveBeenCalledWith('cs_dup');
      expect(executionCtx.waitUntil).not.toHaveBeenCalled();
      expect(mockFindItemLink).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
      expect(mock._obs.warn).toHaveBeenCalledWith(
        'Duplicate payment refunded instead of completed',
        expect.objectContaining({ purchaseId: 'purchase_dup' })
      );
      expect(mock._obs.info).not.toHaveBeenCalledWith(
        'Purchase completed successfully',
        expect.anything()
      );
    });

    it('a blocked sale of unavailable content sends no receipt and bumps no library (Codex-z1t3c)', async () => {
      mockCompletePurchase.mockResolvedValueOnce({
        id: 'purchase_gone',
        customerId: 'user_123',
        contentId: 'content_456',
        status: 'refunded',
        duplicateOfPurchaseId: null,
        refundReason: 'item_unavailable',
      });
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_gone',
        paymentStatus: 'paid',
        metadata,
      }) as unknown as Stripe.Event;
      // A buyer email, so a receipt or its link's read could happen.
      (event.data.object as Stripe.Checkout.Session).customer_details = {
        email: 'buyer@example.com',
        name: 'Buyer',
      } as Stripe.Checkout.Session.CustomerDetails;
      const { context, mock } = createContext();
      const executionCtx = attachExecutionCtx(mock);

      await handleCheckoutCompleted(event, mockStripe, context);

      expect(mockMarkCheckoutSessionCompleted).toHaveBeenCalledWith('cs_gone');
      expect(executionCtx.waitUntil).not.toHaveBeenCalled();
      expect(mockFindItemLink).not.toHaveBeenCalled();
      expect(mockClaimReceipt).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
      expect(mock._obs.warn).toHaveBeenCalledWith(
        'Payment for an unavailable item refunded instead of sold',
        expect.objectContaining({ purchaseId: 'purchase_gone' })
      );
      expect(mock._obs.info).not.toHaveBeenCalledWith(
        'Purchase completed successfully',
        expect.anything()
      );
    });

    it('a blocked sale of a course (its organisation deleted) sends no receipt either (Codex-z1t3c)', async () => {
      mockCompletePurchase.mockResolvedValueOnce({
        id: 'purchase_course_gone',
        customerId: 'user_123',
        courseId: 'c_1',
        status: 'refunded',
        duplicateOfPurchaseId: null,
        refundReason: 'item_unavailable',
      });
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_course_gone',
        paymentStatus: 'paid',
        metadata: { kind: 'course', customerId: 'user_123', courseId: 'c_1' },
      }) as unknown as Stripe.Event;
      (event.data.object as Stripe.Checkout.Session).customer_details = {
        email: 'buyer@example.com',
        name: 'Buyer',
      } as Stripe.Checkout.Session.CustomerDetails;
      const { context, mock } = createContext();

      await handleCheckoutCompleted(event, mockStripe, context);

      expect(mockClaimReceipt).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
      expect(mock._obs.warn).toHaveBeenCalledWith(
        'Payment for an unavailable item refunded instead of sold',
        expect.objectContaining({
          purchaseId: 'purchase_course_gone',
          courseId: 'c_1',
        })
      );
    });
  });

  describe('payment intent validation', () => {
    it('should log error and return early if payment_intent is missing', async () => {
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_test_abc',
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
        },
      }) as unknown as Stripe.Event;
      // Remove payment_intent from the session
      (event.data.object as Stripe.Checkout.Session).payment_intent =
        null as unknown as string;

      const { context, mock } = createContext();

      await handleCheckoutCompleted(event, mockStripe, context);

      expect(mock._obs.error).toHaveBeenCalledWith(
        'Missing payment intent ID',
        expect.objectContaining({ sessionId: 'cs_test_abc' })
      );
      expect(mockCompletePurchase).not.toHaveBeenCalled();
    });
  });

  describe('metadata validation', () => {
    it('should log error for missing customerId in metadata', async () => {
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_test_abc',
        metadata: {
          contentId: 'content_456',
          // Missing customerId - will cause validation to fail
        } as Record<string, string>,
      }) as unknown as Stripe.Event;
      const { context, mock } = createContext();

      // Make schema throw for missing customerId
      (
        checkoutSessionMetadataSchema.parse as ReturnType<typeof vi.fn>
      ).mockImplementationOnce(() => {
        throw new Error('Missing customerId');
      });

      await handleCheckoutCompleted(event, mockStripe, context);

      expect(mock._obs.error).toHaveBeenCalledWith(
        'Invalid checkout session metadata',
        expect.objectContaining({
          sessionId: 'cs_test_abc',
        })
      );
      expect(mockCompletePurchase).not.toHaveBeenCalled();
    });

    it('should log error for missing contentId in metadata', async () => {
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_test_abc',
        metadata: {
          customerId: 'user_123',
          // Missing contentId
        } as Record<string, string>,
      }) as unknown as Stripe.Event;
      const { context, mock } = createContext();

      (
        checkoutSessionMetadataSchema.parse as ReturnType<typeof vi.fn>
      ).mockImplementationOnce(() => {
        throw new Error('Missing contentId');
      });

      await handleCheckoutCompleted(event, mockStripe, context);

      expect(mock._obs.error).toHaveBeenCalledWith(
        'Invalid checkout session metadata',
        expect.anything()
      );
      expect(mockCompletePurchase).not.toHaveBeenCalled();
    });

    it('should handle null organizationId gracefully', async () => {
      const event = createMockStripeCheckoutEvent({
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          // No organizationId
        },
      }) as unknown as Stripe.Event;
      const { context } = createContext();

      (
        checkoutSessionMetadataSchema.parse as ReturnType<typeof vi.fn>
      ).mockReturnValueOnce({
        customerId: 'user_123',
        contentId: 'content_456',
        organizationId: null,
      });

      await handleCheckoutCompleted(event, mockStripe, context);

      expect(mockCompletePurchase).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          organizationId: null,
        })
      );
    });
  });

  describe('amount validation', () => {
    it('should log error for invalid amount_total', async () => {
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_test_abc',
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
        },
      }) as unknown as Stripe.Event;
      // Set invalid amount
      (event.data.object as Stripe.Checkout.Session).amount_total = null;

      const { context, mock } = createContext();

      await handleCheckoutCompleted(event, mockStripe, context);

      expect(mock._obs.error).toHaveBeenCalledWith(
        'Invalid amount_total',
        expect.objectContaining({ sessionId: 'cs_test_abc' })
      );
      expect(mockCompletePurchase).not.toHaveBeenCalled();
    });
  });

  describe('error handling', () => {
    /**
     * Error contract (post-Wave 2-3 hardening):
     *
     * The handler intentionally lets PurchaseService errors propagate so the
     * outer createWebhookHandler() wrapper can classify them as transient
     * (return 500 → Stripe retries) vs permanent (return 200 → acknowledge).
     * See workers/ecom-api/src/utils/webhook-handler.ts and
     * workers/ecom-api/src/utils/error-classification.ts.
     *
     * The handler MUST still run release() on the error path via its
     * try { ... } finally { release(); } block — DB connection leaks
     * on errors are a real safety regression under load.
     */

    it('should rethrow PurchaseService errors so the wrapper can classify them', async () => {
      const event = createMockStripeCheckoutEvent({
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
        },
      }) as unknown as Stripe.Event;
      const { context } = createContext();

      const dbError = new Error('Database connection failed');
      mockCompletePurchase.mockRejectedValueOnce(dbError);

      // Handler MUST surface the error to createWebhookHandler so it can
      // decide whether to return 500 (transient → retry) or 200 (permanent).
      await expect(
        handleCheckoutCompleted(event, mockStripe, context)
      ).rejects.toThrow('Database connection failed');
    });

    it('should always cleanup database connection even on error', async () => {
      const event = createMockStripeCheckoutEvent({
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
        },
      }) as unknown as Stripe.Event;
      const { context } = createContext();

      mockCompletePurchase.mockRejectedValueOnce(new Error('Test error'));

      // Release runs in a `finally` block — assert it fired even though
      // the handler rethrew the underlying error.
      await expect(
        handleCheckoutCompleted(event, mockStripe, context)
      ).rejects.toThrow('Test error');

      expect(mockRelease).toHaveBeenCalledOnce();
    });

    it('should preserve error type and message for the wrapper to log', async () => {
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_specific_session',
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
        },
      }) as unknown as Stripe.Event;
      const { context } = createContext();

      const testError = new Error('Specific failure reason');
      testError.name = 'PaymentProcessingError';
      mockCompletePurchase.mockRejectedValueOnce(testError);

      // Error must propagate intact (name + message) so the wrapper's
      // classification + log output retains full context.
      await expect(
        handleCheckoutCompleted(event, mockStripe, context)
      ).rejects.toMatchObject({
        name: 'PaymentProcessingError',
        message: 'Specific failure reason',
      });
    });
  });

  describe('idempotency', () => {
    it('should handle duplicate events gracefully via PurchaseService idempotency', async () => {
      const event = createMockStripeCheckoutEvent({
        paymentIntentId: 'pi_duplicate_123',
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
        },
      }) as unknown as Stripe.Event;
      const { context, mock } = createContext();

      // First call returns new purchase
      mockCompletePurchase.mockResolvedValueOnce({
        id: 'purchase_123',
        customerId: 'user_123',
        contentId: 'content_456',
      });

      await handleCheckoutCompleted(event, mockStripe, context);

      // Second call with same event returns existing purchase (idempotent)
      mockCompletePurchase.mockResolvedValueOnce({
        id: 'purchase_123', // Same ID
        customerId: 'user_123',
        contentId: 'content_456',
      });

      const { context: context2, mock: mock2 } = createContext();
      await handleCheckoutCompleted(event, mockStripe, context2);

      // Both should succeed without error
      expect(mock._obs.error).not.toHaveBeenCalled();
      expect(mock2._obs.error).not.toHaveBeenCalled();

      // Both should log success
      expect(mock._obs.info).toHaveBeenCalledWith(
        'Purchase completed successfully',
        expect.anything()
      );
      expect(mock2._obs.info).toHaveBeenCalledWith(
        'Purchase completed successfully',
        expect.anything()
      );
    });
  });

  describe('logging', () => {
    it('should log processing start with event details', async () => {
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_log_test',
        paymentIntentId: 'pi_log_test',
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
        },
      }) as unknown as Stripe.Event;
      const { context, mock } = createContext();

      await handleCheckoutCompleted(event, mockStripe, context);

      expect(mock._obs.info).toHaveBeenCalledWith(
        'Processing checkout.session.completed',
        expect.objectContaining({
          sessionId: 'cs_log_test',
          paymentIntentId: 'pi_log_test',
        })
      );
    });
  });

  // Codex-2hxff.54: the handler no longer builds its DB client or
  // PurchaseService; the registry does, from the bindings and Stripe client
  // the handler passes to createWebhookServices. These assert that hand-off.
  describe('service initialization', () => {
    it('should pass the database bindings to createWebhookServices', async () => {
      const event = createMockStripeCheckoutEvent({
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
        },
      }) as unknown as Stripe.Event;
      const { context } = createContext({
        DATABASE_URL: 'postgresql://custom-test-url',
        DB_METHOD: 'PRODUCTION',
      });

      await handleCheckoutCompleted(event, mockStripe, context);

      // The per-request DB client is now built by the registry from these.
      expect(createWebhookServices).toHaveBeenCalledWith(
        expect.objectContaining({
          DATABASE_URL: 'postgresql://custom-test-url',
          DB_METHOD: 'PRODUCTION',
        }),
        context.executionCtx,
        expect.anything()
      );
    });

    it("should complete the purchase on the registry's PurchaseService", async () => {
      const event = createMockStripeCheckoutEvent({
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
        },
      }) as unknown as Stripe.Event;
      const { context } = createContext({
        ENVIRONMENT: 'production',
      });

      await handleCheckoutCompleted(event, mockStripe, context);

      // db + environment are now the registry's to wire; the handler hands
      // it the bindings (ENVIRONMENT included) and uses `services.purchase`.
      expect(createWebhookServices).toHaveBeenCalledWith(
        expect.objectContaining({ ENVIRONMENT: 'production' }),
        context.executionCtx,
        expect.anything()
      );
      expect(mockCompletePurchase).toHaveBeenCalledOnce();
    });

    it('should pass stripe client to createWebhookServices', async () => {
      const event = createMockStripeCheckoutEvent({
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
        },
      }) as unknown as Stripe.Event;
      const { context, mock } = createContext();
      const executionCtx = attachExecutionCtx(mock);

      await handleCheckoutCompleted(event, mockStripe, context);

      // The webhook's verified Stripe client and the request's own
      // executionCtx (release() schedules pool cleanup on it).
      expect(createWebhookServices).toHaveBeenCalledWith(
        context.env,
        executionCtx,
        expect.objectContaining({ obs: mock._obs, stripe: mockStripe })
      );
    });

    it('should leave the environment default to the registry', async () => {
      const event = createMockStripeCheckoutEvent({
        metadata: {
          customerId: 'user_123',
          contentId: 'content_456',
          organizationId: 'org_789',
        },
      }) as unknown as Stripe.Event;
      const { context, mock } = createContext({
        ENVIRONMENT: undefined,
      });
      const executionCtx = attachExecutionCtx(mock);

      await handleCheckoutCompleted(event, mockStripe, context);

      // The 'development' default moved into the registry's getEnvironment().
      expect(createWebhookServices).toHaveBeenCalledWith(
        context.env,
        executionCtx,
        expect.objectContaining({ stripe: mockStripe })
      );
      const [env] = vi.mocked(createWebhookServices).mock.calls[0] ?? [];
      expect(env?.ENVIRONMENT).toBeUndefined();
    });
  });

  // Codex-2hxff.23 PAY-25: the handler passes the currency the buyer actually
  // paid in, and completePurchase refuses anything but GBP before it writes.
  // It used to pass a GBP literal, so a non-GBP sale was recorded, and its
  // slices transferred, as pounds.
  describe('currency handling', () => {
    const sessions = [
      ['content', { customerId: 'user_123', contentId: 'content_456' }],
      ['course', { kind: 'course', customerId: 'user_123', courseId: 'c_1' }],
    ] as const;

    function eventIn(
      currency: string,
      metadata: (typeof sessions)[number][1]
    ): Stripe.Event {
      const event = createMockStripeCheckoutEvent({
        metadata: { ...metadata },
      }) as unknown as Stripe.Event;
      (event.data.object as Stripe.Checkout.Session).currency = currency;
      return event;
    }

    it.each(
      sessions
    )('passes a GBP %s session through as GBP', async (_kind, metadata) => {
      await handleCheckoutCompleted(
        eventIn('gbp', metadata),
        mockStripe,
        createContext().context
      );

      expect(mockCompletePurchase).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ currency: CURRENCY.GBP })
      );
    });

    it.each(
      sessions
    )('a usd %s session is refused, permanently, with no transfer and no receipt', async (_kind, metadata) => {
      // As purchase-service does (its own tests run the real guard): refuse
      // anything but GBP before writing.
      mockCompletePurchase.mockImplementation(
        async (_pi: string, sale: { currency?: string }) => {
          if (sale.currency && sale.currency.toLowerCase() !== CURRENCY.GBP) {
            throw new UnsupportedCurrencyError(sale.currency, [CURRENCY.GBP]);
          }
          return { id: 'purchase_123', duplicateOfPurchaseId: null };
        }
      );
      const transfers = vi.fn();
      const stripe = { transfers: { create: transfers } } as unknown as Stripe;

      const error = await handleCheckoutCompleted(
        eventIn('usd', metadata),
        stripe,
        createContext().context
      ).catch((e: unknown) => e);

      expect(mockCompletePurchase).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ currency: 'usd' })
      );
      expect(error).toBeInstanceOf(UnsupportedCurrencyError);
      // Permanent: the webhook answers 200 and Stripe does not redeliver.
      expect(isTransientError(error)).toBe(false);
      expect(transfers).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
    });
  });

  // Codex-2hxff.11 (PAY-08): the charge id from the PaymentIntent is what
  // every payout slice is paid from. A TEMPORARY lookup failure used to be
  // logged and skipped, so the sale completed with no slices at all; it now
  // rejects, and createWebhookHandler answers 500 so Stripe retries.
  describe('the PaymentIntent lookup fails', () => {
    const outage = () =>
      Object.assign(new Error('Connection to Stripe failed'), {
        type: 'StripeConnectionError',
      });
    const missing = () =>
      Object.assign(new Error('No such payment_intent'), {
        type: 'StripeInvalidRequestError',
        statusCode: 404,
      });
    const stripeWhoseLookup = (error: Error) =>
      ({
        paymentIntents: { retrieve: vi.fn().mockRejectedValue(error) },
      }) as unknown as Stripe;

    it('temporarily (content) → rejects; the purchase is NOT completed without its charge', async () => {
      const event = createMockStripeCheckoutEvent({
        metadata: { customerId: 'user_123', contentId: 'content_456' },
      }) as unknown as Stripe.Event;

      await expect(
        handleCheckoutCompleted(
          event,
          stripeWhoseLookup(outage()),
          createContext().context
        )
      ).rejects.toThrow('Connection to Stripe failed');
      expect(mockCompletePurchase).not.toHaveBeenCalled();
    });

    it('temporarily (course) → rejects; the purchase is NOT completed without its charge', async () => {
      const event = createMockStripeCheckoutEvent({
        metadata: {
          kind: 'course',
          customerId: 'user_123',
          courseId: 'course_456',
        },
      }) as unknown as Stripe.Event;

      await expect(
        handleCheckoutCompleted(
          event,
          stripeWhoseLookup(outage()),
          createContext().context
        )
      ).rejects.toThrow('Connection to Stripe failed');
      expect(mockCompletePurchase).not.toHaveBeenCalled();
    });

    it('permanently → the purchase still completes (the buyer paid), with no charge id', async () => {
      const event = createMockStripeCheckoutEvent({
        metadata: { customerId: 'user_123', contentId: 'content_456' },
      }) as unknown as Stripe.Event;

      await handleCheckoutCompleted(
        event,
        stripeWhoseLookup(missing()),
        createContext().context
      );

      expect(mockCompletePurchase).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ stripeChargeId: null })
      );
    });
  });

  // Codex-2hxff.67: the purchase committed, then the clawback of a refund that
  // preceded its payout failed (`AfterCommitError`, carrying the purchase).
  // That must not cancel what follows from the purchase alone.
  describe('a clawback that fails after the purchase committed', () => {
    // The refund that came first was partial, so the purchase is still live
    // and its buyer is owed one receipt (Codex-mat01). One refunded in full
    // gets none: see "one receipt per purchase" below.
    const purchase = {
      id: 'purchase_123',
      customerId: 'user_123',
      contentId: 'content_456',
      status: 'completed',
      duplicateOfPurchaseId: null,
    };
    const afterCommit = (cause: Error) =>
      new AfterCommitError('clawback failed', purchase, cause);
    const permanent = () =>
      Object.assign(new Error('No such charge'), {
        type: 'StripeInvalidRequestError',
        statusCode: 404,
      });
    const transient = () =>
      Object.assign(new Error('Connection to Stripe failed'), {
        type: 'StripeConnectionError',
      });
    const kv = () =>
      ({
        get: vi.fn().mockResolvedValue(null),
        put: vi.fn().mockResolvedValue(undefined),
      }) as unknown as KVNamespace;

    it.each([
      ['content', { customerId: 'user_123', contentId: 'content_456' }],
      ['course', { kind: 'course', customerId: 'user_123', courseId: 'c_1' }],
    ])('permanent (%s) → the session is marked and the library bumped, then it rejects', async (_kind, metadata) => {
      const failure = afterCommit(permanent());
      mockCompletePurchase.mockRejectedValueOnce(failure);
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_after_commit',
        metadata,
      }) as unknown as Stripe.Event;
      const { context, mock } = createContext({ CACHE_KV: kv() });
      const executionCtx = attachExecutionCtx(mock);

      await expect(
        handleCheckoutCompleted(event, mockStripe, context)
      ).rejects.toBe(failure);

      expect(mockMarkCheckoutSessionCompleted).toHaveBeenCalledWith(
        'cs_after_commit'
      );
      expect(mock._obs.info).toHaveBeenCalledWith(
        expect.stringContaining('completed successfully'),
        expect.objectContaining({ purchaseId: 'purchase_123' })
      );
      expect(executionCtx.waitUntil).toHaveBeenCalled();
      expect(mockRelease).toHaveBeenCalledOnce();
    });

    it.each([
      ['content', { customerId: 'user_123', contentId: 'content_456' }],
      ['course', { kind: 'course', customerId: 'user_123', courseId: 'c_1' }],
    ])('transient (%s) → the session record and the library bump run, the receipt waits; the redelivery sends it once', async (_kind, metadata) => {
      const failure = afterCommit(transient());
      mockCompletePurchase.mockRejectedValueOnce(failure);
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_after_commit_transient',
        metadata,
      }) as unknown as Stripe.Event;
      (event.data.object as Stripe.Checkout.Session).customer_details = {
        email: 'buyer@example.com',
        name: 'Buyer',
      } as Stripe.Checkout.Session.CustomerDetails;
      const { context, mock } = createContext({ CACHE_KV: kv() });
      const executionCtx = attachExecutionCtx(mock);

      await expect(
        handleCheckoutCompleted(event, mockStripe, context)
      ).rejects.toBe(failure);

      expect(mockMarkCheckoutSessionCompleted).toHaveBeenCalledWith(
        'cs_after_commit_transient'
      );
      expect(executionCtx.waitUntil).toHaveBeenCalled();
      expect(mockFindItemLink).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();

      // The redelivery: the clawback finishes, and the receipt goes once. It
      // did not create the purchase, and still sends: the claim decides, not
      // which delivery made the row.
      await handleCheckoutCompleted(event, mockStripe, context);
      // A third delivery finds the receipt claimed.
      await handleCheckoutCompleted(event, mockStripe, context);

      expect(sendEmailToWorker).toHaveBeenCalledTimes(1);
      expect(sendEmailToWorker).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        expect.objectContaining({
          templateName: 'purchase-receipt',
          organizationId: 'org_sold_it',
        })
      );
    });

    // Codex-z1t3c: Stripe refusing a blocked payment's refund comes after its
    // commit too, but it is not an AfterCommitError: completion rejects with
    // it as `refundBlockedPayment` threw it, a plain retryable failure, so
    // Stripe redelivers and the redelivery asks for the refund again, with
    // nothing recorded for the session meanwhile.
    it.each([
      ['content', { customerId: 'user_123', contentId: 'content_456' }],
      ['course', { kind: 'course', customerId: 'user_123', courseId: 'c_1' }],
    ])('a refused refund of a blocked payment (%s) → rethrown as transient, the session not recorded paid', async (_kind, metadata) => {
      const refused = new ServiceUnavailableError(
        'Unavailable item refund failed; it will be retried',
        { purchaseId: 'purchase_123' }
      );
      mockCompletePurchase.mockRejectedValueOnce(refused);
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_blocked_refused',
        metadata,
      }) as unknown as Stripe.Event;
      const { context } = createContext({ CACHE_KV: kv() });

      await expect(
        handleCheckoutCompleted(event, mockStripe, context)
      ).rejects.toBe(refused);

      expect(isTransientError(refused)).toBe(true);
      expect(refused.code).toBe('SERVICE_UNAVAILABLE');
      expect(mockMarkCheckoutSessionCompleted).not.toHaveBeenCalled();
      expect(mockRelease).toHaveBeenCalledOnce();
    });
  });

  // Codex-mat01 (owner decision 2026-10-25): ONE receipt per purchase,
  // claimed on `purchases.receipt_sent_at` by whichever delivery first finds
  // the purchase live. Not "only the delivery that created it".
  describe('one receipt per purchase', () => {
    const sessions = [
      ['content', { customerId: 'user_123', contentId: 'content_456' }],
      ['course', { kind: 'course', customerId: 'user_123', courseId: 'c_1' }],
    ] as const;

    function paidBy(
      metadata: (typeof sessions)[number][1],
      email: string | null = 'buyer@example.com'
    ): Stripe.Event {
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_receipt',
        paymentIntentId: 'pi_receipt',
        metadata: { ...metadata },
      }) as unknown as Stripe.Event;
      (event.data.object as Stripe.Checkout.Session).customer_details = {
        email,
        name: 'Buyer',
      } as Stripe.Checkout.Session.CustomerDetails;
      return event;
    }

    const receipts = () =>
      vi
        .mocked(sendEmailToWorker)
        .mock.calls.filter(
          ([, , email]) => email.templateName === 'purchase-receipt'
        );

    it.each(
      sessions
    )('the same %s checkout delivered twice sends one receipt', async (_kind, metadata) => {
      const event = paidBy(metadata);

      await handleCheckoutCompleted(event, mockStripe, createContext().context);
      await handleCheckoutCompleted(event, mockStripe, createContext().context);

      expect(mockCompletePurchase).toHaveBeenCalledTimes(2);
      expect(mockClaimReceipt).toHaveBeenCalledTimes(2);
      expect(mockClaimReceipt).toHaveBeenCalledWith('purchase_123');
      expect(receipts()).toHaveLength(1);
      expect(receipts()[0]?.[2]).toMatchObject({
        to: 'buyer@example.com',
        data: expect.objectContaining({ priceFormatted: '£29.99' }),
      });
    });

    it.each(
      sessions
    )('a %s purchase refunded in full before its checkout landed sends none', async (_kind, metadata) => {
      // Rebuilt `refunded` by the refund (ensurePurchaseDataPresent): the
      // claim finds no live purchase, as the database answers for it.
      mockCompletePurchase.mockResolvedValueOnce({
        id: 'purchase_refunded_first',
        status: 'refunded',
        duplicateOfPurchaseId: null,
      });
      mockClaimReceipt.mockResolvedValueOnce(false);
      const { context, mock } = createContext();

      await handleCheckoutCompleted(paidBy(metadata), mockStripe, context);

      expect(mockClaimReceipt).toHaveBeenCalledWith('purchase_refunded_first');
      expect(receipts()).toHaveLength(0);
      expect(mock._obs.info).toHaveBeenCalledWith(
        'Purchase receipt already sent or not due',
        { purchaseId: 'purchase_refunded_first' }
      );
    });

    it.each(
      sessions
    )('a %s purchase partly refunded first is still live and gets one receipt', async (_kind, metadata) => {
      // The refund rebuilt it `completed`, so this delivery did not create
      // it; under "only the creating delivery" this buyer got no receipt.
      mockCompletePurchase.mockResolvedValue({
        id: 'purchase_partly_refunded',
        status: 'completed',
        duplicateOfPurchaseId: null,
      });
      const event = paidBy(metadata);

      await handleCheckoutCompleted(event, mockStripe, createContext().context);
      await handleCheckoutCompleted(event, mockStripe, createContext().context);

      expect(receipts()).toHaveLength(1);
    });

    it('with no buyer email, nothing is read or claimed, so nothing is used up', async () => {
      await handleCheckoutCompleted(
        paidBy(sessions[0][1], null),
        mockStripe,
        createContext().context
      );

      expect(mockFindItemLink).not.toHaveBeenCalled();
      expect(mockClaimReceipt).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
    });

    it('a claim a retry can fix rejects with no receipt, so the redelivery claims and sends it', async () => {
      const outage = Object.assign(new Error('Connection terminated'), {
        code: 'ECONNRESET',
      });
      mockClaimReceipt.mockRejectedValueOnce(outage);
      const event = paidBy(sessions[0][1]);

      await expect(
        handleCheckoutCompleted(event, mockStripe, createContext().context)
      ).rejects.toBe(outage);
      expect(isTransientError(outage)).toBe(true);
      expect(receipts()).toHaveLength(0);

      await handleCheckoutCompleted(event, mockStripe, createContext().context);
      expect(receipts()).toHaveLength(1);
    });

    it('any other failed claim is logged and the receipt is not sent; the delivery still succeeds', async () => {
      mockClaimReceipt.mockRejectedValueOnce(
        new Error('column does not exist')
      );
      const { context, mock } = createContext();

      await expect(
        handleCheckoutCompleted(paidBy(sessions[0][1]), mockStripe, context)
      ).resolves.toBeUndefined();

      expect(receipts()).toHaveLength(0);
      expect(mock._obs.error).toHaveBeenCalledWith(
        'Purchase receipt could not be claimed, so it was not sent',
        expect.objectContaining({ purchaseId: 'purchase_123' })
      );
    });

    // The receipt is lost by design here, so this line is its only trace.
    // The service's handleError wraps the failure as "An unexpected error
    // occurred", and drizzle's own message is the SQL and its bound values.
    it("a failed claim's log carries an errorId and the driver's root cause, never the query", async () => {
      const missingColumn = Object.assign(
        new Error('column "receipt_sent_at" does not exist'),
        { code: '42703' }
      );
      mockClaimReceipt.mockRejectedValueOnce(
        wrapError(
          Object.assign(
            new Error('Failed query: update "purchases"\nparams: purchase_123'),
            { cause: missingColumn }
          )
        )
      );
      const { context, mock } = createContext();

      await handleCheckoutCompleted(
        paidBy(sessions[0][1]),
        mockStripe,
        context
      );

      expect(mock._obs.error).toHaveBeenCalledWith(
        'Purchase receipt could not be claimed, so it was not sent',
        expect.objectContaining({
          errorId: expect.any(String),
          purchaseId: 'purchase_123',
          cause: {
            name: 'Error',
            message: 'column "receipt_sent_at" does not exist',
            code: '42703',
          },
        })
      );
      expect(JSON.stringify(mock._obs.error.mock.calls)).not.toContain(
        'Failed query'
      );
    });
  });

  // Codex-0u7kb: the receipt's "Access Content" button opened a 404 for every
  // buyer: `/content/{id}` (or `/courses/{id}`) on the platform host, which
  // has neither route. It links the item's own page, found by the purchase.
  // The URL shapes per environment are pinned in utils/__tests__/item-link.
  describe("the receipt's link (Codex-0u7kb)", () => {
    const contentSale = { customerId: 'user_123', contentId: 'content_456' };
    const courseSale = {
      kind: 'course',
      customerId: 'user_123',
      courseId: 'c_1',
    };
    const orgContent = {
      kind: 'org_content',
      contentId: 'content_456',
      slug: 'breathwork-basics',
      organizationSlug: 'studio-alpha',
    };
    const personalContent = {
      kind: 'personal_content',
      contentId: 'content_456',
      slug: 'field-notes',
      creatorUsername: 'alex-creator',
    };
    const course = {
      kind: 'course',
      courseId: 'c_1',
      slug: 'rootwork',
      organizationSlug: 'studio-alpha',
    };

    function paidFor(metadata: Record<string, string>): Stripe.Event {
      const event = createMockStripeCheckoutEvent({
        sessionId: 'cs_link',
        paymentIntentId: 'pi_link',
        metadata,
      }) as unknown as Stripe.Event;
      (event.data.object as Stripe.Checkout.Session).customer_details = {
        email: 'buyer@example.com',
        name: 'Buyer',
      } as Stripe.Checkout.Session.CustomerDetails;
      return event;
    }

    /** The one receipt sent, and its link. */
    function receiptLink(): unknown {
      const receipts = vi
        .mocked(sendEmailToWorker)
        .mock.calls.filter(
          ([, , email]) => email.templateName === 'purchase-receipt'
        );
      expect(receipts).toHaveLength(1);
      return receipts[0]?.[2].data.contentUrl;
    }

    it.each([
      [
        'org content',
        contentSale,
        orgContent,
        'http://studio-alpha.lvh.me:3000/content/breathwork-basics',
      ],
      [
        'personal content',
        contentSale,
        personalContent,
        'http://creators.lvh.me:3000/@alex-creator/content/field-notes',
      ],
      [
        'a course',
        courseSale,
        course,
        'http://studio-alpha.lvh.me:3000/journeys/rootwork/dashboard',
      ],
    ])("%s: the item's own page, found by the purchase", async (_kind, sale, link, expected) => {
      mockFindItemLink.mockResolvedValueOnce(link);

      await handleCheckoutCompleted(
        paidFor(sale),
        mockStripe,
        createContext().context
      );

      expect(mockFindItemLink).toHaveBeenCalledWith('purchase_123');
      expect(receiptLink()).toBe(expected);
    });

    it("in production: the org's own subdomain, over https", async () => {
      await handleCheckoutCompleted(
        paidFor(contentSale),
        mockStripe,
        createContext({ WEB_APP_URL: 'https://revelations.studio' }).context
      );

      expect(receiptLink()).toBe(
        'https://studio-alpha.revelations.studio/content/breathwork-basics'
      );
    });

    // The old link, pinned as WRONG so it cannot come back.
    it.each([
      ['content', contentSale, orgContent, '/content/content_456'],
      ['course', courseSale, course, '/courses/c_1'],
    ])('a %s receipt never links the item id on the platform host', async (_kind, sale, link, oldPath) => {
      mockFindItemLink.mockResolvedValueOnce(link);

      await handleCheckoutCompleted(
        paidFor(sale),
        mockStripe,
        createContext().context
      );

      const sent = String(receiptLink());
      expect(sent).not.toBe(`http://lvh.me:3000${oldPath}`);
      expect(new URL(sent).host).not.toBe('lvh.me:3000');
    });

    // Once the claim commits, nothing may be awaited until the send is handed
    // to waitUntil, so the link is read first, by every delivery that would
    // send one; only the first claim sends.
    it('the link is read before the claim, on each delivery that would send a receipt', async () => {
      const event = paidFor(contentSale);

      await handleCheckoutCompleted(event, mockStripe, createContext().context);
      await handleCheckoutCompleted(event, mockStripe, createContext().context);

      expect(mockFindItemLink).toHaveBeenCalledTimes(2);
      expect(mockClaimReceipt).toHaveBeenCalledTimes(2);
      const reads = mockFindItemLink.mock.invocationCallOrder;
      const claims = mockClaimReceipt.mock.invocationCallOrder;
      expect(reads[0]).toBeLessThan(claims[0] ?? 0);
      expect(reads[1]).toBeLessThan(claims[1] ?? 0);
      expect(receiptLink()).toBe(
        'http://studio-alpha.lvh.me:3000/content/breathwork-basics'
      );
    });

    it('a request cancelled once the claim commits still hands its receipt to the mailer', async () => {
      // The cancellation: from the claim on, no read ever returns.
      let claimed = false;
      mockClaimReceipt.mockImplementationOnce(async () => {
        claimed = true;
        return true;
      });
      mockFindItemLink.mockImplementation(() =>
        claimed ? new Promise(() => {}) : Promise.resolve(orgContent)
      );

      const delivery = handleCheckoutCompleted(
        paidFor(contentSale),
        mockStripe,
        createContext().context
      );
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(receiptLink()).toBe(
        'http://studio-alpha.lvh.me:3000/content/breathwork-basics'
      );
      await delivery;
    });

    it('an item with no page: the library on the platform, with a warn of ids', async () => {
      mockFindItemLink.mockResolvedValueOnce(null);
      const { context, mock } = createContext();

      await handleCheckoutCompleted(paidFor(contentSale), mockStripe, context);

      expect(receiptLink()).toBe('http://lvh.me:3000/library');
      expect(mock._obs.warn).toHaveBeenCalledWith(
        "A purchase's item has no page to link to, so its email links the library",
        { purchaseId: 'purchase_123' }
      );
    });

    // A failed lookup costs the buyer the item's own page, never the
    // receipt: the library link goes, and the delivery succeeds.
    it('a failed lookup: the library link; the delivery neither throws nor retries', async () => {
      mockFindItemLink.mockRejectedValueOnce(
        Object.assign(new Error('Connection terminated'), {
          code: 'ECONNRESET',
        })
      );

      const { context, mock } = createContext();

      await expect(
        handleCheckoutCompleted(paidFor(contentSale), mockStripe, context)
      ).resolves.toBeUndefined();

      expect(receiptLink()).toBe('http://lvh.me:3000/library');
      expect(mock._obs.error).toHaveBeenCalledWith(
        "A purchase's item page could not be looked up, so its email links the library",
        expect.objectContaining({
          errorId: expect.any(String),
          purchaseId: 'purchase_123',
        })
      );
    });

    it.each([
      ['unset', undefined],
      ['not a URL', 'revelations.studio'],
      ['host:port with no scheme', 'lvh.me:3000'],
    ])('WEB_APP_URL %s: alerted with ids, nothing claimed, no receipt; the delivery succeeds', async (_case, webAppUrl) => {
      const { context, mock } = createContext({ WEB_APP_URL: webAppUrl });

      await expect(
        handleCheckoutCompleted(paidFor(contentSale), mockStripe, context)
      ).resolves.toBeUndefined();

      expect(mockCompletePurchase).toHaveBeenCalledOnce();
      expect(mock._obs.error).toHaveBeenCalledWith(
        'WEB_APP_URL is unset or not a URL: the purchase receipt has no working link, so it was not sent',
        { errorId: expect.any(String), purchaseId: 'purchase_123' }
      );
      expect(mockClaimReceipt).not.toHaveBeenCalled();
      expect(mockFindItemLink).not.toHaveBeenCalled();
      expect(sendEmailToWorker).not.toHaveBeenCalled();
    });
  });
});
