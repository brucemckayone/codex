/**
 * Undo on For you's Continue (Codex-4mxee.10.6; prototype H, kit/app.js
 * `data-ct-undo`): "Remove from Continue" and "Mark as finished" put back
 * EXACTLY what was there, the piece, its place (the row's own `updatedAt`,
 * which orders Continue) and its position in the piece.
 *
 * `savePlaybackProgress` cannot do either: its position only moves on, its
 * `completed` only sets, and it stamps now, which would move the piece to the
 * front. So each undo is its own narrow write on the person's own row.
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
import { ConflictError, NotFoundError } from '@codex/service-errors';
import {
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { getOriginalKey } from '@codex/transcoding';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ContentAccessService } from '../ContentAccessService';

describe('undo on Continue', () => {
  let db: Database;
  let accessService: ContentAccessService;
  let contentService: ContentService;
  let mediaService: MediaItemService;
  let r2Client: R2SigningClient;
  let viewerId: string;
  let otherUserId: string;
  let organizationId: string;
  /** Half played, then removed from Continue. */
  let removedId: string;
  /** Half played, then marked as finished. */
  let finishedId: string;
  /** Half played, never finished. */
  let underWayId: string;
  /** Never played by the viewer. */
  let unplayedId: string;
  const PLAYED_AT = new Date('2026-12-01T09:00:00.000Z');
  const HALF = { positionSeconds: 60, durationSeconds: 120 };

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
      .values({ name: 'Undo Org', slug: createUniqueSlug('undo-org') })
      .returning();
    if (!org) throw new Error('Failed to seed org');
    organizationId = org.id;

    // An owner membership lets the viewer's progress save pass its access check.
    await db.insert(organizationMemberships).values({
      userId: viewerId,
      organizationId,
      role: 'owner',
      status: 'active',
    });

    removedId = (await createPublishedContent('removed')).id;
    finishedId = (await createPublishedContent('finished')).id;
    underWayId = (await createPublishedContent('under-way')).id;
    unplayedId = (await createPublishedContent('unplayed')).id;

    await db.insert(videoPlayback).values([
      { userId: viewerId, contentId: removedId, ...HALF, updatedAt: PLAYED_AT },
      {
        userId: viewerId,
        contentId: finishedId,
        ...HALF,
        updatedAt: PLAYED_AT,
      },
      {
        userId: viewerId,
        contentId: underWayId,
        ...HALF,
        updatedAt: PLAYED_AT,
      },
      // Someone else's finished row on the same piece: never theirs to undo.
      {
        userId: otherUserId,
        contentId: finishedId,
        positionSeconds: 120,
        durationSeconds: 120,
        completed: true,
      },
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

  const rowOf = async (userId: string, contentId: string) =>
    db.query.videoPlayback.findFirst({
      where: and(
        eq(videoPlayback.userId, userId),
        eq(videoPlayback.contentId, contentId)
      ),
    });

  describe('restoreToContinue', () => {
    it('brings a removed piece back in its own place, at its own position', async () => {
      await accessService.dismissFromContinue(viewerId, removedId);
      expect((await rowOf(viewerId, removedId))?.dismissedAt).toBeInstanceOf(
        Date
      );

      await accessService.restoreToContinue(viewerId, removedId);

      const row = await rowOf(viewerId, removedId);
      expect(row?.dismissedAt).toBeNull();
      // Its place: the last play's time, not now.
      expect(row?.updatedAt.toISOString()).toBe(PLAYED_AT.toISOString());
      expect(row?.positionSeconds).toBe(60);
      expect(row?.completed).toBe(false);
    });

    it('is a NotFoundError for a piece the person has no progress on', async () => {
      await expect(
        accessService.restoreToContinue(viewerId, unplayedId)
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(
        accessService.restoreToContinue(otherUserId, underWayId)
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('unfinishPlayback', () => {
    it('puts a finished piece back: its position, unfinished, in its place', async () => {
      // "Mark as finished" saves the end, as the browser's markFinished does.
      await accessService.savePlaybackProgress(viewerId, {
        contentId: finishedId,
        positionSeconds: 120,
        durationSeconds: 120,
        completed: false,
      });
      const marked = await rowOf(viewerId, finishedId);
      expect(marked?.completed).toBe(true);
      expect(marked?.positionSeconds).toBe(120);

      await accessService.unfinishPlayback(viewerId, {
        contentId: finishedId,
        ...HALF,
        updatedAt: PLAYED_AT.toISOString(),
      });

      const row = await rowOf(viewerId, finishedId);
      expect(row).toMatchObject({ ...HALF, completed: false });
      expect(row?.updatedAt.toISOString()).toBe(PLAYED_AT.toISOString());
      // Another person's finish on the same piece is untouched.
      expect((await rowOf(otherUserId, finishedId))?.completed).toBe(true);
    });

    it('in the library it is under way again', async () => {
      const result = await accessService.listUserLibrary(viewerId, {
        organizationId,
        page: 1,
        limit: 50,
        filter: 'in_progress',
        sortBy: 'recent',
        contentType: 'all',
        accessType: 'all',
        search: '',
      });
      const item = result.items.find((i) => i.content.id === finishedId);
      expect(item?.progress).toMatchObject({ ...HALF, completed: false });
    });

    it('is a ConflictError when nothing finished is there to undo', async () => {
      // Not finished.
      await expect(
        accessService.unfinishPlayback(viewerId, {
          contentId: underWayId,
          ...HALF,
          updatedAt: PLAYED_AT.toISOString(),
        })
      ).rejects.toBeInstanceOf(ConflictError);
      // Never played.
      await expect(
        accessService.unfinishPlayback(viewerId, {
          contentId: unplayedId,
          ...HALF,
          updatedAt: PLAYED_AT.toISOString(),
        })
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('never moves a row on in time: a later time than its own is refused', async () => {
      await accessService.savePlaybackProgress(viewerId, {
        contentId: underWayId,
        positionSeconds: 120,
        durationSeconds: 120,
        completed: false,
      });
      const finished = await rowOf(viewerId, underWayId);
      const later = new Date((finished?.updatedAt.getTime() ?? 0) + 60_000);

      await expect(
        accessService.unfinishPlayback(viewerId, {
          contentId: underWayId,
          ...HALF,
          updatedAt: later.toISOString(),
        })
      ).rejects.toBeInstanceOf(ConflictError);
      expect((await rowOf(viewerId, underWayId))?.completed).toBe(true);
    });
  });
});
