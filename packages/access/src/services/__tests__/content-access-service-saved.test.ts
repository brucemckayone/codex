/**
 * Saved, with the account (Codex-4mxee.3.2, D1 decision 3), against a real
 * database: what may be saved, what the list returns, and that each row is
 * the person's own.
 *
 * The rule (see `content-access/saved-items.ts`): a piece whose own page
 * loads for anyone, i.e. published, not deleted, in no deleted org. A save of
 * anything else is the same 404 as no such id; a saved piece that leaves the
 * rule leaves the list and comes back with it.
 *
 * DB-backed: run on a throwaway database.
 */

import { ContentService, MediaItemService } from '@codex/content';
import {
  content,
  organizationMemberships,
  organizations,
  savedItems,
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
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ContentAccessService } from '../ContentAccessService';

describe('Saved, with the account', () => {
  let db: Database;
  let accessService: ContentAccessService;
  let contentService: ContentService;
  let mediaService: MediaItemService;
  let creatorId: string;
  let viewerId: string;
  let otherUserId: string;
  let orgId: string;
  let otherOrgId: string;
  let goneOrgId: string;
  let firstId: string;
  let secondId: string;
  let otherOrgPieceId: string;
  let draftId: string;
  let goneOrgPieceId: string;

  beforeAll(async () => {
    db = setupTestDatabase();
    const config = { db, environment: 'test' as const };
    contentService = new ContentService(config);
    mediaService = new MediaItemService(config);
    accessService = new ContentAccessService({
      db,
      environment: 'test',
      r2: { generateSignedUrl: vi.fn(), getObjectText: vi.fn() },
      purchaseService: {
        verifyPurchase: vi.fn(async () => false),
      } as unknown as PurchaseService,
      r2PublicUrlBase: 'https://cdn.test',
    });

    const [creator, viewer, other] = await seedTestUsers(db, 3);
    if (!creator || !viewer || !other) throw new Error('Failed to seed users');
    creatorId = creator;
    viewerId = viewer;
    otherUserId = other;

    const orgs = await db
      .insert(organizations)
      .values([
        { name: 'Saved Org', slug: createUniqueSlug('saved-org') },
        { name: 'Other Org', slug: createUniqueSlug('saved-other') },
        { name: 'Gone Org', slug: createUniqueSlug('saved-gone') },
      ])
      .returning({ id: organizations.id });
    const [a, b, c] = orgs;
    if (!a || !b || !c) throw new Error('Failed to seed orgs');
    orgId = a.id;
    otherOrgId = b.id;
    goneOrgId = c.id;
    // The publish gate only lets a team member add content to an org.
    await db.insert(organizationMemberships).values(
      [orgId, otherOrgId, goneOrgId].map((organizationId) => ({
        userId: creatorId,
        organizationId,
        role: 'owner' as const,
        status: 'active' as const,
      }))
    );

    firstId = (await createContent(orgId, 'first', true)).id;
    secondId = (await createContent(orgId, 'second', true)).id;
    otherOrgPieceId = (await createContent(otherOrgId, 'elsewhere', true)).id;
    draftId = (await createContent(orgId, 'draft', false)).id;
    goneOrgPieceId = (await createContent(goneOrgId, 'gone-org', true)).id;
    await db
      .update(organizations)
      .set({ deletedAt: new Date() })
      .where(eq(organizations.id, goneOrgId));
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  async function createContent(
    organizationId: string,
    slugSuffix: string,
    publish: boolean
  ) {
    const media = await mediaService.create(
      {
        title: slugSuffix,
        mediaType: 'video',
        mimeType: 'video/mp4',
        r2Key: getOriginalKey(
          creatorId,
          crypto.randomUUID(),
          `${slugSuffix}.mp4`
        ),
        fileSizeBytes: 1024,
      },
      creatorId
    );
    await mediaService.markAsReady(
      media.id,
      {
        hlsMasterPlaylistKey: `hls/${slugSuffix}/master.m3u8`,
        thumbnailKey: `thumbnails/${slugSuffix}.jpg`,
        durationSeconds: 120,
      },
      creatorId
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
      creatorId
    );
    if (publish) await contentService.publish(item.id, creatorId);
    return item;
  }

  const list = (userId: string, organizationId?: string) =>
    accessService.listSavedItems(userId, {
      page: 1,
      limit: 50,
      ...(organizationId ? { organizationId } : {}),
    });
  const ids = (page: Awaited<ReturnType<typeof list>>) =>
    page.items.map((i) => i.content.id);

  it('saves a published piece, newest first, with its card fields', async () => {
    expect(await accessService.saveItem(viewerId, firstId)).toBe(true);
    expect(await accessService.saveItem(viewerId, secondId)).toBe(true);
    expect(await accessService.saveItem(viewerId, otherOrgPieceId)).toBe(true);

    const page = await list(viewerId);
    expect(ids(page)).toEqual([otherOrgPieceId, secondId, firstId]);
    expect(page.pagination.total).toBe(3);
    const second = page.items.find((i) => i.content.id === secondId);
    expect(second?.content.thumbnailUrl).toBe(
      'https://cdn.test/thumbnails/second.jpg'
    );
    expect(second?.content.durationSeconds).toBe(120);
  });

  it('saving one already saved changes nothing and keeps its place', async () => {
    expect(await accessService.saveItem(viewerId, firstId)).toBe(false);
    expect(ids(await list(viewerId))).toEqual([
      otherOrgPieceId,
      secondId,
      firstId,
    ]);
  });

  it("keeps one org's pieces on that org's site", async () => {
    expect(ids(await list(viewerId, orgId))).toEqual([secondId, firstId]);
  });

  it('a draft, a piece in a deleted org, or no such id is the same 404, and nothing is written', async () => {
    for (const id of [draftId, goneOrgPieceId, crypto.randomUUID()]) {
      await expect(accessService.saveItem(viewerId, id)).rejects.toBeInstanceOf(
        NotFoundError
      );
    }
    const rows = await db
      .select()
      .from(savedItems)
      .where(
        and(eq(savedItems.userId, viewerId), eq(savedItems.contentId, draftId))
      );
    expect(rows).toHaveLength(0);
  });

  it('each person has their own Saved', async () => {
    expect((await list(otherUserId)).items).toEqual([]);
    // Another person removing it does not touch the viewer's save.
    expect(await accessService.unsaveItem(otherUserId, firstId)).toBe(false);
    expect(ids(await list(viewerId))).toContain(firstId);
  });

  it('a saved piece unpublished since leaves the list, and comes back with it', async () => {
    await db
      .update(content)
      .set({ status: 'draft' })
      .where(eq(content.id, secondId));
    const hidden = await list(viewerId);
    expect(ids(hidden)).not.toContain(secondId);
    expect(hidden.pagination.total).toBe(2);

    await db
      .update(content)
      .set({ status: 'published' })
      .where(eq(content.id, secondId));
    expect(ids(await list(viewerId))).toContain(secondId);
  });

  it('removing is a soft delete; saving again brings it back as new', async () => {
    expect(await accessService.unsaveItem(viewerId, firstId)).toBe(true);
    expect(ids(await list(viewerId))).not.toContain(firstId);
    const [kept] = await db
      .select()
      .from(savedItems)
      .where(
        and(eq(savedItems.userId, viewerId), eq(savedItems.contentId, firstId))
      );
    expect(kept?.deletedAt).toBeInstanceOf(Date);
    // Removing again changes nothing.
    expect(await accessService.unsaveItem(viewerId, firstId)).toBe(false);

    expect(await accessService.saveItem(viewerId, firstId)).toBe(true);
    expect(ids(await list(viewerId))[0]).toBe(firstId);
  });
});
