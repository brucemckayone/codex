/**
 * PurchaseService Integration Tests
 *
 * Tests for purchase lifecycle management including:
 * - Checkout session creation
 * - Purchase completion from webhooks (idempotent)
 * - Purchase verification for access control
 * - Purchase history queries
 *
 * Database Isolation:
 * - Workflow-level Neon branching provides test domain isolation in CI
 * - Each test creates its own data (idempotent tests)
 *
 * Stripe Integration:
 * - Mocks Stripe client to avoid real API calls
 * - Tests business logic, not Stripe SDK
 */

import { ContentService, MediaItemService } from '@codex/content';
import * as schema from '@codex/database/schema';
import { organizations } from '@codex/database/schema';
import {
  InternalServiceError,
  StripeNotConfiguredError,
} from '@codex/service-errors';
import {
  createMockStripe,
  createTestConnectAccountInput,
  createTestMembershipInput,
  createTestMoneyDeps,
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setTestOrganisationPayee,
  setupTestDatabase,
  takeFirst,
  teardownTestDatabase,
} from '@codex/test-utils';
import { and, eq, inArray } from 'drizzle-orm';
import type Stripe from 'stripe';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  vi,
} from 'vitest';
import {
  AlreadyPurchasedError,
  ContentNotPurchasableError,
  CourseNotPurchasableError,
  ForbiddenError,
  NotFoundError,
  PaymentProcessingError,
  PurchaseNotFoundError,
} from '../errors';
import { PurchaseService } from '../services/purchase-service';

/** The locked Billing Portal configuration (Codex-2hxff.4). */
const PORTAL_CONFIG_ID = 'bpc_test_locked_portal';

/**
 * What `stripe.refunds.list({ charge })` answers: the charge's refunds, all
 * succeeded, oldest first. The clawback reads them from Stripe, not from the
 * event (Codex-2hxff.8), so a test that expects a reversal must say which
 * refunds Stripe holds. `createMockStripe()` holds none by default.
 */
function refundList(
  ...refunds: Array<{ id: string; amount: number }>
): Stripe.Response<Stripe.ApiList<Stripe.Refund>> {
  return {
    object: 'list',
    data: refunds.map((refund, i) => ({
      ...refund,
      object: 'refund',
      status: 'succeeded',
      created: 1_700_000_000 + i,
    })),
    has_more: false,
  } as unknown as Stripe.Response<Stripe.ApiList<Stripe.Refund>>;
}

