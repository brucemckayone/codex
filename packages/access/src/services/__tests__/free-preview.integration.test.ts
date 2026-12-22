/**
 * The free preview's rule, against real Postgres (Codex-4mxee.12.4, D2
 * decision 5).
 *
 * `getFreePreview` answers a piece's 30-second preview key only when the
 * piece is published, live, in a live org, its media ready with a preview,
 * and the piece PLAINLY free (`isPublicContent`). Every other case is the one
 * null. The route's stub suite (content-api
 * content-access-free-preview.test.ts) cannot see that WHERE; this file pins
 * it.
 *
 * DB-BACKED: written, not run in the lane (the local database is shared).
 * Every row this file writes is deleted in `afterAll`.
 */

import { content, mediaItems, organizations } from '@codex/database/schema';
import {
  createTestContentInput,
  createTestMediaItemInput,
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContentAccessService } from '../ContentAccessService';

type R2 = ConstructorParameters<typeof ContentAccessService>[0]['r2'];
type Purchases = ConstructorParameters<
  typeof ContentAccessService
>[0]['purchaseService'];

describe('getFreePreview: whose preview anyone may play', () => {
  let db: Database;
  let svc: ContentAccessService;
  let creatorId: string;
  let orgId: string;
  let deadOrgId: string;
  const contentIds: string[] = [];
  const mediaIds: string[] = [];
  const ids: Record<string, string> = {};

  async function media(
    overrides: Parameters<typeof createTestMediaItemInput>[1] = {}
  ): Promise<string> {
    const [row] = await db
      .insert(mediaItems)
      .values(
        createTestMediaItemInput(creatorId, {
          status: 'ready',
          hlsPreviewKey: `${creatorId}/hls/preview/preview.m3u8`,
          durationSeconds: 900,
          ...overrides,
        })
      )
      .returning({ id: mediaItems.id });
    if (!row) throw new Error('failed to seed media');
    mediaIds.push(row.id);
    return row.id;
  }

  async function piece(
    key: string,
    overrides: Parameters<typeof createTestContentInput>[1] = {},
    mediaOverrides: Parameters<typeof createTestMediaItemInput>[1] = {}
  ): Promise<void> {
    const [row] = await db
      .insert(content)
      .values(
        createTestContentInput(creatorId, {
          organizationId: orgId,
          contentType: 'video',
          mediaItemId: await media(mediaOverrides),
          status: 'published',
          publishedAt: new Date(),
          isFree: true,
          ...overrides,
        })
      )
      .returning({ id: content.id });
    if (!row) throw new Error(`failed to seed ${key}`);
    contentIds.push(row.id);
    ids[key] = row.id;
  }

  beforeAll(async () => {
    db = setupTestDatabase();
    const [creator] = await seedTestUsers(db, 1);
    if (!creator) throw new Error('failed to seed creator');
    creatorId = creator;
    const r2 = new Proxy(
      {},
      {
        get: () => {
          throw new Error('signing ran: the preview signs nothing');
        },
      }
    ) as R2;
    // Nor a purchase check: a free piece's preview asks no one for a grant.
    const purchaseService: Purchases = {
      verifyPurchase: async () => {
        throw new Error('a purchase check ran: the preview checks no purchase');
      },
    };
    svc = new ContentAccessService({
      db,
      environment: 'test',
      r2,
      purchaseService,
    });

    const [org, dead] = await db
      .insert(organizations)
      .values([
        { name: 'Preview org', slug: createUniqueSlug('preview') },
        {
          name: 'Gone org',
          slug: createUniqueSlug('preview-gone'),
          deletedAt: new Date(),
        },
      ])
      .returning({ id: organizations.id });
    if (!org || !dead) throw new Error('failed to create orgs');
    orgId = org.id;
    deadOrgId = dead.id;

    await piece('free');
    await piece('freeAudio', { contentType: 'audio' }, { mediaType: 'audio' });
    await piece('paid', {
      isFree: false,
      isPurchasable: true,
      priceCents: 900,
    });
    await piece('priced', { priceCents: 500 });
    await piece('members', { isFree: false, isTierGated: true });
    await piece('followers', { isFollowerGated: true });
    await piece('team', { isTeamOnly: true });
    await piece('portalOnly', { courseOnly: true });
    await piece('draft', { status: 'draft', publishedAt: null });
    await piece('deleted', { deletedAt: new Date() });
    await piece('notReady', {}, { status: 'transcoding' });
    await piece('noPreview', {}, { hlsPreviewKey: null });
    await piece('mediaGone', {}, { deletedAt: new Date() });
    await piece('article', { contentType: 'written', mediaItemId: null });
    await piece('deadOrg', { organizationId: deadOrgId });
  });

  afterAll(async () => {
    if (contentIds.length) {
      await db.delete(content).where(inArray(content.id, contentIds));
    }
    if (mediaIds.length) {
      await db.delete(mediaItems).where(inArray(mediaItems.id, mediaIds));
    }
    await db.delete(organizations).where(eq(organizations.id, orgId));
    await db.delete(organizations).where(eq(organizations.id, deadOrgId));
    await teardownTestDatabase();
  });

  it('answers a published, plainly free video its preview key', async () => {
    expect(await svc.getFreePreview(ids.free ?? '')).toEqual({
      kind: 'video',
      previewKey: `${creatorId}/hls/preview/preview.m3u8`,
      durationSeconds: 900,
    });
  });

  it('answers a free recording as audio', async () => {
    expect((await svc.getFreePreview(ids.freeAudio ?? ''))?.kind).toBe('audio');
  });

  it.each([
    'paid',
    'priced',
    'members',
    'followers',
    'team',
    'portalOnly',
  ])('refuses a %s piece: it is not plainly free', async (key) => {
    expect(await svc.getFreePreview(ids[key] ?? '')).toBeNull();
  });

  it.each([
    'draft',
    'deleted',
    'notReady',
    'noPreview',
    'mediaGone',
    'article',
    'deadOrg',
  ])('refuses a %s piece: nothing to play', async (key) => {
    expect(await svc.getFreePreview(ids[key] ?? '')).toBeNull();
  });

  it('refuses an id that names nothing', async () => {
    expect(
      await svc.getFreePreview('00000000-0000-4000-8000-000000000000')
    ).toBeNull();
  });
});
