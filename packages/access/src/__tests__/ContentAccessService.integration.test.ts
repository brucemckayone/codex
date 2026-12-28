/**
 * Content Access Service Integration Tests
 *
 * Integration tests covering:
 * - Streaming URL generation for free and paid content
 * - Access control verification (purchases, content_access)
 * - Playback progress tracking (save/get/upsert)
 * - User library listing with filters and pagination
 *
 * Database Isolation:
 * - Uses neon-testing for ephemeral branch per test file
 * - Each test creates its own data (idempotent tests)
 * - No cleanup needed - fresh database for this file
 *
 * R2 Integration:
 * - Uses real R2SigningClient with test bucket credentials
 * - Generates real presigned URLs (verified in cloudflare-clients tests)
 */

import {
  createR2SigningClientFromEnv,
  type R2SigningClient,
} from '@codex/cloudflare-clients';
import { ContentService, MediaItemService } from '@codex/content';
import {
  content,
  courseStages,
  courses,
  courseTierAccess,
  entitlements,
  organizationFollowers,
  organizationMemberships,
  organizations,
  purchases,
  stagePractices,
  stripeConnectAccounts,
  subscriptions,
  subscriptionTiers,
} from '@codex/database/schema';
import type { PurchaseService } from '@codex/purchase';
import { ForbiddenError } from '@codex/service-errors';
import {
  createTestConnectAccountInput,
  createTestSubscriptionInput,
  createTestTierInput,
  createUniqueSlug,
  type Database,
  gateContentFromTier,
  gateContentToTiers,
  seedPurchaseWithAccess,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { getOriginalKey } from '@codex/transcoding';
import { eq } from 'drizzle-orm';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  type Mock,
  vi,
} from 'vitest';
import { AccessDeniedError } from '../errors';
import { ContentAccessService } from '../services/ContentAccessService';

// Uses workflow-level Neon branch in CI, LOCAL_PROXY locally

