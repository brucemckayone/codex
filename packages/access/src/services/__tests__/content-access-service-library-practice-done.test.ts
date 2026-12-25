/**
 * `ContentAccessService.listUserLibrary` — a practice marked done
 * (Codex-bvctn).
 *
 * Mark as done writes a `practice_completions` row, the source of truth for
 * course progress, and leaves `video_playback` short of its 95% `completed`
 * flag. The library read used to judge "under way" by playback alone, so a
 * practice the person had finished stayed in Continue for good. The row now
 * says when the practice was marked done, and the `in_progress` filter skips
 * it, for this person only.
 */

import {
  createR2SigningClientFromEnv,
  type R2SigningClient,
} from '@codex/cloudflare-clients';
import { ContentService, MediaItemService } from '@codex/content';
import {
  organizationMemberships,
  organizations,
  practiceCompletions,
  videoPlayback,
} from '@codex/database/schema';
import type { PurchaseService } from '@codex/purchase';
import {
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { getOriginalKey } from '@codex/transcoding';
import type { ListUserLibraryInput } from '@codex/validation';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ContentAccessService } from '../ContentAccessService';

describe('listUserLibrary — a practice marked done leaves Continue', () => {
  let db: Database;
  let accessService: ContentAccessService;
  let contentService: ContentService;
  let mediaService: MediaItemService;
  let r2Client: R2SigningClient;
  let viewerId: string;
  let otherUserId: string;
  let organizationId: string;
  /** Half played, and marked done by the viewer. */
  let donePracticeId: string;
  /** Half played by the viewer; marked done by another person only. */
  let underWayId: string;
  /** Marked done by the viewer, and never played. */
  let onlyTickedId: string;
  /** Never played, and marked done by another person only. */
  let untouchedId: string;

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
      .values({ name: 'Practice Org', slug: createUniqueSlug('practice-org') })
      .returning();
    if (!org) throw new Error('Failed to seed org');
    organizationId = org.id;

    // An owner membership puts the org's content in the viewer's library.
    await db.insert(organizationMemberships).values({
      userId: viewerId,
      organizationId,
      role: 'owner',
      status: 'active',
    });

    donePracticeId = (await createPublishedContent('done-practice')).id;
    underWayId = (await createPublishedContent('under-way')).id;
    onlyTickedId = (await createPublishedContent('only-ticked')).id;
    untouchedId = (await createPublishedContent('untouched')).id;

    // Both half played by the viewer: under way by playback alone.
    await db.insert(videoPlayback).values([
      {
        userId: viewerId,
        contentId: donePracticeId,
        positionSeconds: 60,
        durationSeconds: 120,
        completed: false,
      },
      {
        userId: viewerId,
        contentId: underWayId,
        positionSeconds: 60,
        durationSeconds: 120,
        completed: false,
      },
    ]);

    await db.insert(practiceCompletions).values([
      { userId: viewerId, contentId: donePracticeId, source: 'manual' },
      // Someone else's completion must not touch the viewer's Continue.
      { userId: otherUserId, contentId: underWayId, source: 'manual' },
      { userId: viewerId, contentId: onlyTickedId, source: 'manual' },
      { userId: otherUserId, contentId: untouchedId, source: 'manual' },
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

  it('the in_progress read skips a practice the person marked done', async () => {
    const result = await list('in_progress');
    const ids = result.items.map((i) => i.content.id);

    expect(ids).not.toContain(donePracticeId);
    expect(ids).toContain(underWayId);
    // The count agrees with the rows, so the page count is honest.
    expect(result.pagination.total).toBe(1);
  });

  it('another person marking it done does not take it out of Continue', async () => {
    const result = await list('in_progress');

    expect(result.items.map((i) => i.content.id)).toEqual([underWayId]);
  });

  it('the row says when the practice was marked done, and null when not', async () => {
    const result = await list('all');
    const done = result.items.find((i) => i.content.id === donePracticeId);
    const underWay = result.items.find((i) => i.content.id === underWayId);

    expect(done?.progress?.practiceCompletedAt).toEqual(expect.any(String));
    expect(
      Number.isNaN(Date.parse(done?.progress?.practiceCompletedAt ?? ''))
    ).toBe(false);
    // Only the viewer's own completion counts.
    expect(underWay?.progress?.practiceCompletedAt).toBeNull();
    // Playback alone still reads as under way: the mark is a separate fact.
    expect(done?.progress?.completed).toBe(false);
    // The row says it too, the same date.
    expect(done?.practiceCompletedAt).toBe(done?.progress?.practiceCompletedAt);
    expect(underWay?.practiceCompletedAt).toBeNull();
  });

  it('one ticked and never played says when on its row, and has no made-up place', async () => {
    const { items } = await list('all');
    const ticked = items.find((i) => i.content.id === onlyTickedId);
    expect(ticked?.practiceCompletedAt).toEqual(expect.any(String));
    expect(ticked?.progress).toBeNull();
    const untouched = items.find((i) => i.content.id === untouchedId);
    expect(untouched).toMatchObject({
      practiceCompletedAt: null,
      progress: null,
    });
  });

  it('is finished, and not still to begin: each filter, and its count', async () => {
    const read = async (filter: ListUserLibraryInput['filter']) => {
      const { items, pagination } = await list(filter);
      return {
        ids: items.map((i) => i.content.id).sort(),
        total: pagination.total,
      };
    };
    expect(await read('completed')).toEqual({
      ids: [donePracticeId, onlyTickedId].sort(),
      total: 2,
    });
    expect(await read('not_started')).toEqual({ ids: [untouchedId], total: 1 });
    expect(await read('in_progress')).toEqual({ ids: [underWayId], total: 1 });
  });
});