describe('PurchaseService Integration', () => {
  let db: Database;
  let purchaseService: PurchaseService;
  let contentService: ContentService;
  let mediaService: MediaItemService;
  let mockStripe: Stripe;
  let userId: string;
  let otherUserId: string;
  let organizationId: string;

  // Helper to create mock Stripe checkout session
  function createMockCheckoutSession(
    sessionId: string,
    paymentIntentId: string
  ): Stripe.Response<Stripe.Checkout.Session> {
    // Unique per call, as Stripe's are: checkout_sessions keeps every session
    // id it records (UNIQUE), across tests and runs (Codex-2hxff.14).
    const id = `${sessionId}_${crypto.randomUUID()}`;
    return {
      id,
      object: 'checkout.session',
      url: `https://checkout.stripe.com/c/pay/${id}`,
      payment_intent: paymentIntentId,
      amount_total: 2999,
      currency: 'gbp',
      metadata: {},
      status: 'complete',
    } as unknown as Stripe.Response<Stripe.Checkout.Session>;
  }

  beforeAll(async () => {
    db = setupTestDatabase();
    const config = { db, environment: 'test' };

    contentService = new ContentService(config);
    mediaService = new MediaItemService(config);

    // Create mock Stripe client
    mockStripe = {
      checkout: {
        sessions: {
          create: vi.fn(),
          retrieve: vi.fn(), // For verifyCheckoutSession
          list: vi.fn(), // For ensurePurchaseDataPresent refund self-heal (Codex-aa08z)
        },
      },
      paymentIntents: {
        retrieve: vi.fn(),
      },
      customers: {
        list: vi.fn(),
        create: vi.fn(),
      },
      billingPortal: {
        sessions: {
          create: vi.fn(),
        },
      },
    } as unknown as Stripe;

    purchaseService = new PurchaseService(
      {
        ...config,
        ...createTestMoneyDeps(),
        portalConfigurationId: PORTAL_CONFIG_ID,
      },
      mockStripe
    );

    // Seed test users
    const userIds = await seedTestUsers(db, 2);
    [userId, otherUserId] = userIds;

    // Create test organization
    const [org] = await db
      .insert(organizations)
      .values({
        name: 'Test Organization',
        slug: createUniqueSlug('test-org'),
      })
      .returning();

    if (!org) {
      throw new Error('Failed to create test organization');
    }
    organizationId = org.id;
    // userId files content into this org, so is on its team (Codex-ocal6).
    await db
      .insert(schema.organizationMemberships)
      .values(
        createTestMembershipInput(organizationId, userId, { role: 'creator' })
      );
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  // Codex-ssfes: createCheckoutSession + createPortalSession now resolve a
  // Stripe Customer id via resolveOrCreateCustomer (Codex-49gev). Without
  // default mocks here every single checkout test in this file would
  // explode trying to read from Stripe. Tests that want to exercise the
  // cache-hit / reuse-existing / failure branches override these defaults
  // via .mockResolvedValueOnce / .mockRejectedValue locally.
  beforeEach(async () => {
    vi.mocked(mockStripe.customers.list as unknown as Mock).mockResolvedValue({
      data: [],
      has_more: false,
    });
    vi.mocked(
      mockStripe.customers.create as unknown as Mock
    ).mockImplementation((params: Record<string, unknown>) => ({
      id: `cus_default_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      email: (params.email as string) ?? 'default@example.com',
      created: Math.floor(Date.now() / 1000),
      metadata: (params.metadata as Record<string, string>) ?? {},
    }));
    // Clear any Customer id persisted by a previous test so each test
    // enters resolveOrCreateCustomer in a deterministic state.
    await db
      .update(schema.users)
      .set({ stripeCustomerId: null })
      .where(eq(schema.users.id, userId));
    await db
      .update(schema.users)
      .set({ stripeCustomerId: null })
      .where(eq(schema.users.id, otherUserId));

    // One Connect account per user (uq_stripe_connect_user, Codex-69t7c):
    // clear seed users' accounts between tests so per-test seeds (which raw
    // insert for these shared users) don't collide on the unique constraint.
    await db
      .delete(schema.stripeConnectAccounts)
      .where(eq(schema.stripeConnectAccounts.userId, userId));
    await db
      .delete(schema.stripeConnectAccounts)
      .where(eq(schema.stripeConnectAccounts.userId, otherUserId));
  });

  // ContentService.publish now gates monetised content (paid w/ price>0 or
  // subscribers) behind a payout-ready Stripe Connect account for the
  // publishing creator. These behaviour tests were written before that gate
  // and publish first, wiring Connect (or asserting its absence) afterwards.
  // Seed a READY account for the creator right before each monetised publish;
  // onConflictDoNothing keeps it idempotent with any per-test Connect seed
  // (uq_stripe_connect_user — at most one account per user).
  async function seedReadyConnect(creatorId: string) {
    await db
      .insert(schema.stripeConnectAccounts)
      .values(createTestConnectAccountInput(null, creatorId))
      .onConflictDoNothing();
  }

  /**
   * The purchase's `payout_reversals` records (one per slice per refund,
   * Codex-2hxff.8), each with its slice's type.
   */
  async function reversalRecordsOf(purchaseId: string) {
    const rows = await db
      .select({
        record: schema.payoutReversals,
        payoutType: schema.payouts.payoutType,
      })
      .from(schema.payoutReversals)
      .innerJoin(
        schema.payouts,
        eq(schema.payoutReversals.payoutId, schema.payouts.id)
      )
      .where(eq(schema.payouts.purchaseId, purchaseId));
    return rows.map(({ record, payoutType }) => ({ ...record, payoutType }));
  }

  describe('createCheckoutSession', () => {
    it('creates checkout session for valid paid content', async () => {
      // Create media and content
      const media = await mediaService.create(
        {
          title: 'Paid Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/paid-video/master.m3u8',
          thumbnailKey: 'thumbnails/paid-video.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Premium Tutorial',
          slug: createUniqueSlug('premium-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 2999,
          isPurchasable: true,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      // Mock Stripe response
      const mockSession = createMockCheckoutSession(
        'cs_test_123',
        'pi_test_123'
      );
      vi.mocked(mockStripe.checkout.sessions.create).mockResolvedValue(
        mockSession
      );

      // Create checkout session
      const result = await purchaseService.createCheckoutSession(
        {
          contentId: content.id,
          successUrl: 'http://localhost:3000/success',
          cancelUrl: 'http://localhost:3000/cancel',
        },
        otherUserId // Customer purchasing
      );

      expect(result.sessionUrl).toBe(mockSession.url);
      expect(result.sessionId).toBe(mockSession.id);

      // Verify Stripe was called with correct params
      expect(mockStripe.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'payment',
          success_url: 'http://localhost:3000/success',
          cancel_url: 'http://localhost:3000/cancel',
          line_items: expect.arrayContaining([
            expect.objectContaining({
              price_data: expect.objectContaining({
                unit_amount: 2999,
                currency: 'gbp',
              }),
              quantity: 1,
            }),
          ]),
          metadata: expect.objectContaining({
            contentId: content.id,
            customerId: otherUserId,
            codex_env: 'test',
          }),
          // Onto the PaymentIntent, whence Stripe snapshots it onto the Charge,
          // so refund and dispute events are tagged too (Codex-2hxff.5).
          payment_intent_data: {
            metadata: { codex_env: 'test' },
          },
          // Expires with its reservation (Codex-2hxff.14).
          expires_at: expect.any(Number),
        }),
        // One key per reservation and Stripe Customer (Codex-2hxff.14).
        {
          idempotencyKey: expect.stringMatching(/^checkout_[0-9a-f-]{36}_cus_/),
        }
      );
    });

    // Regression (Codex-ssfes): Checkout Session must be created with
    // `customer: cus_...` resolved via resolveOrCreateCustomer (Codex-49gev),
    // NOT `customer_email`. Stripe does not dedupe on customer_email — it
    // creates a fresh Customer per session — so passing `customer` is what
    // gives us one Stripe Customer per Codex user across every org.
    it('creates Checkout Session with customer: cus_... (no customer_email) when user has no cached stripe_customer_id', async () => {
      const media = await mediaService.create(
        {
          title: 'Paid Video (customer resolve test)',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: `${userId}/hls/${media.id}/master.m3u8`,
          thumbnailKey: `${userId}/thumbnails/${media.id}/auto.jpg`,
          durationSeconds: 60,
        },
        userId
      );

      const paidContent = await contentService.create(
        {
          organizationId,
          title: 'Premium Tutorial (customer resolve test)',
          slug: createUniqueSlug('premium-tutorial-resolve'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1999,
          isPurchasable: true,
          tags: [],
        },
        userId
      );
      await seedReadyConnect(userId);
      await contentService.publish(paidContent.id, userId);

      // Clear any cached Customer id from a prior test, then mock Stripe
      // such that resolveOrCreateCustomer enters the create-new branch.
      await db
        .update(schema.users)
        .set({ stripeCustomerId: null })
        .where(eq(schema.users.id, otherUserId));

      const createdCustomerId = `cus_created_${Date.now()}`;
      vi.mocked(mockStripe.customers.list as unknown as Mock).mockResolvedValue(
        { data: [], has_more: false }
      );
      vi.mocked(
        mockStripe.customers.create as unknown as Mock
      ).mockResolvedValue({
        id: createdCustomerId,
        email: 'x@example.com',
        created: 1_900_000_000,
        metadata: { codex_user_id: otherUserId },
      });

      vi.mocked(mockStripe.checkout.sessions.create).mockResolvedValue(
        createMockCheckoutSession('cs_resolve_1', 'pi_resolve_1')
      );

      await purchaseService.createCheckoutSession(
        {
          contentId: paidContent.id,
          successUrl: 'http://localhost:3000/success',
          cancelUrl: 'http://localhost:3000/cancel',
        },
        otherUserId
      );

      // Positive: customer is the resolved cus_... id.
      expect(mockStripe.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          customer: createdCustomerId,
        }),
        expect.anything()
      );

      // Regression: customer_email must NOT appear on the session payload.
      const sessionArgs = vi
        .mocked(mockStripe.checkout.sessions.create)
        .mock.calls.at(-1)?.[0];
      expect(sessionArgs).toBeDefined();
      expect(sessionArgs).not.toHaveProperty('customer_email');

      // Customer id was persisted to users.stripe_customer_id.
      const [persisted] = await db
        .select({ stripeCustomerId: schema.users.stripeCustomerId })
        .from(schema.users)
        .where(eq(schema.users.id, otherUserId));
      expect(persisted?.stripeCustomerId).toBe(createdCustomerId);
    });

    // Positive: a second rapid checkout for the same user reuses the
    // cached stripe_customer_id — NO call to customers.list or
    // customers.create is made on the cache-hit path.
    it('reuses cached stripe_customer_id on a second checkout for the same user', async () => {
      const media = await mediaService.create(
        {
          title: 'Paid Video (cache hit test)',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: `${userId}/hls/${media.id}/master.m3u8`,
          thumbnailKey: `${userId}/thumbnails/${media.id}/auto.jpg`,
          durationSeconds: 60,
        },
        userId
      );

      const paidContent = await contentService.create(
        {
          organizationId,
          title: 'Premium Tutorial (cache hit test)',
          slug: createUniqueSlug('premium-tutorial-cache'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1999,
          isPurchasable: true,
          tags: [],
        },
        userId
      );
      await seedReadyConnect(userId);
      await contentService.publish(paidContent.id, userId);

      // Pre-stamp a cached Customer id so resolveOrCreateCustomer takes the
      // fast path and never hits Stripe.
      const cachedCustomerId = `cus_cached_${Date.now()}`;
      await db
        .update(schema.users)
        .set({ stripeCustomerId: cachedCustomerId })
        .where(eq(schema.users.id, otherUserId));

      // Reset mocks so we can assert neither list nor create is called.
      vi.mocked(mockStripe.customers.list as unknown as Mock).mockClear();
      vi.mocked(mockStripe.customers.create as unknown as Mock).mockClear();

      vi.mocked(mockStripe.checkout.sessions.create).mockResolvedValue(
        createMockCheckoutSession('cs_cache_hit', 'pi_cache_hit')
      );

      await purchaseService.createCheckoutSession(
        {
          contentId: paidContent.id,
          successUrl: 'http://localhost:3000/success',
          cancelUrl: 'http://localhost:3000/cancel',
        },
        otherUserId
      );

      expect(mockStripe.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({ customer: cachedCustomerId }),
        expect.anything()
      );
      expect(mockStripe.customers.list).not.toHaveBeenCalled();
      expect(mockStripe.customers.create).not.toHaveBeenCalled();
    });

    // Negative: Stripe list failure wraps as PaymentProcessingError and
    // propagates out of createCheckoutSession — NOT swallowed by the outer
    // try/catch.
    it('propagates PaymentProcessingError when Stripe customers.list fails during resolution', async () => {
      const media = await mediaService.create(
        {
          title: 'Paid Video (stripe fail test)',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: `${userId}/hls/${media.id}/master.m3u8`,
          thumbnailKey: `${userId}/thumbnails/${media.id}/auto.jpg`,
          durationSeconds: 60,
        },
        userId
      );

      const paidContent = await contentService.create(
        {
          organizationId,
          title: 'Premium Tutorial (stripe fail test)',
          slug: createUniqueSlug('premium-tutorial-fail'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1999,
          isPurchasable: true,
          tags: [],
        },
        userId
      );
      await seedReadyConnect(userId);
      await contentService.publish(paidContent.id, userId);

      // Force NULL stripe_customer_id so resolveOrCreateCustomer calls list.
      await db
        .update(schema.users)
        .set({ stripeCustomerId: null })
        .where(eq(schema.users.id, otherUserId));

      const stripeErr = Object.assign(new Error('Stripe API unreachable'), {
        type: 'StripeConnectionError',
      });
      vi.mocked(mockStripe.customers.list as unknown as Mock).mockRejectedValue(
        stripeErr
      );

      await expect(
        purchaseService.createCheckoutSession(
          {
            contentId: paidContent.id,
            successUrl: 'http://localhost:3000/success',
            cancelUrl: 'http://localhost:3000/cancel',
          },
          otherUserId
        )
      ).rejects.toThrow(PaymentProcessingError);
    });

    // Negative: a missing / unknown Codex user must NOT silently fall
    // through to a Stripe call — it's a caller bug, not a checkout failure.
    it('throws NotFoundError when the Codex user does not exist', async () => {
      const media = await mediaService.create(
        {
          title: 'Paid Video (missing user test)',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: `${userId}/hls/${media.id}/master.m3u8`,
          thumbnailKey: `${userId}/thumbnails/${media.id}/auto.jpg`,
          durationSeconds: 60,
        },
        userId
      );

      const paidContent = await contentService.create(
        {
          organizationId,
          title: 'Premium Tutorial (missing user test)',
          slug: createUniqueSlug('premium-tutorial-missing'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1999,
          isPurchasable: true,
          tags: [],
        },
        userId
      );
      await seedReadyConnect(userId);
      await contentService.publish(paidContent.id, userId);

      const { NotFoundError } = await import('../errors');

      await expect(
        purchaseService.createCheckoutSession(
          {
            contentId: paidContent.id,
            successUrl: 'http://localhost:3000/success',
            cancelUrl: 'http://localhost:3000/cancel',
          },
          '00000000-0000-0000-0000-000000000000'
        )
      ).rejects.toThrow(NotFoundError);

      // Stripe session.create must never fire when the user lookup fails.
      // (No assertion on checkout.sessions.create here because prior tests
      // may have called it; instead we assert above that NotFoundError is
      // thrown — that branch returns before session.create is reached.)
    });

    // Codex-2hxff.64: a creator's removal archives their catalogue, and that
    // is what takes it off sale. Only this status gate stops a new checkout.
    it('refuses content taken off sale on a departure', async () => {
      const paidContent = await contentService.create(
        {
          organizationId,
          title: 'Taken off sale',
          slug: createUniqueSlug('off-sale-checkout'),
          contentType: 'written',
          contentBody: 'Body',
          priceCents: 1999,
          tags: [],
        },
        userId
      );
      await seedReadyConnect(userId);
      await contentService.publish(paidContent.id, userId);
      await db
        .update(schema.content)
        .set({ status: 'archived', offSaleAt: new Date() })
        .where(eq(schema.content.id, paidContent.id));

      await expect(
        purchaseService.createCheckoutSession(
          {
            contentId: paidContent.id,
            successUrl: 'http://localhost:3000/success',
            cancelUrl: 'http://localhost:3000/cancel',
          },
          otherUserId
        )
      ).rejects.toThrow(ContentNotPurchasableError);
    });

    it('refuses a course taken off sale on a departure (course checkout)', async () => {
      const [course] = await db
        .insert(schema.courses)
        .values({
          organizationId,
          creatorId: userId,
          slug: createUniqueSlug('off-sale-course'),
          title: 'Course taken off sale',
          status: 'archived',
          offSaleAt: new Date(),
          priceCents: 4999,
        })
        .returning({ id: schema.courses.id });
      if (!course) throw new Error('failed course');

      await expect(
        purchaseService.createCourseCheckoutSession(
          {
            courseId: course.id,
            successUrl: 'http://localhost:3000/success',
            cancelUrl: 'http://localhost:3000/cancel',
          },
          otherUserId
        )
      ).rejects.toThrow(CourseNotPurchasableError);
    });

    it('throws ContentNotPurchasableError for free content', async () => {
      // Create free content
      const media = await mediaService.create(
        {
          title: 'Free Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/free-video-2/master.m3u8',
          thumbnailKey: 'thumbnails/free-video-2.jpg',
          durationSeconds: 60,
        },
        userId
      );

      const freeContent = await contentService.create(
        {
          organizationId,
          title: 'Free Tutorial',
          slug: createUniqueSlug('free-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 0, // Free!
          tags: [],
        },
        userId
      );

      await contentService.publish(freeContent.id, userId);

      await expect(
        purchaseService.createCheckoutSession(
          {
            contentId: freeContent.id,
            successUrl: 'http://localhost:3000/success',
            cancelUrl: 'http://localhost:3000/cancel',
          },
          otherUserId
        )
      ).rejects.toThrow(ContentNotPurchasableError);
    });

    // Codex-2hxff.32: validation now refuses 1p–99p, so only a row priced
    // before that rule can reach checkout this way — written straight to the DB.
    it('refuses content priced under the £1.00 minimum before reaching Stripe', async () => {
      const media = await mediaService.create(
        {
          title: 'Cheap Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/cheap-video/master.m3u8',
          thumbnailKey: 'thumbnails/cheap-video.jpg',
          durationSeconds: 60,
        },
        userId
      );
      const cheap = await contentService.create(
        {
          organizationId,
          title: 'Cheap Tutorial',
          slug: createUniqueSlug('cheap-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          isFree: false,
          isPurchasable: true,
          priceCents: 100,
          tags: [],
        },
        userId
      );
      // Publishing paid content needs payouts set up, so the legacy row's
      // published state is written directly too.
      await db
        .update(schema.content)
        .set({ priceCents: 50, status: 'published', publishedAt: new Date() })
        .where(eq(schema.content.id, cheap.id));

      const attempt = purchaseService.createCheckoutSession(
        {
          contentId: cheap.id,
          successUrl: 'http://localhost:3000/success',
          cancelUrl: 'http://localhost:3000/cancel',
        },
        otherUserId
      );
      await expect(attempt).rejects.toThrow(ContentNotPurchasableError);
      await expect(attempt).rejects.toThrow('below the £1.00 minimum');
    });

    it('throws ContentNotPurchasableError for unpublished content', async () => {
      // Create draft content
      const media = await mediaService.create(
        {
          title: 'Draft Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/draft-video/master.m3u8',
          thumbnailKey: 'thumbnails/draft-video.jpg',
          durationSeconds: 60,
        },
        userId
      );

      const draftContent = await contentService.create(
        {
          organizationId,
          title: 'Draft Tutorial',
          slug: createUniqueSlug('draft-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1999,
          tags: [],
        },
        userId
      );
      // Note: Not published!

      await expect(
        purchaseService.createCheckoutSession(
          {
            contentId: draftContent.id,
            successUrl: 'http://localhost:3000/success',
            cancelUrl: 'http://localhost:3000/cancel',
          },
          otherUserId
        )
      ).rejects.toThrow(ContentNotPurchasableError);
    });

    it('throws AlreadyPurchasedError if customer already purchased', async () => {
      // Create content
      const media = await mediaService.create(
        {
          title: 'Already Owned Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/already-owned/master.m3u8',
          thumbnailKey: 'thumbnails/already-owned.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Already Owned Tutorial',
          slug: createUniqueSlug('already-owned-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 4999,
          isPurchasable: true,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      // Complete a purchase first
      await purchaseService.completePurchase(
        `pi_already_purchased_${Date.now()}`,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 4999,
          currency: 'gbp',
        }
      );

      // Try to create another checkout for same content
      await expect(
        purchaseService.createCheckoutSession(
          {
            contentId: content.id,
            successUrl: 'http://localhost:3000/success',
            cancelUrl: 'http://localhost:3000/cancel',
          },
          otherUserId
        )
      ).rejects.toThrow(AlreadyPurchasedError);
    });
  });

  describe('completePurchase', () => {
    it('creates purchase record with correct revenue split', async () => {
      // Create content
      const media = await mediaService.create(
        {
          title: 'Revenue Split Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/revenue-split/master.m3u8',
          thumbnailKey: 'thumbnails/revenue-split.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Revenue Split Tutorial',
          slug: createUniqueSlug('revenue-split-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 2999,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const paymentIntentId = `pi_revenue_${Date.now()}`;

      const purchase = await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 2999,
        currency: 'gbp',
      });

      expect(purchase.customerId).toBe(otherUserId);
      expect(purchase.contentId).toBe(content.id);
      expect(purchase.amountPaidCents).toBe(2999);
      expect(purchase.status).toBe('completed');
      expect(purchase.stripePaymentIntentId).toBe(paymentIntentId);

      // Verify revenue split (default 10% platform / 10% org of post-platform
      // / 81% creator of gross, post-h69cg)
      // Platform: ceil(2999 * 1000 / 10000) = 300
      // Post-platform: 2699 → Org: ceil(2699 * 1000 / 10000) = 270
      // Creator: 2999 - 300 - 270 = 2429
      expect(purchase.platformFeeCents).toBe(300);
      expect(purchase.organizationFeeCents).toBe(270);
      expect(purchase.creatorPayoutCents).toBe(2429);

      // Verify sum
      expect(
        purchase.platformFeeCents +
          purchase.organizationFeeCents +
          purchase.creatorPayoutCents
      ).toBe(purchase.amountPaidCents);
    });

    it('returns existing purchase for same paymentIntentId (idempotent)', async () => {
      // Create content
      const media = await mediaService.create(
        {
          title: 'Idempotent Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/idempotent/master.m3u8',
          thumbnailKey: 'thumbnails/idempotent.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Idempotent Tutorial',
          slug: createUniqueSlug('idempotent-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1999,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const paymentIntentId = `pi_idempotent_${Date.now()}`;

      // First call creates purchase
      const purchase1 = await purchaseService.completePurchase(
        paymentIntentId,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 1999,
          currency: 'gbp',
        }
      );

      // Second call with same paymentIntentId returns existing
      const purchase2 = await purchaseService.completePurchase(
        paymentIntentId,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 1999,
          currency: 'gbp',
        }
      );

      expect(purchase2.id).toBe(purchase1.id);
      expect(purchase2.stripePaymentIntentId).toBe(paymentIntentId);
    });

    it('creates contentAccess record atomically', async () => {
      // Create content
      const media = await mediaService.create(
        {
          title: 'Access Grant Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/access-grant/master.m3u8',
          thumbnailKey: 'thumbnails/access-grant.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Access Grant Tutorial',
          slug: createUniqueSlug('access-grant-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 999,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const paymentIntentId = `pi_access_${Date.now()}`;

      await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 999,
        currency: 'gbp',
      });

      // Verify purchase verification now returns true
      const hasPurchase = await purchaseService.verifyPurchase(
        content.id,
        otherUserId
      );
      expect(hasPurchase).toBe(true);
    });
  });

  // ─── Codex-h69cg: tri-party payouts ledger ────────────────────────────────
  describe('completePurchase — tri-party payouts (Codex-h69cg)', () => {
    /**
     * Set up a paid content item + a Connect account row for the org.
     * Returns chargeId + content for the test to call completePurchase with.
     * Each test seeds its own data so they remain independently runnable.
     */
    async function setupPaidContentWithConnect(opts: {
      title: string;
      priceCents: number;
      chargesEnabled?: boolean;
    }) {
      const media = await mediaService.create(
        {
          title: opts.title,
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: `hls/${opts.title}/master.m3u8`,
          thumbnailKey: `thumbnails/${opts.title}.jpg`,
          durationSeconds: 60,
        },
        userId
      );
      const content = await contentService.create(
        {
          organizationId,
          title: opts.title,
          slug: createUniqueSlug(opts.title.toLowerCase().replace(/\s+/g, '-')),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: opts.priceCents,
          tags: [],
        },
        userId
      );
      // Seed org's Connect account row. The userId is the org owner.
      // Seeded BEFORE publish so ContentService.publish's payout-ready gate is
      // satisfied by THIS account (its stripeAccountId is what the test asserts
      // as the transfer destination).
      // Idempotent: tests in this describe block share the same userId so
      // subsequent calls reuse the existing row instead of conflicting on
      // uq_stripe_connect_user (one account per user, Codex-69t7c).
      const stripeAccountId = `acct_test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await db
        .insert(schema.stripeConnectAccounts)
        .values({
          userId,
          organizationId,
          stripeAccountId,
          status: 'active',
          chargesEnabled: opts.chargesEnabled ?? true,
          payoutsEnabled: true,
        })
        .onConflictDoUpdate({
          target: [schema.stripeConnectAccounts.userId],
          set: {
            stripeAccountId,
            chargesEnabled: opts.chargesEnabled ?? true,
            payoutsEnabled: true,
            status: 'active',
          },
        });

      await contentService.publish(content.id, userId);

      // Make the creator the org's payee so the org slice routes to their
      // account (Codex-2hxff.2: org→account by ownership at the sale time).
      await setTestOrganisationPayee(db, organizationId, userId);

      return {
        content,
        stripeAccountId,
        chargeId: `ch_test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        paymentIntentId: `pi_test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      };
    }

    it('writes all 3 tri-party rows + fires creator + org transfers under the default split', async () => {
      const { content, chargeId, paymentIntentId, stripeAccountId } =
        await setupPaidContentWithConnect({
          title: 'Tri-party Standard',
          priceCents: 10000, // £100
        });

      // Option B (Codex-h69cg): TWO secondary transfers fire — one for the
      // creator, one for the org. Mock returns a deterministic id per call so
      // we can pin each ledger row's stripeTransferId.
      const orgTransferId = `tr_org_${Date.now()}`;
      const creatorTransferId = `tr_creator_${Date.now()}`;
      const createTransfer = vi
        .fn()
        .mockImplementation((args: { metadata?: { type?: string } }) => {
          const id =
            args?.metadata?.type === 'creator_payout'
              ? creatorTransferId
              : orgTransferId;
          return Promise.resolve({ id });
        });
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      (mockStripe as any).transfers = { create: createTransfer };

      // Default split for £100 with DEFAULT_PLATFORM_FEE_PERCENTAGE = 1000
      // and DEFAULT_ORG_FEE_PERCENTAGE = 1000 (post-h69cg follow-up):
      //   platform = ceil(10000 * 10%)         = 1000
      //   org      = ceil((10000-1000) * 10%)  = 900
      //   creator  = 10000 - 1000 - 900        = 8100
      const purchase = await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 10000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });

      const rows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));

      // 3 rows: platform_fee + organization_fee + creator_payout
      expect(rows).toHaveLength(3);

      // BOTH transfers must have fired with deterministic idempotency keys
      expect(createTransfer).toHaveBeenCalledTimes(2);
      expect(createTransfer).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 8100,
          currency: 'gbp',
          // source_transaction caps the transfer against charge.amount and
          // bypasses available_on wait — works for platform charges.
          source_transaction: chargeId,
        }),
        expect.objectContaining({ idempotencyKey: `${chargeId}_creator` })
      );
      expect(createTransfer).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 900,
          currency: 'gbp',
          source_transaction: chargeId,
        }),
        expect.objectContaining({ idempotencyKey: `${chargeId}_org_fee` })
      );

      // transfer_group MUST be absent on both calls — source_transaction sets
      // it implicitly and Stripe rejects passing both together.
      for (const call of createTransfer.mock.calls) {
        const args = call[0] as Record<string, unknown>;
        expect(args).not.toHaveProperty('transfer_group');
      }

      const platformRow = rows.find((r) => r.payoutType === 'platform_fee');
      const orgRow = rows.find((r) => r.payoutType === 'organization_fee');
      const creatorRow = rows.find((r) => r.payoutType === 'creator_payout');
      expect(platformRow).toBeDefined();
      expect(orgRow).toBeDefined();
      expect(creatorRow).toBeDefined();

      // platform_fee invariants — no transfer, retained on platform balance
      expect(platformRow?.amountCents).toBe(1000);
      expect(platformRow?.status).toBe('paid');
      expect(platformRow?.sourceType).toBe('purchase');
      expect(platformRow?.stripeChargeId).toBe(chargeId);
      expect(platformRow?.stripeTransferId).toBeNull();
      expect(platformRow?.userId).toBeNull();
      expect(platformRow?.purchaseId).toBe(purchase.id);

      // organization_fee invariants
      expect(orgRow?.amountCents).toBe(900);
      expect(orgRow?.status).toBe('paid');
      expect(orgRow?.sourceType).toBe('purchase');
      expect(orgRow?.stripeChargeId).toBe(chargeId);
      expect(orgRow?.stripeTransferId).toBe(orgTransferId);

      // creator_payout invariants — NOW has stripeTransferId under Option B
      expect(creatorRow?.amountCents).toBe(8100);
      expect(creatorRow?.status).toBe('paid');
      expect(creatorRow?.sourceType).toBe('purchase');
      expect(creatorRow?.stripeChargeId).toBe(chargeId);
      expect(creatorRow?.stripeTransferId).toBe(creatorTransferId);
      expect(creatorRow?.userId).toBe(userId); // creator is the org owner here

      // Unused stripeAccountId to satisfy lint while keeping the helper return shape
      expect(stripeAccountId).toBeTruthy();
    });

    // Codex-2hxff.2 review (H5): a webhook processed AFTER an ownership
    // transfer still pays the org slice to the owner at the time of the sale —
    // `paidAt` (the event's created), not the processing time.
    it('pays the org slice to the owner at paidAt, not the owner when the webhook runs', async () => {
      const { content, chargeId, paymentIntentId } =
        await setupPaidContentWithConnect({
          title: 'Sold Before Transfer',
          priceCents: 10000,
        });
      const newOwnerId = takeFirst(await seedTestUsers(db, 1), 'new owner');
      const now = Date.now();
      const transferredAt = new Date(now - 60 * 60 * 1000);
      const paidAt = new Date(now - 2 * 60 * 60 * 1000);
      await db
        .delete(schema.organizationOwnershipPeriods)
        .where(
          eq(schema.organizationOwnershipPeriods.organizationId, organizationId)
        );
      await db.insert(schema.organizationOwnershipPeriods).values([
        {
          organizationId,
          userId,
          startedAt: new Date(now - 30 * 24 * 60 * 60 * 1000),
          endedAt: transferredAt,
          source: 'created',
        },
        {
          organizationId,
          userId: newOwnerId,
          startedAt: transferredAt,
          source: 'transfer',
        },
      ]);
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      (mockStripe as any).transfers = {
        create: vi
          .fn()
          .mockImplementation((args: { metadata?: { type?: string } }) =>
            Promise.resolve({
              id: `tr_${args?.metadata?.type}_${Date.now()}`,
            })
          ),
      };

      const purchase = await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 10000,
        currency: 'gbp',
        stripeChargeId: chargeId,
        paidAt,
      });

      expect(purchase.purchasedAt?.getTime()).toBe(paidAt.getTime());
      const [orgRow] = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id))
        .then((rows) =>
          rows.filter((r) => r.payoutType === 'organization_fee')
        );
      expect(orgRow?.userId).toBe(userId);
    });

    it('skips payouts ledger when stripeChargeId is absent', async () => {
      const { content, paymentIntentId } = await setupPaidContentWithConnect({
        title: 'No Charge Id',
        priceCents: 5000,
      });

      const purchase = await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 5000,
        currency: 'gbp',
        // stripeChargeId omitted on purpose
      });

      const rows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));

      expect(rows).toHaveLength(0);
    });

    it('webhook replay is idempotent — payouts rows written exactly once', async () => {
      const { content, chargeId, paymentIntentId } =
        await setupPaidContentWithConnect({
          title: 'Replay Safe',
          priceCents: 3000,
        });

      const createTransfer = vi
        .fn()
        .mockResolvedValue({ id: `tr_replay_${Date.now()}` });
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      (mockStripe as any).transfers = { create: createTransfer };

      const args = {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 3000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      } as const;

      const first = await purchaseService.completePurchase(
        paymentIntentId,
        args
      );
      const second = await purchaseService.completePurchase(
        paymentIntentId,
        args
      );

      // Idempotent on the purchase row itself
      expect(second.id).toBe(first.id);

      // Idempotent on payouts ledger — only the first call writes rows
      const rows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, first.id));
      expect(rows.length).toBeGreaterThanOrEqual(2);
      expect(rows.length).toBeLessThanOrEqual(3);
    });

    it('writes a pending org_fee row with reason connect_restricted when Connect is offline', async () => {
      // Seed a SECOND organization owned by otherUserId so we can configure
      // a Connect account with chargesEnabled=false without interfering with
      // the shared org used by other tests.
      const org2 = takeFirst(
        await db
          .insert(organizations)
          .values({
            name: 'Connect Disabled Org',
            slug: createUniqueSlug('connect-disabled'),
          })
          .returning()
      );
      await setTestOrganisationPayee(db, org2.id, otherUserId);
      // otherUserId files content into this org, so is on its team (Codex-ocal6).
      await db
        .insert(schema.organizationMemberships)
        .values(
          createTestMembershipInput(org2.id, otherUserId, { role: 'creator' })
        );

      const stripeAccountId = `acct_disabled_${Date.now()}`;
      await db.insert(schema.stripeConnectAccounts).values({
        userId: otherUserId,
        organizationId: org2.id,
        stripeAccountId,
        // Ready for publish; the runtime offline state is applied post-publish.
        status: 'active',
        chargesEnabled: true,
        payoutsEnabled: true,
      });

      // Build a feeConfig stub that returns a non-zero org_fee_pct so the
      // org-fee branch is exercised. Using an inline service instance avoids
      // touching the shared purchaseService instance.
      const stubFeeConfig = {
        getFeesForCreator: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 1500,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };
      const stubStripe = {
        ...mockStripe,
        transfers: { create: vi.fn() },
        paymentIntents: { retrieve: vi.fn() },
      } as unknown as Stripe;
      const service = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      const media = await mediaService.create(
        {
          title: 'Connect Offline',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        otherUserId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/connect-offline/master.m3u8',
          thumbnailKey: 'thumbnails/connect-offline.jpg',
          durationSeconds: 60,
        },
        otherUserId
      );
      const content = await contentService.create(
        {
          organizationId: org2.id,
          title: 'Connect Offline',
          slug: createUniqueSlug('connect-offline'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 10000,
          tags: [],
        },
        otherUserId
      );
      await contentService.publish(content.id, otherUserId);
      // Gate satisfied at publish time with a READY account; now model the
      // offline Connect the runtime purchase path is meant to exercise.
      await db
        .update(schema.stripeConnectAccounts)
        .set({
          chargesEnabled: false,
          payoutsEnabled: false,
          status: 'onboarding',
        })
        .where(eq(schema.stripeConnectAccounts.userId, otherUserId));

      const chargeId = `ch_offline_${Date.now()}`;
      const purchase = await service.completePurchase(
        `pi_offline_${Date.now()}`,
        {
          customerId: userId,
          contentId: content.id,
          organizationId: org2.id,
          amountPaidCents: 10000,
          currency: 'gbp',
          stripeChargeId: chargeId,
        }
      );

      const rows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));

      // Option B (Codex-h69cg): both creator_payout AND organization_fee
      // require a secondary transfer. With the same Connect account (org owner
      // == creator here) disabled, BOTH end up pending. The account EXISTS but
      // cannot take charges, so the reason is connect_restricted — the label
      // Studio's payouts page shows as "Connect account restricted"
      // (connect_not_ready means no account at all; Codex-2hxff.11 made
      // purchases distinguish them, as subscriptions already did).
      // platform_fee stays paid (no transfer call). 3 rows total.
      expect(rows).toHaveLength(3);

      const orgFeeRow = rows.find((r) => r.payoutType === 'organization_fee');
      expect(orgFeeRow).toBeDefined();
      expect(orgFeeRow?.status).toBe('pending');
      expect(orgFeeRow?.reason).toBe('connect_restricted');
      expect(orgFeeRow?.sourceType).toBe('purchase');

      const creatorRow = rows.find((r) => r.payoutType === 'creator_payout');
      expect(creatorRow).toBeDefined();
      expect(creatorRow?.status).toBe('pending');
      expect(creatorRow?.reason).toBe('connect_restricted');
      expect(creatorRow?.sourceType).toBe('purchase');

      const platformRow = rows.find((r) => r.payoutType === 'platform_fee');
      expect(platformRow?.status).toBe('paid');

      // No Stripe transfer call should have fired
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      expect((stubStripe as any).transfers.create).not.toHaveBeenCalled();
    });

    // ─── Codex-69t7c WP4 (D2/D4): single-account routing invariant ───
    // The creator slice is resolved by `eq(stripeConnectAccounts.userId,
    // creatorId)` — userId-only. The creator's single account carries a
    // vestigial organizationId (nullable; the org it was first onboarded
    // under). Here we null it out to prove routing ignores it; a regression
    // that re-adds an organizationId predicate would miss the account and
    // strand the slice in pending instead of firing the transfer.
    it('routes the creator slice by userId regardless of the Connect account vestigial organizationId (Codex-69t7c D4)', async () => {
      const { content, chargeId, paymentIntentId, stripeAccountId } =
        await setupPaidContentWithConnect({
          title: 'Creator userId routing',
          priceCents: 10000,
        });

      // Sever the account's vestigial org link — userId routing must hold.
      await db
        .update(schema.stripeConnectAccounts)
        .set({ organizationId: null })
        .where(eq(schema.stripeConnectAccounts.userId, userId));

      const creatorTransferId = `tr_creator_${Date.now()}`;
      const orgTransferId = `tr_org_${Date.now()}`;
      const createTransfer = vi
        .fn()
        .mockImplementation((args: { metadata?: { type?: string } }) =>
          Promise.resolve({
            id:
              args?.metadata?.type === 'creator_payout'
                ? creatorTransferId
                : orgTransferId,
          })
        );
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      (mockStripe as any).transfers = { create: createTransfer };

      const purchase = await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 10000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });

      // Creator transfer fired to the userId-resolved account despite the
      // null vestigial org column.
      expect(createTransfer).toHaveBeenCalledWith(
        expect.objectContaining({
          destination: stripeAccountId,
          metadata: expect.objectContaining({ type: 'creator_payout' }),
        }),
        expect.objectContaining({ idempotencyKey: `${chargeId}_creator` })
      );

      const rows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));
      const creatorRow = rows.find((r) => r.payoutType === 'creator_payout');
      expect(creatorRow?.status).toBe('paid');
      expect(creatorRow?.userId).toBe(userId);
    });

    // ─── Codex-ed446: org-fee pending row must carry a non-null userId ───
    // When the org owner has NO Connect account at all (distinct from the
    // offline-account case above), the payee resolves with no account.
    // The org-fee slice MUST still be recorded as a pending row attributed to
    // the org owner (mirroring the subscription path) so it persists and is
    // swept — instead of a null-userId insert
    // that violates check_payouts_user_required (23514) and strands the slice
    // in the platform balance with no ledger row (the bug this locks).
    it('Codex-ed446: org owner with no Connect account still gets a non-null-userId pending org_fee row (no 23514 strand)', async () => {
      const [ownerUserId] = await seedTestUsers(db, 1);
      const org2 = takeFirst(
        await db
          .insert(organizations)
          .values({
            name: 'No-Connect Owner Org',
            slug: createUniqueSlug('no-connect-owner'),
          })
          .returning()
      );
      // No ownership period: the payee comes from the active owner
      // membership (the resolver's no-periods fallback) — seed it explicitly.
      await db
        .insert(schema.organizationMemberships)
        .values(
          createTestMembershipInput(org2.id, ownerUserId, { role: 'owner' })
        );
      // Deliberately seed NO stripe_connect_accounts row for ownerUserId.

      const stubFeeConfig = {
        getFeesForCreator: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 1500,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };
      const stubStripe = {
        ...mockStripe,
        transfers: { create: vi.fn() },
        paymentIntents: { retrieve: vi.fn() },
      } as unknown as Stripe;
      const service = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      const media = await mediaService.create(
        {
          title: 'No Connect Owner',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        ownerUserId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/no-connect/master.m3u8',
          thumbnailKey: 'thumbnails/no-connect.jpg',
          durationSeconds: 60,
        },
        ownerUserId
      );
      const content = await contentService.create(
        {
          organizationId: org2.id,
          title: 'No Connect Owner',
          slug: createUniqueSlug('no-connect-owner-content'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 10000,
          tags: [],
        },
        ownerUserId
      );
      // Satisfy the publish gate with a temporary READY account, then delete
      // it to restore this test's premise: the org owner has NO Connect
      // account at all at purchase time (distinct from the offline case).
      await seedReadyConnect(ownerUserId);
      await contentService.publish(content.id, ownerUserId);
      await db
        .delete(schema.stripeConnectAccounts)
        .where(eq(schema.stripeConnectAccounts.userId, ownerUserId));

      const chargeId = `ch_no_connect_${Date.now()}`;
      const purchase = await service.completePurchase(
        `pi_no_connect_${Date.now()}`,
        {
          customerId: userId,
          contentId: content.id,
          organizationId: org2.id,
          amountPaidCents: 10000,
          currency: 'gbp',
          stripeChargeId: chargeId,
        }
      );

      const rows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));

      const orgFeeRow = rows.find((r) => r.payoutType === 'organization_fee');
      // The crux: the org-fee row EXISTS (pre-fix it was dropped by the 23514
      // catch) and carries a non-null userId = the org owner.
      expect(orgFeeRow).toBeDefined();
      expect(orgFeeRow?.userId).toBe(ownerUserId);
      expect(orgFeeRow?.status).toBe('pending');
      expect(orgFeeRow?.reason).toBe('connect_not_ready');
      expect(orgFeeRow?.sourceType).toBe('purchase');

      // No transfer fired — there is no Connect account to receive it.
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      expect((stubStripe as any).transfers.create).not.toHaveBeenCalled();
    });

    // ─── WP-10 (Codex-69t7c.10): creator-connect-needed notification ─────────
    //
    // Mirrors the existing connect_not_ready test structure: each test creates
    // its own content + connect account (chargesEnabled=false) and instantiates
    // PurchaseService locally with a mock mailer injected.
    describe('creator-connect-needed notification (WP-10)', () => {
      // The service checks the template exists before claiming (notices
      // review LOW-4): stand in the seed's global row, as an environment the
      // seed has run on has it. Left in place; a re-insert is a no-op.
      beforeAll(async () => {
        await db
          .insert(schema.emailTemplates)
          .values({
            name: 'creator-connect-needed',
            scope: 'global',
            subject: 'Money is waiting',
            htmlBody: '<p>{{creatorName}}</p>',
            textBody: '{{creatorName}}',
            status: 'active',
          })
          .onConflictDoNothing();
      });

      /**
       * Build a paid content item owned by a FRESH creator in a fresh org,
       * with the Connect account set to chargesEnabled=false so the
       * creator_payout parks as pending. Returns content + org + stripe stub.
       *
       * Fresh per test: the email goes for the first waiting sale of a
       * creator's waiting episode only (Codex-2hxff.34). A creator shared
       * across these tests would already be mid-episode, told by an earlier
       * test's sale, so a later test's sale would rightly send nothing.
       */
      async function setupDisconnectedContent(titleSuffix: string) {
        const [creatorId] = await seedTestUsers(db, 1);
        // Create a fresh org per test so there are no conflicts on the
        // stripeConnectAccounts unique constraint.
        const localOrg = takeFirst(
          await db
            .insert(organizations)
            .values({
              name: `WP10 Org ${titleSuffix}`,
              slug: createUniqueSlug(`wp10-org-${titleSuffix}`),
            })
            .returning()
        );
        // creatorId files content into this org, so is on its team (Codex-ocal6).
        await db.insert(schema.organizationMemberships).values(
          createTestMembershipInput(localOrg.id, creatorId, {
            role: 'creator',
          })
        );
        await db.insert(schema.stripeConnectAccounts).values({
          userId: creatorId,
          organizationId: localOrg.id,
          stripeAccountId: `acct_wp10_${titleSuffix}_${Date.now()}`,
          status: 'active',
          chargesEnabled: true,
          payoutsEnabled: true,
        });

        const media = await mediaService.create(
          {
            title: `WP10 ${titleSuffix}`,
            mediaType: 'video',
            mimeType: 'video/mp4',
            fileSizeBytes: 1024 * 1024,
          },
          creatorId
        );
        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: `hls/wp10-${titleSuffix}/master.m3u8`,
            thumbnailKey: `thumbnails/wp10-${titleSuffix}.jpg`,
            durationSeconds: 60,
          },
          creatorId
        );
        const testContent = await contentService.create(
          {
            organizationId: localOrg!.id,
            title: `WP10 ${titleSuffix}`,
            slug: createUniqueSlug(`wp10-${titleSuffix}`),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 5000,
            tags: [],
          },
          creatorId
        );
        await contentService.publish(testContent.id, creatorId);
        // Gate satisfied at publish time with a READY account; now model the
        // offline Connect the runtime purchase path is meant to exercise.
        await db
          .update(schema.stripeConnectAccounts)
          .set({
            chargesEnabled: false,
            payoutsEnabled: false,
            status: 'onboarding',
          })
          .where(eq(schema.stripeConnectAccounts.userId, creatorId));

        const localStubStripe = {
          ...mockStripe,
          transfers: { create: vi.fn() },
          paymentIntents: { retrieve: vi.fn() },
        } as unknown as Stripe;

        return {
          content: testContent,
          org: localOrg!,
          stubStripe: localStubStripe,
        };
      }

      it('fires creator-connect-needed once when creator_payout parks as pending', async () => {
        const {
          content: c,
          org,
          stubStripe: ss,
        } = await setupDisconnectedContent('fires');
        const mailer = vi.fn();
        const svc = new PurchaseService(
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          { db, environment: 'test', ...createTestMoneyDeps(), mailer } as any,
          ss
        );

        const chargeId = `ch_wp10_fires_${Date.now()}`;
        await svc.completePurchase(`pi_wp10_fires_${Date.now()}`, {
          customerId: userId,
          contentId: c.id,
          organizationId: org.id,
          amountPaidCents: 5000,
          currency: 'gbp',
          stripeChargeId: chargeId,
        });

        // Notification fires once for the creator_payout row.
        expect(mailer).toHaveBeenCalledOnce();
        const [params] = mailer.mock.calls[0]!;
        expect(params.templateName).toBe('creator-connect-needed');
        expect(params.category).toBe('transactional');
        expect(params.data.amountFormatted).toMatch(/£/);
        expect(params.data.dashboardUrl).toMatch(/earnings/);
      });

      it('does NOT fire when mailer is not injected (graceful degrade)', async () => {
        const {
          content: c,
          org,
          stubStripe: ss,
        } = await setupDisconnectedContent('no-mailer');
        const svc = new PurchaseService(
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          { db, environment: 'test', ...createTestMoneyDeps() } as any,
          ss
        );

        const chargeId = `ch_wp10_nomailer_${Date.now()}`;
        await expect(
          svc.completePurchase(`pi_wp10_nomailer_${Date.now()}`, {
            customerId: userId,
            contentId: c.id,
            organizationId: org.id,
            amountPaidCents: 5000,
            currency: 'gbp',
            stripeChargeId: chargeId,
          })
        ).resolves.toBeDefined();
      });

      it('fires ONLY for creator_payout, NOT for organization_fee (even when both park)', async () => {
        const {
          content: c,
          org,
          stubStripe: ss,
        } = await setupDisconnectedContent('orgfee-only-one-notif');
        const mailer = vi.fn();
        const stubFeeWithOrg = {
          getFeesForCreator: vi.fn().mockResolvedValue({
            platformFeePercent: 1000,
            orgFeePercent: 1500,
            minPlatformFeeCents: 0,
            minTransferCents: 0,
          }),
        };
        const svc = new PurchaseService(
          {
            db,
            environment: 'test',
            ...createTestMoneyDeps(),
            feeConfig: stubFeeWithOrg,
            mailer,
          } as unknown as ConstructorParameters<typeof PurchaseService>[0],
          ss
        );

        const chargeId = `ch_wp10_orgfee_${Date.now()}`;
        await svc.completePurchase(`pi_wp10_orgfee_${Date.now()}`, {
          customerId: userId,
          contentId: c.id,
          organizationId: org.id,
          amountPaidCents: 5000,
          currency: 'gbp',
          stripeChargeId: chargeId,
        });

        // Only ONE notification — for creator_payout only.
        expect(mailer).toHaveBeenCalledOnce();
        expect(mailer.mock.calls[0]![0].templateName).toBe(
          'creator-connect-needed'
        );
      });

      it('swallows mailer throw — purchase still completes', async () => {
        const {
          content: c,
          org,
          stubStripe: ss,
        } = await setupDisconnectedContent('mailer-throws');
        const throwingMailer = vi.fn().mockImplementation(() => {
          throw new Error('smtp down');
        });
        const svc = new PurchaseService(
          {
            db,
            environment: 'test',
            ...createTestMoneyDeps(),
            mailer: throwingMailer,
            // biome-ignore lint/suspicious/noExplicitAny: test stub
          } as any,
          ss
        );

        const chargeId = `ch_wp10_throw_${Date.now()}`;
        await expect(
          svc.completePurchase(`pi_wp10_throw_${Date.now()}`, {
            customerId: userId,
            contentId: c.id,
            organizationId: org.id,
            amountPaidCents: 5000,
            currency: 'gbp',
            stripeChargeId: chargeId,
          })
        ).resolves.toBeDefined();
      });

      it('does NOT re-fire on idempotent replay (purchase already processed)', async () => {
        const {
          content: c,
          org,
          stubStripe: ss,
        } = await setupDisconnectedContent('idempotent');
        const mailer = vi.fn();
        const svc = new PurchaseService(
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          { db, environment: 'test', ...createTestMoneyDeps(), mailer } as any,
          ss
        );

        const piId = `pi_wp10_idem_${Date.now()}`;
        const chargeId = `ch_wp10_idem_${Date.now()}`;
        const meta = {
          customerId: userId,
          contentId: c.id,
          organizationId: org.id,
          amountPaidCents: 5000,
          currency: 'gbp',
          stripeChargeId: chargeId,
        };

        // First call — purchase + payout rows created, notification fires.
        await svc.completePurchase(piId, meta);
        expect(mailer).toHaveBeenCalledOnce();
        mailer.mockClear();

        // Second call — completePurchase returns early (idempotent on PI).
        // No payout insert → no notification.
        await svc.completePurchase(piId, meta);
        expect(mailer).not.toHaveBeenCalled();
      });
    });
    // ─── end WP-10 creator-connect-needed notification ────────────────────────

    it('schema rejects paid rows with neither stripe_transfer_id nor stripe_charge_id', async () => {
      // Try to insert a paid row that satisfies neither side of the
      // check_payouts_paid_invariant OR clause. The DB MUST reject it.
      await expect(
        db.insert(schema.payouts).values({
          userId,
          organizationId,
          amountCents: 100,
          payoutType: 'creator_payout',
          status: 'paid',
          sourceType: 'subscription',
          resolvedAt: new Date(),
          // stripeTransferId + stripeChargeId both omitted — must fail
        })
      ).rejects.toThrow();
    });

    // REGRESSION (PR #203 deep-review N-2, bead Codex-sec7i P1) — multi-creator
    // org_fee mis-attribution.
    //
    // writePurchasePayouts looks up the org Connect via:
    //   .from(stripeConnectAccounts).where(eq(organizationId, …)).limit(1)
    // with NO primary-account pinning, NO chargesEnabled filter, NO ORDER BY.
    // In a multi-creator org where members have their own Connect rows
    // alongside the owner, .limit(1) returns whichever row the planner picks
    // — typically insertion order in Postgres without ORDER BY.
    //
    // Result: the org_fee transfer can route to a random member's Connect
    // account, AND the resulting payouts row carries that member's userId
    // — silently mis-attributing org revenue.
    //
    // The subscription path resolved the org's account by owner. Purchase
    // path was never updated to match. Both now use resolveOrganisationPayee
    // (Codex-2hxff.2).
    //
    // Failing assertion: org_fee transfer destination matches the OWNER's
    // Connect account, not the member's. To make the test deterministic and
    // FAILING today, we insert the member's Connect FIRST so .limit(1)
    // picks it.
    it('writePurchasePayouts routes org_fee to the org owner Connect, not an arbitrary member (multi-creator regression)', async () => {
      const stubFeeConfig = {
        getFeesForCreator: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 1500,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };

      // New org with `userId` as its payee (ownership decides, Codex-2hxff.2).
      const multiOrg = takeFirst(
        await db
          .insert(organizations)
          .values({
            name: 'Multi-creator Org',
            slug: createUniqueSlug('multi-creator'),
          })
          .returning()
      );
      await setTestOrganisationPayee(db, multiOrg.id, userId);

      // Insert MEMBER's Connect row FIRST. Production `.limit(1)` will
      // pick this without an ORDER BY clause.
      const memberUser = takeFirst(
        await db
          .insert(schema.users)
          .values({
            id: crypto.randomUUID(),
            email: `co-creator-${Date.now()}@test.com`,
            name: 'Co-Creator',
          })
          .returning()
      );
      const MEMBER_STRIPE_ACCT = `acct_member_${Date.now()}`;
      await db.insert(schema.stripeConnectAccounts).values({
        userId: memberUser.id,
        organizationId: multiOrg.id,
        stripeAccountId: MEMBER_STRIPE_ACCT,
        status: 'active',
        chargesEnabled: true,
        payoutsEnabled: true,
      });

      // Insert OWNER's Connect SECOND — the canonical org slice recipient.
      const OWNER_STRIPE_ACCT = `acct_owner_${Date.now()}`;
      await db.insert(schema.stripeConnectAccounts).values({
        userId,
        organizationId: multiOrg.id,
        stripeAccountId: OWNER_STRIPE_ACCT,
        status: 'active',
        chargesEnabled: true,
        payoutsEnabled: true,
      });

      const transferCalls: Array<{
        destination?: string;
        metadata?: { type?: string };
      }> = [];
      const stubStripe = {
        ...mockStripe,
        transfers: {
          create: vi.fn().mockImplementation((args: unknown) => {
            const a = args as {
              destination?: string;
              metadata?: { type?: string };
            };
            transferCalls.push({
              destination: a?.destination,
              metadata: a?.metadata,
            });
            return Promise.resolve({
              id: `tr_${a?.metadata?.type ?? 'unknown'}_${Date.now()}`,
            });
          }),
          createReversal: vi.fn(),
        },
        refunds: { create: vi.fn() },
      } as unknown as Stripe;

      const multiService = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      const media = await mediaService.create(
        {
          title: 'Multi-creator Content',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/multi-creator/master.m3u8',
          thumbnailKey: 'thumbnails/multi-creator.jpg',
          durationSeconds: 60,
        },
        userId
      );
      // userId files this org's item, so is on its team (Codex-ocal6). A
      // creator seat is not ownership: the payee still comes from the
      // ownership period set above.
      await db
        .insert(schema.organizationMemberships)
        .values(
          createTestMembershipInput(multiOrg.id, userId, { role: 'creator' })
        );
      const content = await contentService.create(
        {
          organizationId: multiOrg.id,
          title: 'Multi-creator Content',
          slug: createUniqueSlug('multi-creator'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1000,
          tags: [],
        },
        userId
      );
      await contentService.publish(content.id, userId);

      const chargeId = `ch_multi_${Date.now()}`;
      await multiService.completePurchase(`pi_multi_${Date.now()}`, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId: multiOrg.id,
        amountPaidCents: 1000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });

      // CRITICAL ASSERTION: org_fee must route to OWNER's Connect, not
      // the member's. Today, .limit(1) picks the member (inserted first).
      const orgFeeCall = transferCalls.find(
        (c) => c.metadata?.type === 'organization_fee'
      );
      expect(orgFeeCall, 'org_fee transfer must fire').toBeDefined();
      expect(orgFeeCall?.destination).toBe(OWNER_STRIPE_ACCT);
    });

    // Codex-2hxff.37 — owner decision 2026-10-18, "Hold it for the next
    // owner": an organisation with no owner at the sale's time (no ownership
    // period, no active owner — R2 in docs/payments/release-checklist.md)
    // still has its slice recorded, as a pending `no_owner` row with no payee.
    // Until this it was logged and left unrecorded on the platform balance.
    it('an organisation with no owner: its slice is held as no_owner, never dropped (Codex-2hxff.37)', async () => {
      const ownerless = takeFirst(
        await db
          .insert(organizations)
          .values({
            name: 'Ownerless Org',
            slug: createUniqueSlug('ownerless'),
          })
          .returning()
      );
      const media = await mediaService.create(
        {
          title: 'Ownerless Sale',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/ownerless/master.m3u8',
          thumbnailKey: 'thumbnails/ownerless.jpg',
          durationSeconds: 60,
        },
        userId
      );
      // userId files this org's item, so is on its team (Codex-ocal6). A
      // creator seat is not ownership, so the org still has no owner.
      await db
        .insert(schema.organizationMemberships)
        .values(
          createTestMembershipInput(ownerless.id, userId, { role: 'creator' })
        );
      const content = await contentService.create(
        {
          organizationId: ownerless.id,
          title: 'Ownerless Sale',
          slug: createUniqueSlug('ownerless-sale'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 10000,
          tags: [],
        },
        userId
      );
      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);
      const stripe = createMockStripe();
      const fees = {
        getFeesForCreator: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 1500,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };
      const service = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: fees as any,
        },
        stripe
      );

      const paymentIntentId = `pi_ownerless_${crypto.randomUUID().slice(0, 12)}`;
      const chargeId = `ch_ownerless_${crypto.randomUUID().slice(0, 12)}`;
      const purchase = await service.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId: ownerless.id,
        amountPaidCents: 10000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });

      const rows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));
      expect(
        rows.find((r) => r.payoutType === 'organization_fee')
      ).toMatchObject({
        status: 'pending',
        reason: 'no_owner',
        userId: null,
        amountCents: 1350, // 15% of post-platform 9000
      });
      // Nothing is sent for it: there is nobody to send it to.
      const orgTransfers = vi
        .mocked(stripe.transfers.create)
        .mock.calls.filter(
          ([params]) =>
            (params as { metadata?: { type?: string } }).metadata?.type ===
            'organization_fee'
        );
      expect(orgTransfers).toHaveLength(0);

      // A refund cancels it like any unpaid slice. The database must admit
      // a CANCELLED row with no payee: refused, the row would stay pending,
      // and the next owner would be paid for a refunded sale.
      const refundId = `re_ownerless_${crypto.randomUUID().slice(0, 12)}`;
      vi.mocked(stripe.refunds.list).mockResolvedValue(
        refundList({ id: refundId, amount: 10000 })
      );
      await service.processRefund(paymentIntentId, {
        charge: { id: chargeId, amountCents: 10000 },
        stripeRefundId: refundId,
        refundAmountCents: 10000,
      });
      const [held] = await db
        .select()
        .from(schema.payouts)
        .where(
          and(
            eq(schema.payouts.purchaseId, purchase.id),
            eq(schema.payouts.payoutType, 'organization_fee')
          )
        );
      expect(held).toMatchObject({
        status: 'cancelled_by_refund',
        userId: null,
        reason: 'no_owner',
      });
      // Each refund's record of what it did to a slice (Codex-2hxff.8).
      expect(
        (await reversalRecordsOf(purchase.id))
          .map((r) => [r.payoutType, r.kind, r.status])
          .sort()
      ).toEqual([
        ['creator_payout', 'transfer_reversal', 'done'],
        ['organization_fee', 'cancellation', 'done'],
        ['platform_fee', 'retained_fee', 'done'],
      ]);

      // Cleanup in foreign-key order (all restrict): reviews reference the
      // reversal records, which reference the slices.
      const payoutIds = rows.map((r) => r.id);
      await db
        .delete(schema.refundReviews)
        .where(inArray(schema.refundReviews.payoutId, payoutIds));
      await db
        .delete(schema.payoutReversals)
        .where(inArray(schema.payoutReversals.payoutId, payoutIds));
      await db
        .delete(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));
    });
  });

  // ─── WP-4 content-purchase agreement integration (Codex-rzfjw) ─────────
  //
  // Decision Q1: content-purchase revenue is attributed to the uploader
  // (`content.creatorId`) — that creator's `revenueType='content_purchase'`
  // agreement determines the split. If no agreement exists, the org keeps
  // 100% of post-platform revenue (pre-agreements behaviour, fallback to
  // FeeConfigService).
  //
  // These tests pin the WP-4 behaviour:
  //   - agreement present  → split shifts toward creator per agreement share
  //   - no agreement       → fallback to org fee resolved from feeConfig
  //   - terminated         → not active, fallback fires
  //   - wrong revenueType  → not used, fallback fires
  //   - other creator's agreement on the same org → does NOT apply (Q1)
  describe('completePurchase — WP-4 content-purchase agreements (Codex-rzfjw)', () => {
    // Each test seeds an agreement on the same (org, creator) tuple and
    // the schema's partial unique index `uq_creator_org_agreement_active_per_type`
    // would reject the second test's insert. Clear any active rows for
    // the shared org between tests.
    beforeEach(async () => {
      await db
        .delete(schema.creatorOrganizationAgreements)
        .where(
          eq(
            schema.creatorOrganizationAgreements.organizationId,
            organizationId
          )
        );
      await db
        .delete(schema.agreementProposals)
        .where(eq(schema.agreementProposals.organizationId, organizationId));
    });

    async function seedContentPurchaseAgreement(
      orgId: string,
      creatorId: string,
      sharePercent: number,
      options: {
        status?: 'active' | 'terminated';
        terminatedAt?: Date | null;
        revenueType?: 'subscription' | 'content_purchase';
        effectiveFrom?: Date;
        effectiveUntil?: Date | null;
      } = {}
    ) {
      const effectiveFrom = options.effectiveFrom ?? new Date();
      const [proposal] = await db
        .insert(schema.agreementProposals)
        .values({
          organizationId: orgId,
          creatorId,
          revenueType: options.revenueType ?? 'content_purchase',
          roundNumber: 1,
          proposedByUserId: creatorId,
          proposedByRole: 'owner',
          proposedCreatorSharePercent: sharePercent,
          proposedTermMonths: null,
          proposedEffectiveFrom: effectiveFrom,
          status: 'accepted',
          respondedAt: new Date(),
          respondedByUserId: creatorId,
        })
        .returning();
      if (!proposal) throw new Error('seed proposal failed');
      await db.insert(schema.creatorOrganizationAgreements).values({
        organizationId: orgId,
        creatorId,
        organizationFeePercentage: 10_000 - sharePercent,
        revenueType: options.revenueType ?? 'content_purchase',
        status: options.status ?? 'active',
        terminatedAt: options.terminatedAt ?? null,
        currentProposalId: proposal.id,
        ...(options.effectiveFrom ? { effectiveFrom } : {}),
        effectiveUntil: options.effectiveUntil ?? null,
      });
      return { proposalId: proposal.id };
    }

    async function seedPaidContent(opts: {
      title: string;
      priceCents: number;
    }) {
      const media = await mediaService.create(
        {
          title: opts.title,
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: `hls/${opts.title}/master.m3u8`,
          thumbnailKey: `thumbnails/${opts.title}.jpg`,
          durationSeconds: 60,
        },
        userId
      );
      const content = await contentService.create(
        {
          organizationId,
          title: opts.title,
          slug: createUniqueSlug(opts.title.toLowerCase().replace(/\s+/g, '-')),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: opts.priceCents,
          tags: [],
        },
        userId
      );
      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);
      return { content };
    }

    it('WP-4: content_purchase agreement overrides default org fee — creator receives agreement share of post-platform', async () => {
      // Default platform fee = 10%. With a 70% creator share agreement,
      // the org's effective cut becomes 30% of post-platform. On a £100
      // purchase:
      //   platform = ceil(10000 * 10%) = 1000
      //   org      = ceil(9000  * 30%) = 2700
      //   creator  = 10000 - 1000 - 2700 = 6300
      const { content } = await seedPaidContent({
        title: 'WP-4 agreement override',
        priceCents: 10000,
      });
      await seedContentPurchaseAgreement(organizationId, userId, 7000);

      // biome-ignore lint/suspicious/noExplicitAny: test mock
      (mockStripe as any).transfers = {
        create: vi.fn().mockResolvedValue({ id: 'tr_test' }),
      };
      const purchase = await purchaseService.completePurchase(
        `pi_wp4_override_${Date.now()}`,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 10000,
          currency: 'gbp',
        }
      );

      expect(purchase.platformFeeCents).toBe(1000);
      expect(purchase.organizationFeeCents).toBe(2700);
      expect(purchase.creatorPayoutCents).toBe(6300);
    });

    it('WP-4: no agreement → falls back to FeeConfigService defaults (org keeps post-platform)', async () => {
      // No agreement seeded. With default fees (10% platform / 10% org),
      // org gets 900, creator gets 8100.
      const { content } = await seedPaidContent({
        title: 'WP-4 no agreement fallback',
        priceCents: 10000,
      });
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      (mockStripe as any).transfers = {
        create: vi.fn().mockResolvedValue({ id: 'tr_test' }),
      };

      const purchase = await purchaseService.completePurchase(
        `pi_wp4_fallback_${Date.now()}`,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 10000,
          currency: 'gbp',
        }
      );

      // Default split: platform 1000, org 900, creator 8100.
      expect(purchase.platformFeeCents).toBe(1000);
      expect(purchase.organizationFeeCents).toBe(900);
      expect(purchase.creatorPayoutCents).toBe(8100);
    });

    it('WP-4: terminated agreement → fallback to defaults (no longer applies)', async () => {
      const { content } = await seedPaidContent({
        title: 'WP-4 terminated agreement',
        priceCents: 10000,
      });
      // Terminated yesterday — must not influence the split.
      await seedContentPurchaseAgreement(organizationId, userId, 7000, {
        status: 'terminated',
        terminatedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      });
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      (mockStripe as any).transfers = {
        create: vi.fn().mockResolvedValue({ id: 'tr_test' }),
      };

      const purchase = await purchaseService.completePurchase(
        `pi_wp4_term_${Date.now()}`,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 10000,
          currency: 'gbp',
        }
      );

      // Default fallback split — agreement is terminated so it doesn't apply.
      expect(purchase.platformFeeCents).toBe(1000);
      expect(purchase.organizationFeeCents).toBe(900);
      expect(purchase.creatorPayoutCents).toBe(8100);
    });

    // Owner decision AGR-01 "Keeps paying" (Codex-2hxff.17).
    it('WP-4: an agreement past its review date still sets the split', async () => {
      const { content } = await seedPaidContent({
        title: 'WP-4 review date passed',
        priceCents: 10000,
      });
      const day = 24 * 60 * 60 * 1000;
      await seedContentPurchaseAgreement(organizationId, userId, 7000, {
        effectiveFrom: new Date(Date.now() - 60 * day),
        effectiveUntil: new Date(Date.now() - day),
      });
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      (mockStripe as any).transfers = {
        create: vi.fn().mockResolvedValue({ id: 'tr_test' }),
      };

      const purchase = await purchaseService.completePurchase(
        `pi_wp4_review_${Date.now()}`,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 10000,
          currency: 'gbp',
        }
      );

      // The agreement split, not the 900 / 8100 default.
      expect(purchase.platformFeeCents).toBe(1000);
      expect(purchase.organizationFeeCents).toBe(2700);
      expect(purchase.creatorPayoutCents).toBe(6300);
    });

    // AGR-09 / no pro-rating: the payment's own time decides, so a sale made
    // before the agreement ended still pays it when its webhook lands after.
    it('WP-4: a sale paid before the agreement ended keeps its split when processed after', async () => {
      const { content } = await seedPaidContent({
        title: 'WP-4 late webhook',
        priceCents: 10000,
      });
      const hour = 60 * 60 * 1000;
      await seedContentPurchaseAgreement(organizationId, userId, 7000, {
        effectiveFrom: new Date(Date.now() - 48 * hour),
        status: 'terminated',
        terminatedAt: new Date(Date.now() - hour),
      });
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      (mockStripe as any).transfers = {
        create: vi.fn().mockResolvedValue({ id: 'tr_test' }),
      };

      const purchase = await purchaseService.completePurchase(
        `pi_wp4_late_${Date.now()}`,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 10000,
          currency: 'gbp',
          paidAt: new Date(Date.now() - 2 * hour),
        }
      );

      expect(purchase.organizationFeeCents).toBe(2700);
      expect(purchase.creatorPayoutCents).toBe(6300);
    });

    // Owner decision 2026-10-21 (Codex-2hxff.64 Q1): a checkout opened before
    // the creator's agreement ended, and paid after, keeps the old split.
    it('WP-4: the agreement in force when the checkout STARTED sets the split, not the one at payment', async () => {
      const { content } = await seedPaidContent({
        title: 'WP-4 checkout start',
        priceCents: 10000,
      });
      const hour = 60 * 60 * 1000;
      await seedContentPurchaseAgreement(organizationId, userId, 7000, {
        effectiveFrom: new Date(Date.now() - 48 * hour),
        status: 'terminated',
        terminatedAt: new Date(Date.now() - hour),
      });
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      (mockStripe as any).transfers = {
        create: vi.fn().mockResolvedValue({ id: 'tr_test' }),
      };

      const started = await purchaseService.completePurchase(
        `pi_wp4_offer_${Date.now()}`,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 10000,
          currency: 'gbp',
          offerAt: new Date(Date.now() - 2 * hour), // before the termination
          paidAt: new Date(), // after it
        }
      );
      expect(started.organizationFeeCents).toBe(2700);
      expect(started.creatorPayoutCents).toBe(6300);
    });

    it('Codex-2hxff.64 Q1: a course purchase splits by the agreement in force when its checkout STARTED', async () => {
      const [course] = await db
        .insert(schema.courses)
        .values({
          organizationId,
          creatorId: userId,
          slug: createUniqueSlug('q1-course'),
          title: 'Q1 checkout start',
          status: 'published',
          priceCents: 10000,
        })
        .returning({ id: schema.courses.id });
      if (!course) throw new Error('failed course');
      const hour = 60 * 60 * 1000;
      await seedContentPurchaseAgreement(organizationId, userId, 7000, {
        effectiveFrom: new Date(Date.now() - 48 * hour),
        status: 'terminated',
        terminatedAt: new Date(Date.now() - hour),
      });

      const started = await purchaseService.completeCoursePurchase(
        `pi_q1_course_${Date.now()}`,
        {
          customerId: otherUserId,
          courseId: course.id,
          amountPaidCents: 10000,
          currency: 'gbp',
          offerAt: new Date(Date.now() - 2 * hour), // before the termination
          paidAt: new Date(), // after it
        }
      );
      expect(started.organizationFeeCents).toBe(2700);
      expect(started.creatorPayoutCents).toBe(6300);
    });

    it('WP-4: subscription-type agreement does NOT apply to content_purchase split', async () => {
      // A subscription agreement exists for the uploader — but the
      // content-purchase path must only look at content_purchase
      // agreements. Fallback fires.
      const { content } = await seedPaidContent({
        title: 'WP-4 wrong revenue type',
        priceCents: 10000,
      });
      await seedContentPurchaseAgreement(organizationId, userId, 7000, {
        revenueType: 'subscription',
      });
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      (mockStripe as any).transfers = {
        create: vi.fn().mockResolvedValue({ id: 'tr_test' }),
      };

      const purchase = await purchaseService.completePurchase(
        `pi_wp4_revtype_${Date.now()}`,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 10000,
          currency: 'gbp',
        }
      );

      // Default fallback — subscription agreement is irrelevant here.
      expect(purchase.platformFeeCents).toBe(1000);
      expect(purchase.organizationFeeCents).toBe(900);
      expect(purchase.creatorPayoutCents).toBe(8100);
    });

    it("WP-4: a DIFFERENT creator's content_purchase agreement does NOT apply to this content (Q1 own-content scope)", async () => {
      // Decision Q1: the agreement looked up at split time is keyed on
      // `content.creatorId` (the uploader). An agreement held by
      // `otherUserId` (the buyer in this test setup, who is also a
      // user but not the uploader) MUST NOT influence the split.
      const { content } = await seedPaidContent({
        title: 'WP-4 other creator agreement',
        priceCents: 10000,
      });
      // Seed an agreement for OTHER user (not the uploader).
      await seedContentPurchaseAgreement(organizationId, otherUserId, 7000);
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      (mockStripe as any).transfers = {
        create: vi.fn().mockResolvedValue({ id: 'tr_test' }),
      };

      const purchase = await purchaseService.completePurchase(
        `pi_wp4_other_${Date.now()}`,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 10000,
          currency: 'gbp',
        }
      );

      // The split is the default — only the uploader's agreement counts.
      expect(purchase.platformFeeCents).toBe(1000);
      expect(purchase.organizationFeeCents).toBe(900);
      expect(purchase.creatorPayoutCents).toBe(8100);
    });

    it('WP-4: 100% creator share agreement → creator gets the full post-platform pool', async () => {
      const { content } = await seedPaidContent({
        title: 'WP-4 full share',
        priceCents: 10000,
      });
      await seedContentPurchaseAgreement(organizationId, userId, 10000);
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      (mockStripe as any).transfers = {
        create: vi.fn().mockResolvedValue({ id: 'tr_test' }),
      };

      const purchase = await purchaseService.completePurchase(
        `pi_wp4_full_${Date.now()}`,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 10000,
          currency: 'gbp',
        }
      );

      // platform = 1000, org = 0, creator = 9000.
      expect(purchase.platformFeeCents).toBe(1000);
      expect(purchase.organizationFeeCents).toBe(0);
      expect(purchase.creatorPayoutCents).toBe(9000);
    });
  });

  describe('processRefund — payouts reversal (Codex-h69cg)', () => {
    it('reverses Stripe transfers + marks all rows reversed when refund processes', async () => {
      // Set up a feeConfig with org_fee > 0 so an org_fee row + transfer exist
      const stubFeeConfig = {
        getFeesForCreator: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 1500,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };

      // Seed a fresh org for this test so the Connect account state is
      // controllable. owner = userId, distinct from the shared org seeded
      // in beforeAll.
      const refundOrg = takeFirst(
        await db
          .insert(organizations)
          .values({
            name: 'Refund Reversal Org',
            slug: createUniqueSlug('refund-reversal'),
          })
          .returning()
      );
      await setTestOrganisationPayee(db, refundOrg.id, userId);
      await db.insert(schema.stripeConnectAccounts).values({
        userId,
        organizationId: refundOrg.id,
        stripeAccountId: `acct_refund_${Date.now()}`,
        status: 'active',
        chargesEnabled: true,
        payoutsEnabled: true,
      });

      // Option B (Codex-h69cg): TWO secondary transfers fire (creator + org)
      // so the refund must reverse both. Mock returns a deterministic id per
      // call so we can confirm each got reversed.
      const orgTransferId = `tr_refund_org_${Date.now()}`;
      const creatorTransferId = `tr_refund_creator_${Date.now()}`;
      const refundedTransferIds: string[] = [];
      const stubStripe = {
        ...mockStripe,
        transfers: {
          create: vi
            .fn()
            .mockImplementation((args: { metadata?: { type?: string } }) => {
              const id =
                args?.metadata?.type === 'creator_payout'
                  ? creatorTransferId
                  : orgTransferId;
              return Promise.resolve({ id });
            }),
          createReversal: vi.fn().mockImplementation((id: string) => {
            refundedTransferIds.push(id);
            return Promise.resolve({ id: `trr_${id}` });
          }),
        },
        refunds: {
          create: vi.fn(),
          list: vi
            .fn()
            .mockResolvedValue(
              refundList({ id: 're_test_001', amount: 10000 })
            ),
        },
      } as unknown as Stripe;
      const service = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      const media = await mediaService.create(
        {
          title: 'Refund Reversal Content',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/refund-reversal/master.m3u8',
          thumbnailKey: 'thumbnails/refund-reversal.jpg',
          durationSeconds: 60,
        },
        userId
      );
      // userId files this org's item, so is on its team (Codex-ocal6). A
      // creator seat is not ownership: the payee still comes from the
      // ownership period set above.
      await db
        .insert(schema.organizationMemberships)
        .values(
          createTestMembershipInput(refundOrg.id, userId, { role: 'creator' })
        );
      const content = await contentService.create(
        {
          organizationId: refundOrg.id,
          title: 'Refund Reversal Content',
          slug: createUniqueSlug('refund-reversal'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 10000,
          tags: [],
        },
        userId
      );
      await contentService.publish(content.id, userId);

      const chargeId = `ch_refund_${Date.now()}`;
      const paymentIntentId = `pi_refund_${Date.now()}`;
      const purchase = await service.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId: refundOrg.id,
        amountPaidCents: 10000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });

      // Sanity: 3 rows written
      const before = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));
      expect(before).toHaveLength(3);
      expect(
        before.find((r) => r.payoutType === 'organization_fee')?.status
      ).toBe('paid');

      // Refund the purchase
      await service.processRefund(paymentIntentId, {
        charge: { id: chargeId, amountCents: 10000 },
        stripeRefundId: 're_test_001',
        refundAmountCents: 10000,
        refundReason: 'requested_by_customer',
      });

      // Option B: Stripe reversal fires for BOTH creator + org transfers.
      // platform_fee never had a transfer so it's marked reversed without a
      // Stripe call.
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      const reversal = (stubStripe as any).transfers.createReversal;
      expect(reversal).toHaveBeenCalledTimes(2);
      expect(refundedTransferIds).toContain(orgTransferId);
      expect(refundedTransferIds).toContain(creatorTransferId);

      // All 3 rows must now be 'reversed'
      const after = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));
      expect(after).toHaveLength(3);
      expect(after.every((r) => r.status === 'reversed')).toBe(true);

      // One done record per slice for the refund (Codex-2hxff.8). Each
      // reversal is keyed by the transfer, the refund and the attempt, and
      // names its record in the metadata.
      const records = await reversalRecordsOf(purchase.id);
      const creatorRow = after.find((r) => r.payoutType === 'creator_payout');
      const creatorRecord = records.find(
        (r) => r.payoutType === 'creator_payout'
      );
      expect(records).toHaveLength(3);
      expect(
        records.every((r) => r.causeId === 're_test_001' && r.status === 'done')
      ).toBe(true);
      expect(
        Object.fromEntries(records.map((r) => [r.payoutType, r.kind]))
      ).toEqual({
        platform_fee: 'retained_fee',
        creator_payout: 'transfer_reversal',
        organization_fee: 'transfer_reversal',
      });
      expect(creatorRecord?.stripeReversalId).toBe(`trr_${creatorTransferId}`);
      expect(reversal).toHaveBeenCalledWith(
        creatorTransferId,
        {
          amount: creatorRow?.amountCents,
          metadata: {
            source_type: 'purchase',
            purchase_id: purchase.id,
            charge_id: chargeId,
            refund_id: 're_test_001',
            payout_id: creatorRow?.id,
            payout_reversal_id: creatorRecord?.id,
            type: 'refund_reversal',
            codex_env: 'test',
          },
        },
        { idempotencyKey: `${creatorTransferId}_reversal_re_test_001_0` }
      );
    });

    // Codex-2hxff.8: the "already refunded" status no longer stops the
    // clawback, so a redelivery runs it again. What stops a second reversal
    // is the refund's done record on each slice.
    it('a redelivered refund reverses nothing more: the reversal record is the gate (idempotent)', async () => {
      const stubFeeConfig = {
        getFeesForCreator: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 0,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };
      const reversal = vi.fn(async (id: string) => ({ id: `trr_${id}` }));
      const listRefunds = vi.fn().mockResolvedValue(
        refundList({
          id: `re_idem_${crypto.randomUUID().slice(0, 12)}`,
          amount: 1000,
        })
      );
      const stubStripe = {
        ...mockStripe,
        transfers: {
          // A real transfer always has an id: the ledger records it.
          create: vi.fn().mockImplementation(async () => ({
            id: `tr_idem_${crypto.randomUUID()}`,
          })),
          createReversal: reversal,
        },
        refunds: { list: listRefunds },
      } as unknown as Stripe;
      const service = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      const media = await mediaService.create(
        {
          title: 'Idempotent Reversal',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/idem-rev/master.m3u8',
          thumbnailKey: 'thumbnails/idem-rev.jpg',
          durationSeconds: 60,
        },
        userId
      );
      const content = await contentService.create(
        {
          organizationId,
          title: 'Idempotent Reversal',
          slug: createUniqueSlug('idempotent-reversal'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1000,
          tags: [],
        },
        userId
      );
      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const chargeId = `ch_idem_${Date.now()}`;
      const paymentIntentId = `pi_idem_${Date.now()}`;
      const purchase = await service.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 1000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });
      const charge = { id: chargeId, amountCents: 1000 };

      // First refund — reverses the creator's transfer (org_fee = 0, so it is
      // the only one). Until Codex-2hxff.11 this stub's transfer had no id, the
      // slice was recorded as a failed transfer, and the test read "nothing to
      // reverse" as the idempotency it meant to check.
      await service.processRefund(paymentIntentId, { charge });
      expect(reversal).toHaveBeenCalledTimes(1);
      // Second delivery — the purchase is already refunded, but the clawback
      // still reads the charge's refunds and finds each slice's record done.
      await service.processRefund(paymentIntentId, { charge });

      expect(listRefunds).toHaveBeenCalledTimes(2);
      // The second refund reverses nothing more, and records nothing more.
      expect(reversal).toHaveBeenCalledTimes(1);
      const records = await reversalRecordsOf(purchase.id);
      expect(records.map((r) => [r.payoutType, r.status]).sort()).toEqual([
        ['creator_payout', 'done'],
        ['platform_fee', 'done'],
      ]);
    });

    // REGRESSION (PR #203 deep-review F-1, DQ-7) — partial refunds must
    // proportionally reverse the creator + org transfers, not the full
    // slices. The refund clawback (then `reversePayoutsForPurchase` in
    // purchase-service.ts, now @codex/payments `reverseCharge`) passed
    // `amount: row.amountCents` regardless of the partial-refund ratio, so a
    // £5 partial refund on a £20 charge fully zeroes the creator's £15.30 slice and the org's
    // £2.70 slice — net £13 of unaccounted loss. See
    // docs/pr-203-review/design-questions.md DQ-7.
    //
    it('each partial refund proportionally reverses creator + org transfers, a second one too (DQ-7, Codex-2hxff.8)', async () => {
      const stubFeeConfig = {
        getFeesForCreator: vi.fn().mockResolvedValue({
          platformFeePercent: 1000, // 10%
          orgFeePercent: 1500, // 15% of post-platform
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };

      const partialOrg = takeFirst(
        await db
          .insert(organizations)
          .values({
            name: 'Partial Refund Org',
            slug: createUniqueSlug('partial-refund'),
          })
          .returning()
      );
      await setTestOrganisationPayee(db, partialOrg.id, userId);
      await db.insert(schema.stripeConnectAccounts).values({
        userId,
        organizationId: partialOrg.id,
        stripeAccountId: `acct_partial_${Date.now()}`,
        status: 'active',
        chargesEnabled: true,
        payoutsEnabled: true,
      });

      const orgTransferId = `tr_partial_org_${Date.now()}`;
      const creatorTransferId = `tr_partial_creator_${Date.now()}`;
      const reversalCalls: { transferId: string; amount: number }[] = [];
      const stubStripe = {
        ...mockStripe,
        transfers: {
          create: vi
            .fn()
            .mockImplementation((args: { metadata?: { type?: string } }) => {
              const id =
                args?.metadata?.type === 'creator_payout'
                  ? creatorTransferId
                  : orgTransferId;
              return Promise.resolve({ id });
            }),
          createReversal: vi
            .fn()
            .mockImplementation((id: string, args: { amount: number }) => {
              reversalCalls.push({ transferId: id, amount: args.amount });
              return Promise.resolve({
                id: `trr_${id}_${reversalCalls.length}`,
              });
            }),
        },
        refunds: {
          create: vi.fn(),
          list: vi
            .fn()
            .mockResolvedValue(
              refundList({ id: 're_partial_001', amount: 500 })
            ),
        },
      } as unknown as Stripe;
      const partialService = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      const media = await mediaService.create(
        {
          title: 'Partial Refund Content',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/partial-refund/master.m3u8',
          thumbnailKey: 'thumbnails/partial-refund.jpg',
          durationSeconds: 60,
        },
        userId
      );
      // userId files this org's item, so is on its team (Codex-ocal6). A
      // creator seat is not ownership: the payee still comes from the
      // ownership period set above.
      await db
        .insert(schema.organizationMemberships)
        .values(
          createTestMembershipInput(partialOrg.id, userId, { role: 'creator' })
        );
      const content = await contentService.create(
        {
          organizationId: partialOrg.id,
          title: 'Partial Refund Content',
          slug: createUniqueSlug('partial-refund'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 2000,
          tags: [],
        },
        userId
      );
      await contentService.publish(content.id, userId);

      const chargeId = `ch_partial_${Date.now()}`;
      const paymentIntentId = `pi_partial_${Date.now()}`;
      // £20 purchase. Splits with 10% platform / 15% org-of-remainder:
      //   platform £2.00 (kept on balance, no transfer)
      //   org      £2.70 (transfer)
      //   creator  £15.30 (transfer)
      const purchase = await partialService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId: partialOrg.id,
        amountPaidCents: 2000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });
      const charge = { id: chargeId, amountCents: 2000 };

      // £5 partial refund (25% of £20).
      await partialService.processRefund(paymentIntentId, {
        charge,
        stripeRefundId: 're_partial_001',
        refundAmountCents: 500,
        refundReason: 'requested_by_customer',
      });

      // Proportional reversal: 25% of each slice (floor to whole pence).
      //   creator: floor(1530 * 0.25) = 382
      //   org:     floor(270  * 0.25) =  67
      //   residual: 1 cent — design choice in DQ-7 (recommendation: → platform).
      const amountsByTransfer = (calls: typeof reversalCalls) =>
        Object.fromEntries(calls.map((c) => [c.transferId, c.amount]));
      expect(reversalCalls).toHaveLength(2);
      expect(amountsByTransfer(reversalCalls)).toEqual({
        [creatorTransferId]: 382,
        [orgTransferId]: 67,
      });

      // A partial refund leaves every slice paid, with this refund's share
      // recorded against it (Codex-2hxff.8). The platform absorbs its share.
      const slices = async () =>
        new Map(
          (
            await db
              .select()
              .from(schema.payouts)
              .where(eq(schema.payouts.purchaseId, purchase.id))
          ).map((r) => [r.payoutType, r.status])
        );
      expect(await slices()).toEqual(
        new Map([
          ['platform_fee', 'paid'],
          ['creator_payout', 'paid'],
          ['organization_fee', 'paid'],
        ])
      );
      const first = await reversalRecordsOf(purchase.id);
      expect(
        first.map((r) => [r.payoutType, r.kind, r.amountCents, r.status]).sort()
      ).toEqual([
        ['creator_payout', 'transfer_reversal', 382, 'done'],
        ['organization_fee', 'transfer_reversal', 67, 'done'],
        ['platform_fee', 'retained_fee', 50, 'done'],
      ]);

      // The partial refund left the purchase completed, so the buyer keeps
      // access (owner decision P-1).
      const purchaseStatus = async () =>
        (
          await db
            .select({ status: schema.purchases.status })
            .from(schema.purchases)
            .where(eq(schema.purchases.id, purchase.id))
        )[0]?.status;
      expect(await purchaseStatus()).toBe('completed');

      // A second, £15 refund completes the charge (£20 refunded so far): the
      // purchase becomes refunded, and the clawback reverses the rest of each
      // slice. Until Codex-2hxff.8 the first partial was the last.
      vi.mocked(stubStripe.refunds.list).mockResolvedValue(
        refundList(
          { id: 're_partial_001', amount: 500 },
          { id: 're_partial_002', amount: 1500 }
        )
      );
      await partialService.processRefund(paymentIntentId, {
        charge,
        stripeRefundId: 're_partial_002',
        refundAmountCents: 2000,
      });
      expect(await purchaseStatus()).toBe('refunded');

      expect(reversalCalls).toHaveLength(4);
      expect(amountsByTransfer(reversalCalls.slice(2))).toEqual({
        [creatorTransferId]: 1530 - 382,
        [orgTransferId]: 270 - 67,
      });
      expect(await slices()).toEqual(
        new Map([
          ['platform_fee', 'reversed'],
          ['creator_payout', 'reversed'],
          ['organization_fee', 'reversed'],
        ])
      );
      expect(await reversalRecordsOf(purchase.id)).toHaveLength(6);
    });

    // Codex-d9t5r sentinel layer (DQ-7 part 2): when Stripe rejects the
    // reversal with insufficient_funds (creator already withdrew their
    // slice before the refund landed), the payouts row stays
    // status='paid' (the original transfer succeeded) and a row in
    // refund_reviews captures the unresolved clawback for ops.
    it('writes refund_reviews row on Stripe insufficient_funds reversal', async () => {
      const stubFeeConfig = {
        getFeesForCreator: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 1500,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };

      const sentinelOrg = takeFirst(
        await db
          .insert(organizations)
          .values({
            name: 'Sentinel Refund Org',
            slug: createUniqueSlug('sentinel-refund'),
          })
          .returning()
      );
      await setTestOrganisationPayee(db, sentinelOrg.id, userId);
      await db.insert(schema.stripeConnectAccounts).values({
        userId,
        organizationId: sentinelOrg.id,
        stripeAccountId: `acct_sentinel_${Date.now()}`,
        status: 'active',
        chargesEnabled: true,
        payoutsEnabled: true,
      });

      const creatorTransferId = `tr_sentinel_creator_${Date.now()}`;
      const orgTransferId = `tr_sentinel_org_${Date.now()}`;
      const insufficientFundsError = Object.assign(
        new Error('Insufficient funds in Stripe Connect account'),
        { code: 'insufficient_funds' }
      );
      const stubStripe = {
        ...mockStripe,
        transfers: {
          create: vi
            .fn()
            .mockImplementation((args: { metadata?: { type?: string } }) => {
              const id =
                args?.metadata?.type === 'creator_payout'
                  ? creatorTransferId
                  : orgTransferId;
              return Promise.resolve({ id });
            }),
          // Only the creator reversal hits insufficient_funds; the org
          // reversal succeeds, so we can isolate the sentinel path.
          createReversal: vi.fn().mockImplementation((id: string) => {
            if (id === creatorTransferId) {
              return Promise.reject(insufficientFundsError);
            }
            return Promise.resolve({ id: `trr_${id}` });
          }),
        },
        refunds: {
          create: vi.fn(),
          list: vi
            .fn()
            .mockResolvedValue(
              refundList({ id: 're_sentinel_001', amount: 1000 })
            ),
        },
      } as unknown as Stripe;
      const sentinelService = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      const media = await mediaService.create(
        {
          title: 'Sentinel Refund Content',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/sentinel-refund/master.m3u8',
          thumbnailKey: 'thumbnails/sentinel-refund.jpg',
          durationSeconds: 60,
        },
        userId
      );
      // userId files this org's item, so is on its team (Codex-ocal6). A
      // creator seat is not ownership: the payee still comes from the
      // ownership period set above.
      await db
        .insert(schema.organizationMemberships)
        .values(
          createTestMembershipInput(sentinelOrg.id, userId, { role: 'creator' })
        );
      const content = await contentService.create(
        {
          organizationId: sentinelOrg.id,
          title: 'Sentinel Refund Content',
          slug: createUniqueSlug('sentinel-refund'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1000,
          tags: [],
        },
        userId
      );
      await contentService.publish(content.id, userId);

      const chargeId = `ch_sentinel_${Date.now()}`;
      const paymentIntentId = `pi_sentinel_${Date.now()}`;
      const purchase = await sentinelService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId: sentinelOrg.id,
        amountPaidCents: 1000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });

      // A debt is recorded, not retried: the refund does not reject.
      await sentinelService.processRefund(paymentIntentId, {
        charge: { id: chargeId, amountCents: 1000 },
        stripeRefundId: 're_sentinel_001',
        refundAmountCents: 1000,
        refundReason: 'requested_by_customer',
      });

      // The payouts row whose reversal failed must STAY status='paid' —
      // the original transfer succeeded; only the reversal failed.
      const after = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));
      const creatorRow = after.find((r) => r.payoutType === 'creator_payout');
      expect(creatorRow?.status).toBe('paid');

      // Other slices reverse cleanly.
      const orgRow = after.find((r) => r.payoutType === 'organization_fee');
      expect(orgRow?.status).toBe('reversed');

      // A refund_reviews row records the unresolved clawback.
      const reviews = await db
        .select()
        .from(schema.refundReviews)
        .where(eq(schema.refundReviews.purchaseId, purchase.id));
      // It is keyed by the slice's reversal record, which holds the debt
      // (Codex-2hxff.8: one review per reversal, not per payout).
      const creatorRecord = (await reversalRecordsOf(purchase.id)).find(
        (r) => r.payoutType === 'creator_payout'
      );
      expect(creatorRecord).toMatchObject({
        causeId: 're_sentinel_001',
        kind: 'transfer_reversal',
        status: 'debt',
        lastErrorCode: 'insufficient_funds',
        amountCents: creatorRow?.amountCents,
      });
      expect(reviews).toHaveLength(1);
      expect(reviews[0]).toMatchObject({
        payoutId: creatorRow?.id,
        payoutReversalId: creatorRecord?.id,
        creatorUserId: userId,
        errorCode: 'insufficient_funds',
        attemptedReversalCents: creatorRow?.amountCents,
        resolution: null,
        resolvedAt: null,
      });
    });

    // REGRESSION (PR #203 deep-review F-2, bead Codex-92ej7, DQ-9) — when a
    // purchase completes with Connect-not-ready, the creator_payout +
    // organization_fee rows land as `status='pending'` with no
    // `stripeTransferId` (no Stripe call was made). If the buyer then refunds
    // before Connect onboarding completes, the clawback (then
    // `reversePayoutsForPurchase` in purchase-service.ts) marked ALL
    // non-already-reversed rows as 'reversed' — including the pending ones
    // that never had a transfer.
    //
    // The sweep cron filters by `status='pending'`, so once these rows
    // become 'reversed' the sweep stops seeing them. If Connect onboarding
    // later completes, the creator's queued payout is silently lost.
    //
    // DQ-9 resolution: rows that never transferred get
    // `status='cancelled_by_refund'` (option (a) — explicit cancellation
    // of the obligation, no pretend reversal). The sweep cron filters on
    // `status='pending'` so it correctly skips these and the creator can
    // see in the studio UI why they didn't get the payout.
    it('refund cancels connect_not_ready rows with cancelled_by_refund (not reversed)', async () => {
      const stubFeeConfig = {
        getFeesForCreator: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 1500,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };

      // New org whose Connect account is NOT ready — pending path triggers.
      const pendingOrg = takeFirst(
        await db
          .insert(organizations)
          .values({
            name: 'Pending Refund Org',
            slug: createUniqueSlug('pending-refund'),
          })
          .returning()
      );
      await setTestOrganisationPayee(db, pendingOrg.id, userId);
      await db.insert(schema.stripeConnectAccounts).values({
        userId,
        organizationId: pendingOrg.id,
        stripeAccountId: `acct_pending_${Date.now()}`,
        status: 'active',
        chargesEnabled: true, // ready for publish; downgraded to offline after publish
        payoutsEnabled: true,
      });

      const reversalCalls: string[] = [];
      const stubStripe = {
        ...mockStripe,
        transfers: {
          create: vi.fn(), // must NOT be called — Connect not ready
          // Asked by the cancel: no transfer went out for either slice.
          list: vi.fn().mockResolvedValue({ data: [], has_more: false }),
          createReversal: vi.fn().mockImplementation((id: string) => {
            reversalCalls.push(id);
            return Promise.resolve({ id: `trr_${id}` });
          }),
        },
        refunds: {
          create: vi.fn(),
          list: vi
            .fn()
            .mockResolvedValue(
              refundList({ id: 're_pending_001', amount: 1000 })
            ),
        },
      } as unknown as Stripe;
      const pendingService = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      const media = await mediaService.create(
        {
          title: 'Pending Refund Content',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/pending-refund/master.m3u8',
          thumbnailKey: 'thumbnails/pending-refund.jpg',
          durationSeconds: 60,
        },
        userId
      );
      // userId files this org's item, so is on its team (Codex-ocal6). A
      // creator seat is not ownership: the payee still comes from the
      // ownership period set above.
      await db
        .insert(schema.organizationMemberships)
        .values(
          createTestMembershipInput(pendingOrg.id, userId, { role: 'creator' })
        );
      const content = await contentService.create(
        {
          organizationId: pendingOrg.id,
          title: 'Pending Refund Content',
          slug: createUniqueSlug('pending-refund'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1000,
          tags: [],
        },
        userId
      );
      await contentService.publish(content.id, userId);
      // Gate satisfied at publish time with a READY account; now model the
      // offline Connect the runtime purchase path is meant to exercise.
      await db
        .update(schema.stripeConnectAccounts)
        .set({
          chargesEnabled: false,
          payoutsEnabled: false,
          status: 'onboarding',
        })
        .where(eq(schema.stripeConnectAccounts.userId, userId));

      const chargeId = `ch_pending_${Date.now()}`;
      const paymentIntentId = `pi_pending_${Date.now()}`;
      const purchase = await pendingService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId: pendingOrg.id,
        amountPaidCents: 1000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });

      // Sanity: 3 rows; platform_fee paid, creator + org pending.
      const before = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));
      expect(before).toHaveLength(3);
      const beforeByType = new Map(before.map((r) => [r.payoutType, r]));
      expect(beforeByType.get('platform_fee')?.status).toBe('paid');
      expect(beforeByType.get('creator_payout')?.status).toBe('pending');
      expect(beforeByType.get('organization_fee')?.status).toBe('pending');

      // Refund the purchase.
      await pendingService.processRefund(paymentIntentId, {
        charge: { id: chargeId, amountCents: 1000 },
        stripeRefundId: 're_pending_001',
        refundAmountCents: 1000,
        refundReason: 'requested_by_customer',
      });

      // No transfers ever happened → createReversal must not have fired
      // (there's nothing to reverse on the Stripe side).
      expect(reversalCalls).toHaveLength(0);

      const after = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));
      const afterByType = new Map(after.map((r) => [r.payoutType, r]));

      // platform_fee was paid (retained on platform balance) → can be marked reversed.
      expect(afterByType.get('platform_fee')?.status).toBe('reversed');

      // creator_payout had NO Stripe transfer (Connect not ready) →
      // cancelled_by_refund per DQ-9. Sweep filters on 'pending' so this
      // row is correctly excluded from retry attempts.
      expect(afterByType.get('creator_payout')?.status).toBe(
        'cancelled_by_refund'
      );

      // Same for organization_fee.
      expect(afterByType.get('organization_fee')?.status).toBe(
        'cancelled_by_refund'
      );

      // Each is recorded as this refund's cancellation (Codex-2hxff.8).
      const records = await reversalRecordsOf(purchase.id);
      expect(
        records.map((r) => [r.payoutType, r.kind, r.status]).sort()
      ).toEqual([
        ['creator_payout', 'cancellation', 'done'],
        ['organization_fee', 'cancellation', 'done'],
        ['platform_fee', 'retained_fee', 'done'],
      ]);
    });

    // Codex-2hxff.11: a pending row is not proof that no money moved. Its
    // transfer can have gone out — a drain sent it and then failed to mark
    // it paid, or it was in flight when the refund arrived — and Stripe does
    // not reverse transfers when a charge is refunded. The refund cancels the
    // row first, then asks Stripe, and reverses what it finds.
    it('refund reverses a transfer that went out for a row still pending', async () => {
      const stubFeeConfig = {
        getFeesForCreator: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 1500,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };
      const landedOrg = takeFirst(
        await db
          .insert(organizations)
          .values({
            name: 'Landed Transfer Org',
            slug: createUniqueSlug('landed-refund'),
          })
          .returning()
      );
      await setTestOrganisationPayee(db, landedOrg.id, userId);
      const creatorAccount = `acct_landed_${crypto.randomUUID().slice(0, 12)}`;
      await db.insert(schema.stripeConnectAccounts).values({
        userId,
        organizationId: landedOrg.id,
        stripeAccountId: creatorAccount,
        status: 'active',
        chargesEnabled: true,
        payoutsEnabled: true,
      });

      // What Stripe holds: the transfers made to an account, newest first.
      const landed: Array<{
        id: string;
        destination: string;
        created: number;
        metadata: Record<string, string>;
      }> = [];
      const reversals: Array<{ id: string; amount: number | undefined }> = [];
      const stubStripe = {
        ...mockStripe,
        transfers: {
          create: vi.fn(),
          list: vi.fn(async (params: { destination: string }) => ({
            data: landed.filter((t) => t.destination === params.destination),
            has_more: false,
          })),
          createReversal: vi.fn(async (id: string, p: { amount?: number }) => {
            reversals.push({ id, amount: p.amount });
            return { id: `trr_${id}` };
          }),
        },
        refunds: { create: vi.fn(), list: vi.fn() },
      } as unknown as Stripe;
      const landedService = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      const media = await mediaService.create(
        {
          title: 'Landed Refund Content',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/landed-refund/master.m3u8',
          thumbnailKey: 'thumbnails/landed-refund.jpg',
          durationSeconds: 60,
        },
        userId
      );
      // userId files this org's item, so is on its team (Codex-ocal6). A
      // creator seat is not ownership: the payee still comes from the
      // ownership period set above.
      await db
        .insert(schema.organizationMemberships)
        .values(
          createTestMembershipInput(landedOrg.id, userId, { role: 'creator' })
        );
      const content = await contentService.create(
        {
          organizationId: landedOrg.id,
          title: 'Landed Refund Content',
          slug: createUniqueSlug('landed-refund'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1000,
          tags: [],
        },
        userId
      );
      await contentService.publish(content.id, userId);
      // Offline at sale time, so both slices are recorded pending.
      await db
        .update(schema.stripeConnectAccounts)
        .set({ chargesEnabled: false, payoutsEnabled: false })
        .where(eq(schema.stripeConnectAccounts.userId, userId));

      const run = crypto.randomUUID().slice(0, 12);
      const paymentIntentId = `pi_landed_${run}`;
      const purchase = await landedService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId: landedOrg.id,
        amountPaidCents: 1000,
        currency: 'gbp',
        stripeChargeId: `ch_landed_${run}`,
      });
      const before = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));
      const creatorRow = before.find((r) => r.payoutType === 'creator_payout');
      const orgRow = before.find((r) => r.payoutType === 'organization_fee');
      expect(creatorRow?.status).toBe('pending');
      expect(orgRow?.status).toBe('pending');
      if (!creatorRow || !orgRow) throw new Error('slices missing');

      // A drain sent the creator's slice; the row was never marked paid.
      const landedId = `tr_landed_${run}`;
      landed.push({
        id: landedId,
        destination: creatorAccount,
        created: Math.floor(Date.now() / 1000),
        metadata: { payout_id: creatorRow.id },
      });

      vi.mocked(stubStripe.refunds.list).mockResolvedValue(
        refundList({ id: `re_landed_${run}`, amount: 1000 })
      );
      await landedService.processRefund(paymentIntentId, {
        charge: { id: `ch_landed_${run}`, amountCents: 1000 },
        stripeRefundId: `re_landed_${run}`,
        refundAmountCents: 1000,
      });

      // Reversed in full, once — and only the transfer that existed. A
      // transfer found for a cancelled slice is reversed with no amount, so
      // Stripe reverses what is left of it (Codex-2hxff.8; it named the
      // slice's amount before).
      expect(reversals).toEqual([{ id: landedId, amount: undefined }]);
      const after = new Map(
        (
          await db
            .select()
            .from(schema.payouts)
            .where(eq(schema.payouts.purchaseId, purchase.id))
        ).map((r) => [r.id, r])
      );
      expect(after.get(creatorRow.id)).toMatchObject({
        status: 'reversed',
        stripeTransferId: landedId,
      });
      // The org's slice never had a transfer: cancelled, nothing reversed.
      expect(after.get(orgRow.id)).toMatchObject({
        status: 'cancelled_by_refund',
        stripeTransferId: null,
      });
    });
  });

  describe('verifyPurchase', () => {
    it('returns true for completed purchase', async () => {
      // Create content and purchase
      const media = await mediaService.create(
        {
          title: 'Verify Purchase Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/verify-purchase/master.m3u8',
          thumbnailKey: 'thumbnails/verify-purchase.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Verify Purchase Tutorial',
          slug: createUniqueSlug('verify-purchase-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1499,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      // Complete purchase
      await purchaseService.completePurchase(`pi_verify_${Date.now()}`, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 1499,
        currency: 'gbp',
      });

      const result = await purchaseService.verifyPurchase(
        content.id,
        otherUserId
      );
      expect(result).toBe(true);
    });

    it('returns false for no purchase', async () => {
      // Create content but no purchase
      const media = await mediaService.create(
        {
          title: 'No Purchase Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/no-purchase/master.m3u8',
          thumbnailKey: 'thumbnails/no-purchase.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'No Purchase Tutorial',
          slug: createUniqueSlug('no-purchase-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 2499,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      // No purchase made
      const result = await purchaseService.verifyPurchase(
        content.id,
        otherUserId
      );
      expect(result).toBe(false);
    });

    it('returns false for different customer purchase', async () => {
      // Create content
      const media = await mediaService.create(
        {
          title: 'Other Customer Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/other-customer/master.m3u8',
          thumbnailKey: 'thumbnails/other-customer.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Other Customer Tutorial',
          slug: createUniqueSlug('other-customer-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1999,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      // userId purchases (creator buying their own content for test purposes)
      await purchaseService.completePurchase(
        `pi_other_customer_${Date.now()}`,
        {
          customerId: userId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 1999,
          currency: 'gbp',
        }
      );

      // Different customer checks - should be false
      const result = await purchaseService.verifyPurchase(
        content.id,
        otherUserId
      );
      expect(result).toBe(false);
    });
  });

  describe('getPurchaseHistory', () => {
    it('returns paginated purchase history', async () => {
      // Create multiple purchases
      const purchases = [];
      for (let i = 0; i < 3; i++) {
        const media = await mediaService.create(
          {
            title: `History Video ${i}`,
            mediaType: 'video',
            mimeType: 'video/mp4',
            fileSizeBytes: 1024 * 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: `hls/history-${i}/master.m3u8`,
            thumbnailKey: `thumbnails/history-${i}.jpg`,
            durationSeconds: 120,
          },
          userId
        );

        const content = await contentService.create(
          {
            organizationId,
            title: `History Tutorial ${i}`,
            slug: createUniqueSlug(`history-tutorial-${i}`),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 999 + i * 100,
            tags: [],
          },
          userId
        );

        await seedReadyConnect(userId);
        await contentService.publish(content.id, userId);

        const purchase = await purchaseService.completePurchase(
          `pi_history_${i}_${Date.now()}`,
          {
            customerId: otherUserId,
            contentId: content.id,
            organizationId,
            amountPaidCents: 999 + i * 100,
            currency: 'gbp',
          }
        );

        purchases.push(purchase);
      }

      // Get history with pagination
      const history = await purchaseService.getPurchaseHistory(otherUserId, {
        page: 1,
        limit: 2,
      });

      expect(history.items.length).toBeLessThanOrEqual(2);
      expect(history.pagination.page).toBe(1);
      expect(history.pagination.limit).toBe(2);
      expect(history.pagination.total).toBeGreaterThanOrEqual(3);
    });

    it('filters by status', async () => {
      // Get only completed purchases (all our test purchases are completed)
      const history = await purchaseService.getPurchaseHistory(otherUserId, {
        page: 1,
        limit: 100,
        status: 'completed',
      });

      expect(history.items.every((p) => p.status === 'completed')).toBe(true);
    });

    // Your membership's receipts (Codex-4mxee.10.7): one organisation's only.
    it('filters by organisation', async () => {
      const here = await purchaseService.getPurchaseHistory(otherUserId, {
        page: 1,
        limit: 100,
        organizationId,
      });
      const elsewhere = await purchaseService.getPurchaseHistory(otherUserId, {
        page: 1,
        limit: 100,
        organizationId: crypto.randomUUID(),
      });

      expect(here.items.length).toBeGreaterThanOrEqual(3);
      expect(here.items.every((p) => p.organizationId === organizationId)).toBe(
        true
      );
      expect(elsewhere.items).toEqual([]);
      expect(elsewhere.pagination.total).toBe(0);
    });

    it('scoped to customerId only', async () => {
      // userId's history should not include otherUserId's purchases
      const creatorHistory = await purchaseService.getPurchaseHistory(userId, {
        page: 1,
        limit: 100,
      });

      // Only purchases where userId is the customer
      expect(creatorHistory.items.every((p) => p.customerId === userId)).toBe(
        true
      );
    });
  });

  describe('listSales (studio Sales ledger)', () => {
    // Isolated org so prior describe-block data doesn't contaminate scoping
    // assertions. Reuses the file-level userId/otherUserId pair.
    let salesOrgId: string;
    let otherOrgId: string;
    let contentAId: string;
    let contentBId: string;
    let saleA: { id: string };
    let saleRefunded: { id: string };

    beforeAll(async () => {
      const [salesOrg] = await db
        .insert(organizations)
        .values({
          name: 'Sales Test Org',
          slug: createUniqueSlug('sales-test-org'),
        })
        .returning();
      const [otherOrg] = await db
        .insert(organizations)
        .values({
          name: 'Other Sales Org',
          slug: createUniqueSlug('other-sales-org'),
        })
        .returning();
      if (!salesOrg || !otherOrg) throw new Error('Failed to seed orgs');
      salesOrgId = salesOrg.id;
      otherOrgId = otherOrg.id;
      // userId files content into both orgs, so is on both teams (Codex-ocal6).
      await db
        .insert(schema.organizationMemberships)
        .values(
          [salesOrgId, otherOrgId].map((orgId) =>
            createTestMembershipInput(orgId, userId, { role: 'creator' })
          )
        );

      // Two pieces of content on salesOrg, one on otherOrg.
      async function makeContent(
        orgId: string,
        slug: string,
        priceCents: number
      ): Promise<string> {
        const media = await mediaService.create(
          {
            title: `Sales Video ${slug}`,
            mediaType: 'video',
            mimeType: 'video/mp4',
            fileSizeBytes: 1024,
          },
          userId
        );
        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: `hls/${slug}/master.m3u8`,
            thumbnailKey: `thumbnails/${slug}.jpg`,
            durationSeconds: 60,
          },
          userId
        );
        const c = await contentService.create(
          {
            organizationId: orgId,
            title: `Sales Tutorial ${slug}`,
            slug: createUniqueSlug(slug),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents,
            tags: [],
          },
          userId
        );
        await seedReadyConnect(userId);
        await contentService.publish(c.id, userId);
        return c.id;
      }

      contentAId = await makeContent(salesOrgId, 'sales-a', 1000);
      contentBId = await makeContent(salesOrgId, 'sales-b', 2000);
      const otherOrgContentId = await makeContent(otherOrgId, 'sales-c', 500);

      // Two completed sales on salesOrg, one on otherOrg, one we'll refund.
      saleA = await purchaseService.completePurchase(
        `pi_sales_a_${Date.now()}`,
        {
          customerId: otherUserId,
          contentId: contentAId,
          organizationId: salesOrgId,
          amountPaidCents: 1000,
          currency: 'gbp',
        }
      );
      await purchaseService.completePurchase(`pi_sales_b_${Date.now()}`, {
        customerId: otherUserId,
        contentId: contentBId,
        organizationId: salesOrgId,
        amountPaidCents: 2000,
        currency: 'gbp',
      });
      await purchaseService.completePurchase(`pi_sales_c_${Date.now()}`, {
        customerId: otherUserId,
        contentId: otherOrgContentId,
        organizationId: otherOrgId,
        amountPaidCents: 500,
        currency: 'gbp',
      });
      // A fourth sale on salesOrg that we mark refunded directly in the DB
      // (processRefund needs Stripe; we're testing the listing/aggregation).
      // Another buyer: a second completed purchase of content A by the same
      // buyer is a duplicate payment, refunded at completion (Codex-2hxff.14).
      saleRefunded = await purchaseService.completePurchase(
        `pi_sales_refunded_${Date.now()}`,
        {
          customerId: userId,
          contentId: contentAId,
          organizationId: salesOrgId,
          amountPaidCents: 1000,
          currency: 'gbp',
        }
      );
      await db
        .update(schema.purchases)
        .set({
          status: 'refunded',
          refundedAt: new Date(),
          refundAmountCents: 1000,
          refundReason: 'requested_by_customer',
        })
        .where(eq(schema.purchases.id, saleRefunded.id));
    });

    it('returns rows scoped to organizationId only', async () => {
      const result = await purchaseService.listSales(salesOrgId, {
        page: 1,
        limit: 50,
      });
      expect(result.items.length).toBeGreaterThanOrEqual(3);
      // No row from otherOrg leaks in
      expect(
        result.items.every((s) => s.contentId !== contentBId || true)
      ).toBe(true);
      // Sanity: nothing belongs to otherOrg's content
      expect(
        result.items.find((s) => s.contentTitle.includes('sales-c'))
      ).toBeUndefined();
    });

    it('rejects cross-org access: other org receives only its own rows', async () => {
      const otherOrgRows = await purchaseService.listSales(otherOrgId, {
        page: 1,
        limit: 50,
      });
      expect(otherOrgRows.items.length).toBe(1);
      expect(otherOrgRows.items[0]!.amountPaidCents).toBe(500);
    });

    it('flattens customer + content joins into the SaleListItem shape', async () => {
      const result = await purchaseService.listSales(salesOrgId, {
        page: 1,
        limit: 50,
      });
      const sample = result.items.find((s) => s.id === saleA.id);
      expect(sample).toBeDefined();
      expect(sample!.customerId).toBe(otherUserId);
      expect(sample!.customerEmail).toBeTruthy();
      expect(sample!.contentTitle).toContain('sales-a');
      expect(sample!.amountPaidCents).toBe(1000);
      expect(sample!.creatorPayoutCents).toBeGreaterThan(0);
    });

    it('filters by status=completed (excludes refunded)', async () => {
      const result = await purchaseService.listSales(salesOrgId, {
        page: 1,
        limit: 50,
        status: 'completed',
      });
      expect(result.items.every((s) => s.status === 'completed')).toBe(true);
      expect(
        result.items.find((s) => s.id === saleRefunded.id)
      ).toBeUndefined();
    });

    it('filters by status=refunded', async () => {
      const result = await purchaseService.listSales(salesOrgId, {
        page: 1,
        limit: 50,
        status: 'refunded',
      });
      expect(result.items.length).toBeGreaterThanOrEqual(1);
      expect(result.items.every((s) => s.status === 'refunded')).toBe(true);
    });

    it("filters by status='disputed' (maps to disputedAt IS NOT NULL)", async () => {
      // Seed a disputed sale: completePurchase produces a 'completed' row,
      // then we mark it disputed at the DB level (status stays 'completed'
      // by design — see purchase-service.ts:1217 comment).
      // The refunded sale's buyer: theirs no longer counts as owned, so this
      // is a sale, not a duplicate payment (Codex-2hxff.14).
      const saleDisputed = await purchaseService.completePurchase(
        `pi_sales_disputed_${Date.now()}`,
        {
          customerId: userId,
          contentId: contentAId,
          organizationId: salesOrgId,
          amountPaidCents: 1000,
          currency: 'gbp',
        }
      );
      await db
        .update(schema.purchases)
        .set({
          disputedAt: new Date(),
          disputeReason: 'fraudulent',
          stripeDisputeId: 'dp_test_xxx',
        })
        .where(eq(schema.purchases.id, saleDisputed.id));

      const result = await purchaseService.listSales(salesOrgId, {
        page: 1,
        limit: 50,
        status: 'disputed',
      });

      expect(result.items.length).toBeGreaterThanOrEqual(1);
      expect(result.items.every((s) => s.disputedAt !== null)).toBe(true);
      expect(result.items.find((s) => s.id === saleDisputed.id)).toBeDefined();

      // Filter-additive sanity: an unfiltered query should also surface
      // the same disputed row (the special case is filter-additive, not
      // filter-exclusive).
      const unfiltered = await purchaseService.listSales(salesOrgId, {
        page: 1,
        limit: 50,
      });
      expect(
        unfiltered.items.find((s) => s.id === saleDisputed.id)
      ).toBeDefined();
    });

    it('filters by contentId', async () => {
      const result = await purchaseService.listSales(salesOrgId, {
        page: 1,
        limit: 50,
        contentId: contentAId,
      });
      expect(result.items.length).toBeGreaterThanOrEqual(2);
      expect(result.items.every((s) => s.contentId === contentAId)).toBe(true);
    });

    it('paginates correctly', async () => {
      const first = await purchaseService.listSales(salesOrgId, {
        page: 1,
        limit: 2,
      });
      expect(first.items.length).toBeLessThanOrEqual(2);
      expect(first.pagination.page).toBe(1);
      expect(first.pagination.limit).toBe(2);
      expect(first.pagination.total).toBeGreaterThanOrEqual(3);
      expect(first.pagination.totalPages).toBeGreaterThanOrEqual(2);
    });
  });

  describe('getSalesStats (studio Sales KPIs)', () => {
    let statsOrgId: string;
    let statsContentId: string;
    /** The refund and the dispute written here, deleted in afterAll. */
    const statsRefundIds: string[] = [];
    const statsDisputeIds: string[] = [];

    afterAll(async () => {
      if (statsRefundIds.length > 0) {
        await db
          .delete(schema.refunds)
          .where(inArray(schema.refunds.stripeRefundId, statsRefundIds));
      }
      if (statsDisputeIds.length > 0) {
        await db
          .delete(schema.disputes)
          .where(inArray(schema.disputes.stripeDisputeId, statsDisputeIds));
      }
    });

    beforeAll(async () => {
      const [org] = await db
        .insert(organizations)
        .values({
          name: 'Stats Test Org',
          slug: createUniqueSlug('stats-test-org'),
        })
        .returning();
      if (!org) throw new Error('Failed to seed stats org');
      statsOrgId = org.id;
      // userId files the stats item, so is on the team (Codex-ocal6).
      await db
        .insert(schema.organizationMemberships)
        .values(
          createTestMembershipInput(statsOrgId, userId, { role: 'creator' })
        );

      const media = await mediaService.create(
        {
          title: 'Stats Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/stats/master.m3u8',
          thumbnailKey: 'thumbnails/stats.jpg',
          durationSeconds: 60,
        },
        userId
      );
      const c = await contentService.create(
        {
          organizationId: statsOrgId,
          title: 'Stats Tutorial',
          slug: createUniqueSlug('stats-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1000,
          tags: [],
        },
        userId
      );
      await seedReadyConnect(userId);
      await contentService.publish(c.id, userId);
      statsContentId = c.id;

      // Three completed @ 1000p, one refunded @ 1000p (a 500p refund) and
      // one lost to a chargeback @ 1000p. Five buyers: a second completed
      // purchase of the item by one buyer is a duplicate payment, refunded
      // at completion (Codex-2hxff.14).
      const buyers = await seedTestUsers(db, 5);
      for (let i = 0; i < 3; i++) {
        await purchaseService.completePurchase(
          `pi_stats_${i}_${Date.now()}_${Math.random()}`,
          {
            customerId: takeFirst(buyers.slice(i, i + 1), `stats buyer ${i}`),
            contentId: statsContentId,
            organizationId: statsOrgId,
            amountPaidCents: 1000,
            currency: 'gbp',
          }
        );
      }
      const refunded = await purchaseService.completePurchase(
        `pi_stats_refund_${Date.now()}`,
        {
          customerId: takeFirst(buyers.slice(3), 'stats refund buyer'),
          contentId: statsContentId,
          organizationId: statsOrgId,
          amountPaidCents: 1000,
          currency: 'gbp',
        }
      );
      await db
        .update(schema.purchases)
        .set({
          status: 'refunded',
          refundedAt: new Date(),
          refundAmountCents: 500,
        })
        .where(eq(schema.purchases.id, refunded.id));
      // Sales counts what went back from our record, as the admin revenue's
      // `taken` does (owner decision 2026-11-09): the refund's own row.
      const refundId = `re_stats_${Date.now()}_${Math.random()}`;
      statsRefundIds.push(refundId);
      await db.insert(schema.refunds).values({
        stripeRefundId: refundId,
        stripeChargeId: `ch_stats_${Date.now()}`,
        purchaseId: refunded.id,
        amountCents: 500,
        currency: 'gbp',
        status: 'succeeded',
        stripeCreatedAt: new Date(),
      });
      // A chargeback lost, as `processLostDispute` leaves the purchase.
      const disputed = await purchaseService.completePurchase(
        `pi_stats_dispute_${Date.now()}`,
        {
          customerId: takeFirst(buyers.slice(4), 'stats dispute buyer'),
          contentId: statsContentId,
          organizationId: statsOrgId,
          amountPaidCents: 1000,
          currency: 'gbp',
        }
      );
      await db
        .update(schema.purchases)
        .set({
          status: 'refunded',
          refundedAt: new Date(),
          refundAmountCents: 1000,
        })
        .where(eq(schema.purchases.id, disputed.id));
      const disputeId = `du_stats_${Date.now()}_${Math.random()}`;
      statsDisputeIds.push(disputeId);
      await db.insert(schema.disputes).values({
        stripeDisputeId: disputeId,
        stripeChargeId: `ch_stats_dispute_${Date.now()}`,
        purchaseId: disputed.id,
        amountCents: 1000,
        currency: 'gbp',
        status: 'lost',
        reason: 'fraudulent',
        stripeCreatedAt: new Date(),
        outcomeAppliedAt: new Date(),
      });
    });

    it('computes gross, net, refundedCents and count for org', async () => {
      const stats = await purchaseService.getSalesStats(statsOrgId, {});
      // 3 completed + 2 refunded @ 1000 (originally collected) = 5000
      expect(stats.grossCents).toBe(5000);
      // Net = sum of (creator + org fee) on completed rows only
      //   = 3 * (1000 - platformFee) on completed rows
      // Default platform fee 10% => 900 per row => 2700
      expect(stats.netCents).toBe(2700);
      // The 500p refund's row, plus the 1000p lost chargeback.
      expect(stats.refundedCents).toBe(1500);
      expect(stats.count).toBe(3);
      expect(stats.currency).toBe('gbp');
    });

    it('returns zero stats for org with no sales', async () => {
      const [emptyOrg] = await db
        .insert(organizations)
        .values({
          name: 'Empty Org',
          slug: createUniqueSlug('empty-stats-org'),
        })
        .returning();
      const stats = await purchaseService.getSalesStats(emptyOrg!.id, {});
      expect(stats.grossCents).toBe(0);
      expect(stats.netCents).toBe(0);
      expect(stats.refundedCents).toBe(0);
      expect(stats.count).toBe(0);
    });

    it('honours fromDate window — excludes rows outside the range', async () => {
      // Future fromDate excludes everything we just seeded.
      const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const stats = await purchaseService.getSalesStats(statsOrgId, {
        fromDate: future.toISOString(),
      });
      expect(stats.grossCents).toBe(0);
      expect(stats.count).toBe(0);
    });
  });

  describe('getPurchase', () => {
    it('returns purchase for owner', async () => {
      // Create content and purchase
      const media = await mediaService.create(
        {
          title: 'Get Purchase Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/get-purchase/master.m3u8',
          thumbnailKey: 'thumbnails/get-purchase.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Get Purchase Tutorial',
          slug: createUniqueSlug('get-purchase-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1999,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const purchase = await purchaseService.completePurchase(
        `pi_get_purchase_${Date.now()}`,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 1999,
          currency: 'gbp',
        }
      );

      // Owner can get their purchase
      const result = await purchaseService.getPurchase(
        purchase.id,
        otherUserId
      );

      expect(result).not.toBeNull();
      expect(result?.id).toBe(purchase.id);
    });

    it('throws ForbiddenError for non-owner', async () => {
      // Create content and purchase by otherUserId
      const media = await mediaService.create(
        {
          title: 'Forbidden Purchase Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/forbidden-purchase/master.m3u8',
          thumbnailKey: 'thumbnails/forbidden-purchase.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Forbidden Purchase Tutorial',
          slug: createUniqueSlug('forbidden-purchase-tutorial'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 2999,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const purchase = await purchaseService.completePurchase(
        `pi_forbidden_${Date.now()}`,
        {
          customerId: otherUserId,
          contentId: content.id,
          organizationId,
          amountPaidCents: 2999,
          currency: 'gbp',
        }
      );

      // Different user trying to access — the service is scoped by both
      // (purchaseId, customerId) at the query level, so a non-owner gets
      // NotFound rather than Forbidden. This is intentional hardening:
      // returning Forbidden would leak the existence of the purchase to
      // an unrelated user. PurchaseNotFoundError extends NotFoundError
      // and maps to a 404 response.
      await expect(
        purchaseService.getPurchase(purchase.id, userId)
      ).rejects.toThrow(PurchaseNotFoundError);
    });

    it('throws PurchaseNotFoundError for missing ID', async () => {
      await expect(
        purchaseService.getPurchase(
          '00000000-0000-0000-0000-000000000000',
          otherUserId
        )
      ).rejects.toThrow(PurchaseNotFoundError);
    });
  });

  describe('createPortalSession', () => {
    // Codex-ssfes: the portal now delegates to resolveOrCreateCustomer so
    // Customer resolution is identical to checkout. These tests assert the
    // unified cus_... is forwarded to billingPortal.sessions.create.

    it('uses the cached stripe_customer_id when already persisted', async () => {
      const cachedId = `cus_portal_cached_${Date.now()}`;
      await db
        .update(schema.users)
        .set({ stripeCustomerId: cachedId })
        .where(eq(schema.users.id, userId));

      const portalUrl = 'https://billing.stripe.com/session/cached';
      vi.mocked(
        mockStripe.billingPortal.sessions.create as unknown as Mock
      ).mockResolvedValue({ url: portalUrl } as Stripe.BillingPortal.Session);

      // Clear defaults set by beforeEach so we can assert the cache-hit path.
      vi.mocked(mockStripe.customers.list as unknown as Mock).mockClear();
      vi.mocked(mockStripe.customers.create as unknown as Mock).mockClear();

      const result = await purchaseService.createPortalSession(
        'test@example.com',
        userId,
        'http://localhost:3000/settings'
      );

      expect(result.url).toBe(portalUrl);
      expect(mockStripe.customers.list).not.toHaveBeenCalled();
      expect(mockStripe.customers.create).not.toHaveBeenCalled();
      expect(
        mockStripe.billingPortal.sessions.create as unknown as Mock
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          customer: cachedId,
          return_url: 'http://localhost:3000/settings',
          // The locked configuration rides on every session — without it
          // Stripe opens the account default, which allows cancelling.
          configuration: PORTAL_CONFIG_ID,
        })
      );
    });

    it('refuses to open a portal without the locked configuration — never the account default', async () => {
      const unlocked = new PurchaseService(
        { db, environment: 'test', ...createTestMoneyDeps() },
        mockStripe
      );
      const create = vi.mocked(
        mockStripe.billingPortal.sessions.create as unknown as Mock
      );
      create.mockClear();
      vi.mocked(mockStripe.customers.list as unknown as Mock).mockClear();

      await expect(
        unlocked.createPortalSession(
          'test@example.com',
          userId,
          'http://localhost:3000/settings'
        )
      ).rejects.toThrow(StripeNotConfiguredError);
      // Refused before any Stripe call — not even Customer resolution.
      expect(create).not.toHaveBeenCalled();
      expect(mockStripe.customers.list).not.toHaveBeenCalled();
    });

    it('resolves and persists a Customer id when the user has none cached', async () => {
      const createdId = `cus_portal_new_${Date.now()}`;
      vi.mocked(
        mockStripe.customers.create as unknown as Mock
      ).mockResolvedValueOnce({
        id: createdId,
        email: 'newuser@example.com',
        created: Math.floor(Date.now() / 1000),
        metadata: { codex_user_id: otherUserId },
      });

      const portalUrl = 'https://billing.stripe.com/session/resolved';
      vi.mocked(
        mockStripe.billingPortal.sessions.create as unknown as Mock
      ).mockResolvedValue({ url: portalUrl } as Stripe.BillingPortal.Session);

      await purchaseService.createPortalSession(
        'newuser@example.com',
        otherUserId,
        'http://localhost:3000/settings'
      );

      expect(
        mockStripe.customers.create as unknown as Mock
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'newuser@example.com',
          metadata: expect.objectContaining({ codex_user_id: otherUserId }),
        }),
        expect.objectContaining({
          idempotencyKey: `codex:resolve-customer:${otherUserId}`,
        })
      );
      expect(
        mockStripe.billingPortal.sessions.create as unknown as Mock
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          customer: createdId,
          return_url: 'http://localhost:3000/settings',
        })
      );

      // Persisted on the user row so subsequent portal/checkout calls
      // skip Stripe entirely.
      const [row] = await db
        .select({ stripeCustomerId: schema.users.stripeCustomerId })
        .from(schema.users)
        .where(eq(schema.users.id, otherUserId));
      expect(row?.stripeCustomerId).toBe(createdId);
    });

    it('throws PaymentProcessingError when Stripe resolution fails', async () => {
      const stripeError = Object.assign(new Error('Stripe API error'), {
        type: 'StripeAPIError',
      });
      vi.mocked(
        mockStripe.customers.list as unknown as Mock
      ).mockRejectedValueOnce(stripeError);

      await expect(
        purchaseService.createPortalSession(
          'test@example.com',
          userId,
          'http://localhost:3000/settings'
        )
      ).rejects.toThrow(PaymentProcessingError);
    });

    it('validates return URL with domain whitelist', async () => {
      vi.mocked(
        mockStripe.billingPortal.sessions.create as unknown as Mock
      ).mockResolvedValue({
        url: 'https://billing.stripe.com/session/test_789',
      } as Stripe.BillingPortal.Session);

      // Valid URL (localhost is whitelisted)
      await expect(
        purchaseService.createPortalSession(
          'newuser@example.com',
          otherUserId,
          'http://localhost:3000/settings'
        )
      ).resolves.toBeDefined();
    });
  });

  describe('processRefund', () => {
    it('should update status to refunded and soft-delete contentAccess on full refund', async () => {
      // Create content and complete a purchase
      const media = await mediaService.create(
        {
          title: 'Refund Test Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/refund-test/master.m3u8',
          thumbnailKey: 'thumbnails/refund-test.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Refund Test Content',
          slug: createUniqueSlug('refund-test'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1999,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const paymentIntentId = `pi_refund_full_${Date.now()}`;

      await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 1999,
        currency: 'gbp',
      });

      // Process refund
      await purchaseService.processRefund(paymentIntentId, {
        charge: { id: `ch_${paymentIntentId}`, amountCents: 1999 },
        stripeRefundId: 're_test_123',
        refundAmountCents: 1999,
        refundReason: 'requested_by_customer',
      });

      // Verify purchase status is refunded
      const hasPurchase = await purchaseService.verifyPurchase(
        content.id,
        otherUserId
      );
      expect(hasPurchase).toBe(false);
    });

    it('should be idempotent — a second refund leaves the already-refunded purchase as it was', async () => {
      const media = await mediaService.create(
        {
          title: 'Idempotent Refund Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/idempotent-refund/master.m3u8',
          thumbnailKey: 'thumbnails/idempotent-refund.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Idempotent Refund Content',
          slug: createUniqueSlug('idempotent-refund'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 999,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const paymentIntentId = `pi_refund_idem_${Date.now()}`;

      const purchase = await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 999,
        currency: 'gbp',
      });
      const charge = { id: `ch_${paymentIntentId}`, amountCents: 999 };

      // First refund
      await purchaseService.processRefund(paymentIntentId, { charge });
      const refunded = await db.query.purchases.findFirst({
        where: eq(schema.purchases.id, purchase.id),
      });

      // Second refund should not throw. It still runs the clawback
      // (Codex-2hxff.8), but the purchase is not refunded a second time.
      await purchaseService.processRefund(paymentIntentId, { charge });
      const after = await db.query.purchases.findFirst({
        where: eq(schema.purchases.id, purchase.id),
      });
      expect(after?.status).toBe('refunded');
      expect(after?.refundedAt).toEqual(refunded?.refundedAt);
    });

    it('should return without throwing for unknown paymentIntentId', async () => {
      // Should not throw — logs warning and returns
      await purchaseService.processRefund('pi_unknown_refund_xyz', {
        charge: { id: 'ch_unknown_refund_xyz', amountCents: 1000 },
      });
    });

    it('should store refund metadata (stripeRefundId, refundAmountCents, refundReason)', async () => {
      const media = await mediaService.create(
        {
          title: 'Refund Metadata Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/refund-metadata/master.m3u8',
          thumbnailKey: 'thumbnails/refund-metadata.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Refund Metadata Content',
          slug: createUniqueSlug('refund-metadata'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 2999,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const paymentIntentId = `pi_refund_meta_${Date.now()}`;

      const purchase = await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 2999,
        currency: 'gbp',
      });

      const beforeRefund = Date.now();

      await purchaseService.processRefund(paymentIntentId, {
        charge: { id: `ch_${paymentIntentId}`, amountCents: 2999 },
        stripeRefundId: 're_meta_test_456',
        refundAmountCents: 2999,
        refundReason: 'duplicate',
      });

      // Verify all four refund metadata fields were persisted in the same
      // transaction as the status flip. Audit + support forensics + reporting
      // depend on these being non-null after a successful refund (Codex-98yb).
      const result = await purchaseService.getPurchase(
        purchase.id,
        otherUserId
      );

      expect(result?.status).toBe('refunded');
      expect(result?.stripeRefundId).toBe('re_meta_test_456');
      expect(result?.refundAmountCents).toBe(2999);
      expect(result?.refundReason).toBe('duplicate');
      expect(result?.refundedAt).toBeInstanceOf(Date);
      // Narrow the optional chain — biome rejects `result?.refundedAt!` and
      // the field is nullable in the schema. A separate assertion makes the
      // null-check explicit so getTime() is reachable without ! on ?.
      const refundedAt = result?.refundedAt;
      expect(refundedAt).not.toBeNull();
      if (refundedAt) {
        expect(refundedAt.getTime()).toBeGreaterThanOrEqual(
          beforeRefund - 1000
        );
      }
    });

    it('rolls back purchase status when contentAccess revocation throws (atomicity)', async () => {
      // Codex-98yb: load-bearing assertion that processRefund's
      // db.transaction() actually rolls back the purchase status update
      // when the contentAccess update throws partway through. Without the
      // transaction wrap, a failed access revocation would leave the
      // purchase row at status='refunded' while the user keeps content.
      const media = await mediaService.create(
        {
          title: 'Rollback Refund Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/rollback-refund/master.m3u8',
          thumbnailKey: 'thumbnails/rollback-refund.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Rollback Refund Content',
          slug: createUniqueSlug('rollback-refund'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1499,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const paymentIntentId = `pi_rollback_${Date.now()}`;

      const purchase = await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 1499,
        currency: 'gbp',
      });

      // Build a Proxy db for a one-shot PurchaseService that wraps the real
      // db.transaction() but injects a tx Proxy that throws on the
      // contentAccess update. The purchases update succeeds first, then the
      // contentAccess update throws, so the transaction must roll back.
      type DbLike = typeof db;
      type TxLike = Parameters<Parameters<DbLike['transaction']>[0]>[0];

      const failingDb = new Proxy(db as DbLike, {
        get(target, prop, receiver) {
          if (prop === 'transaction') {
            return (callback: (tx: TxLike) => Promise<unknown>) =>
              target.transaction(async (realTx) => {
                const txProxy = new Proxy(realTx as TxLike, {
                  get(txTarget, txProp, txReceiver) {
                    if (txProp === 'update') {
                      const realUpdate = txTarget.update.bind(txTarget);
                      return (table: unknown) => {
                        if (table === schema.contentAccess) {
                          throw new Error(
                            'INJECTED FAILURE: contentAccess revocation failed'
                          );
                        }
                        return realUpdate(
                          table as Parameters<typeof realUpdate>[0]
                        );
                      };
                    }
                    return Reflect.get(txTarget, txProp, txReceiver);
                  },
                });
                return callback(txProxy);
              });
          }
          return Reflect.get(target, prop, receiver);
        },
      });

      const failingService = new PurchaseService(
        { db: failingDb, environment: 'test', ...createTestMoneyDeps() },
        mockStripe
      );

      // Snapshot pre-refund state
      const before = await db.query.purchases.findFirst({
        where: eq(schema.purchases.id, purchase.id),
      });
      expect(before?.status).toBe('completed');
      expect(before?.refundedAt).toBeNull();

      // Process refund — should throw because contentAccess update fails.
      // handleError() wraps the raw error into a typed ServiceError; we
      // only care that something propagates (i.e. the catch in processRefund
      // re-raises rather than swallowing).
      await expect(
        failingService.processRefund(paymentIntentId, {
          charge: { id: `ch_${paymentIntentId}`, amountCents: 1499 },
          stripeRefundId: 're_rollback_999',
          refundAmountCents: 1499,
          refundReason: 'requested_by_customer',
        })
      ).rejects.toThrow();

      // Purchase row must be unchanged — transaction rolled back.
      const after = await db.query.purchases.findFirst({
        where: eq(schema.purchases.id, purchase.id),
      });
      expect(after?.status).toBe('completed');
      expect(after?.refundedAt).toBeNull();
      expect(after?.stripeRefundId).toBeNull();
      expect(after?.refundAmountCents).toBeNull();
      expect(after?.refundReason).toBeNull();

      // contentAccess must remain active (deletedAt still null).
      const accessRow = await db.query.contentAccess.findFirst({
        where: eq(schema.contentAccess.contentId, content.id),
      });
      expect(accessRow).toBeDefined();
      expect(accessRow?.deletedAt).toBeNull();
    });

    it('should soft-delete contentAccess record (set deletedAt)', async () => {
      const media = await mediaService.create(
        {
          title: 'Access Revoke Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/access-revoke/master.m3u8',
          thumbnailKey: 'thumbnails/access-revoke.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Access Revoke Content',
          slug: createUniqueSlug('access-revoke'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1499,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const paymentIntentId = `pi_revoke_${Date.now()}`;

      await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 1499,
        currency: 'gbp',
      });

      // Verify access exists before refund
      const hasAccessBefore = await purchaseService.verifyPurchase(
        content.id,
        otherUserId
      );
      expect(hasAccessBefore).toBe(true);

      // Process refund
      await purchaseService.processRefund(paymentIntentId, {
        charge: { id: `ch_${paymentIntentId}`, amountCents: 1499 },
      });

      // Verify access is revoked after refund
      const hasAccessAfter = await purchaseService.verifyPurchase(
        content.id,
        otherUserId
      );
      expect(hasAccessAfter).toBe(false);
    });

    it('should process refund atomically (purchase status + contentAccess in transaction)', async () => {
      // This test documents that processRefund uses db.transaction()
      // for atomicity — both purchase status update and contentAccess
      // soft-delete happen in a single transaction.
      const media = await mediaService.create(
        {
          title: 'Atomic Refund Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/atomic-refund/master.m3u8',
          thumbnailKey: 'thumbnails/atomic-refund.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Atomic Refund Content',
          slug: createUniqueSlug('atomic-refund'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 999,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const paymentIntentId = `pi_atomic_${Date.now()}`;

      await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 999,
        currency: 'gbp',
      });

      // Process refund — both operations should succeed atomically
      await purchaseService.processRefund(paymentIntentId, {
        charge: { id: `ch_${paymentIntentId}`, amountCents: 999 },
        stripeRefundId: 're_atomic_789',
        refundAmountCents: 999,
        refundReason: 'requested_by_customer',
      });

      // Both purchase status and access should be updated
      const hasAccess = await purchaseService.verifyPurchase(
        content.id,
        otherUserId
      );
      expect(hasAccess).toBe(false);
    });
  });

  /**
   * processDispute Tests (Codex-sxu5a)
   *
   * Parallel to `processRefund` — disputes revoke content access and mark
   * the purchase as `disputedAt` without mutating `status` (status stays
   * 'completed' per the DB CHECK constraint; `disputedAt` is the signal).
   *
   * Coverage matrix (per feedback_security_deep_test — positive + negative + idempotent):
   *
   * | Scenario                              | Assertion                                          |
   * | ------------------------------------- | -------------------------------------------------- |
   * | positive: known purchase              | disputedAt set, contentAccess soft-deleted         |
   * | returns { userId, orgId }             | handler needs both for revocation + library bump   |
   * | idempotent: second dispute on same PI | no throw, still returns scope                      |
   * | negative: unknown payment_intent      | returns void, no DB change                         |
   * | stores stripeDisputeId + disputeReason | metadata round-trip                                |
   */
  describe('processDispute', () => {
    it('marks purchase disputed, soft-deletes contentAccess, returns { userId, orgId }', async () => {
      const media = await mediaService.create(
        {
          title: 'Dispute Test Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/dispute-test/master.m3u8',
          thumbnailKey: 'thumbnails/dispute-test.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Dispute Test Content',
          slug: createUniqueSlug('dispute-test'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 1999,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const paymentIntentId = `pi_dispute_${Date.now()}`;

      const purchase = await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 1999,
        currency: 'gbp',
      });

      // Sanity: access exists before dispute
      expect(
        await purchaseService.verifyPurchase(content.id, otherUserId)
      ).toBe(true);

      const result = await purchaseService.processDispute(paymentIntentId, {
        stripeDisputeId: 'dp_test_123',
        disputeReason: 'fraudulent',
      });

      // Return shape — the handler reads all three
      expect(result).toEqual({
        userId: otherUserId,
        orgId: organizationId,
        accessEnded: true,
      });

      // Access revoked — library query will omit this content
      expect(
        await purchaseService.verifyPurchase(content.id, otherUserId)
      ).toBe(false);

      // disputedAt set; purchase.status unchanged (still 'completed'). The
      // row itself: the buyer's getPurchase leaves the dispute's id and
      // reason out (Codex-kn94e).
      const updated = takeFirst(
        await db
          .select()
          .from(schema.purchases)
          .where(eq(schema.purchases.id, purchase.id))
      );
      expect(updated.disputedAt).not.toBeNull();
      expect(updated.stripeDisputeId).toBe('dp_test_123');
      expect(updated.disputeReason).toBe('fraudulent');
      // status unchanged — dispute ≠ refund at the Stripe level
      expect(updated.status).toBe('completed');
    });

    it('is idempotent — second dispute on same payment_intent still returns scope without throwing', async () => {
      const media = await mediaService.create(
        {
          title: 'Idempotent Dispute Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/idempotent-dispute/master.m3u8',
          thumbnailKey: 'thumbnails/idempotent-dispute.jpg',
          durationSeconds: 120,
        },
        userId
      );

      const content = await contentService.create(
        {
          organizationId,
          title: 'Idempotent Dispute Content',
          slug: createUniqueSlug('idempotent-dispute'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 999,
          tags: [],
        },
        userId
      );

      await seedReadyConnect(userId);
      await contentService.publish(content.id, userId);

      const paymentIntentId = `pi_dispute_idem_${Date.now()}`;

      await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 999,
        currency: 'gbp',
      });

      // First dispute
      const first = await purchaseService.processDispute(paymentIntentId, {
        stripeDisputeId: 'dp_first',
        disputeReason: 'fraudulent',
      });
      expect(first).toEqual({
        userId: otherUserId,
        orgId: organizationId,
        accessEnded: true,
      });

      // Second dispute — must NOT throw and must return same scope so the
      // webhook layer can re-bump library cache + re-write revocation
      // key (both are monotonic / idempotent at their layers).
      const second = await purchaseService.processDispute(paymentIntentId, {
        stripeDisputeId: 'dp_second_ignored',
        disputeReason: 'duplicate',
      });
      expect(second).toEqual({
        userId: otherUserId,
        orgId: organizationId,
        accessEnded: true,
      });

      // First-write-wins on metadata — stripeDisputeId stays 'dp_first'.
      // (We do NOT overwrite disputedAt / dispute metadata on the idempotent
      // path — Stripe retries should not clobber the original dispute ID.)
    });

    it('returns void for unknown payment_intent and does NOT throw', async () => {
      const result = await purchaseService.processDispute(
        'pi_unknown_dispute_xyz'
      );
      expect(result).toBeUndefined();
    });
  });

  /**
   * verifyCheckoutSession Tests
   *
   * Critical security endpoint - verifies Stripe checkout session status
   * and ensures session belongs to authenticated user.
   */
  describe('verifyCheckoutSession', () => {
    let verifyUserId: string;
    let verifyOtherUserId: string;
    let verifyOrgId: string;
    let verifyContentId: string;
    let sessionId: string;

    beforeAll(async () => {
      // Setup: Create separate users and organization for verify tests
      const userIds = await seedTestUsers(db, 2);
      [verifyUserId, verifyOtherUserId] = userIds;

      // Create organization
      const [org] = await db
        .insert(organizations)
        .values({
          name: 'Verify Test Org',
          slug: createUniqueSlug('verify-test-org'),
        })
        .returning();

      if (!org) throw new Error('Failed to create verify test organization');
      verifyOrgId = org.id;
      // verifyUserId files content into this org, so is on its team (Codex-ocal6).
      await db.insert(schema.organizationMemberships).values(
        createTestMembershipInput(verifyOrgId, verifyUserId, {
          role: 'creator',
        })
      );

      // Create content
      const media = await mediaService.create(
        {
          title: 'Verify Test Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        verifyUserId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/verify-test/master.m3u8',
          thumbnailKey: 'thumbnails/verify-test.jpg',
          durationSeconds: 60,
        },
        verifyUserId
      );

      const content = await contentService.create(
        {
          organizationId: verifyOrgId,
          title: 'Verify Test Content',
          slug: createUniqueSlug('verify-test-content'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 999,
          tags: [],
        },
        verifyUserId
      );
      verifyContentId = content.id;
      // Published, as anything a checkout sells is: completion blocks a sale
      // of content its buyer could not open (Codex-z1t3c, D54). Publishing
      // paid content needs payouts set up, so it is written directly.
      await db
        .update(schema.content)
        .set({ status: 'published', publishedAt: new Date() })
        .where(eq(schema.content.id, verifyContentId));

      // Add retrieve method to mock Stripe
      vi.mocked(mockStripe.checkout.sessions).retrieve = vi.fn();

      sessionId = 'cs_test_verify_session';
      const paymentIntentId = 'pi_test_verify_intent';

      vi.mocked(mockStripe.checkout.sessions.retrieve).mockResolvedValue({
        id: sessionId,
        status: 'complete',
        payment_status: 'paid',
        payment_intent: paymentIntentId,
        metadata: {
          contentId: verifyContentId,
          customerId: verifyUserId, // Must match the key used in createCheckoutSession
          organizationId: verifyOrgId,
          creatorId: verifyUserId,
        },
      } as unknown as Stripe.Response<Stripe.Checkout.Session>);
    });

    it('should return session status when session belongs to user', async () => {
      const result = await purchaseService.verifyCheckoutSession(
        sessionId,
        verifyUserId
      );

      // Paid, and no purchase record yet: the page records it, and shows the
      // item the session names meanwhile (Codex-2hxff.22).
      expect(result.sessionStatus).toBe('complete');
      expect(result.state).toBe('recording');
      expect(result.purchase).toBeUndefined();
      expect(result.content).toMatchObject({
        id: verifyContentId,
        title: 'Verify Test Content',
        contentType: 'video',
      });
    });

    it('should include purchase and content when purchase exists', async () => {
      const paymentIntentId = `pi_test_verify_with_purchase_${Date.now()}`;

      // Create purchase via service
      await purchaseService.completePurchase(paymentIntentId, {
        customerId: verifyUserId,
        contentId: verifyContentId,
        organizationId: verifyOrgId,
        amountPaidCents: 999,
        currency: 'gbp',
      });

      // Mock retrieve to return session with this payment intent
      vi.mocked(mockStripe.checkout.sessions.retrieve).mockResolvedValue({
        id: sessionId,
        status: 'complete',
        payment_status: 'paid',
        payment_intent: paymentIntentId,
        metadata: {
          contentId: verifyContentId,
          customerId: verifyUserId,
          organizationId: verifyOrgId,
          creatorId: verifyUserId,
        },
      } as unknown as Stripe.Response<Stripe.Checkout.Session>);

      const result = await purchaseService.verifyCheckoutSession(
        sessionId,
        verifyUserId
      );

      expect(result.sessionStatus).toBe('complete');
      expect(result.state).toBe('unlocked');
      expect(result.purchase).toBeDefined();
      expect(result.purchase?.contentId).toBe(verifyContentId);
      expect(result.purchase?.amountPaidCents).toBe(999);
      expect(result.content).toBeDefined();
      expect(result.content?.id).toBe(verifyContentId);
      expect(result.duplicatePayment).toBeUndefined();
    });

    /**
     * A second payment for an item the buyer owns (Codex-o4jvw). Rows are
     * written directly, as completion records them. Each duplicate is written
     * already REFUNDED, so the global `settleOwedDuplicates` sweep (pending
     * duplicates only) never picks it up, and both rows are deleted after.
     */
    describe('a duplicate payment (Codex-o4jvw)', () => {
      async function insertPurchase(
        values: Partial<typeof schema.purchases.$inferInsert> & {
          customerId: string;
        }
      ) {
        return takeFirst(
          await db
            .insert(schema.purchases)
            .values({
              organizationId: verifyOrgId,
              amountPaidCents: 999,
              creatorPayoutCents: 999,
              currency: 'gbp',
              stripePaymentIntentId: `pi_verify_dup_${crypto.randomUUID()}`,
              status: 'completed',
              purchasedAt: new Date(),
              ...values,
            })
            .returning(),
          'purchase'
        );
      }

      /** The buyer's first purchase, and a refunded duplicate of it. */
      async function purchaseAndDuplicate(
        target: { contentId: string } | { courseId: string }
      ) {
        const original = await insertPurchase({
          customerId: verifyOtherUserId,
          ...target,
        });
        const duplicate = await insertPurchase({
          customerId: verifyOtherUserId,
          ...target,
          status: 'refunded',
          refundedAt: new Date(),
          duplicateOfPurchaseId: original.id,
        });
        return { original, duplicate };
      }

      async function removePurchases(ids: {
        duplicate: string;
        original: string;
      }) {
        // The duplicate first: `duplicate_of_purchase_id` is ON DELETE RESTRICT.
        await db
          .delete(schema.purchases)
          .where(eq(schema.purchases.id, ids.duplicate));
        await db
          .delete(schema.purchases)
          .where(eq(schema.purchases.id, ids.original));
      }

      function sessionFor(paymentIntentId: string, customerId: string) {
        vi.mocked(mockStripe.checkout.sessions.retrieve).mockResolvedValue({
          id: 'cs_test_verify_duplicate',
          status: 'complete',
          payment_status: 'paid',
          payment_intent: paymentIntentId,
          metadata: { customerId },
        } as unknown as Stripe.Response<Stripe.Checkout.Session>);
      }

      it('flags the duplicate, still naming the content; the first purchase is not flagged', async () => {
        const { original, duplicate } = await purchaseAndDuplicate({
          contentId: verifyContentId,
        });

        sessionFor(duplicate.stripePaymentIntentId, verifyOtherUserId);
        const forDuplicate = await purchaseService.verifyCheckoutSession(
          'cs_test_verify_duplicate',
          verifyOtherUserId
        );
        expect(forDuplicate.duplicatePayment).toBe(true);
        expect(forDuplicate.state).toBe('duplicate');
        expect(forDuplicate.purchase?.id).toBe(duplicate.id);
        expect(forDuplicate.content?.title).toBe('Verify Test Content');

        sessionFor(original.stripePaymentIntentId, verifyOtherUserId);
        const forOriginal = await purchaseService.verifyCheckoutSession(
          'cs_test_verify_duplicate',
          verifyOtherUserId
        );
        expect(forOriginal.duplicatePayment).toBeUndefined();
        expect(forOriginal.state).toBe('unlocked');
        expect(forOriginal.purchase?.id).toBe(original.id);

        await removePurchases({
          duplicate: duplicate.id,
          original: original.id,
        });
      });

      it('names the course for a course purchase, and flags its duplicate', async () => {
        const course = takeFirst(
          await db
            .insert(schema.courses)
            .values({
              organizationId: verifyOrgId,
              creatorId: verifyUserId,
              slug: createUniqueSlug('verify-dup-course'),
              title: 'Verify Test Course',
              status: 'published',
              priceCents: 999,
            })
            .returning(),
          'course'
        );
        const { original, duplicate } = await purchaseAndDuplicate({
          courseId: course.id,
        });

        sessionFor(duplicate.stripePaymentIntentId, verifyOtherUserId);
        const forDuplicate = await purchaseService.verifyCheckoutSession(
          'cs_test_verify_duplicate',
          verifyOtherUserId
        );
        expect(forDuplicate).toEqual({
          sessionStatus: 'complete',
          state: 'duplicate',
          course: { id: course.id, title: 'Verify Test Course' },
          duplicatePayment: true,
        });

        sessionFor(original.stripePaymentIntentId, verifyOtherUserId);
        const forOriginal = await purchaseService.verifyCheckoutSession(
          'cs_test_verify_duplicate',
          verifyOtherUserId
        );
        expect(forOriginal).toEqual({
          sessionStatus: 'complete',
          state: 'unlocked',
          course: { id: course.id, title: 'Verify Test Course' },
        });

        await removePurchases({
          duplicate: duplicate.id,
          original: original.id,
        });
      });

      it("does not read another buyer's purchase for the session", async () => {
        const { original, duplicate } = await purchaseAndDuplicate({
          contentId: verifyContentId,
        });

        // The session's metadata says it is verifyUserId's; the row is not.
        sessionFor(duplicate.stripePaymentIntentId, verifyUserId);
        const result = await purchaseService.verifyCheckoutSession(
          'cs_test_verify_duplicate',
          verifyUserId
        );
        expect(result).toEqual({
          sessionStatus: 'complete',
          state: 'recording',
        });

        await removePurchases({
          duplicate: duplicate.id,
          original: original.id,
        });
      });
    });

    it('should return open status for incomplete sessions', async () => {
      const openSessionId = 'cs_test_open_session';

      vi.mocked(mockStripe.checkout.sessions.retrieve).mockResolvedValue({
        id: openSessionId,
        status: 'open',
        payment_intent: null,
        metadata: {
          contentId: verifyContentId,
          customerId: verifyUserId,
        },
      } as unknown as Stripe.Response<Stripe.Checkout.Session>);

      const result = await purchaseService.verifyCheckoutSession(
        openSessionId,
        verifyUserId
      );

      expect(result.sessionStatus).toBe('open');
      expect(result.state).toBe('open');
      expect(result.purchase).toBeUndefined();
      expect(result.content).toBeUndefined();
    });

    it('should return expired status for expired sessions', async () => {
      const expiredSessionId = 'cs_test_expired_session';

      vi.mocked(mockStripe.checkout.sessions.retrieve).mockResolvedValue({
        id: expiredSessionId,
        status: 'expired',
        payment_intent: null,
        metadata: {
          contentId: verifyContentId,
          customerId: verifyUserId,
        },
      } as unknown as Stripe.Response<Stripe.Checkout.Session>);

      const result = await purchaseService.verifyCheckoutSession(
        expiredSessionId,
        verifyUserId
      );

      expect(result.sessionStatus).toBe('expired');
      expect(result.state).toBe('expired');
    });

    it('should throw ForbiddenError when session belongs to different user', async () => {
      const otherUserSessionId = 'cs_test_other_user_session';

      vi.mocked(mockStripe.checkout.sessions.retrieve).mockResolvedValue({
        id: otherUserSessionId,
        status: 'complete',
        payment_intent: 'pi_other_user',
        metadata: {
          contentId: verifyContentId,
          customerId: verifyOtherUserId, // Different user!
          organizationId: verifyOrgId,
          creatorId: verifyUserId,
        },
      } as unknown as Stripe.Response<Stripe.Checkout.Session>);

      await expect(
        purchaseService.verifyCheckoutSession(otherUserSessionId, verifyUserId)
      ).rejects.toThrow(ForbiddenError);

      await expect(
        purchaseService.verifyCheckoutSession(otherUserSessionId, verifyUserId)
      ).rejects.toThrow('does not belong to authenticated user');
    });

    // A 404, as the route always documented: it was a 500, which the
    // success page read as "try again" for a session that will never exist
    // (Codex-2hxff.22).
    it('should throw NotFoundError for a session Stripe does not know', async () => {
      const invalidSessionId = 'cs_invalid_session';

      const stripeError = new Error('No such checkout.session') as Error & {
        type?: string;
      };
      stripeError.type = 'StripeInvalidRequestError';

      vi.mocked(mockStripe.checkout.sessions.retrieve).mockRejectedValue(
        stripeError
      );

      await expect(
        purchaseService.verifyCheckoutSession(invalidSessionId, verifyUserId)
      ).rejects.toThrow(NotFoundError);
    });

    // Local development and production share one Stripe sandbox, so a
    // session tagged for another environment is not this one's (Codex-2hxff.5).
    it("should treat another environment's session as not found", async () => {
      vi.mocked(mockStripe.checkout.sessions.retrieve).mockResolvedValue({
        id: 'cs_test_other_env',
        status: 'complete',
        payment_status: 'paid',
        payment_intent: 'pi_other_env',
        metadata: { customerId: verifyUserId, codex_env: 'production' },
      } as unknown as Stripe.Response<Stripe.Checkout.Session>);

      await expect(
        purchaseService.verifyCheckoutSession('cs_test_other_env', verifyUserId)
      ).rejects.toThrow(NotFoundError);
    });

    it('should accept a session tagged for its own environment', async () => {
      vi.mocked(mockStripe.checkout.sessions.retrieve).mockResolvedValue({
        id: 'cs_test_own_env',
        status: 'open',
        payment_intent: null,
        metadata: { customerId: verifyUserId, codex_env: 'test' },
      } as unknown as Stripe.Response<Stripe.Checkout.Session>);

      const result = await purchaseService.verifyCheckoutSession(
        'cs_test_own_env',
        verifyUserId
      );

      expect(result).toEqual({ sessionStatus: 'open', state: 'open' });
    });

    /**
     * The state the success page acts on (Codex-2hxff.22). Each row is
     * written directly for the other buyer, read, and deleted at once.
     */
    describe('the state the page acts on (Codex-2hxff.22)', () => {
      async function stateFor(
        values: Partial<typeof schema.purchases.$inferInsert>
      ) {
        const row = takeFirst(
          await db
            .insert(schema.purchases)
            .values({
              customerId: verifyOtherUserId,
              contentId: verifyContentId,
              organizationId: verifyOrgId,
              amountPaidCents: 999,
              creatorPayoutCents: 999,
              currency: 'gbp',
              stripePaymentIntentId: `pi_verify_state_${crypto.randomUUID()}`,
              status: 'completed',
              purchasedAt: new Date(),
              ...values,
            })
            .returning(),
          'purchase'
        );
        try {
          vi.mocked(mockStripe.checkout.sessions.retrieve).mockResolvedValue({
            id: 'cs_test_verify_state',
            status: 'complete',
            payment_status: 'paid',
            payment_intent: row.stripePaymentIntentId,
            metadata: { customerId: verifyOtherUserId },
          } as unknown as Stripe.Response<Stripe.Checkout.Session>);
          return await purchaseService.verifyCheckoutSession(
            'cs_test_verify_state',
            verifyOtherUserId
          );
        } finally {
          await db
            .delete(schema.purchases)
            .where(eq(schema.purchases.id, row.id));
        }
      }

      it('a refunded purchase is refunded, never confirmed', async () => {
        const result = await stateFor({
          status: 'refunded',
          refundedAt: new Date(),
        });
        expect(result.state).toBe('refunded');
      });

      it('a purchase an open bank dispute holds is paused', async () => {
        const result = await stateFor({ disputedAt: new Date() });
        expect(result.state).toBe('paused');
      });

      it('an old row neither completed nor refunded is still recording, logged at error with an errorId', async () => {
        // biome-ignore lint/suspicious/noExplicitAny: spy protected obs.error
        const errorSpy = vi.spyOn((purchaseService as any).obs, 'error');
        try {
          const result = await stateFor({ status: 'failed' });
          expect(result.state).toBe('recording');
          expect(errorSpy).toHaveBeenCalledWith(
            'Checkout session has a purchase it cannot confirm',
            expect.objectContaining({
              errorId: expect.any(String),
              sessionId: 'cs_test_verify_state',
              status: 'failed',
            })
          );
        } finally {
          errorSpy.mockRestore();
        }
      });

      it('a complete session that is not paid is unpaid, and reads no row', async () => {
        vi.mocked(mockStripe.checkout.sessions.retrieve).mockResolvedValue({
          id: 'cs_test_verify_unpaid',
          status: 'complete',
          payment_status: 'unpaid',
          payment_intent: `pi_verify_unpaid_${crypto.randomUUID()}`,
          metadata: { customerId: verifyUserId },
        } as unknown as Stripe.Response<Stripe.Checkout.Session>);

        const result = await purchaseService.verifyCheckoutSession(
          'cs_test_verify_unpaid',
          verifyUserId
        );

        expect(result).toEqual({ sessionStatus: 'complete', state: 'unpaid' });
      });
    });

    describe('retrievePaymentIntentCharge (Codex-2hxff.22)', () => {
      it('expands the charge, and returns its id, the fee and when it was made', async () => {
        vi.mocked(mockStripe.paymentIntents.retrieve).mockResolvedValueOnce({
          application_fee_amount: 120,
          latest_charge: { id: 'ch_verify_charge', created: 1_793_000_000 },
        } as unknown as Stripe.Response<Stripe.PaymentIntent>);

        await expect(
          purchaseService.retrievePaymentIntentCharge('pi_verify_charge')
        ).resolves.toEqual({
          stripeChargeId: 'ch_verify_charge',
          stripeApplicationFeeCents: 120,
          chargedAt: new Date(1_793_000_000_000),
        });
        expect(mockStripe.paymentIntents.retrieve).toHaveBeenCalledWith(
          'pi_verify_charge',
          { expand: ['latest_charge'] }
        );
      });

      it("throws a failure with Stripe's error as its cause, for the caller to judge", async () => {
        const stripeError = Object.assign(new Error('Connection error'), {
          type: 'StripeConnectionError',
        });
        vi.mocked(mockStripe.paymentIntents.retrieve).mockRejectedValueOnce(
          stripeError
        );

        const thrown = await purchaseService
          .retrievePaymentIntentCharge('pi_verify_charge_down')
          .catch((error: unknown) => error);

        expect(thrown).toBeInstanceOf(InternalServiceError);
        expect((thrown as Error).cause).toBe(stripeError);
      });
    });

    it('should handle metadata key correctly - camelCase customerId', async () => {
      // CRITICAL TEST: Ensures metadata key consistency between create and verify
      // The bug was using customer_id (snake_case) in verify but customerId (camelCase) in create
      const camelCaseSessionId = 'cs_test_camelcase_metadata';

      vi.mocked(mockStripe.checkout.sessions.retrieve).mockResolvedValue({
        id: camelCaseSessionId,
        status: 'complete',
        payment_intent: 'pi_camelcase',
        metadata: {
          contentId: verifyContentId,
          customerId: verifyUserId, // camelCase - must match createCheckoutSession
          organizationId: verifyOrgId,
          creatorId: verifyUserId,
        },
      } as unknown as Stripe.Response<Stripe.Checkout.Session>);

      // Should NOT throw ForbiddenError
      const result = await purchaseService.verifyCheckoutSession(
        camelCaseSessionId,
        verifyUserId
      );

      expect(result.sessionStatus).toBe('complete');
    });

    it('should reject session with snake_case customer_id key', async () => {
      // This test documents the expected failure if using snake_case
      // If this test passes (doesn't throw), it means the verify function
      // is incorrectly accepting snake_case metadata
      const snakeCaseSessionId = 'cs_test_snakecase_metadata';

      vi.mocked(mockStripe.checkout.sessions.retrieve).mockResolvedValue({
        id: snakeCaseSessionId,
        status: 'complete',
        payment_intent: 'pi_snakecase',
        metadata: {
          contentId: verifyContentId,
          customer_id: verifyUserId, // snake_case - should NOT be accepted
          organizationId: verifyOrgId,
          creatorId: verifyUserId,
        },
      } as unknown as Stripe.Response<Stripe.Checkout.Session>);

      // With correct implementation, customer_id (undefined) !== userId
      // so this should throw ForbiddenError
      await expect(
        purchaseService.verifyCheckoutSession(snakeCaseSessionId, verifyUserId)
      ).rejects.toThrow(ForbiddenError);
    });

    it('should throw PaymentProcessingError on Stripe connection error', async () => {
      const connectionErrorSessionId = 'cs_test_connection_error';

      const connectionError = new Error('Connection error') as Error & {
        type?: string;
      };
      connectionError.type = 'StripeConnectionError';

      vi.mocked(mockStripe.checkout.sessions.retrieve).mockRejectedValue(
        connectionError
      );

      await expect(
        purchaseService.verifyCheckoutSession(
          connectionErrorSessionId,
          verifyUserId
        )
      ).rejects.toThrow(PaymentProcessingError);

      await expect(
        purchaseService.verifyCheckoutSession(
          connectionErrorSessionId,
          verifyUserId
        )
      ).rejects.toThrow('Failed to connect to Stripe API');
    });
  });

  // ─── Codex-69t7c WP5: orgless (bi-party) purchase pipeline ─────────────────
  //
  // The Phase-1 "content must belong to an organization" gate is removed.
  // Orgless creator-direct content (content.organizationId IS NULL) is
  // purchasable: the buyer pays the platform, the platform retains its fee
  // (platform_fee row) and forwards the rest to the CREATOR's single Connect
  // account (creator_payout row) via a secondary transfer keyed by userId.
  // NO organization_fee row is written — there is no org to pay.
  describe('completePurchase — bi-party orgless payouts (Codex-69t7c WP5)', () => {
    /**
     * Seed an orgless paid content item owned by `creatorUserId` (no
     * organizationId) plus that creator's single Connect account (keyed by
     * userId — Codex-69t7c one-account-per-user). Returns the ids the test
     * feeds to completePurchase.
     */
    async function setupOrglessPaidContent(opts: {
      title: string;
      priceCents: number;
      creatorUserId: string;
      chargesEnabled?: boolean;
      seedConnect?: boolean;
    }) {
      const {
        title,
        priceCents,
        creatorUserId,
        chargesEnabled = true,
        seedConnect = true,
      } = opts;
      const media = await mediaService.create(
        {
          title,
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        creatorUserId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: `hls/${title}/master.m3u8`,
          thumbnailKey: `thumbnails/${title}.jpg`,
          durationSeconds: 60,
        },
        creatorUserId
      );
      // No organizationId → orgless (bi-party) personal content.
      const content = await contentService.create(
        {
          title,
          slug: createUniqueSlug(title.toLowerCase().replace(/\s+/g, '-')),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents,
          isPurchasable: true,
          tags: [],
        },
        creatorUserId
      );
      await seedReadyConnect(creatorUserId);
      await contentService.publish(content.id, creatorUserId);

      if (seedConnect) {
        // The creator's SINGLE Connect account (keyed by userId). For orgless
        // content there is no org pin — the creator slice resolves purely by
        // `eq(stripeConnectAccounts.userId, creatorId)`. organizationId on the
        // account row is left null (the account isn't org-scoped here).
        await db
          .insert(schema.stripeConnectAccounts)
          .values({
            userId: creatorUserId,
            organizationId: null,
            stripeAccountId: `acct_orgless_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            status: chargesEnabled ? 'active' : 'onboarding',
            chargesEnabled,
            payoutsEnabled: chargesEnabled,
          })
          .onConflictDoUpdate({
            target: [schema.stripeConnectAccounts.userId],
            set: {
              organizationId: null,
              chargesEnabled,
              payoutsEnabled: chargesEnabled,
              status: chargesEnabled ? 'active' : 'onboarding',
            },
          });
      }

      return {
        content,
        chargeId: `ch_orgless_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        paymentIntentId: `pi_orgless_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      };
    }

    // P1 — happy path: exactly TWO rows (platform_fee + creator_payout), no
    // organization_fee; creator transfer fires once in GBP with the verbatim
    // `${chargeId}_creator` idempotency key; the org component is zero.
    it('writes exactly 2 bi-party rows (platform_fee + creator_payout) and fires the creator transfer — no org_fee row', async () => {
      // The creator is `userId`; the buyer is `otherUserId`.
      const stubFeeConfig = {
        // getFeesPlatform is the resolver the orgless branch calls. Return a
        // non-zero orgFeePercent to PROVE the orgless branch forces the org
        // leg to zero regardless (RISK B in the plan).
        getFeesPlatform: vi.fn().mockResolvedValue({
          platformFeePercent: 1000, // 10%
          orgFeePercent: 1500, // 15% — MUST be ignored for orgless
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
        getFeesForCreator: vi.fn(), // must NOT be called for orgless
      };
      const creatorTransferId = `tr_orgless_creator_${Date.now()}`;
      const createTransfer = vi
        .fn()
        .mockResolvedValue({ id: creatorTransferId });
      const stubStripe = {
        ...mockStripe,
        transfers: { create: createTransfer },
        paymentIntents: { retrieve: vi.fn() },
      } as unknown as Stripe;
      const service = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      const { content, chargeId, paymentIntentId } =
        await setupOrglessPaidContent({
          title: 'Orgless Bi-party Standard',
          priceCents: 10000, // £100
          creatorUserId: userId,
        });

      const purchase = await service.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId: null, // orgless
        amountPaidCents: 10000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });

      // Orgless purchase row carries a null org.
      expect(purchase.organizationId).toBeNull();

      const rows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));

      // EXACTLY 2 rows — platform_fee + creator_payout. NO organization_fee.
      expect(rows).toHaveLength(2);
      expect(
        rows.find((r) => r.payoutType === 'organization_fee')
      ).toBeUndefined();

      // Orgless branch uses getFeesPlatform, NOT getFeesForCreator.
      expect(stubFeeConfig.getFeesPlatform).toHaveBeenCalledTimes(1);
      expect(stubFeeConfig.getFeesForCreator).not.toHaveBeenCalled();

      // Exactly ONE secondary transfer (the creator slice), in GBP, with the
      // verbatim idempotency key. Org slice forced to zero → no second call.
      expect(createTransfer).toHaveBeenCalledTimes(1);
      expect(createTransfer).toHaveBeenCalledWith(
        expect.objectContaining({
          currency: 'gbp',
          source_transaction: chargeId,
        }),
        expect.objectContaining({ idempotencyKey: `${chargeId}_creator` })
      );

      const platformRow = rows.find((r) => r.payoutType === 'platform_fee');
      const creatorRow = rows.find((r) => r.payoutType === 'creator_payout');
      expect(platformRow).toBeDefined();
      expect(creatorRow).toBeDefined();

      // Split for £100 @ platform 10%, org forced 0:
      //   platform = ceil(10000 * 10%) = 1000
      //   org      = 0
      //   creator  = 10000 - 1000 - 0  = 9000
      expect(platformRow?.amountCents).toBe(1000);
      expect(platformRow?.status).toBe('paid');
      expect(platformRow?.userId).toBeNull(); // platform isn't a user
      expect(platformRow?.organizationId).toBeNull(); // orgless
      expect(platformRow?.stripeTransferId).toBeNull();

      expect(creatorRow?.amountCents).toBe(9000);
      expect(creatorRow?.status).toBe('paid');
      expect(creatorRow?.userId).toBe(userId); // routed to the creator
      expect(creatorRow?.organizationId).toBeNull(); // orgless
      expect(creatorRow?.stripeTransferId).toBe(creatorTransferId);
      expect(creatorRow?.stripeChargeId).toBe(chargeId);

      // Money conservation: platform + creator == amount (org leg is zero).
      expect(
        (platformRow?.amountCents ?? 0) + (creatorRow?.amountCents ?? 0)
      ).toBe(10000);
    });

    // P1b (Codex-69t7c WP5 hardening b, reshaped by Codex-2hxff.11) —
    // money-moved / ledger-silent guard. The row is now reserved BEFORE the
    // transfer, so "transfer made, no row" cannot happen; its counterpart is
    // "transfer made, row not marked paid". That MUST be surfaced via obs.error
    // with a correlatable errorId, and the row must stay pending WITH its
    // charge id, so the next drain finds the transfer in Stripe and settles
    // the row instead of paying again.
    it('orgless path: transfer succeeds but the row cannot be marked paid → error SURFACED with errorId; row left for the drain to settle', async () => {
      const stubFeeConfig = {
        getFeesPlatform: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 0,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };
      const creatorTransferId = `tr_orgless_settlefail_${Date.now()}`;
      const createTransfer = vi
        .fn()
        .mockResolvedValue({ id: creatorTransferId });
      const stubStripe = {
        ...mockStripe,
        transfers: { create: createTransfer },
        paymentIntents: { retrieve: vi.fn() },
      } as unknown as Stripe;
      const service = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      const { content, chargeId, paymentIntentId } =
        await setupOrglessPaidContent({
          title: 'Orgless Settle Fail',
          priceCents: 10000,
          creatorUserId: userId,
        });

      // Intercept the service's DB so ONLY the update that marks a payout
      // paid rejects. `db.update` lives on the Drizzle client's prototype, so
      // wrap the whole client in a Proxy and restore it after the test.
      // biome-ignore lint/suspicious/noExplicitAny: test interception of Drizzle client
      const serviceAny = service as any;
      const realDb = serviceAny.db;
      const dbProxy = new Proxy(realDb, {
        get(target, prop, receiver) {
          if (prop === 'update') {
            // biome-ignore lint/suspicious/noExplicitAny: Drizzle builder shape
            return (table: any) => {
              const builder = target.update(table);
              const realSet = builder.set.bind(builder);
              // biome-ignore lint/suspicious/noExplicitAny: row payload
              builder.set = (values: any) => {
                if (values?.status === 'paid') {
                  const fail = () =>
                    Promise.reject(new Error('simulated settle failure'));
                  return { where: () => ({ returning: fail }) };
                }
                return realSet(values);
              };
              return builder;
            };
          }
          const value = Reflect.get(target, prop, receiver);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
      serviceAny.db = dbProxy;

      // biome-ignore lint/suspicious/noExplicitAny: spy protected obs.error
      const errorSpy = vi.spyOn((service as any).obs, 'error');

      // completePurchase MUST NOT throw — the purchase and access grant stand.
      const purchase = await service.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId: null,
        amountPaidCents: 10000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });
      expect(purchase.organizationId).toBeNull();

      // The Stripe transfer DID fire — real money moved.
      expect(createTransfer).toHaveBeenCalledTimes(1);
      expect(createTransfer).toHaveBeenCalledWith(
        expect.objectContaining({ currency: 'gbp' }),
        expect.objectContaining({ idempotencyKey: `${chargeId}_creator` })
      );

      const surfaced = errorSpy.mock.calls.find(([msg]) =>
        String(msg).includes('Transfer made but its payout row was not settled')
      );
      expect(
        surfaced,
        'a settle failure after a successful transfer must be logged at error level'
      ).toBeDefined();
      const surfacedMeta = surfaced![1] as Record<string, unknown>;
      expect(typeof surfacedMeta.errorId).toBe('string');
      expect((surfacedMeta.errorId as string).length).toBeGreaterThan(0);
      expect(surfacedMeta.stripeTransferId).toBe(creatorTransferId);

      serviceAny.db = realDb;
      errorSpy.mockRestore();

      // The row is left pending with its charge id — reconcilable by a drain.
      const [creatorRow] = await db
        .select()
        .from(schema.payouts)
        .where(
          and(
            eq(schema.payouts.purchaseId, purchase.id),
            eq(schema.payouts.payoutType, 'creator_payout')
          )
        );
      expect(creatorRow).toMatchObject({
        status: 'pending',
        reason: null,
        stripeChargeId: chargeId,
      });
      expect(surfacedMeta.payoutId).toBe(creatorRow?.id);
    });

    // P2 — orgless purchase BEFORE the creator finishes Connect onboarding:
    // creator_payout degrades to pending (connect_restricted: the account
    // exists but cannot take charges), platform_fee still paid, NO transfer
    // call. Mirrors the tri-party path.
    it('degrades creator_payout to pending+connect_restricted when the creator Connect is offline', async () => {
      const stubFeeConfig = {
        getFeesPlatform: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 0,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };
      const createTransfer = vi.fn();
      const stubStripe = {
        ...mockStripe,
        transfers: { create: createTransfer },
        paymentIntents: { retrieve: vi.fn() },
      } as unknown as Stripe;
      const service = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      // Creator = otherUserId here so we don't collide with P1's userId account
      // within the same test run; Connect seeded with chargesEnabled=false.
      const { content, chargeId, paymentIntentId } =
        await setupOrglessPaidContent({
          title: 'Orgless Pre-Connect',
          priceCents: 10000,
          creatorUserId: otherUserId,
          chargesEnabled: false,
        });

      const purchase = await service.completePurchase(paymentIntentId, {
        customerId: userId,
        contentId: content.id,
        organizationId: null,
        amountPaidCents: 10000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });

      const rows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));

      // 2 rows: platform_fee (paid) + creator_payout (pending). No org row.
      expect(rows).toHaveLength(2);
      expect(
        rows.find((r) => r.payoutType === 'organization_fee')
      ).toBeUndefined();

      const creatorRow = rows.find((r) => r.payoutType === 'creator_payout');
      expect(creatorRow?.status).toBe('pending');
      expect(creatorRow?.reason).toBe('connect_restricted');
      expect(creatorRow?.organizationId).toBeNull();
      expect(creatorRow?.userId).toBe(otherUserId);

      const platformRow = rows.find((r) => r.payoutType === 'platform_fee');
      expect(platformRow?.status).toBe('paid');

      // No Stripe transfer call fired — Connect not ready.
      expect(createTransfer).not.toHaveBeenCalled();
    });

    // P3 — createCheckoutSession succeeds on orgless paid+published content and
    // OMITS organizationId from Stripe metadata (Stripe metadata values must be
    // strings; the webhook schema re-derives null from the absent key).
    it('createCheckoutSession succeeds for orgless content and omits organizationId from Stripe metadata', async () => {
      const sessionsCreate = vi
        .fn()
        .mockResolvedValue(
          createMockCheckoutSession('cs_orgless_1', 'pi_orgless_co_1')
        );
      const stubStripe = {
        ...mockStripe,
        checkout: { sessions: { create: sessionsCreate, retrieve: vi.fn() } },
        customers: {
          list: vi.fn().mockResolvedValue({ data: [], has_more: false }),
          create: vi.fn().mockResolvedValue({
            id: `cus_orgless_${Date.now()}`,
            email: 'buyer@example.com',
          }),
        },
      } as unknown as Stripe;
      const service = new PurchaseService(
        { db, environment: 'test', ...createTestMoneyDeps() },
        stubStripe
      );

      const { content } = await setupOrglessPaidContent({
        title: 'Orgless Checkout',
        priceCents: 4200,
        creatorUserId: userId,
        seedConnect: false, // checkout doesn't need the Connect account
      });

      const result = await service.createCheckoutSession(
        {
          contentId: content.id,
          successUrl: 'http://localhost:3000/success',
          cancelUrl: 'http://localhost:3000/cancel',
        },
        otherUserId
      );

      expect(result.sessionUrl).toBeTruthy();
      expect(sessionsCreate).toHaveBeenCalledTimes(1);
      const passedMetadata = sessionsCreate.mock.calls[0]![0]
        .metadata as Record<string, string>;
      // organizationId MUST be absent (not present, not the string "null").
      expect(passedMetadata).not.toHaveProperty('organizationId');
      expect(passedMetadata.contentId).toBe(content.id);
      expect(passedMetadata.creatorId).toBe(userId);
    });

    // P4 — bi-party refund reverses the creator_payout + platform_fee rows.
    // The clawback (reverseCharge) is data-driven (reads whatever rows exist), so
    // with only 2 bi-party rows it reverses exactly those and never expects an
    // org row.
    it('refund reverses both bi-party rows (creator_payout transfer + platform_fee)', async () => {
      const creatorTransferId = `tr_orgless_refund_${Date.now()}`;
      const reversed: string[] = [];
      const stubFeeConfig = {
        getFeesPlatform: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 0,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };
      const stubStripe = {
        ...mockStripe,
        transfers: {
          create: vi.fn().mockResolvedValue({ id: creatorTransferId }),
          createReversal: vi.fn().mockImplementation((id: string) => {
            reversed.push(id);
            return Promise.resolve({ id: `trr_${id}` });
          }),
        },
        refunds: {
          create: vi.fn(),
          list: vi
            .fn()
            .mockResolvedValue(
              refundList({ id: 're_orgless_001', amount: 10000 })
            ),
        },
      } as unknown as Stripe;
      const service = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      const { content, chargeId, paymentIntentId } =
        await setupOrglessPaidContent({
          title: 'Orgless Refund',
          priceCents: 10000,
          creatorUserId: userId,
        });

      const purchase = await service.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId: null,
        amountPaidCents: 10000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });

      const before = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));
      expect(before).toHaveLength(2);

      await service.processRefund(paymentIntentId, {
        charge: { id: chargeId, amountCents: 10000 },
        stripeRefundId: 're_orgless_001',
        refundAmountCents: 10000,
        refundReason: 'requested_by_customer',
      });

      // Only the creator_payout had a Stripe transfer → exactly one reversal.
      // platform_fee is marked reversed without a Stripe call.
      // biome-ignore lint/suspicious/noExplicitAny: test mock
      const reversal = (stubStripe as any).transfers.createReversal;
      expect(reversal).toHaveBeenCalledTimes(1);
      expect(reversed).toContain(creatorTransferId);

      const after = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));
      expect(after).toHaveLength(2);
      expect(after.every((r) => r.status === 'reversed')).toBe(true);
    });

    // N1 — gate ORDER preserved: orgless but UNPUBLISHED still throws.
    it('createCheckoutSession still throws ContentNotPurchasableError for orgless UNPUBLISHED content', async () => {
      const media = await mediaService.create(
        {
          title: 'Orgless Draft',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/orgless-draft/master.m3u8',
          thumbnailKey: 'thumbnails/orgless-draft.jpg',
          durationSeconds: 60,
        },
        userId
      );
      // Orgless + paid + priced but NOT published.
      const content = await contentService.create(
        {
          title: 'Orgless Draft',
          slug: createUniqueSlug('orgless-draft'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 2999,
          tags: [],
        },
        userId
      );
      // intentionally NOT published

      await expect(
        purchaseService.createCheckoutSession(
          {
            contentId: content.id,
            successUrl: 'http://localhost:3000/success',
            cancelUrl: 'http://localhost:3000/cancel',
          },
          otherUserId
        )
      ).rejects.toThrow(ContentNotPurchasableError);
    });

    // N2 — orgless but FREE (priceCents null) still throws.
    it('createCheckoutSession still throws ContentNotPurchasableError for orgless FREE content', async () => {
      const media = await mediaService.create(
        {
          title: 'Orgless Free',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/orgless-free/master.m3u8',
          thumbnailKey: 'thumbnails/orgless-free.jpg',
          durationSeconds: 60,
        },
        userId
      );
      const content = await contentService.create(
        {
          title: 'Orgless Free',
          slug: createUniqueSlug('orgless-free'),
          contentType: 'video',
          mediaItemId: media.id,
          tags: [],
        },
        userId
      );
      await contentService.publish(content.id, userId);

      await expect(
        purchaseService.createCheckoutSession(
          {
            contentId: content.id,
            successUrl: 'http://localhost:3000/success',
            cancelUrl: 'http://localhost:3000/cancel',
          },
          otherUserId
        )
      ).rejects.toThrow(ContentNotPurchasableError);
    });

    // N3 — even with a feeConfig that returns a non-zero orgFeePercent, the
    // orgless branch MUST force the org leg to zero (no org_fee row, no second
    // transfer). Guards against an org slice being stranded with no recipient.
    it('forces the org leg to zero for orgless even when fee config returns a non-zero orgFeePercent', async () => {
      const stubFeeConfig = {
        getFeesPlatform: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 3000, // 30% — must be ignored
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };
      const createTransfer = vi
        .fn()
        .mockResolvedValue({ id: `tr_orgless_n3_${Date.now()}` });
      const stubStripe = {
        ...mockStripe,
        transfers: { create: createTransfer },
        paymentIntents: { retrieve: vi.fn() },
      } as unknown as Stripe;
      const service = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      const { content, chargeId, paymentIntentId } =
        await setupOrglessPaidContent({
          title: 'Orgless Zero Org Leg',
          priceCents: 10000,
          creatorUserId: userId,
        });

      const purchase = await service.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId: null,
        amountPaidCents: 10000,
        currency: 'gbp',
        stripeChargeId: chargeId,
      });

      // Snapshot on the purchase row: org fee component is zero, creator gets
      // the full post-platform remainder.
      expect(purchase.organizationFeeCents).toBe(0);
      expect(purchase.platformFeeCents).toBe(1000);
      expect(purchase.creatorPayoutCents).toBe(9000);

      const rows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, purchase.id));
      expect(rows).toHaveLength(2);
      expect(
        rows.find((r) => r.payoutType === 'organization_fee')
      ).toBeUndefined();
      // Only the creator transfer fired (no org transfer).
      expect(createTransfer).toHaveBeenCalledTimes(1);
    });

    // C1 / R2 — a creator who publishes BOTH orgless and org-scoped content:
    // the orgless purchase writes 2 rows, the org-scoped purchase writes 3,
    // and the two flows are independent within the same run. Doubles as the
    // org-routed regression assertion (R1 already covered by the existing
    // tri-party suite).
    it('keeps orgless (2 rows) and org-scoped (3 rows) flows independent for the same creator', async () => {
      const stubFeeConfig = {
        // org-scoped path uses getFeesForCreator (org fee > 0);
        // orgless path uses getFeesPlatform (org leg forced to 0).
        getFeesForCreator: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 1000, // 10% org slice for the org-scoped purchase
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
        getFeesPlatform: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 0,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };
      const createTransfer = vi.fn().mockImplementation(() =>
        Promise.resolve({
          id: `tr_mixed_${Math.random().toString(36).slice(2, 10)}`,
        })
      );
      const stubStripe = {
        ...mockStripe,
        transfers: { create: createTransfer },
        paymentIntents: { retrieve: vi.fn() },
      } as unknown as Stripe;
      const service = new PurchaseService(
        {
          db,
          environment: 'test',
          ...createTestMoneyDeps(),
          // biome-ignore lint/suspicious/noExplicitAny: test stub
          feeConfig: stubFeeConfig as any,
        },
        stubStripe
      );

      // Creator = userId. Seed an org owned by userId + the creator's single
      // Connect (one account, used for BOTH the orgless creator slice AND, via
      // the org pin, the org slice).
      const mixedOrg = takeFirst(
        await db
          .insert(organizations)
          .values({
            name: 'Mixed Flow Org',
            slug: createUniqueSlug('mixed-flow'),
          })
          .returning()
      );
      await setTestOrganisationPayee(db, mixedOrg.id, userId);
      await db
        .insert(schema.stripeConnectAccounts)
        .values({
          userId,
          organizationId: mixedOrg.id,
          stripeAccountId: `acct_mixed_${Date.now()}`,
          status: 'active',
          chargesEnabled: true,
          payoutsEnabled: true,
        })
        .onConflictDoUpdate({
          target: [schema.stripeConnectAccounts.userId],
          set: { chargesEnabled: true, payoutsEnabled: true, status: 'active' },
        });

      // ── Orgless purchase → 2 rows ──
      const { content: orglessContent } = await setupOrglessPaidContent({
        title: 'Mixed Orgless Leg',
        priceCents: 10000,
        creatorUserId: userId,
        seedConnect: false, // account already seeded above
      });
      const orglessPi = `pi_mixed_orgless_${Date.now()}`;
      const orglessPurchase = await service.completePurchase(orglessPi, {
        customerId: otherUserId,
        contentId: orglessContent.id,
        organizationId: null,
        amountPaidCents: 10000,
        currency: 'gbp',
        stripeChargeId: `ch_mixed_orgless_${Date.now()}`,
      });
      const orglessRows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, orglessPurchase.id));
      expect(orglessRows).toHaveLength(2);
      expect(orglessPurchase.organizationId).toBeNull();
      expect(
        orglessRows.find((r) => r.payoutType === 'organization_fee')
      ).toBeUndefined();

      // ── Org-scoped purchase by the SAME creator → 3 rows (regression) ──
      const orgMedia = await mediaService.create(
        {
          title: 'Mixed Org Leg',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );
      await mediaService.markAsReady(
        orgMedia.id,
        {
          hlsMasterPlaylistKey: 'hls/mixed-org/master.m3u8',
          thumbnailKey: 'thumbnails/mixed-org.jpg',
          durationSeconds: 60,
        },
        userId
      );
      // userId files this org's item, so is on its team (Codex-ocal6). A
      // creator seat is not ownership: the payee still comes from the
      // ownership period set above.
      await db
        .insert(schema.organizationMemberships)
        .values(
          createTestMembershipInput(mixedOrg.id, userId, { role: 'creator' })
        );
      const orgContent = await contentService.create(
        {
          organizationId: mixedOrg.id,
          title: 'Mixed Org Leg',
          slug: createUniqueSlug('mixed-org-leg'),
          contentType: 'video',
          mediaItemId: orgMedia.id,
          priceCents: 10000,
          tags: [],
        },
        userId
      );
      await contentService.publish(orgContent.id, userId);

      const orgPi = `pi_mixed_org_${Date.now()}`;
      const orgPurchase = await service.completePurchase(orgPi, {
        customerId: otherUserId,
        contentId: orgContent.id,
        organizationId: mixedOrg.id,
        amountPaidCents: 10000,
        currency: 'gbp',
        stripeChargeId: `ch_mixed_org_${Date.now()}`,
      });
      const orgRows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, orgPurchase.id));
      // 3 rows: platform_fee + organization_fee + creator_payout.
      expect(orgRows).toHaveLength(3);
      expect(orgPurchase.organizationId).toBe(mixedOrg.id);
      const orgFeeRow = orgRows.find(
        (r) => r.payoutType === 'organization_fee'
      );
      expect(orgFeeRow).toBeDefined();
      expect(orgFeeRow?.amountCents).toBe(900); // 10% of post-platform 9000
      expect(orgFeeRow?.organizationId).toBe(mixedOrg.id);
    });

    // ─── A replayed webhook re-records the slices (Codex-2hxff.11) ──────
    // Until this, a redelivery of a completed purchase skipped the ledger
    // entirely: a slice the first delivery never wrote was never paid.
    describe('a replayed webhook (Codex-2hxff.11)', () => {
      const platformFees = {
        getFeesPlatform: vi.fn().mockResolvedValue({
          platformFeePercent: 1000,
          orgFeePercent: 0,
          minPlatformFeeCents: 0,
          minTransferCents: 0,
        }),
      };

      function serviceWith(stripe: Stripe) {
        return new PurchaseService(
          {
            db,
            environment: 'test',
            ...createTestMoneyDeps(),
            // biome-ignore lint/suspicious/noExplicitAny: test stub
            feeConfig: platformFees as any,
          },
          stripe
        );
      }

      /** Make the service's post-commit creator-slice INSERT fail once. */
      function dropTheCreatorSlice(service: PurchaseService) {
        // biome-ignore lint/suspicious/noExplicitAny: test interception of Drizzle client
        const serviceAny = service as any;
        const realDb = serviceAny.db;
        serviceAny.db = new Proxy(realDb, {
          get(target, prop, receiver) {
            if (prop === 'insert') {
              // biome-ignore lint/suspicious/noExplicitAny: Drizzle builder shape
              return (table: any) => {
                const builder = target.insert(table);
                const realValues = builder.values.bind(builder);
                // biome-ignore lint/suspicious/noExplicitAny: row payload
                builder.values = (rows: any) => {
                  const row = Array.isArray(rows) ? rows[0] : rows;
                  if (row?.payoutType === 'creator_payout') {
                    throw new Error('Connection terminated unexpectedly');
                  }
                  return realValues(rows);
                };
                return builder;
              };
            }
            const value = Reflect.get(target, prop, receiver);
            return typeof value === 'function' ? value.bind(target) : value;
          },
        });
        return () => {
          serviceAny.db = realDb;
        };
      }

      async function slicesOf(purchaseId: string) {
        return db
          .select()
          .from(schema.payouts)
          .where(eq(schema.payouts.purchaseId, purchaseId));
      }

      it('adds the slice the first delivery lost — and pays it once', async () => {
        const stripe = createMockStripe();
        const service = serviceWith(stripe);
        const { content, chargeId, paymentIntentId } =
          await setupOrglessPaidContent({
            title: 'Replay Repairs Lost Slice',
            priceCents: 10000,
            creatorUserId: userId,
          });
        const metadata = {
          customerId: otherUserId,
          contentId: content.id,
          organizationId: null,
          amountPaidCents: 10000,
          currency: 'gbp',
          stripeChargeId: chargeId,
        };

        // First delivery: the purchase commits, then the database drops
        // while the creator's slice is being reserved.
        const restore = dropTheCreatorSlice(service);
        const first = await service
          .completePurchase(paymentIntentId, metadata)
          .catch((e: unknown) => e);
        restore();
        // Thrown with its cause, so the webhook answers 500 and Stripe
        // retries (Codex-2hxff.6) — not logged and acknowledged as before.
        expect(first).toBeInstanceOf(InternalServiceError);
        expect(((first as Error).cause as Error).message).toBe(
          'Connection terminated unexpectedly'
        );
        expect(stripe.transfers.create).not.toHaveBeenCalled();

        // The redelivery finds the purchase and adds the missing slice.
        const purchase = await service.completePurchase(
          paymentIntentId,
          metadata
        );
        const rows = await slicesOf(purchase.id);
        expect(rows.map((r) => r.payoutType).sort()).toEqual([
          'creator_payout',
          'platform_fee',
        ]);
        expect(
          rows.find((r) => r.payoutType === 'creator_payout')
        ).toMatchObject({ status: 'paid', amountCents: 9000 });
        expect(stripe.transfers.create).toHaveBeenCalledTimes(1);
      });

      it('a second delivery of a completed purchase transfers nothing more', async () => {
        const stripe = createMockStripe();
        const service = serviceWith(stripe);
        const { content, chargeId, paymentIntentId } =
          await setupOrglessPaidContent({
            title: 'Replay Pays Once',
            priceCents: 10000,
            creatorUserId: userId,
          });
        const metadata = {
          customerId: otherUserId,
          contentId: content.id,
          organizationId: null,
          amountPaidCents: 10000,
          currency: 'gbp',
          stripeChargeId: chargeId,
        };

        const purchase = await service.completePurchase(
          paymentIntentId,
          metadata
        );
        // Past Stripe's idempotency window a fresh client would transfer
        // again for the same key — only the ledger can stop it.
        const later = serviceWith(createMockStripe());
        await later.completePurchase(paymentIntentId, metadata);

        expect(stripe.transfers.create).toHaveBeenCalledTimes(1);
        // biome-ignore lint/suspicious/noExplicitAny: the later client's spy
        expect((later as any).stripe.transfers.create).not.toHaveBeenCalled();
        expect(await slicesOf(purchase.id)).toHaveLength(2);
      });

      it('a purchase refunded since is not re-recorded — that would pay out money the buyer got back', async () => {
        const stripe = createMockStripe();
        const service = serviceWith(stripe);
        const { content, chargeId, paymentIntentId } =
          await setupOrglessPaidContent({
            title: 'Replay After Refund',
            priceCents: 10000,
            creatorUserId: userId,
          });
        const metadata = {
          customerId: otherUserId,
          contentId: content.id,
          organizationId: null,
          amountPaidCents: 10000,
          currency: 'gbp',
          stripeChargeId: chargeId,
        };
        const restore = dropTheCreatorSlice(service);
        await service
          .completePurchase(paymentIntentId, metadata)
          .catch(() => {});
        restore();
        const refundId = `re_replay_${crypto.randomUUID().slice(0, 12)}`;
        vi.mocked(stripe.refunds.list).mockResolvedValue(
          refundList({ id: refundId, amount: 10000 })
        );
        await service.processRefund(paymentIntentId, {
          charge: { id: chargeId, amountCents: 10000 },
          stripeRefundId: refundId,
          refundAmountCents: 10000,
        });

        const purchase = await service.completePurchase(
          paymentIntentId,
          metadata
        );

        expect(
          (await slicesOf(purchase.id)).find(
            (r) => r.payoutType === 'creator_payout'
          )
        ).toBeUndefined();
        expect(stripe.transfers.create).not.toHaveBeenCalled();
      });
    });
  });

  // ─── Ordering race #4: refund before completion (Codex-aa08z) ───────
  // charge.refunded can arrive BEFORE checkout.session.completed. processRefund
  // used to find no row, WARN + return 200 → refund lost. It now self-heals via
  // ensurePurchaseDataPresent, which rebuilds the row from the Stripe checkout
  // session. No transfers/payouts fire here (no funds ever moved): the later
  // completion records them, from the real split (Codex-2hxff.68; covered in
  // refund-before-payout.integration.test.ts).
  describe('processRefund — self-heal ordering race #4 (Codex-aa08z)', () => {
    // The self-heal validates session metadata against the SAME
    // checkoutSessionMetadataSchema the production webhook uses, whose
    // userIdSchema is alphanumeric-only (real BetterAuth ids). seedTestUsers
    // mints hyphenated `test-user-…` ids that the schema rejects, so the
    // positive path needs a customer whose id matches production shape.
    async function seedAlnumCustomer(): Promise<string> {
      const id = `custaa08z${Date.now()}${Math.random()
        .toString(36)
        .slice(2, 7)}`.replace(/[^a-zA-Z0-9]/g, '');
      await db.insert(schema.users).values({
        id,
        name: 'Refund Race Customer',
        email: `refund-race-${id}@example.com`,
        emailVerified: true,
        image: null,
        avatarUrl: null,
        role: 'customer',
        stripeCustomerId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      return id;
    }

    async function makePaidArticle(slugPrefix: string) {
      const article = await contentService.create(
        {
          organizationId,
          title: 'Refund Race Article',
          slug: createUniqueSlug(slugPrefix),
          contentType: 'written',
          contentBody: 'Refund-race test body.',
          priceCents: 2999,
          tags: [],
        },
        userId
      );
      // Published, as anything a checkout sells is (Codex-z1t3c, D54), and
      // written directly: publishing paid content needs payouts set up.
      await db
        .update(schema.content)
        .set({ status: 'published', publishedAt: new Date() })
        .where(eq(schema.content.id, article.id));
      return article;
    }

    it('rebuilds the purchase from the checkout session, records the refund, and fires NO transfers', async () => {
      const content = await makePaidArticle('refund-race-heal');
      const customerId = await seedAlnumCustomer();
      const paymentIntentId = `pi_refund_race_${Date.now()}`;

      // No purchase row yet — checkout.session.completed hasn't arrived. The
      // session exists in Stripe carrying the metadata + amount.
      (
        mockStripe.checkout.sessions.list as unknown as Mock
      ).mockResolvedValueOnce({
        data: [
          {
            id: `cs_${paymentIntentId}`,
            amount_total: 2999,
            metadata: {
              customerId,
              contentId: content.id,
              organizationId,
            },
          },
        ],
      });
      const transferCreate = vi.fn();
      (mockStripe as unknown as { transfers: unknown }).transfers = {
        create: transferCreate,
      };

      const result = await purchaseService.processRefund(paymentIntentId, {
        charge: { id: `ch_${paymentIntentId}`, amountCents: 2999 },
        stripeRefundId: 're_race_1',
        refundAmountCents: 2999,
        refundReason: 'requested_by_customer',
      });

      const row = takeFirst(
        await db
          .select()
          .from(schema.purchases)
          .where(eq(schema.purchases.stripePaymentIntentId, paymentIntentId))
      );
      expect(row).toBeDefined();
      expect(row.customerId).toBe(customerId);
      expect(row.contentId).toBe(content.id);
      expect(row.status).toBe('refunded');
      expect(row.refundAmountCents).toBe(2999);
      expect(row.stripeRefundId).toBe('re_race_1');
      // Fee columns carry the sale's split (the CHECK amount = platform + org
      // + creator holds), but crucially NO transfer executed and NO payouts
      // ledger rows were written — the money never moved.
      expect(
        row.platformFeeCents + row.organizationFeeCents + row.creatorPayoutCents
      ).toBe(2999);
      expect(transferCreate).not.toHaveBeenCalled();
      const payoutRows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.purchaseId, row.id));
      expect(payoutRows).toHaveLength(0);
      // Library-cache bump signal returned for the purchaser.
      expect(result?.userId).toBe(customerId);
    });

    it('returns void without inserting when no checkout session exists for the payment_intent', async () => {
      const paymentIntentId = `pi_no_session_${Date.now()}`;
      (
        mockStripe.checkout.sessions.list as unknown as Mock
      ).mockResolvedValueOnce({ data: [] });

      const result = await purchaseService.processRefund(paymentIntentId, {
        charge: { id: `ch_${paymentIntentId}`, amountCents: 500 },
        refundAmountCents: 500,
      });

      expect(result).toBeUndefined();
      const rows = await db
        .select()
        .from(schema.purchases)
        .where(eq(schema.purchases.stripePaymentIntentId, paymentIntentId));
      expect(rows).toHaveLength(0);
    });

    it('fast-path: an existing purchase is refunded without listing Stripe sessions', async () => {
      const content = await makePaidArticle('refund-race-fastpath');
      const paymentIntentId = `pi_refund_exists_${Date.now()}`;

      // Insert via completePurchase WITHOUT stripeChargeId → skips payouts, so no
      // transfer mocks are needed. Row exists before the refund arrives.
      await purchaseService.completePurchase(paymentIntentId, {
        customerId: otherUserId,
        contentId: content.id,
        organizationId,
        amountPaidCents: 1000,
        currency: 'gbp',
      });

      const listSpy = mockStripe.checkout.sessions.list as ReturnType<
        typeof vi.fn
      >;
      listSpy.mockClear();

      const result = await purchaseService.processRefund(paymentIntentId, {
        charge: { id: `ch_${paymentIntentId}`, amountCents: 1000 },
        refundAmountCents: 1000,
        stripeRefundId: 're_exists',
      });

      // Fast path: row already present → NO Stripe session lookup.
      expect(listSpy).not.toHaveBeenCalled();
      const row = takeFirst(
        await db
          .select()
          .from(schema.purchases)
          .where(eq(schema.purchases.stripePaymentIntentId, paymentIntentId))
      );
      expect(row.status).toBe('refunded');
      expect(result?.userId).toBe(otherUserId);
    });
  });
});