describe('ContentAccessService Integration', () => {
  let db: Database;
  let accessService: ContentAccessService;
  let contentService: ContentService;
  let mediaService: MediaItemService;
  let r2Client: R2SigningClient;
  let mockPurchaseService: {
    verifyPurchase: Mock<
      (contentId: string, customerId: string) => Promise<boolean>
    >;
  };
  let userId: string;
  let otherUserId: string;
  let organizationId: string;

  beforeAll(async () => {
    db = setupTestDatabase();
    const config = { db, environment: 'test' };

    contentService = new ContentService(config);
    mediaService = new MediaItemService(config);

    // Use real R2 signing client with test bucket credentials
    r2Client = createR2SigningClientFromEnv();

    // Mock PurchaseService
    mockPurchaseService = {
      verifyPurchase: vi.fn(),
    };

    accessService = new ContentAccessService({
      db,
      environment: 'test',
      r2: r2Client,
      purchaseService: mockPurchaseService as unknown as PurchaseService,
      // WP-14: getStreamingUrl now returns a master-playlist PROXY URL on this
      // origin (signed with hlsTokenSecret) rather than a direct presigned
      // master URL.
      contentApiBaseUrl: 'https://api.revelations.studio',
      hlsTokenSecret: 'test-worker-shared-secret',
    });

    const userIds = await seedTestUsers(db, 2);
    [userId, otherUserId] = userIds;

    // ContentService.publish now gates monetised content (paid w/ price>0 or
    // subscribers) behind a payout-ready Stripe Connect account for the
    // publishing creator. `userId` is the creator for every monetised publish
    // in this suite, so seed one READY account here (keyed by userId; the
    // uq_stripe_connect_user unique constraint means at most one per user).
    await db
      .insert(stripeConnectAccounts)
      .values(createTestConnectAccountInput(null, userId))
      .onConflictDoNothing();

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

    // `userId` files every org item in this suite, so it is on the team
    // (Codex-ocal6): the service refuses org content from a non-member.
    await db.insert(organizationMemberships).values({
      userId,
      organizationId,
      role: 'creator',
      status: 'active',
    });
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  /**
   * The test org's owner. An organisation has exactly one active owner
   * (`uq_org_memberships_one_active_owner`, Codex-2hxff.2), so every test
   * that needs one shares it: created on first use, reused after.
   */
  async function testOrgOwner(): Promise<string> {
    const existing = await db.query.organizationMemberships.findFirst({
      where: (m, { and, eq }) =>
        and(
          eq(m.organizationId, organizationId),
          eq(m.role, 'owner'),
          eq(m.status, 'active')
        ),
    });
    if (existing) return existing.userId;
    const [ownerUserId] = await seedTestUsers(db, 1);
    await db.insert(organizationMemberships).values({
      userId: ownerUserId,
      organizationId,
      role: 'owner',
      status: 'active',
    });
    return ownerUserId;
  }

  describe('getStreamingUrl', () => {
    it('should return streaming URL for free content without purchase', async () => {
      // Reset mock before test
      mockPurchaseService.verifyPurchase.mockClear();

      // Create media and content
      const media = await mediaService.create(
        {
          title: 'Free Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          r2Key: getOriginalKey(userId, crypto.randomUUID(), 'free-video.mp4'),
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/free-video/master.m3u8',
          thumbnailKey: 'thumbnails/free-video.jpg',
          durationSeconds: 120,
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

      // Any user should be able to stream free content
      const result = await accessService.getStreamingUrl(otherUserId, {
        contentId: freeContent.id,
        expirySeconds: 3600,
      });

      // Verify real presigned URL structure
      expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
      expect(result.streamingUrl).toContain('token=');
      expect(result.contentType).toBe('video');
      expect(result.expiresAt).toBeInstanceOf(Date);

      // Verify PurchaseService was NOT called for free content
      expect(mockPurchaseService.verifyPurchase).not.toHaveBeenCalled();
    });

    it('should return streaming URL for paid content with purchase', async () => {
      // Reset mock before test
      mockPurchaseService.verifyPurchase.mockClear();

      // Create media and paid content
      const media = await mediaService.create(
        {
          title: 'Premium Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          r2Key: getOriginalKey(
            userId,
            crypto.randomUUID(),
            'premium-video.mp4'
          ),
          fileSizeBytes: 1024 * 1024 * 100,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/premium-video/master.m3u8',
          thumbnailKey: 'thumbnails/premium-video.jpg',
          durationSeconds: 600,
        },
        userId
      );

      const paidContent = await contentService.create(
        {
          organizationId,
          title: 'Premium Course',
          slug: createUniqueSlug('premium-course'),
          contentType: 'video',
          mediaItemId: media.id,
          isPurchasable: true,
          priceCents: 1999, // $19.99
          tags: [],
        },
        userId
      );

      await contentService.publish(paidContent.id, userId);

      // Mock: User HAS purchased this content
      mockPurchaseService.verifyPurchase.mockResolvedValue(true);

      // User with purchase should be able to stream
      const result = await accessService.getStreamingUrl(otherUserId, {
        contentId: paidContent.id,
        expirySeconds: 3600,
      });

      expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
      expect(result.contentType).toBe('video');

      // Verify PurchaseService was called
      expect(mockPurchaseService.verifyPurchase).toHaveBeenCalledWith(
        paidContent.id,
        otherUserId
      );
      expect(mockPurchaseService.verifyPurchase).toHaveBeenCalledTimes(1);
    });

    it('should throw ACCESS_DENIED for paid content without purchase', async () => {
      // Reset mock before test
      mockPurchaseService.verifyPurchase.mockClear();

      // Create media and paid content
      const media = await mediaService.create(
        {
          title: 'Exclusive Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          r2Key: getOriginalKey(
            userId,
            crypto.randomUUID(),
            'exclusive-video.mp4'
          ),
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/exclusive/master.m3u8',
          thumbnailKey: 'thumbnails/exclusive.jpg',
          durationSeconds: 300,
        },
        userId
      );

      const exclusiveContent = await contentService.create(
        {
          organizationId,
          title: 'Exclusive Content',
          slug: createUniqueSlug('exclusive'),
          contentType: 'video',
          mediaItemId: media.id,
          isPurchasable: true,
          priceCents: 4999, // $49.99
          tags: [],
        },
        userId
      );

      await contentService.publish(exclusiveContent.id, userId);

      // Mock: User has NOT purchased this content
      mockPurchaseService.verifyPurchase.mockResolvedValue(false);

      // User without access should be denied
      await expect(
        accessService.getStreamingUrl(otherUserId, {
          contentId: exclusiveContent.id,
          expirySeconds: 3600,
        })
      ).rejects.toThrow(AccessDeniedError);

      // Verify PurchaseService was called
      expect(mockPurchaseService.verifyPurchase).toHaveBeenCalledWith(
        exclusiveContent.id,
        otherUserId
      );
      expect(mockPurchaseService.verifyPurchase).toHaveBeenCalledTimes(1);
    });

    it('should grant access to org paid content for management members (fallback)', async () => {
      // Reset mock before test
      mockPurchaseService.verifyPurchase.mockClear();

      // Create media and paid org content
      const media = await mediaService.create(
        {
          title: 'Org Premium Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          r2Key: getOriginalKey(userId, crypto.randomUUID(), 'org-premium.mp4'),
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/org-premium/master.m3u8',
          thumbnailKey: 'thumbnails/org-premium.jpg',
          durationSeconds: 300,
        },
        userId
      );

      const orgPaidContent = await contentService.create(
        {
          organizationId, // Belongs to organization
          title: 'Org Exclusive Content',
          slug: createUniqueSlug('org-exclusive'),
          contentType: 'video',
          mediaItemId: media.id,
          isPurchasable: true,
          priceCents: 2999, // $29.99
          tags: [],
        },
        userId
      );

      await contentService.publish(orgPaidContent.id, userId);

      // Mock: User has NOT purchased this content
      mockPurchaseService.verifyPurchase.mockResolvedValue(false);

      // Create org membership for otherUserId with a management role (creator).
      // Per the members→team rename (commits f585f835, 8b40f190) the paid-content
      // fallback is restricted to owner/admin/creator — regular 'member' and
      // 'subscriber' roles must purchase or subscribe.
      await db.insert(organizationMemberships).values({
        userId: otherUserId,
        organizationId,
        role: 'creator',
        status: 'active',
      });

      // User should be able to stream via management-membership fallback
      const result = await accessService.getStreamingUrl(otherUserId, {
        contentId: orgPaidContent.id,
        expirySeconds: 3600,
      });

      expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
      expect(result.contentType).toBe('video');

      // Verify PurchaseService was called first (then fallback to org membership)
      expect(mockPurchaseService.verifyPurchase).toHaveBeenCalledWith(
        orgPaidContent.id,
        otherUserId
      );
      expect(mockPurchaseService.verifyPurchase).toHaveBeenCalledTimes(1);
    });

    it('still DENIES streaming an unpublished item to its own creator (Codex-p3m5j)', async () => {
      const media = await mediaService.create(
        {
          title: 'Draft Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          r2Key: getOriginalKey(userId, crypto.randomUUID(), 'draft-video.mp4'),
          fileSizeBytes: 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/draft/master.m3u8',
          thumbnailKey: 'thumbnails/draft.jpg',
          durationSeconds: 60,
        },
        userId
      );

      const draftContent = await contentService.create(
        {
          organizationId,
          title: 'Draft Content',
          slug: createUniqueSlug('draft'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 0,
          tags: [],
        },
        userId
      );

      // Don't publish - stays in draft.
      //
      // This used to assert 'Content not found'. Codex-p3m5j stopped filtering
      // unpublished rows at fetch time so a one-off BUYER keeps playback after
      // the item is withdrawn; publication is now a rule applied to whatever
      // the access branches decided. The caller here is the draft's own
      // CREATOR, i.e. a *_management arm, and those deliberately do NOT survive
      // unpublication — so the OUTCOME is unchanged (staff still cannot stream
      // a draft through this path; they preview in the studio). Only the SHAPE
      // moved: denied, not missing. What must never happen is that it SUCCEEDS,
      // so that is what this asserts.
      await expect(
        accessService.getStreamingUrl(userId, {
          contentId: draftContent.id,
          expirySeconds: 3600,
        })
      ).rejects.toThrow('User does not have access to this content');
    });
  });

  describe('getHlsMasterPlaylist / getHlsVariantPlaylist (WP-14)', () => {
    // These exercise the read+rewrite path with a STUBBED R2 signer — they do
    // not touch the DB (auth is token-verified at the route, not re-checked
    // here) so we inject canned playlist bytes via getObjectText.
    const CREATOR = 'creator_wp14';
    const MEDIA = '33333333-3333-4333-8333-333333333333';
    const CONTENT = '44444444-4444-4444-8444-444444444444';

    const makeService = (objects: Record<string, string | null>) =>
      new ContentAccessService({
        db,
        environment: 'test',
        purchaseService: mockPurchaseService as unknown as PurchaseService,
        contentApiBaseUrl: 'https://api.revelations.studio',
        hlsTokenSecret: 'test-worker-shared-secret',
        r2: {
          async generateSignedUrl(key: string) {
            return `https://r2.cloudflarestorage.com/${key}?X-Amz-Signature=stub`;
          },
          async getObjectText(key: string) {
            return objects[key] ?? null;
          },
        },
      });

    it('rewrites master variant URIs to proxy URLs carrying the token', async () => {
      const masterKey = `${CREATOR}/hls/${MEDIA}/master.m3u8`;
      const svc = makeService({
        [masterKey]:
          '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=5000000\n1080p/index.m3u8\n',
      });

      const out = await svc.getHlsMasterPlaylist({
        contentId: CONTENT,
        creatorId: CREATOR,
        mediaId: MEDIA,
        token: 'abc.def',
      });

      expect(out).toContain(
        `https://api.revelations.studio/api/access/content/${CONTENT}/hls/1080p/index.m3u8?token=abc.def`
      );
    });

    it('returns null when the master object is absent', async () => {
      const svc = makeService({});
      const out = await svc.getHlsMasterPlaylist({
        contentId: CONTENT,
        creatorId: CREATOR,
        mediaId: MEDIA,
        token: 'abc.def',
      });
      expect(out).toBeNull();
    });

    it('rewrites variant segment URIs to presigned R2 URLs', async () => {
      const variantKey = `${CREATOR}/hls/${MEDIA}/1080p/index.m3u8`;
      const svc = makeService({
        [variantKey]: '#EXTM3U\n#EXTINF:6.0,\nsegment_000.ts\n#EXT-X-ENDLIST\n',
      });

      const out = await svc.getHlsVariantPlaylist({
        creatorId: CREATOR,
        mediaId: MEDIA,
        variant: '1080p',
        expirySeconds: 600,
      });

      expect(out).toContain(
        `https://r2.cloudflarestorage.com/${CREATOR}/hls/${MEDIA}/1080p/segment_000.ts?X-Amz-Signature=stub`
      );
    });

    it('returns null when the variant object is absent', async () => {
      const svc = makeService({});
      const out = await svc.getHlsVariantPlaylist({
        creatorId: CREATOR,
        mediaId: MEDIA,
        variant: '720p',
        expirySeconds: 600,
      });
      expect(out).toBeNull();
    });
  });

  describe('savePlaybackProgress', () => {
    it('should save new playback progress', async () => {
      const media = await mediaService.create(
        {
          title: 'Progress Test Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          r2Key: getOriginalKey(
            userId,
            crypto.randomUUID(),
            'progress-test.mp4'
          ),
          fileSizeBytes: 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/progress-test/master.m3u8',
          thumbnailKey: 'thumbnails/progress-test.jpg',
          durationSeconds: 600,
        },
        userId
      );

      const testContent = await contentService.create(
        {
          organizationId,
          title: 'Progress Test',
          slug: createUniqueSlug('progress-test'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 0,
          tags: [],
        },
        userId
      );

      await contentService.publish(testContent.id, userId);

      // Save progress
      await accessService.savePlaybackProgress(userId, {
        contentId: testContent.id,
        positionSeconds: 120,
        durationSeconds: 600,
        completed: false,
      });

      // Verify progress was saved
      const progress = await accessService.getPlaybackProgress(userId, {
        contentId: testContent.id,
      });

      expect(progress).not.toBeNull();
      expect(progress?.positionSeconds).toBe(120);
      expect(progress?.durationSeconds).toBe(600);
      expect(progress?.completed).toBe(false);
    });

    it('should update existing playback progress (upsert)', async () => {
      const media = await mediaService.create(
        {
          title: 'Upsert Test Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          r2Key: getOriginalKey(userId, crypto.randomUUID(), 'upsert-test.mp4'),
          fileSizeBytes: 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/upsert-test/master.m3u8',
          thumbnailKey: 'thumbnails/upsert-test.jpg',
          durationSeconds: 300,
        },
        userId
      );

      const testContent = await contentService.create(
        {
          organizationId,
          title: 'Upsert Test',
          slug: createUniqueSlug('upsert-test'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 0,
          tags: [],
        },
        userId
      );

      await contentService.publish(testContent.id, userId);

      // Save initial progress
      await accessService.savePlaybackProgress(userId, {
        contentId: testContent.id,
        positionSeconds: 50,
        durationSeconds: 300,
        completed: false,
      });

      // Update progress
      await accessService.savePlaybackProgress(userId, {
        contentId: testContent.id,
        positionSeconds: 150,
        durationSeconds: 300,
        completed: false,
      });

      const progress = await accessService.getPlaybackProgress(userId, {
        contentId: testContent.id,
      });

      expect(progress?.positionSeconds).toBe(150);
    });

    it('should auto-complete when progress >= 95%', async () => {
      const media = await mediaService.create(
        {
          title: 'Completion Test Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          r2Key: getOriginalKey(
            userId,
            crypto.randomUUID(),
            'completion-test.mp4'
          ),
          fileSizeBytes: 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/completion-test/master.m3u8',
          thumbnailKey: 'thumbnails/completion-test.jpg',
          durationSeconds: 100,
        },
        userId
      );

      const testContent = await contentService.create(
        {
          organizationId,
          title: 'Completion Test',
          slug: createUniqueSlug('completion-test'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 0,
          tags: [],
        },
        userId
      );

      await contentService.publish(testContent.id, userId);

      // Save progress at 96%
      await accessService.savePlaybackProgress(userId, {
        contentId: testContent.id,
        positionSeconds: 96,
        durationSeconds: 100,
        completed: false,
      });

      const progress = await accessService.getPlaybackProgress(userId, {
        contentId: testContent.id,
      });

      expect(progress?.completed).toBe(true);
    });
  });

  describe('getPlaybackProgress', () => {
    it('should return null for content with no progress', async () => {
      const media = await mediaService.create(
        {
          title: 'No Progress Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          r2Key: getOriginalKey(userId, crypto.randomUUID(), 'no-progress.mp4'),
          fileSizeBytes: 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/no-progress/master.m3u8',
          thumbnailKey: 'thumbnails/no-progress.jpg',
          durationSeconds: 200,
        },
        userId
      );

      const testContent = await contentService.create(
        {
          organizationId,
          title: 'No Progress',
          slug: createUniqueSlug('no-progress'),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 0,
          tags: [],
        },
        userId
      );

      await contentService.publish(testContent.id, userId);

      const progress = await accessService.getPlaybackProgress(userId, {
        contentId: testContent.id,
      });

      expect(progress).toBeNull();
    });
  });

  describe('listUserLibrary', () => {
    it('should return empty list for user with no purchases', async () => {
      // Create a fresh user with no purchases
      const userIds = await seedTestUsers(db, 1);
      const freshUserId = userIds[0];

      const result = await accessService.listUserLibrary(freshUserId, {
        page: 1,
        limit: 20,
        filter: 'all',
        sortBy: 'recent',
        contentType: 'all',
        accessType: 'all',
        search: '',
      });

      expect(result.items).toHaveLength(0);
      expect(result.pagination.total).toBe(0);
    });

    it('should return purchased content with progress', async () => {
      // Create content
      const media = await mediaService.create(
        {
          title: 'Library Test Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          r2Key: getOriginalKey(
            userId,
            crypto.randomUUID(),
            'library-test.mp4'
          ),
          fileSizeBytes: 1024 * 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: 'hls/library-test/master.m3u8',
          thumbnailKey: 'thumbnails/library-test.jpg',
          durationSeconds: 600,
        },
        userId
      );

      const libraryContent = await contentService.create(
        {
          organizationId,
          title: 'Library Test Content',
          slug: createUniqueSlug('library-test'),
          contentType: 'video',
          mediaItemId: media.id,
          isPurchasable: true,
          priceCents: 999,
          tags: [],
        },
        userId
      );

      await contentService.publish(libraryContent.id, userId);

      // Seed purchase + matching contentAccess row atomically.
      await seedPurchaseWithAccess(db, {
        customerId: otherUserId,
        contentId: libraryContent.id,
        organizationId,
        amountPaidCents: 999,
      });

      // Mirror the purchase at the mocked PurchaseService boundary so
      // hasContentAccess() (which calls verifyPurchase, not the DB) sees
      // the purchaser as having access for savePlaybackProgress.
      mockPurchaseService.verifyPurchase.mockResolvedValue(true);

      // Add some progress
      await accessService.savePlaybackProgress(otherUserId, {
        contentId: libraryContent.id,
        positionSeconds: 300,
        durationSeconds: 600,
        completed: false,
      });

      // List library
      const result = await accessService.listUserLibrary(otherUserId, {
        page: 1,
        limit: 20,
        filter: 'all',
        sortBy: 'recent',
        contentType: 'all',
        accessType: 'all',
        search: '',
      });

      expect(result.items.length).toBeGreaterThan(0);

      const item = result.items.find((i) => i.content.id === libraryContent.id);
      expect(item).toBeDefined();
      expect(item?.content.title).toBe('Library Test Content');
      // Regression guard for cross-org library bleed (Codex-q3zuf): the
      // server payload MUST include organizationId so the client can
      // filter by org on subdomain library pages. organizationSlug alone
      // was nullable and allowed null-org entries to slip through.
      expect(item?.content.organizationId).toBe(organizationId);
      expect(item?.purchase?.priceCents).toBe(999);
      expect(item?.progress?.positionSeconds).toBe(300);
      expect(item?.progress?.percentComplete).toBe(50);
    });

    it('should filter by in-progress content', async () => {
      // Create multiple content items
      const userIds = await seedTestUsers(db, 1);
      const testUserId = userIds[0];

      const media1 = await mediaService.create(
        {
          title: 'In Progress Video',
          mediaType: 'video',
          mimeType: 'video/mp4',
          r2Key: getOriginalKey(userId, crypto.randomUUID(), 'in-progress.mp4'),
          fileSizeBytes: 1024,
        },
        userId
      );

      await mediaService.markAsReady(
        media1.id,
        {
          hlsMasterPlaylistKey: 'hls/in-progress/master.m3u8',
          thumbnailKey: 'thumbnails/in-progress.jpg',
          durationSeconds: 100,
        },
        userId
      );

      const content1 = await contentService.create(
        {
          organizationId,
          title: 'In Progress Content',
          slug: createUniqueSlug('in-progress'),
          contentType: 'video',
          mediaItemId: media1.id,
          isPurchasable: true,
          priceCents: 500,
          tags: [],
        },
        userId
      );

      await contentService.publish(content1.id, userId);

      // Seed purchase + matching contentAccess row atomically.
      await seedPurchaseWithAccess(db, {
        customerId: testUserId,
        contentId: content1.id,
        organizationId,
        amountPaidCents: 500,
      });

      // Mirror the purchase at the mocked PurchaseService boundary so
      // hasContentAccess() sees the purchaser as having access.
      mockPurchaseService.verifyPurchase.mockResolvedValue(true);

      await accessService.savePlaybackProgress(testUserId, {
        contentId: content1.id,
        positionSeconds: 50,
        durationSeconds: 100,
        completed: false,
      });

      // Filter for in-progress
      const result = await accessService.listUserLibrary(testUserId, {
        page: 1,
        limit: 20,
        filter: 'in_progress',
        sortBy: 'recent',
        contentType: 'all',
        accessType: 'all',
        search: '',
      });

      expect(
        result.items.every((item) => item.progress && !item.progress.completed)
      ).toBe(true);
    });

    // ── Subscription coverage ────────────────────────────────────────────
    // The library `querySubscription` must surface everything a subscription
    // grants the user access to — not only `accessType='subscribers'` items
    // but also tier-gated paid content. Otherwise a subscriber can stream a
    // paid piece (getStreamingUrl grants it) yet never see it in their
    // library.
    describe('Subscription library coverage', () => {
      /** Seed an org, a tier, and an active subscriber. */
      async function seedOrgWithTierAndSubscriber() {
        const [creatorUserId, subscriberUserId] = await seedTestUsers(db, 2);

        const [subOrg] = await db
          .insert(organizations)
          .values({
            name: 'Sub Library Test Org',
            slug: createUniqueSlug('sub-library-org'),
          })
          .returning();
        if (!subOrg) throw new Error('Failed to create subscription org');
        // The creator files this org's items, so they are on its team
        // (Codex-ocal6).
        await db.insert(organizationMemberships).values({
          userId: creatorUserId,
          organizationId: subOrg.id,
          role: 'creator',
          status: 'active',
        });

        const [tier] = await db
          .insert(subscriptionTiers)
          .values(
            createTestTierInput(subOrg.id, {
              name: 'Library Test Tier',
              sortOrder: 1,
            })
          )
          .returning();
        if (!tier) throw new Error('Failed to create tier');

        await db
          .insert(subscriptions)
          .values(
            createTestSubscriptionInput(subscriberUserId, subOrg.id, tier.id)
          );

        return {
          creatorUserId,
          subscriberUserId,
          orgId: subOrg.id,
          tierId: tier.id,
        };
      }

      /** Publish a content row and override the access-policy flags. */
      async function createSubscriberContent(
        creator: string,
        orgId: string,
        opts: {
          slugPrefix: string;
          accessType: 'subscribers' | 'paid';
          minimumTierId: string | null;
          priceCents: number;
        }
      ) {
        const media = await mediaService.create(
          {
            title: `${opts.slugPrefix} Video`,
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              creator,
              crypto.randomUUID(),
              `${opts.slugPrefix}.mp4`
            ),
            fileSizeBytes: 1024,
          },
          creator
        );
        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: `hls/${opts.slugPrefix}/master.m3u8`,
            thumbnailKey: `thumbnails/${opts.slugPrefix}.jpg`,
            durationSeconds: 120,
          },
          creator
        );
        // contentService.create's Zod schema couples the access-policy flags
        // + priceCents. We always insert as free to clear the schema (no
        // price) and then patch the row directly to the target flag set —
        // mirroring the Team Access helper further down this file. The helper
        // signature still speaks in the legacy access-KIND (accessType) +
        // minimumTierId; we translate to flags here at the write boundary.
        const item = await contentService.create(
          {
            organizationId: orgId,
            title: `${opts.slugPrefix} Content`,
            slug: createUniqueSlug(opts.slugPrefix),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          creator
        );
        await contentService.publish(item.id, creator);

        await db
          .update(content)
          .set({
            isFree: false,
            isPurchasable: opts.accessType === 'paid',
            priceCents: opts.accessType === 'paid' ? opts.priceCents : null,
            isTierGated: opts.minimumTierId != null,
            isFollowerGated: false,
            isTeamOnly: false,
          })
          .where(eq(content.id, item.id));
        // The old "this tier and above", as the migration backfilled it.
        if (opts.minimumTierId != null) {
          await gateContentFromTier(db, {
            contentId: item.id,
            organizationId: orgId,
            fromTierId: opts.minimumTierId,
          });
        }

        return item;
      }

      it('includes accessType=subscribers content (regression)', async () => {
        const { creatorUserId, subscriberUserId, orgId, tierId } =
          await seedOrgWithTierAndSubscriber();

        // Subscriber gating is always a concrete tier in the flag model — use
        // the seeded tier the subscriber holds so any active subscriber sees it.
        const item = await createSubscriberContent(creatorUserId, orgId, {
          slugPrefix: 'sub-only',
          accessType: 'subscribers',
          minimumTierId: tierId,
          priceCents: 0,
        });

        const result = await accessService.listUserLibrary(subscriberUserId, {
          page: 1,
          limit: 20,
          filter: 'all',
          sortBy: 'recent',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        expect(result.items.some((i) => i.content.id === item.id)).toBe(true);
      });

      it('includes subscription content while a failed renewal is retried (past_due, Codex-2hxff.10)', async () => {
        const { creatorUserId, subscriberUserId, orgId, tierId } =
          await seedOrgWithTierAndSubscriber();
        const item = await createSubscriberContent(creatorUserId, orgId, {
          slugPrefix: 'sub-past-due',
          accessType: 'subscribers',
          minimumTierId: tierId,
          priceCents: 0,
        });
        await db
          .update(subscriptions)
          .set({ status: 'past_due' })
          .where(eq(subscriptions.userId, subscriberUserId));

        const result = await accessService.listUserLibrary(subscriberUserId, {
          page: 1,
          limit: 20,
          filter: 'all',
          sortBy: 'recent',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        expect(result.items.some((i) => i.content.id === item.id)).toBe(true);
      });

      it('excludes subscription content while the subscription is disputed (Codex-2hxff.9)', async () => {
        const { creatorUserId, subscriberUserId, orgId, tierId } =
          await seedOrgWithTierAndSubscriber();
        const item = await createSubscriberContent(creatorUserId, orgId, {
          slugPrefix: 'sub-disputed',
          accessType: 'subscribers',
          minimumTierId: tierId,
          priceCents: 0,
        });
        await db
          .update(subscriptions)
          .set({ disputedAt: new Date() })
          .where(eq(subscriptions.userId, subscriberUserId));

        const result = await accessService.listUserLibrary(subscriberUserId, {
          page: 1,
          limit: 20,
          filter: 'all',
          sortBy: 'recent',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        expect(result.items.some((i) => i.content.id === item.id)).toBe(false);
      });

      it('a disputed subscriber, not a follower, no longer sees followers-only content in the library (Codex-2hxff.9)', async () => {
        const { creatorUserId, subscriberUserId, orgId } =
          await seedOrgWithTierAndSubscriber();
        const item = await createSubscriberContent(creatorUserId, orgId, {
          slugPrefix: 'followers-disputed',
          accessType: 'subscribers',
          minimumTierId: null,
          priceCents: 0,
        });
        await db
          .update(content)
          .set({ isFollowerGated: true })
          .where(eq(content.id, item.id));
        const listed = async () =>
          (
            await accessService.listUserLibrary(subscriberUserId, {
              page: 1,
              limit: 20,
              filter: 'all',
              sortBy: 'recent',
              contentType: 'all',
              accessType: 'all',
              search: '',
            })
          ).items.some((i) => i.content.id === item.id);
        // A subscription counts as following (Codex-xybr3).
        expect(await listed()).toBe(true);

        await db
          .update(subscriptions)
          .set({ disputedAt: new Date() })
          .where(eq(subscriptions.userId, subscriberUserId));

        expect(await listed()).toBe(false);
      });

      it('a past_due subscriber, not a follower, still sees followers-only content; a cancelled one does not (Codex-2hxff.10)', async () => {
        const { creatorUserId, subscriberUserId, orgId } =
          await seedOrgWithTierAndSubscriber();
        const item = await createSubscriberContent(creatorUserId, orgId, {
          slugPrefix: 'followers-past-due',
          accessType: 'subscribers',
          minimumTierId: null,
          priceCents: 0,
        });
        await db
          .update(content)
          .set({ isFollowerGated: true })
          .where(eq(content.id, item.id));
        const listed = async () =>
          (
            await accessService.listUserLibrary(subscriberUserId, {
              page: 1,
              limit: 20,
              filter: 'all',
              sortBy: 'recent',
              contentType: 'all',
              accessType: 'all',
              search: '',
            })
          ).items.some((i) => i.content.id === item.id);
        const setStatus = (status: 'past_due' | 'cancelled') =>
          db
            .update(subscriptions)
            .set({ status })
            .where(eq(subscriptions.userId, subscriberUserId));

        await setStatus('past_due');
        expect(await listed()).toBe(true);

        await setStatus('cancelled');
        expect(await listed()).toBe(false);
      });

      it('includes tier-gated paid content (accessType=paid + minimumTierId)', async () => {
        const { creatorUserId, subscriberUserId, orgId, tierId } =
          await seedOrgWithTierAndSubscriber();

        const item = await createSubscriberContent(creatorUserId, orgId, {
          slugPrefix: 'paid-tier-gated',
          accessType: 'paid',
          minimumTierId: tierId,
          priceCents: 999,
        });

        const result = await accessService.listUserLibrary(subscriberUserId, {
          page: 1,
          limit: 20,
          filter: 'all',
          sortBy: 'recent',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        expect(result.items.some((i) => i.content.id === item.id)).toBe(true);
      });

      it('excludes paid content WITHOUT a minimumTierId (purchase-only)', async () => {
        const { creatorUserId, subscriberUserId, orgId } =
          await seedOrgWithTierAndSubscriber();

        const item = await createSubscriberContent(creatorUserId, orgId, {
          slugPrefix: 'paid-no-tier',
          accessType: 'paid',
          minimumTierId: null,
          priceCents: 999,
        });

        const result = await accessService.listUserLibrary(subscriberUserId, {
          page: 1,
          limit: 20,
          filter: 'all',
          sortBy: 'recent',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        expect(result.items.some((i) => i.content.id === item.id)).toBe(false);
      });

      it('does not duplicate a purchased item that is also subscription-accessible', async () => {
        const { creatorUserId, subscriberUserId, orgId, tierId } =
          await seedOrgWithTierAndSubscriber();

        const item = await createSubscriberContent(creatorUserId, orgId, {
          slugPrefix: 'paid-dedup',
          accessType: 'paid',
          minimumTierId: tierId,
          priceCents: 999,
        });

        // User both purchased AND subscribed.
        await seedPurchaseWithAccess(db, {
          customerId: subscriberUserId,
          contentId: item.id,
          organizationId: orgId,
          amountPaidCents: 999,
        });

        const result = await accessService.listUserLibrary(subscriberUserId, {
          page: 1,
          limit: 20,
          filter: 'all',
          sortBy: 'recent',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        const matches = result.items.filter((i) => i.content.id === item.id);
        expect(matches).toHaveLength(1);
        expect(matches[0]!.accessType).toBe('purchased');
      });

      it('excludes an item with a PENDING purchase from the subscription arm (race-window dedup)', async () => {
        // Regression: after 1b6f14a0 (broadening querySubscription to include
        // `accessType='paid' + minimumTierId IS NOT NULL` content) the dedup
        // subquery that filtered out "already purchased" content only
        // matched `status='completed'`. A pending purchase — created by the
        // client-initiated Stripe checkout but not yet finalised by the
        // `checkout.session.completed` webhook — would therefore leak into
        // the subscription arm and show up in the library tagged
        // `accessType='subscription'` instead of hiding until the webhook
        // finalised it. The fix (this test's contract) is to dedup against
        // both `completed` AND `pending` statuses.
        const { creatorUserId, subscriberUserId, orgId, tierId } =
          await seedOrgWithTierAndSubscriber();

        const item = await createSubscriberContent(creatorUserId, orgId, {
          slugPrefix: 'paid-pending-dedup',
          accessType: 'paid',
          minimumTierId: tierId,
          priceCents: 999,
        });

        // Insert a purchase in the `pending` state — webhook hasn't landed
        // yet. Bypasses seedPurchaseWithAccess because that helper creates a
        // completed purchase + contentAccess row.
        await db.insert(purchases).values({
          customerId: subscriberUserId,
          contentId: item.id,
          organizationId: orgId,
          amountPaidCents: 999,
          platformFeeCents: 100,
          organizationFeeCents: 135,
          creatorPayoutCents: 764,
          currency: 'GBP',
          status: 'pending',
          stripePaymentIntentId: `pi_pending_${Date.now()}`,
        });

        const result = await accessService.listUserLibrary(subscriberUserId, {
          page: 1,
          limit: 20,
          filter: 'all',
          sortBy: 'recent',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        // Pending purchase is neither in purchased (requires completed) nor
        // subscription (now deduped by pending) — the item shouldn't leak
        // into the library under the wrong tag. Once the webhook lands and
        // flips status to completed, the purchased arm surfaces it.
        const matches = result.items.filter((i) => i.content.id === item.id);
        expect(matches).toHaveLength(0);
      });
    });
  });

  describe('Edge Cases and Boundary Conditions', () => {
    describe('Progress Tracking Edge Cases', () => {
      it('should handle progress at exactly 95.0%', async () => {
        const media = await mediaService.create(
          {
            title: 'Exact 95% Test',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(userId, crypto.randomUUID(), 'exact-95.mp4'),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/exact-95/master.m3u8',
            thumbnailKey: 'thumbnails/exact-95.jpg',
            durationSeconds: 100,
          },
          userId
        );

        const testContent = await contentService.create(
          {
            organizationId,
            title: 'Exact 95% Boundary',
            slug: createUniqueSlug('exact-95'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );

        await contentService.publish(testContent.id, userId);

        // Save progress at exactly 95.0%
        await accessService.savePlaybackProgress(userId, {
          contentId: testContent.id,
          positionSeconds: 95,
          durationSeconds: 100,
          completed: false,
        });

        const progress = await accessService.getPlaybackProgress(userId, {
          contentId: testContent.id,
        });

        // At exactly 95%, should be auto-completed
        expect(progress?.completed).toBe(true);
        expect(progress?.positionSeconds).toBe(95);
      });

      it('should handle progress at 94.9% (just below threshold)', async () => {
        const media = await mediaService.create(
          {
            title: 'Below 95% Test',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(userId, crypto.randomUUID(), 'below-95.mp4'),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/below-95/master.m3u8',
            thumbnailKey: 'thumbnails/below-95.jpg',
            durationSeconds: 1000,
          },
          userId
        );

        const testContent = await contentService.create(
          {
            organizationId,
            title: 'Below 95% Boundary',
            slug: createUniqueSlug('below-95'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );

        await contentService.publish(testContent.id, userId);

        // Save progress at 94.9%
        await accessService.savePlaybackProgress(userId, {
          contentId: testContent.id,
          positionSeconds: 949,
          durationSeconds: 1000,
          completed: false,
        });

        const progress = await accessService.getPlaybackProgress(userId, {
          contentId: testContent.id,
        });

        // Below 95%, should NOT be auto-completed
        expect(progress?.completed).toBe(false);
        expect(progress?.positionSeconds).toBe(949);
      });

      it('should handle zero duration seconds', async () => {
        const media = await mediaService.create(
          {
            title: 'Zero Duration Test',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              'zero-duration.mp4'
            ),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/zero-duration/master.m3u8',
            thumbnailKey: 'thumbnails/zero-duration.jpg',
            durationSeconds: 0,
          },
          userId
        );

        const testContent = await contentService.create(
          {
            organizationId,
            title: 'Zero Duration',
            slug: createUniqueSlug('zero-duration'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );

        await contentService.publish(testContent.id, userId);

        // Save progress with 0 duration
        await accessService.savePlaybackProgress(userId, {
          contentId: testContent.id,
          positionSeconds: 0,
          durationSeconds: 0,
          completed: false,
        });

        const progress = await accessService.getPlaybackProgress(userId, {
          contentId: testContent.id,
        });

        expect(progress).not.toBeNull();
        expect(progress?.positionSeconds).toBe(0);
        expect(progress?.durationSeconds).toBe(0);
      });

      it('should handle position > duration', async () => {
        const media = await mediaService.create(
          {
            title: 'Position Overflow Test',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(userId, crypto.randomUUID(), 'overflow.mp4'),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/overflow/master.m3u8',
            thumbnailKey: 'thumbnails/overflow.jpg',
            durationSeconds: 100,
          },
          userId
        );

        const testContent = await contentService.create(
          {
            organizationId,
            title: 'Position Overflow',
            slug: createUniqueSlug('overflow'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );

        await contentService.publish(testContent.id, userId);

        // Position exceeds duration (can happen with live video or player bugs)
        await accessService.savePlaybackProgress(userId, {
          contentId: testContent.id,
          positionSeconds: 150,
          durationSeconds: 100,
          completed: false,
        });

        const progress = await accessService.getPlaybackProgress(userId, {
          contentId: testContent.id,
        });

        expect(progress).not.toBeNull();
        expect(progress?.positionSeconds).toBe(150);
        // Should be auto-completed since 150 > 95
        expect(progress?.completed).toBe(true);
      });

      it('should handle very large duration (multi-hour video)', async () => {
        const media = await mediaService.create(
          {
            title: 'Long Video Test',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              'long-video.mp4'
            ),
            fileSizeBytes: 1024 * 1024 * 1024,
          },
          userId
        );

        const longDuration = 10800; // 3 hours

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/long-video/master.m3u8',
            thumbnailKey: 'thumbnails/long-video.jpg',
            durationSeconds: longDuration,
          },
          userId
        );

        const testContent = await contentService.create(
          {
            organizationId,
            title: 'Long Duration Video',
            slug: createUniqueSlug('long-video'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );

        await contentService.publish(testContent.id, userId);

        // Save progress at halfway point
        await accessService.savePlaybackProgress(userId, {
          contentId: testContent.id,
          positionSeconds: 5400,
          durationSeconds: longDuration,
          completed: false,
        });

        const progress = await accessService.getPlaybackProgress(userId, {
          contentId: testContent.id,
        });

        expect(progress?.positionSeconds).toBe(5400);
        expect(progress?.durationSeconds).toBe(longDuration);
        expect(progress?.completed).toBe(false);
      });
    });

    describe('R2 Key Edge Cases', () => {
      it('should handle R2 keys with special characters', async () => {
        const media = await mediaService.create(
          {
            title: 'Special Chars Test',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              'test-video_with-special-chars-2024.mp4'
            ),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey:
              'hls/test-video_with-special-chars-2024/master.m3u8',
            thumbnailKey: 'thumbnails/special-chars.jpg',
            durationSeconds: 120,
          },
          userId
        );

        const testContent = await contentService.create(
          {
            organizationId,
            title: 'Special Characters',
            slug: createUniqueSlug('special-chars'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );

        await contentService.publish(testContent.id, userId);

        const result = await accessService.getStreamingUrl(userId, {
          contentId: testContent.id,
          expirySeconds: 3600,
        });

        // URL should be properly encoded
        expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
        expect(result.streamingUrl).toContain('token=');
      });

      it('should handle R2 keys with underscores and hyphens', async () => {
        const media = await mediaService.create(
          {
            title: 'Underscores and Hyphens Test',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              'test_video-with-underscores_and-hyphens.mp4'
            ),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey:
              'hls/test_video-with-underscores_and-hyphens/master.m3u8',
            thumbnailKey: 'thumbnails/underscores_hyphens.jpg',
            durationSeconds: 120,
          },
          userId
        );

        const testContent = await contentService.create(
          {
            organizationId,
            title: 'Spaces in Key',
            slug: createUniqueSlug('spaces'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );

        await contentService.publish(testContent.id, userId);

        const result = await accessService.getStreamingUrl(userId, {
          contentId: testContent.id,
          expirySeconds: 3600,
        });

        // URL should be properly URL-encoded
        expect(result.streamingUrl).toBeDefined();
        expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
      });

      it('should handle R2 keys with deep directory paths', async () => {
        const media = await mediaService.create(
          {
            title: 'Deep Path Test',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              '2024/november/videos/test.mp4'
            ),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/2024/november/videos/master.m3u8',
            thumbnailKey: 'thumbnails/deep-path.jpg',
            durationSeconds: 120,
          },
          userId
        );

        const testContent = await contentService.create(
          {
            organizationId,
            title: 'Unicode in Key',
            slug: createUniqueSlug('unicode'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );

        await contentService.publish(testContent.id, userId);

        const result = await accessService.getStreamingUrl(userId, {
          contentId: testContent.id,
          expirySeconds: 3600,
        });

        // URL should handle unicode characters
        expect(result.streamingUrl).toBeDefined();
        expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
      });
    });

    describe('Access Control Edge Cases', () => {
      it('should handle deleted content (soft delete)', async () => {
        const media = await mediaService.create(
          {
            title: 'To Be Deleted',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(userId, crypto.randomUUID(), 'to-delete.mp4'),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/to-delete/master.m3u8',
            thumbnailKey: 'thumbnails/to-delete.jpg',
            durationSeconds: 120,
          },
          userId
        );

        const testContent = await contentService.create(
          {
            organizationId,
            title: 'To Be Deleted',
            slug: createUniqueSlug('to-delete'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );

        await contentService.publish(testContent.id, userId);

        // Delete content
        await contentService.delete(testContent.id, userId);

        // Should not be accessible after deletion
        await expect(
          accessService.getStreamingUrl(userId, {
            contentId: testContent.id,
            expirySeconds: 3600,
          })
        ).rejects.toThrow('Content not found');
      });

      it('should handle content with priceCents = 0 (free)', async () => {
        // Reset mock before test
        mockPurchaseService.verifyPurchase.mockClear();

        const media = await mediaService.create(
          {
            title: 'Free Content Test',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(userId, crypto.randomUUID(), 'free.mp4'),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/free/master.m3u8',
            thumbnailKey: 'thumbnails/free.jpg',
            durationSeconds: 120,
          },
          userId
        );

        const testContent = await contentService.create(
          {
            organizationId,
            title: 'Free Content',
            slug: createUniqueSlug('free'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0, // Explicitly free
            tags: [],
          },
          userId
        );

        await contentService.publish(testContent.id, userId);

        // Should be accessible without purchase
        const result = await accessService.getStreamingUrl(otherUserId, {
          contentId: testContent.id,
          expirySeconds: 3600,
        });

        expect(result.streamingUrl).toBeDefined();

        // Verify PurchaseService was NOT called for free content
        expect(mockPurchaseService.verifyPurchase).not.toHaveBeenCalled();
      });

      it('should handle content with very high price', async () => {
        // Reset mock before test
        mockPurchaseService.verifyPurchase.mockClear();

        // Create fresh user without org membership to ensure access is denied
        const [freshUserId] = await seedTestUsers(db, 1);

        const media = await mediaService.create(
          {
            title: 'Expensive Content',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(userId, crypto.randomUUID(), 'expensive.mp4'),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/expensive/master.m3u8',
            thumbnailKey: 'thumbnails/expensive.jpg',
            durationSeconds: 120,
          },
          userId
        );

        const testContent = await contentService.create(
          {
            organizationId,
            title: 'Very Expensive',
            slug: createUniqueSlug('expensive'),
            contentType: 'video',
            mediaItemId: media.id,
            isPurchasable: true,
            priceCents: 9999999, // $99,999.99 (max allowed is $100,000)
            tags: [],
          },
          userId
        );

        await contentService.publish(testContent.id, userId);

        // Mock: User has NOT purchased this content
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        // Without purchase and not org member, should be denied
        await expect(
          accessService.getStreamingUrl(freshUserId, {
            contentId: testContent.id,
            expirySeconds: 3600,
          })
        ).rejects.toThrow(AccessDeniedError);

        // Verify PurchaseService was called
        expect(mockPurchaseService.verifyPurchase).toHaveBeenCalledWith(
          testContent.id,
          freshUserId
        );
      });
    });

    describe('Pagination Edge Cases', () => {
      it('should handle page beyond total pages', async () => {
        const result = await accessService.listUserLibrary(userId, {
          page: 999,
          limit: 20,
          filter: 'all',
          sortBy: 'recent',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        expect(result.items).toHaveLength(0);
        expect(result.pagination.page).toBe(999);
      });

      it('should handle limit = 1 (minimum)', async () => {
        const result = await accessService.listUserLibrary(userId, {
          page: 1,
          limit: 1,
          filter: 'all',
          sortBy: 'recent',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        expect(result.items.length).toBeLessThanOrEqual(1);
        expect(result.pagination.limit).toBe(1);
      });

      it('should handle limit = 100 (maximum)', async () => {
        const result = await accessService.listUserLibrary(userId, {
          page: 1,
          limit: 100,
          filter: 'all',
          sortBy: 'recent',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        expect(result.items.length).toBeLessThanOrEqual(100);
        expect(result.pagination.limit).toBe(100);
      });
    });

    describe('Subscription Access', () => {
      it('a cancelled plan opens its piece to the last day, and not a day longer', async () => {
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);
        const [memberId] = (await seedTestUsers(db, 1)) as [string];
        const [plan] = await db
          .insert(subscriptionTiers)
          .values(
            createTestTierInput(organizationId, {
              name: 'Last Day',
              sortOrder: 90,
            })
          )
          .returning();
        if (!plan) throw new Error('Failed to create the plan');
        const media = await mediaService.create(
          {
            title: 'Last Day Video',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(userId, crypto.randomUUID(), 'last-day.mp4'),
            fileSizeBytes: 1024,
          },
          userId
        );
        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/last-day/master.m3u8',
            thumbnailKey: 'thumbnails/last-day.jpg',
            durationSeconds: 600,
          },
          userId
        );
        const piece = await contentService.create(
          {
            organizationId,
            title: 'Only For The Plan',
            slug: createUniqueSlug('last-day'),
            contentType: 'video',
            mediaItemId: media.id,
            isTierGated: true,
            includedInTierIds: [plan.id],
            tags: [],
          },
          userId
        );
        await contentService.publish(piece.id, userId);

        const opens = () =>
          accessService.getStreamingUrl(memberId, {
            contentId: piece.id,
            expirySeconds: 3600,
          });
        const save = (positionSeconds: number) =>
          accessService.savePlaybackProgress(memberId, {
            contentId: piece.id,
            positionSeconds,
            durationSeconds: 600,
            completed: false,
          });
        const place = async () =>
          (
            await accessService.getPlaybackProgress(memberId, {
              contentId: piece.id,
            })
          )?.positionSeconds;
        await expect(opens()).rejects.toThrow(AccessDeniedError);

        // Cancelled on day 29 of 30. Stripe's word that it ended comes only
        // after the end, and can be late, so the date alone must decide.
        const DAY = 24 * 60 * 60 * 1000;
        const [cancelled] = await db
          .insert(subscriptions)
          .values(
            createTestSubscriptionInput(memberId, organizationId, plan.id, {
              status: 'cancelling',
              cancelledAt: new Date(),
              currentPeriodStart: new Date(Date.now() - 29 * DAY),
              currentPeriodEnd: new Date(Date.now() + DAY),
            })
          )
          .returning();
        if (!cancelled) throw new Error('Failed to create the subscription');
        await expect(opens()).resolves.toBeDefined();
        await save(120);
        expect(await place()).toBe(120);

        // Two days on.
        await db
          .update(subscriptions)
          .set({
            currentPeriodStart: new Date(Date.now() - 31 * DAY),
            currentPeriodEnd: new Date(Date.now() - DAY),
          })
          .where(eq(subscriptions.id, cancelled.id));
        await expect(opens()).rejects.toThrow(AccessDeniedError);
        await expect(save(240)).rejects.toThrow(ForbiddenError);
        // Their place is still there, should they come back.
        expect(await place()).toBe(120);
      });
    });

    describe('Hybrid Paid+Subscription Access (paid with minimumTierId)', () => {
      /**
       * Hybrid mode: accessType='paid' AND minimumTierId is set. The content
       * is purchasable by anyone AND automatically granted to subscribers at
       * tier >= minimumTier. This is the sixth legitimate access mode.
       */
      async function createHybridOrgWithTiers(slugSuffix: string) {
        const [org] = await db
          .insert(organizations)
          .values({
            name: `Hybrid Org ${slugSuffix}`,
            slug: createUniqueSlug(`hybrid-org-${slugSuffix}`),
          })
          .returning();

        if (!org) {
          throw new Error('Failed to create hybrid test organization');
        }
        // `userId` files the hybrid items, so is on the team (Codex-ocal6).
        await db.insert(organizationMemberships).values({
          userId,
          organizationId: org.id,
          role: 'creator',
          status: 'active',
        });

        const [basicTier] = await db
          .insert(subscriptionTiers)
          .values(
            createTestTierInput(org.id, {
              name: 'Basic',
              sortOrder: 1,
              priceMonthly: 499,
              priceAnnual: 4990,
            })
          )
          .returning();

        const [proTier] = await db
          .insert(subscriptionTiers)
          .values(
            createTestTierInput(org.id, {
              name: 'Pro',
              sortOrder: 2,
              priceMonthly: 999,
              priceAnnual: 9990,
            })
          )
          .returning();

        if (!basicTier || !proTier) {
          throw new Error('Failed to create hybrid test tiers');
        }

        return { org, basicTier, proTier };
      }

      async function createHybridContent(
        orgId: string,
        minimumTierId: string,
        slugSuffix: string
      ) {
        const media = await mediaService.create(
          {
            title: `Hybrid Video ${slugSuffix}`,
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              `${slugSuffix}.mp4`
            ),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: `hls/${slugSuffix}/master.m3u8`,
            thumbnailKey: `thumbnails/${slugSuffix}.jpg`,
            durationSeconds: 120,
          },
          userId
        );

        const item = await contentService.create(
          {
            organizationId: orgId,
            title: `Hybrid Content ${slugSuffix}`,
            slug: createUniqueSlug(slugSuffix),
            contentType: 'video',
            mediaItemId: media.id,
            isPurchasable: true,
            priceCents: 1999,
            includedInTierId: minimumTierId,
            tags: [],
          },
          userId
        );

        await contentService.publish(item.id, userId);

        return item;
      }

      it('should deny hybrid content to anonymous-equivalent user (no purchase, no subscription)', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const { org, proTier } = await createHybridOrgWithTiers('hybrid-anon');
        const item = await createHybridContent(
          org.id,
          proTier.id,
          'hybrid-anon'
        );

        const [freshUserId] = await seedTestUsers(db, 1);

        await expect(
          accessService.getStreamingUrl(freshUserId, {
            contentId: item.id,
            expirySeconds: 3600,
          })
        ).rejects.toThrow(AccessDeniedError);
      });

      it('should grant hybrid content to subscriber at minimum tier (subscription path)', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const { org, proTier } =
          await createHybridOrgWithTiers('hybrid-at-tier');
        const item = await createHybridContent(
          org.id,
          proTier.id,
          'hybrid-at-tier'
        );

        const [subUserId] = await seedTestUsers(db, 1);

        // Active subscription AT the minimum tier (proTier)
        await db.insert(subscriptions).values(
          createTestSubscriptionInput(subUserId, org.id, proTier.id, {
            status: 'active',
          })
        );

        const result = await accessService.getStreamingUrl(subUserId, {
          contentId: item.id,
          expirySeconds: 3600,
        });

        expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
        expect(result.contentType).toBe('video');
      });

      it('should deny hybrid content to a subscriber whose subscription is disputed (Codex-2hxff.9)', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const { org, proTier } =
          await createHybridOrgWithTiers('hybrid-disputed');
        const item = await createHybridContent(
          org.id,
          proTier.id,
          'hybrid-disputed'
        );
        const [subUserId] = await seedTestUsers(db, 1);
        // At the minimum tier, so only the dispute stands in the way.
        await db.insert(subscriptions).values(
          createTestSubscriptionInput(subUserId, org.id, proTier.id, {
            status: 'active',
            disputedAt: new Date(),
          })
        );

        await expect(
          accessService.getStreamingUrl(subUserId, {
            contentId: item.id,
            expirySeconds: 3600,
          })
        ).rejects.toThrow(AccessDeniedError);
      });

      // Codex-2hxff.10 (owner decision P-3): a failed renewal keeps access
      // while Stripe retries the card; access ends when Stripe gives up.
      it.each([
        ['past_due', true],
        ['cancelled', false],
        ['paused', false],
      ] as const)('a subscriber at the minimum tier in status %s: access %s', async (status, granted) => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const slug = `hybrid-${status.replace('_', '-')}`;
        const { org, proTier } = await createHybridOrgWithTiers(slug);
        const item = await createHybridContent(org.id, proTier.id, slug);
        const [subUserId] = await seedTestUsers(db, 1);
        await db.insert(subscriptions).values(
          createTestSubscriptionInput(subUserId, org.id, proTier.id, {
            status,
          })
        );

        const attempt = accessService.getStreamingUrl(subUserId, {
          contentId: item.id,
          expirySeconds: 3600,
        });
        if (granted) {
          expect((await attempt).streamingUrl).toContain(
            '/hls/master.m3u8?token='
          );
        } else {
          await expect(attempt).rejects.toThrow(AccessDeniedError);
        }
      });

      it('should grant hybrid content to subscriber above minimum tier (subscription path)', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const { org, basicTier, proTier } =
          await createHybridOrgWithTiers('hybrid-above-tier');
        // Content requires Basic (sortOrder=1) as minimum; user subscribes
        // to Pro (sortOrder=2), which is above and should grant access.
        const item = await createHybridContent(
          org.id,
          basicTier.id,
          'hybrid-above-tier'
        );

        const [subUserId] = await seedTestUsers(db, 1);

        await db.insert(subscriptions).values(
          createTestSubscriptionInput(subUserId, org.id, proTier.id, {
            status: 'active',
          })
        );

        const result = await accessService.getStreamingUrl(subUserId, {
          contentId: item.id,
          expirySeconds: 3600,
        });

        expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
      });

      it('should deny hybrid content to subscriber below minimum tier (no purchase)', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const { org, basicTier, proTier } =
          await createHybridOrgWithTiers('hybrid-below-tier');
        // Content requires Pro (sortOrder=2) as minimum; user subscribes
        // to Basic (sortOrder=1), which is below — denial, must purchase.
        const item = await createHybridContent(
          org.id,
          proTier.id,
          'hybrid-below-tier'
        );

        const [subUserId] = await seedTestUsers(db, 1);

        await db.insert(subscriptions).values(
          createTestSubscriptionInput(subUserId, org.id, basicTier.id, {
            status: 'active',
          })
        );

        await expect(
          accessService.getStreamingUrl(subUserId, {
            contentId: item.id,
            expirySeconds: 3600,
          })
        ).rejects.toThrow(AccessDeniedError);
      });

      it('should grant hybrid content to user with existing purchase (purchase path)', async () => {
        mockPurchaseService.verifyPurchase.mockClear();

        const { org, proTier } =
          await createHybridOrgWithTiers('hybrid-purchase');
        const item = await createHybridContent(
          org.id,
          proTier.id,
          'hybrid-purchase'
        );

        const [purchaserUserId] = await seedTestUsers(db, 1);

        // No subscription — user bought it outright. PurchaseService is the
        // authority for purchase state in this suite.
        mockPurchaseService.verifyPurchase.mockResolvedValue(true);

        const result = await accessService.getStreamingUrl(purchaserUserId, {
          contentId: item.id,
          expirySeconds: 3600,
        });

        expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
        expect(result.contentType).toBe('video');
        expect(mockPurchaseService.verifyPurchase).toHaveBeenCalledWith(
          item.id,
          purchaserUserId
        );
      });
    });

    describe('Team Access (replaces members-only)', () => {
      /**
       * Helper: create published content gated to a given access KIND.
       * Content is created as free (default), then the access-policy flags are
       * patched directly.
       */
      async function createContentWithAccessType(
        accessType: string,
        slugSuffix: string
      ) {
        const media = await mediaService.create(
          {
            title: `${accessType} Video`,
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              `${slugSuffix}.mp4`
            ),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: `hls/${slugSuffix}/master.m3u8`,
            thumbnailKey: `thumbnails/${slugSuffix}.jpg`,
            durationSeconds: 120,
          },
          userId
        );

        const item = await contentService.create(
          {
            organizationId,
            title: `${accessType} Content ${slugSuffix}`,
            slug: createUniqueSlug(slugSuffix),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );

        await contentService.publish(item.id, userId);

        // Set the access-policy flags directly (bypasses validation since
        // we're in tests)
        await db
          .update(content)
          .set({
            // Translate the legacy access-KIND arg to the flag policy (full
            // set so no stale gate lingers). These helpers only pass
            // 'team'/'followers', but the mapping stays faithful for 'free' too.
            isFree: accessType === 'free',
            isPurchasable: false,
            priceCents: null,
            isTierGated: false,
            isFollowerGated: accessType === 'followers',
            isTeamOnly: accessType === 'team',
          })
          .where(eq(content.id, item.id));

        return item;
      }

      it('should grant team content access to owner', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const item = await createContentWithAccessType('team', 'team-owner');

        const ownerUser = await testOrgOwner();

        const result = await accessService.getStreamingUrl(ownerUser, {
          contentId: item.id,
          expirySeconds: 3600,
        });

        expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
      });

      it('should grant team content access to admin', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const item = await createContentWithAccessType('team', 'team-admin');

        const [adminUser] = await seedTestUsers(db, 1);
        await db.insert(organizationMemberships).values({
          userId: adminUser,
          organizationId,
          role: 'admin',
          status: 'active',
        });

        const result = await accessService.getStreamingUrl(adminUser, {
          contentId: item.id,
          expirySeconds: 3600,
        });

        expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
      });

      it('should deny team content to subscriber', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const item = await createContentWithAccessType('team', 'team-deny-sub');

        const [subUser] = await seedTestUsers(db, 1);
        await db.insert(organizationMemberships).values({
          userId: subUser,
          organizationId,
          role: 'subscriber',
          status: 'active',
        });

        await expect(
          accessService.getStreamingUrl(subUser, {
            contentId: item.id,
            expirySeconds: 3600,
          })
        ).rejects.toThrow(AccessDeniedError);
      });

      it('should deny team content to follower', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const item = await createContentWithAccessType(
          'team',
          'team-deny-follower'
        );

        const [followerUser] = await seedTestUsers(db, 1);
        await db
          .insert(organizationFollowers)
          .values({ userId: followerUser, organizationId });

        await expect(
          accessService.getStreamingUrl(followerUser, {
            contentId: item.id,
            expirySeconds: 3600,
          })
        ).rejects.toThrow(AccessDeniedError);
      });
    });

    describe('Follower Access', () => {
      async function createContentWithAccessType(
        accessType: string,
        slugSuffix: string
      ) {
        const media = await mediaService.create(
          {
            title: `${accessType} Video`,
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              `${slugSuffix}.mp4`
            ),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: `hls/${slugSuffix}/master.m3u8`,
            thumbnailKey: `thumbnails/${slugSuffix}.jpg`,
            durationSeconds: 120,
          },
          userId
        );

        const item = await contentService.create(
          {
            organizationId,
            title: `${accessType} Content ${slugSuffix}`,
            slug: createUniqueSlug(slugSuffix),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );

        await contentService.publish(item.id, userId);

        await db
          .update(content)
          .set({
            // Translate the legacy access-KIND arg to the flag policy (full
            // set so no stale gate lingers). These helpers only pass
            // 'team'/'followers', but the mapping stays faithful for 'free' too.
            isFree: accessType === 'free',
            isPurchasable: false,
            priceCents: null,
            isTierGated: false,
            isFollowerGated: accessType === 'followers',
            isTeamOnly: accessType === 'team',
          })
          .where(eq(content.id, item.id));

        return item;
      }

      it('should grant follower content to a follower', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const item = await createContentWithAccessType(
          'followers',
          'follow-grant'
        );

        const [followerUser] = await seedTestUsers(db, 1);
        await db
          .insert(organizationFollowers)
          .values({ userId: followerUser, organizationId });

        const result = await accessService.getStreamingUrl(followerUser, {
          contentId: item.id,
          expirySeconds: 3600,
        });

        expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
      });

      it('should deny follower content to non-follower', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const item = await createContentWithAccessType(
          'followers',
          'follow-deny'
        );

        const [freshUser] = await seedTestUsers(db, 1);

        await expect(
          accessService.getStreamingUrl(freshUser, {
            contentId: item.id,
            expirySeconds: 3600,
          })
        ).rejects.toThrow(AccessDeniedError);
      });

      it('should grant follower content to management (implicit access)', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const item = await createContentWithAccessType(
          'followers',
          'follow-mgmt'
        );

        const [creatorUser] = await seedTestUsers(db, 1);
        await db.insert(organizationMemberships).values({
          userId: creatorUser,
          organizationId,
          role: 'creator',
          status: 'active',
        });

        const result = await accessService.getStreamingUrl(creatorUser, {
          contentId: item.id,
          expirySeconds: 3600,
        });

        expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
      });
    });

    describe('Management Bypass', () => {
      it('should grant access to paid content for org owner', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const media = await mediaService.create(
          {
            title: 'Owner Bypass Video',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              'owner-bypass.mp4'
            ),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/owner-bypass/master.m3u8',
            thumbnailKey: 'thumbnails/owner-bypass.jpg',
            durationSeconds: 120,
          },
          userId
        );

        const content = await contentService.create(
          {
            organizationId,
            title: 'Owner Bypass Content',
            slug: createUniqueSlug('owner-bypass'),
            contentType: 'video',
            mediaItemId: media.id,
            isPurchasable: true,
            priceCents: 4999,
            tags: [],
          },
          userId
        );

        await contentService.publish(content.id, userId);

        const ownerUserId = await testOrgOwner();

        // Owner should bypass paid access check
        const result = await accessService.getStreamingUrl(ownerUserId, {
          contentId: content.id,
          expirySeconds: 3600,
        });

        expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
      });

      it('should deny paid content for subscriber without purchase', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const media = await mediaService.create(
          {
            title: 'Sub Deny Video',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(userId, crypto.randomUUID(), 'sub-deny.mp4'),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/sub-deny/master.m3u8',
            thumbnailKey: 'thumbnails/sub-deny.jpg',
            durationSeconds: 120,
          },
          userId
        );

        const content = await contentService.create(
          {
            organizationId,
            title: 'Sub Deny Content',
            slug: createUniqueSlug('sub-deny'),
            contentType: 'video',
            mediaItemId: media.id,
            isPurchasable: true,
            priceCents: 2999,
            tags: [],
          },
          userId
        );

        await contentService.publish(content.id, userId);

        // Create subscriber membership (not owner/admin/creator)
        const [subUserId] = await seedTestUsers(db, 1);
        await db.insert(organizationMemberships).values({
          userId: subUserId,
          organizationId,
          role: 'subscriber',
          status: 'active',
        });

        // Subscriber role without purchase should be denied for paid content.
        // Only management roles (owner/admin/creator) bypass purchase requirement.
        await expect(
          accessService.getStreamingUrl(subUserId, {
            contentId: content.id,
            expirySeconds: 3600,
          })
        ).rejects.toThrow(AccessDeniedError);
      });
    });

    describe('No Access Edge Case', () => {
      it('should deny access when user has no subscription, no purchase, and no membership', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const media = await mediaService.create(
          {
            title: 'No Access Video',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              'no-access-edge.mp4'
            ),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/no-access-edge/master.m3u8',
            thumbnailKey: 'thumbnails/no-access-edge.jpg',
            durationSeconds: 120,
          },
          userId
        );

        const content = await contentService.create(
          {
            organizationId,
            title: 'No Access Edge',
            slug: createUniqueSlug('no-access-edge'),
            contentType: 'video',
            mediaItemId: media.id,
            isPurchasable: true,
            priceCents: 999,
            tags: [],
          },
          userId
        );

        await contentService.publish(content.id, userId);

        const [freshUserId] = await seedTestUsers(db, 1);

        await expect(
          accessService.getStreamingUrl(freshUserId, {
            contentId: content.id,
            expirySeconds: 3600,
          })
        ).rejects.toThrow(AccessDeniedError);
      });
    });

    describe('Library Filter: contentType', () => {
      it('should filter library by video contentType', async () => {
        const result = await accessService.listUserLibrary(otherUserId, {
          page: 1,
          limit: 20,
          filter: 'all',
          sortBy: 'recent',
          contentType: 'video',
          accessType: 'all',
          search: '',
        });

        // All items should be video type
        for (const item of result.items) {
          expect(item.content.contentType).toBe('video');
        }
      });

      it('should filter library by audio contentType', async () => {
        const result = await accessService.listUserLibrary(otherUserId, {
          page: 1,
          limit: 20,
          filter: 'all',
          sortBy: 'recent',
          contentType: 'audio',
          accessType: 'all',
          search: '',
        });

        // All items should be audio type (may be empty if no audio content)
        for (const item of result.items) {
          expect(item.content.contentType).toBe('audio');
        }
      });
    });

    describe('Library Filter: sortBy', () => {
      it('should sort library by title', async () => {
        const result = await accessService.listUserLibrary(otherUserId, {
          page: 1,
          limit: 100,
          filter: 'all',
          sortBy: 'title',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        // Verify items are sorted by title
        for (let i = 1; i < result.items.length; i++) {
          const prev = result.items[i - 1]!.content.title.toLowerCase();
          const curr = result.items[i]!.content.title.toLowerCase();
          expect(prev <= curr).toBe(true);
        }
      });
    });

    describe('Library Filter: search', () => {
      it('should filter library by search term', async () => {
        const result = await accessService.listUserLibrary(otherUserId, {
          page: 1,
          limit: 20,
          filter: 'all',
          sortBy: 'recent',
          search: 'Library Test',
          contentType: 'all',
          accessType: 'all',
        });

        // Items matching search should be returned
        for (const item of result.items) {
          expect(
            item.content.title
              .toLowerCase()
              .includes('library test'.toLowerCase())
          ).toBe(true);
        }
      });
    });

    describe('Library Filter: completed/not_started/in_progress', () => {
      it('should filter library by completed status', async () => {
        const result = await accessService.listUserLibrary(otherUserId, {
          page: 1,
          limit: 100,
          filter: 'completed',
          sortBy: 'recent',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        for (const item of result.items) {
          expect(item.progress?.completed).toBe(true);
        }
      });

      it('should filter library by not_started status', async () => {
        const result = await accessService.listUserLibrary(otherUserId, {
          page: 1,
          limit: 100,
          filter: 'not_started',
          sortBy: 'recent',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        for (const item of result.items) {
          // not_started means no progress or positionSeconds === 0
          expect(!item.progress || item.progress.positionSeconds === 0).toBe(
            true
          );
        }
      });

      it('should filter library by in_progress status', async () => {
        const result = await accessService.listUserLibrary(otherUserId, {
          page: 1,
          limit: 100,
          filter: 'in_progress',
          sortBy: 'recent',
          contentType: 'all',
          accessType: 'all',
          search: '',
        });

        for (const item of result.items) {
          expect(item.progress).toBeDefined();
          expect(item.progress?.completed).toBe(false);
          expect(item.progress!.positionSeconds).toBeGreaterThan(0);
        }
      });
    });

    describe('Concurrent Operations', () => {
      it('should handle multiple concurrent progress saves for same user/content', async () => {
        const media = await mediaService.create(
          {
            title: 'Concurrent Test',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              'concurrent.mp4'
            ),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/concurrent/master.m3u8',
            thumbnailKey: 'thumbnails/concurrent.jpg',
            durationSeconds: 100,
          },
          userId
        );

        const testContent = await contentService.create(
          {
            organizationId,
            title: 'Concurrent Saves',
            slug: createUniqueSlug('concurrent'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );

        await contentService.publish(testContent.id, userId);

        // Simulate concurrent saves from different devices/tabs
        const saves = [
          accessService.savePlaybackProgress(userId, {
            contentId: testContent.id,
            positionSeconds: 10,
            durationSeconds: 100,
            completed: false,
          }),
          accessService.savePlaybackProgress(userId, {
            contentId: testContent.id,
            positionSeconds: 20,
            durationSeconds: 100,
            completed: false,
          }),
          accessService.savePlaybackProgress(userId, {
            contentId: testContent.id,
            positionSeconds: 30,
            durationSeconds: 100,
            completed: false,
          }),
        ];

        // All saves should succeed (last write wins with upsert)
        await Promise.all(saves);

        const progress = await accessService.getPlaybackProgress(userId, {
          contentId: testContent.id,
        });

        // One of the positions should be saved
        expect(progress).not.toBeNull();
        expect([10, 20, 30]).toContain(progress?.positionSeconds);
      });

      it('should handle concurrent streaming URL requests', async () => {
        const media = await mediaService.create(
          {
            title: 'Concurrent Streaming',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              'concurrent-stream.mp4'
            ),
            fileSizeBytes: 1024,
          },
          userId
        );

        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/concurrent-stream/master.m3u8',
            thumbnailKey: 'thumbnails/concurrent-stream.jpg',
            durationSeconds: 100,
          },
          userId
        );

        const testContent = await contentService.create(
          {
            organizationId,
            title: 'Concurrent Stream Requests',
            slug: createUniqueSlug('concurrent-stream'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );

        await contentService.publish(testContent.id, userId);

        // Simulate multiple devices requesting stream simultaneously
        const requests = [
          accessService.getStreamingUrl(userId, {
            contentId: testContent.id,
            expirySeconds: 3600,
          }),
          accessService.getStreamingUrl(userId, {
            contentId: testContent.id,
            expirySeconds: 3600,
          }),
          accessService.getStreamingUrl(userId, {
            contentId: testContent.id,
            expirySeconds: 3600,
          }),
        ];

        const results = await Promise.all(requests);

        // All requests should succeed with valid URLs
        for (const result of results) {
          expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
          expect(result.streamingUrl).toContain('token=');
        }
      });
    });

    // ──────────────────────────────────────────────────────────────────
    // Orgless tier-gate bypass (Codex-up7bx)
    //
    // `subscription_tiers` is org-scoped. Content with a `minimumTierId` but
    // NO `organizationId` is a semantically invalid row: there is no org to
    // resolve the tier against. Previously every access-decision branch
    // conjoined the subscription check with `organizationId` being truthy, so
    // for such a row the tier gate was SILENTLY SKIPPED and access fell
    // through to the free/purchase arm and was GRANTED to users without a
    // subscription. The fix fails closed: orgless + tier ⇒ DENY everywhere.
    //
    // These rows can't be produced via the (now-hardened) write path, so we
    // seed the invalid state by patching the row directly with `db.update`,
    // exactly as the subscriber/team helpers above do.
    // ──────────────────────────────────────────────────────────────────
    describe('Orgless tier-gated content fails closed (Codex-up7bx)', () => {
      /** Create a real org + tier (tiers are always org-scoped). */
      async function seedOrgAndTier(slugPrefix: string) {
        const [tierOrg] = await db
          .insert(organizations)
          .values({
            name: `Orgless Guard Org ${slugPrefix}`,
            slug: createUniqueSlug(`orgless-guard-${slugPrefix}`),
          })
          .returning();
        if (!tierOrg) throw new Error('Failed to create tier org');

        const [tier] = await db
          .insert(subscriptionTiers)
          .values(
            createTestTierInput(tierOrg.id, {
              name: 'Orgless Guard Tier',
              sortOrder: 1,
            })
          )
          .returning();
        if (!tier) throw new Error('Failed to create tier');

        return { tierOrgId: tierOrg.id, tierId: tier.id };
      }

      /**
       * Seed a PUBLISHED content row in the invalid (orgless + isTierGated)
       * state. Creates the row as orgless free content (passes the write
       * path), then patches the access-policy flags directly while
       * keeping organizationId NULL.
       */
      async function seedOrglessTierGatedContent(opts: {
        slugPrefix: string;
        creator: string;
        accessType: 'paid' | 'subscribers' | 'free';
        priceCents: number;
        minimumTierId: string;
      }) {
        const media = await mediaService.create(
          {
            title: `${opts.slugPrefix} Video`,
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              opts.creator,
              crypto.randomUUID(),
              `${opts.slugPrefix}.mp4`
            ),
            fileSizeBytes: 1024,
          },
          opts.creator
        );
        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: `hls/${opts.slugPrefix}/master.m3u8`,
            thumbnailKey: `thumbnails/${opts.slugPrefix}.jpg`,
            durationSeconds: 120,
          },
          opts.creator
        );

        // Orgless free content — clears the create schema.
        const item = await contentService.create(
          {
            title: `${opts.slugPrefix} Content`,
            slug: createUniqueSlug(opts.slugPrefix),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          opts.creator
        );
        await contentService.publish(item.id, opts.creator);

        // Force the invalid state: orgless (organizationId stays NULL) + the
        // tier switch on (no ticks can exist without an org). Translate the
        // legacy KIND arg to the full flag set at the write boundary.
        await db
          .update(content)
          .set({
            organizationId: null,
            isFree: opts.accessType === 'free',
            isPurchasable: opts.accessType === 'paid',
            priceCents: opts.accessType === 'paid' ? opts.priceCents : null,
            isTierGated: true,
            isFollowerGated: false,
            isTeamOnly: false,
          })
          .where(eq(content.id, item.id));

        return item;
      }

      it('getStreamingUrl DENIES orgless paid content with a tier, even for a purchaser', async () => {
        // A purchase would normally unlock paid content — but an orgless tier
        // gate is invalid, so the fail-closed guard must deny BEFORE the
        // purchase path is even consulted.
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(true);

        const { tierId } = await seedOrgAndTier('paid-purchaser');
        const [viewerId] = await seedTestUsers(db, 1);

        const item = await seedOrglessTierGatedContent({
          slugPrefix: 'orgless-paid-purchaser',
          creator: userId,
          accessType: 'paid',
          priceCents: 1500,
          minimumTierId: tierId,
        });

        await expect(
          accessService.getStreamingUrl(viewerId, {
            contentId: item.id,
            expirySeconds: 3600,
          })
        ).rejects.toThrow(AccessDeniedError);

        // Guard fires before the purchase check.
        expect(mockPurchaseService.verifyPurchase).not.toHaveBeenCalled();
      });

      it('getStreamingUrl DENIES orgless subscribers content with a tier (no subscription possible)', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const { tierId } = await seedOrgAndTier('subs');
        const [viewerId] = await seedTestUsers(db, 1);

        const item = await seedOrglessTierGatedContent({
          slugPrefix: 'orgless-subs',
          creator: userId,
          accessType: 'subscribers',
          priceCents: 0,
          minimumTierId: tierId,
        });

        await expect(
          accessService.getStreamingUrl(viewerId, {
            contentId: item.id,
            expirySeconds: 3600,
          })
        ).rejects.toThrow(AccessDeniedError);
      });

      it('hasContentAccess returns false for orgless tier-gated content', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(true);

        const { tierId } = await seedOrgAndTier('has-access');
        const [viewerId] = await seedTestUsers(db, 1);

        const item = await seedOrglessTierGatedContent({
          slugPrefix: 'orgless-has-access',
          creator: userId,
          accessType: 'paid',
          priceCents: 1500,
          minimumTierId: tierId,
        });

        const allowed = await accessService.hasContentAccess(viewerId, item.id);
        expect(allowed).toBe(false);
      });

      it('POSITIVE regression: orgless paid content WITHOUT a tier still grants to a purchaser', async () => {
        // Same shape minus the tier — the guard must NOT fire, and the normal
        // purchase path should grant access. Proves the guard is scoped to the
        // (orgless ∧ tier) case only.
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(true);

        const [viewerId] = await seedTestUsers(db, 1);

        const media = await mediaService.create(
          {
            title: 'Orgless No-Tier Video',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              'orgless-no-tier.mp4'
            ),
            fileSizeBytes: 1024,
          },
          userId
        );
        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/orgless-no-tier/master.m3u8',
            thumbnailKey: 'thumbnails/orgless-no-tier.jpg',
            durationSeconds: 120,
          },
          userId
        );
        const item = await contentService.create(
          {
            title: 'Orgless No-Tier Content',
            slug: createUniqueSlug('orgless-no-tier'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );
        await contentService.publish(item.id, userId);
        // Orgless PAID, NO tier.
        await db
          .update(content)
          .set({
            isFree: false,
            isPurchasable: true,
            priceCents: 1500,
            isTierGated: false,
            isFollowerGated: false,
            isTeamOnly: false,
          })
          .where(eq(content.id, item.id));

        const result = await accessService.getStreamingUrl(viewerId, {
          contentId: item.id,
          expirySeconds: 3600,
        });
        expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
        expect(mockPurchaseService.verifyPurchase).toHaveBeenCalled();
      });

      it('POSITIVE regression: org-scoped tier-gated content still grants to an at-tier subscriber', async () => {
        // The legitimate counterpart: org-scoped subscribers content with a
        // tier, accessed by an active subscriber at that tier, is unaffected.
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const { tierOrgId, tierId } = await seedOrgAndTier('org-scoped-ok');
        const [subUserId] = await seedTestUsers(db, 1);

        const media = await mediaService.create(
          {
            title: 'Org Scoped Tier Video',
            mediaType: 'video',
            mimeType: 'video/mp4',
            r2Key: getOriginalKey(
              userId,
              crypto.randomUUID(),
              'org-scoped-tier.mp4'
            ),
            fileSizeBytes: 1024,
          },
          userId
        );
        await mediaService.markAsReady(
          media.id,
          {
            hlsMasterPlaylistKey: 'hls/org-scoped-tier/master.m3u8',
            thumbnailKey: 'thumbnails/org-scoped-tier.jpg',
            durationSeconds: 120,
          },
          userId
        );
        // Filing into the tier's org needs a team seat (Codex-ocal6).
        await db.insert(organizationMemberships).values({
          userId,
          organizationId: tierOrgId,
          role: 'creator',
          status: 'active',
        });
        const item = await contentService.create(
          {
            organizationId: tierOrgId,
            title: 'Org Scoped Tier Content',
            slug: createUniqueSlug('org-scoped-tier'),
            contentType: 'video',
            mediaItemId: media.id,
            priceCents: 0,
            tags: [],
          },
          userId
        );
        await contentService.publish(item.id, userId);
        await db
          .update(content)
          .set({
            isFree: false,
            isPurchasable: false,
            priceCents: null,
            isFollowerGated: false,
            isTeamOnly: false,
          })
          .where(eq(content.id, item.id));
        await gateContentToTiers(db, {
          contentId: item.id,
          organizationId: tierOrgId,
          tierIds: [tierId],
        });

        // Active subscription at the required tier.
        await db.insert(subscriptions).values(
          createTestSubscriptionInput(subUserId, tierOrgId, tierId, {
            status: 'active',
          })
        );

        const result = await accessService.getStreamingUrl(subUserId, {
          contentId: item.id,
          expirySeconds: 3600,
        });
        expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
      });
    });
  });

  // ───────────────────────────────────────────────────────────────────────
  // Entitlement resolver — canView / canEnterCourse / canEnterCoursesBatch
  // (Codex-2pryk.2.3 · WP-2). The collapsed resolver both content routes gate
  // through. The web `content-detail.ts` seam routes BOTH the org route
  // (`_org/[slug]/(space)/content/[contentSlug]`) and the creator route
  // (`_creators/[username]/content/[contentSlug]`) to the SAME worker
  // `getStreamingUrl` (→ `canView`), so proving grant/deny on org-scoped
  // content (org-route surface) AND on personal content (creator-route
  // surface) proves route parity: a partial rollout can't leak on one URL what
  // the other denies (J4). Every gated case asserts BOTH `canView` (boolean)
  // and `getStreamingUrl` (throwing) so they can never disagree.
  // ───────────────────────────────────────────────────────────────────────
  describe('Entitlement resolver (canView / canEnterCourse) — Codex-2pryk.2.3', () => {
    /** Create a published video, then patch it to the target access policy. */
    async function makeContent(opts: {
      slug: string;
      organizationId: string | null;
      creator?: string;
      policy: Partial<{
        isFree: boolean;
        isPurchasable: boolean;
        priceCents: number | null;
        /** Ticked tiers: turns the tier switch on (`[]` = gated and closed). */
        includedInTierIds: string[];
        courseOnly: boolean;
        isFollowerGated: boolean;
        isTeamOnly: boolean;
      }>;
    }): Promise<string> {
      const creator = opts.creator ?? userId;
      const media = await mediaService.create(
        {
          title: `${opts.slug} Video`,
          mediaType: 'video',
          mimeType: 'video/mp4',
          r2Key: getOriginalKey(
            creator,
            crypto.randomUUID(),
            `${opts.slug}.mp4`
          ),
          fileSizeBytes: 1024,
        },
        creator
      );
      await mediaService.markAsReady(
        media.id,
        {
          hlsMasterPlaylistKey: `hls/${opts.slug}/master.m3u8`,
          thumbnailKey: `thumbnails/${opts.slug}.jpg`,
          durationSeconds: 120,
        },
        creator
      );
      // Create as free/public (clears the publish gate), then patch the policy.
      const item = await contentService.create(
        {
          ...(opts.organizationId
            ? { organizationId: opts.organizationId }
            : {}),
          title: `${opts.slug} Content`,
          slug: createUniqueSlug(opts.slug),
          contentType: 'video',
          mediaItemId: media.id,
          priceCents: 0,
          tags: [],
        },
        creator
      );
      await contentService.publish(item.id, creator);
      await db
        .update(content)
        .set({
          organizationId: opts.organizationId,
          isFree: opts.policy.isFree ?? false,
          isPurchasable: opts.policy.isPurchasable ?? false,
          priceCents: opts.policy.priceCents ?? null,
          isTierGated: opts.policy.includedInTierIds !== undefined,
          courseOnly: opts.policy.courseOnly ?? false,
          isFollowerGated: opts.policy.isFollowerGated ?? false,
          isTeamOnly: opts.policy.isTeamOnly ?? false,
        })
        .where(eq(content.id, item.id));
      if (opts.policy.includedInTierIds !== undefined && opts.organizationId) {
        await gateContentToTiers(db, {
          contentId: item.id,
          organizationId: opts.organizationId,
          tierIds: opts.policy.includedInTierIds,
        });
      }
      return item.id;
    }

    // Tiers are unique on (organizationId, sortOrder); these tests reuse the
    // shared org, so hand out a distinct sortOrder per tier from a counter.
    let tierSortSeq = 100;

    /** Seed an org tier and return its id. */
    async function seedTier(orgId: string): Promise<string> {
      const [tier] = await db
        .insert(subscriptionTiers)
        .values(
          createTestTierInput(orgId, {
            name: `Resolver Tier ${crypto.randomUUID().slice(0, 6)}`,
            sortOrder: ++tierSortSeq,
          })
        )
        .returning();
      if (!tier) throw new Error('Failed to seed tier');
      return tier.id;
    }

    /** Seed a published course + one stage; returns both ids. */
    async function makeCourse(
      orgId: string,
      creator = userId
    ): Promise<{ courseId: string; stageId: string }> {
      const [course] = await db
        .insert(courses)
        .values({
          organizationId: orgId,
          creatorId: creator,
          slug: createUniqueSlug('course'),
          title: 'Resolver Test Course',
          status: 'published',
        })
        .returning();
      if (!course) throw new Error('Failed to seed course');
      const [stage] = await db
        .insert(courseStages)
        .values({ courseId: course.id, name: 'Stage 1', sortOrder: 1 })
        .returning();
      if (!stage) throw new Error('Failed to seed stage');
      return { courseId: course.id, stageId: stage.id };
    }

    async function linkPractice(stageId: string, contentId: string) {
      await db
        .insert(stagePractices)
        .values({ stageId, contentId, sortOrder: 0 });
    }

    async function grantCourse(
      uid: string,
      orgId: string,
      courseId: string,
      source:
        | 'course_purchase'
        | 'course_subscription'
        | 'grant' = 'course_purchase',
      overrides: { revokedAt?: Date; expiresAt?: Date } = {}
    ) {
      await db.insert(entitlements).values({
        userId: uid,
        organizationId: orgId,
        courseId,
        source,
        ...overrides,
      });
    }

    async function grantContent(
      uid: string,
      orgId: string,
      contentId: string,
      source: 'content_purchase' | 'grant' = 'content_purchase'
    ) {
      await db
        .insert(entitlements)
        .values({ userId: uid, organizationId: orgId, contentId, source });
    }

    async function expectStreamDenied(uid: string, contentId: string) {
      await expect(
        accessService.getStreamingUrl(uid, { contentId, expirySeconds: 3600 })
      ).rejects.toThrow(AccessDeniedError);
    }

    async function expectStreamGranted(uid: string, contentId: string) {
      const result = await accessService.getStreamingUrl(uid, {
        contentId,
        expirySeconds: 3600,
      });
      expect(result.streamingUrl).toContain('/hls/master.m3u8?token=');
    }

    // ── canView — ORG route (org-scoped content) ─────────────────────────

    describe('canView — org route (org-scoped content)', () => {
      it('tier-gated: DENIES a non-subscriber, GRANTS an at-tier subscriber (canView + getStreamingUrl)', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const tierId = await seedTier(organizationId);
        const contentId = await makeContent({
          slug: 'org-tier',
          organizationId,
          policy: { includedInTierIds: [tierId] },
        });

        // NEGATIVE — no subscription.
        const [outsider] = await seedTestUsers(db, 1);
        expect(await accessService.canView(outsider, contentId)).toBe(false);
        await expectStreamDenied(outsider, contentId);

        // POSITIVE — active subscription at the tier.
        const [subscriber] = await seedTestUsers(db, 1);
        await db.insert(subscriptions).values(
          createTestSubscriptionInput(subscriber, organizationId, tierId, {
            status: 'active',
          })
        );
        expect(await accessService.canView(subscriber, contentId)).toBe(true);
        await expectStreamGranted(subscriber, contentId);
      });

      it('courseOnly: SUPPRESSES the free path for a non-owner, GRANTS via an owned course', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        // courseOnly wins even though isFree=true — proves suppression.
        const contentId = await makeContent({
          slug: 'org-courseonly',
          organizationId,
          policy: { courseOnly: true, isFree: true },
        });
        const { courseId, stageId } = await makeCourse(organizationId);
        await linkPractice(stageId, contentId);

        // NEGATIVE — user holds no entitlement over the containing course.
        const [outsider] = await seedTestUsers(db, 1);
        expect(await accessService.canView(outsider, contentId)).toBe(false);
        await expectStreamDenied(outsider, contentId);

        // POSITIVE — a course purchase reaches the shared practice.
        const [owner] = await seedTestUsers(db, 1);
        await grantCourse(owner, organizationId, courseId, 'course_purchase');
        expect(await accessService.canView(owner, contentId)).toBe(true);
        await expectStreamGranted(owner, contentId);
      });

      it('follower-gated: DENIES a non-follower, GRANTS a follower (canView + getStreamingUrl)', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const contentId = await makeContent({
          slug: 'org-follower',
          organizationId,
          policy: { isFollowerGated: true },
        });

        const [stranger] = await seedTestUsers(db, 1);
        expect(await accessService.canView(stranger, contentId)).toBe(false);
        await expectStreamDenied(stranger, contentId);

        const [follower] = await seedTestUsers(db, 1);
        await db
          .insert(organizationFollowers)
          .values({ userId: follower, organizationId });
        expect(await accessService.canView(follower, contentId)).toBe(true);
        await expectStreamGranted(follower, contentId);
      });

      it('management role bypasses courseOnly (sees all org content)', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const contentId = await makeContent({
          slug: 'org-courseonly-mgmt',
          organizationId,
          policy: { courseOnly: true },
        });
        const { stageId } = await makeCourse(organizationId);
        await linkPractice(stageId, contentId);

        const [manager] = await seedTestUsers(db, 1);
        await db.insert(organizationMemberships).values({
          userId: manager,
          organizationId,
          role: 'admin',
          status: 'active',
        });
        expect(await accessService.canView(manager, contentId)).toBe(true);
        await expectStreamGranted(manager, contentId);
      });
    });

    // ── canView — CREATOR route (personal content, orgId = null) ─────────

    describe('canView — creator route (personal content, no org)', () => {
      it('purchasable personal content: DENIES without purchase, GRANTS with purchase', async () => {
        // NEGATIVE — no purchase.
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);
        const contentId = await makeContent({
          slug: 'personal-paid',
          organizationId: null,
          policy: { isPurchasable: true, priceCents: 1500 },
        });
        const [buyer] = await seedTestUsers(db, 1);
        expect(await accessService.canView(buyer, contentId)).toBe(false);
        await expectStreamDenied(buyer, contentId);

        // POSITIVE — purchase verified (PurchaseService is the authority).
        mockPurchaseService.verifyPurchase.mockResolvedValue(true);
        expect(await accessService.canView(buyer, contentId)).toBe(true);
        await expectStreamGranted(buyer, contentId);
      });
    });

    // ── canView — entitlements-table additive grant (the new source) ─────

    describe('canView — stored entitlements grant (WP-6 forward-compat)', () => {
      it('a content_purchase entitlement grants tier-gated content with no subscription', async () => {
        mockPurchaseService.verifyPurchase.mockClear();
        mockPurchaseService.verifyPurchase.mockResolvedValue(false);

        const tierId = await seedTier(organizationId);
        const contentId = await makeContent({
          slug: 'entitlement-grant',
          organizationId,
          policy: { includedInTierIds: [tierId] },
        });

        const [holder] = await seedTestUsers(db, 1);
        // No subscription, no purchase — denied first (baseline).
        expect(await accessService.canView(holder, contentId)).toBe(false);

        // Stored entitlement is unioned in → now granted.
        await grantContent(
          holder,
          organizationId,
          contentId,
          'content_purchase'
        );
        expect(await accessService.canView(holder, contentId)).toBe(true);
        await expectStreamGranted(holder, contentId);
      });
    });

    // ── canEnterCourse ───────────────────────────────────────────────────

    describe('canEnterCourse', () => {
      it('grants entry on a course_purchase entitlement', async () => {
        const { courseId } = await makeCourse(organizationId);
        const [buyer] = await seedTestUsers(db, 1);
        expect(await accessService.canEnterCourse(buyer, courseId)).toBe(false);
        await grantCourse(buyer, organizationId, courseId, 'course_purchase');
        expect(await accessService.canEnterCourse(buyer, courseId)).toBe(true);
      });

      it('grants entry via a derived tier (course_tier_access + active subscription)', async () => {
        const tierId = await seedTier(organizationId);
        const { courseId } = await makeCourse(organizationId);
        // Codex-2pryk WP-6: course_tier_access now carries organization_id
        // (N1 composite-FK guarantee) — course + tier share this org.
        await db
          .insert(courseTierAccess)
          .values({ courseId, tierId, organizationId });

        // Subscriber to the granting tier — derived, no stored row.
        const [subscriber] = await seedTestUsers(db, 1);
        await db.insert(subscriptions).values(
          createTestSubscriptionInput(subscriber, organizationId, tierId, {
            status: 'active',
          })
        );
        expect(await accessService.canEnterCourse(subscriber, courseId)).toBe(
          true
        );

        // A user with no subscription to that tier is denied.
        const [outsider] = await seedTestUsers(db, 1);
        expect(await accessService.canEnterCourse(outsider, courseId)).toBe(
          false
        );
      });

      it('denies entry with no entitlement, and denies anonymous (null user)', async () => {
        const { courseId } = await makeCourse(organizationId);
        const [stranger] = await seedTestUsers(db, 1);
        expect(await accessService.canEnterCourse(stranger, courseId)).toBe(
          false
        );
        expect(await accessService.canEnterCourse(null, courseId)).toBe(false);
      });

      it('denies entry on a revoked or expired grant (instant revocation)', async () => {
        const { courseId: revokedCourse } = await makeCourse(organizationId);
        const { courseId: expiredCourse } = await makeCourse(organizationId);
        const [user] = await seedTestUsers(db, 1);

        await grantCourse(
          user,
          organizationId,
          revokedCourse,
          'course_purchase',
          {
            revokedAt: new Date(),
          }
        );
        await grantCourse(
          user,
          organizationId,
          expiredCourse,
          'course_purchase',
          {
            expiresAt: new Date(Date.now() - 60_000),
          }
        );

        expect(await accessService.canEnterCourse(user, revokedCourse)).toBe(
          false
        );
        expect(await accessService.canEnterCourse(user, expiredCourse)).toBe(
          false
        );
      });
    });

    // ── canEnterCoursesBatch — correctness + no-N+1 ──────────────────────

    describe('canEnterCoursesBatch', () => {
      it('resolves a mix of entitled and non-entitled courses', async () => {
        const tierId = await seedTier(organizationId);
        const purchased = await makeCourse(organizationId);
        const tierGranted = await makeCourse(organizationId);
        const locked = await makeCourse(organizationId);
        await db.insert(courseTierAccess).values({
          courseId: tierGranted.courseId,
          tierId,
          organizationId,
        });

        const [user] = await seedTestUsers(db, 1);
        await grantCourse(
          user,
          organizationId,
          purchased.courseId,
          'course_purchase'
        );
        await db.insert(subscriptions).values(
          createTestSubscriptionInput(user, organizationId, tierId, {
            status: 'active',
          })
        );

        const map = await accessService.canEnterCoursesBatch(user, [
          purchased.courseId,
          tierGranted.courseId,
          locked.courseId,
        ]);
        expect(map.get(purchased.courseId)).toBe(true);
        expect(map.get(tierGranted.courseId)).toBe(true);
        expect(map.get(locked.courseId)).toBe(false);
      });

      it('empty input and anonymous user return all-false without querying', async () => {
        const [user] = await seedTestUsers(db, 1);
        const empty = await accessService.canEnterCoursesBatch(user, []);
        expect(empty.size).toBe(0);
        const anon = await accessService.canEnterCoursesBatch(null, [
          crypto.randomUUID(),
        ]);
        expect([...anon.values()].every((v) => v === false)).toBe(true);
      });

      it('issues a BOUNDED query count independent of N (no N+1 on Neon HTTP)', async () => {
        // Wrap the db so every `.select()` (one per SQL round-trip in the batch
        // resolver) is counted; the count must not scale with N.
        const counts = { select: 0 };
        const countingDb = new Proxy(db, {
          get(target, prop, receiver) {
            if (prop === 'select') {
              return (...args: unknown[]) => {
                counts.select++;
                return (
                  target.select as unknown as (...a: unknown[]) => unknown
                )(...args);
              };
            }
            const value = Reflect.get(target, prop, receiver);
            return typeof value === 'function' ? value.bind(target) : value;
          },
        }) as typeof db;

        const batchService = new ContentAccessService({
          db: countingDb,
          environment: 'test',
          r2: r2Client,
          purchaseService: mockPurchaseService as unknown as PurchaseService,
        });

        const [user] = await seedTestUsers(db, 1);
        const many = Array.from({ length: 25 }, () => crypto.randomUUID());

        counts.select = 0;
        await batchService.canEnterCoursesBatch(user, many);
        const selectsForMany = counts.select;

        counts.select = 0;
        await batchService.canEnterCoursesBatch(user, [crypto.randomUUID()]);
        const selectsForOne = counts.select;

        // Constant round-trips (two SELECTs) regardless of course count.
        expect(selectsForMany).toBe(selectsForOne);
        expect(selectsForMany).toBeLessThanOrEqual(2);
      });
    });
  });
});
