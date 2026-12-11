/**
 * Removed from Continue stays removed (Codex-4mxee.3.3, D1 decision 3).
 *
 * `dismissFromContinue` stamps `video_playback.dismissed_at` on the person's
 * own row, so the removal goes with the account and holds on every device; the
 * library row carries it for Continue to skip; the person's next progress save
 * clears it. The `in_progress` filter still lists the piece: it is still under
 * way, and Your library's filter shows it (the skip belongs to Continue).
 *
 * DB-backed: run on a throwaway database.
 */

import {
  createR2SigningClientFromEnv,
  type R2SigningClient,
} from '@codex/cloudflare-clients';
import { ContentService, MediaItemService } from '@codex/content';
import {
  organizationMemberships,
  organizations,
  videoPlayback,
} from '@codex/database/schema';
import type { PurchaseService } from '@codex/purchase';
import { NotFoundError } from '@codex/service-errors';
import {
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { getOriginalKey } from '@codex/transcoding';
import type { ListUserLibraryInput } from '@codex/validation';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ContentAccessService } from '../ContentAccessService';

describe('removed from Continue stays removed', () => {
  let db: Database;
  let accessService: ContentAccessService;
  let contentService: ContentService;
  let mediaService: MediaItemService;
  let r2Client: R2SigningClient;
  let viewerId: string;
  let otherUserId: string;
  let organizationId: string;
  /** Half played by the viewer and by another person; the viewer removes it. */
  let removedId: string;
  /** Half played by the viewer, never removed. */
  let underWayId: string;
  /** Never played by the viewer. */
  let unplayedId: string;
  const PLAYED_AT = new Date('2026-12-01T09:00:00.000Z');

  beforeAll(async () => {
    db = setupTestDatabase();
    const config = { db, environment: 'test' as const };

    contentService = new ContentService(config);
    mediaService = new MediaItemService(config);
    r2Client = createR2SigningClientFromEnv();

    accessService = new ContentAccessService({
      db,
      environment: 'test',
      r2: r2Client,
      purchaseService: {
        verifyPurchase: vi.fn(async () => false),
      } as unknown as PurchaseService,
    });

    const [viewer, other] = await seedTestUsers(db, 2);
    if (!viewer || !other) throw new Error('Failed to seed users');
    viewerId = viewer;
    otherUserId = other;

    const [org] = await db
      .insert(organizations)
      .values({ name: 'Continue Org', slug: createUniqueSlug('continue-org') })
      .returning();
    if (!org) throw new Error('Failed to seed org');
    organizationId = org.id;

    // An owner membership puts the org's content in the viewer's library and
    // lets their progress save pass its access check.
    await db.insert(organizationMemberships).values({
      userId: viewerId,
      organizationId,
      role: 'owner',
      status: 'active',
    });

    removedId = (await createPublishedContent('removed')).id;
    underWayId = (await createPublishedContent('under-way')).id;
    unplayedId = (await createPublishedContent('unplayed')).id;

    const halfPlayed = { positionSeconds: 60, durationSeconds: 120 };
    await db.insert(videoPlayback).values([
      {
        userId: viewerId,
        contentId: removedId,
        ...halfPlayed,
        updatedAt: PLAYED_AT,
      },
      { userId: viewerId, contentId: underWayId, ...halfPlayed },
      // Someone else's row on the same piece: the viewer's removal is theirs.
      { userId: otherUserId, contentId: removedId, ...halfPlayed },
    ]);
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  async function createPublishedContent(slugSuffix: string) {
    const media = await mediaService.create(
      {
        title: slugSuffix,
        mediaType: 'video',
        mimeType: 'video/mp4',
        r2Key: getOriginalKey(
          viewerId,
          crypto.randomUUID(),
          `${slugSuffix}.mp4`
        ),
        fileSizeBytes: 1024,
      },
      viewerId
    );
    await mediaService.markAsReady(
      media.id,
      {
        hlsMasterPlaylistKey: `hls/${slugSuffix}/master.m3u8`,
        thumbnailKey: `thumbnails/${slugSuffix}.jpg`,
        durationSeconds: 120,
      },
      viewerId
    );
    const item = await contentService.create(
      {
        organizationId,
        title: slugSuffix,
        slug: createUniqueSlug(slugSuffix),
        contentType: 'video',
        mediaItemId: media.id,
        priceCents: 0,
        tags: [],
      },
      viewerId
    );
    await contentService.publish(item.id, viewerId);
    return item;
  }

  const list = (filter: ListUserLibraryInput['filter']) =>
    accessService.listUserLibrary(viewerId, {
      organizationId,
      page: 1,
      limit: 50,
      filter,
      sortBy: 'recent',
      contentType: 'all',
      accessType: 'all',
      search: '',
    });

  const rowOf = async (userId: string, contentId: string) =>
    db.query.videoPlayback.findFirst({
      where: and(
        eq(videoPlayback.userId, userId),
        eq(videoPlayback.contentId, contentId)
      ),
    });

  it("stamps the person's own row only, and leaves its last play alone", async () => {
    await accessService.dismissFromContinue(viewerId, removedId);

    const mine = await rowOf(viewerId, removedId);
    expect(mine?.dismissedAt).toBeInstanceOf(Date);
    expect(mine?.updatedAt.toISOString()).toBe(PLAYED_AT.toISOString());
    expect(mine?.positionSeconds).toBe(60);

    const theirs = await rowOf(otherUserId, removedId);
    expect(theirs?.dismissedAt).toBeNull();
  });

  it('the library row carries the removal; the in_progress filter still lists it', async () => {
    const result = await list('in_progress');
    const removed = result.items.find((i) => i.content.id === removedId);
    const underWay = result.items.find((i) => i.content.id === underWayId);

    // Still under way: Your library's filter shows it.
    expect(removed).toBeDefined();
    expect(Number.isNaN(Date.parse(removed?.progress?.dismissedAt ?? ''))).toBe(
      false
    );
    expect(underWay?.progress?.dismissedAt).toBeNull();
    expect(result.pagination.total).toBe(2);
  });

  it('is a NotFoundError for a piece the person has no progress on', async () => {
    await expect(
      accessService.dismissFromContinue(viewerId, unplayedId)
    ).rejects.toBeInstanceOf(NotFoundError);
    // Another person's progress is not theirs to remove.
    await expect(
      accessService.dismissFromContinue(otherUserId, underWayId)
    ).rejects.toBeInstanceOf(NotFoundError);
    expect((await rowOf(viewerId, underWayId))?.dismissedAt).toBeNull();
  });

  it('the next progress save clears it: playing it again brings it back', async () => {
    await accessService.savePlaybackProgress(viewerId, {
      contentId: removedId,
      positionSeconds: 70,
      durationSeconds: 120,
      completed: false,
    });

    expect((await rowOf(viewerId, removedId))?.dismissedAt).toBeNull();
    const result = await list('all');
    const removed = result.items.find((i) => i.content.id === removedId);
    expect(removed?.progress?.dismissedAt).toBeNull();
  });
});
