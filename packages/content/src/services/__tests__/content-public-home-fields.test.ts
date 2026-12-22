/**
 * The fields the Home's places ask of the public reads (Codex-4mxee.3.5),
 * against a real database:
 *   - `listPublic` `publishedAfter`: strictly after the instant (New since's
 *     See all past the first 50); the instant itself and earlier are left out;
 *   - `listPublic` `sort: 'popular'`: most viewed first (`view_count`), equal
 *     views newest first;
 *   - `CategoriesService.listPublicForOrg` `contentType`: only the topics with
 *     a piece of that kind, each counting only those.
 *
 * DB-BACKED. Seeds a fresh org of its own (unique slug), so no other row in
 * the database reaches these org-scoped reads; calls no `cleanupDatabase`.
 */

import { randomUUID } from 'node:crypto';
import {
  categories,
  content,
  contentCategories,
  organizations,
} from '@codex/database/schema';
import {
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CategoriesService } from '../categories-service';
import { ContentService } from '../content-service';

describe('public reads for the Home (Codex-4mxee.3.5)', () => {
  const token = `t${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  let db: Database;
  let contentService: ContentService;
  let categoriesService: CategoriesService;
  let creatorId: string;
  let orgId: string;
  const SINCE = new Date('2026-12-01T09:00:00.000Z');
  const ids = { before: '', atSince: '', after: '', later: '' };

  async function seedPiece(opts: {
    publishedAt: Date;
    viewCount?: number;
    contentType?: 'video' | 'audio' | 'written';
  }): Promise<string> {
    const [row] = await db
      .insert(content)
      .values({
        creatorId,
        organizationId: orgId,
        title: `Piece ${token}`,
        slug: createUniqueSlug('home-fields'),
        contentType: opts.contentType ?? 'written',
        contentBody: `body ${token}`,
        status: 'published',
        publishedAt: opts.publishedAt,
        viewCount: opts.viewCount ?? 0,
      })
      .returning({ id: content.id });
    if (!row) throw new Error('failed to seed piece');
    return row.id;
  }

  beforeAll(async () => {
    db = setupTestDatabase();
    contentService = new ContentService({ db, environment: 'test' });
    categoriesService = new CategoriesService({ db, environment: 'test' });

    const [creator] = await seedTestUsers(db, 1);
    if (!creator) throw new Error('failed to seed creator');
    creatorId = creator;

    const [org] = await db
      .insert(organizations)
      .values({ name: `Home fields ${token}`, slug: createUniqueSlug('homef') })
      .returning({ id: organizations.id });
    if (!org) throw new Error('failed to create org');
    orgId = org.id;

    // Views: `after` and `later` tie on 9, `before` leads with 40.
    ids.before = await seedPiece({
      publishedAt: new Date('2026-11-30T09:00:00.000Z'),
      viewCount: 40,
    });
    ids.atSince = await seedPiece({ publishedAt: SINCE, viewCount: 2 });
    ids.after = await seedPiece({
      publishedAt: new Date('2026-12-02T09:00:00.000Z'),
      viewCount: 9,
    });
    ids.later = await seedPiece({
      publishedAt: new Date('2026-12-03T09:00:00.000Z'),
      viewCount: 9,
    });
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  describe('listPublic publishedAfter', () => {
    it('lists only pieces published strictly after the instant, newest first', async () => {
      const result = await contentService.listPublic({
        orgId,
        page: 1,
        limit: 50,
        sort: 'newest',
        publishedAfter: SINCE,
      });
      expect(result.items.map((item) => item.id)).toEqual([
        ids.later,
        ids.after,
      ]);
      expect(result.pagination.total).toBe(2);
    });

    it('without it, lists them all', async () => {
      const result = await contentService.listPublic({
        orgId,
        page: 1,
        limit: 50,
        sort: 'newest',
      });
      expect(result.items).toHaveLength(4);
    });
  });

  describe('listPublic sort popular', () => {
    it('most viewed first; equal views, newest first', async () => {
      const result = await contentService.listPublic({
        orgId,
        page: 1,
        limit: 50,
        sort: 'popular',
      });
      expect(result.items.map((item) => item.id)).toEqual([
        ids.before,
        ids.later,
        ids.after,
        ids.atSince,
      ]);
    });
  });

  describe('listPublicForOrg contentType', () => {
    let videoTopicSlug = '';
    let writtenTopicSlug = '';

    beforeAll(async () => {
      const video = await seedPiece({
        publishedAt: new Date('2026-12-04T09:00:00.000Z'),
        contentType: 'video',
      });
      videoTopicSlug = `video-${token}`;
      writtenTopicSlug = `written-${token}`;
      const [videoTopic, writtenTopic] = await db
        .insert(categories)
        .values([
          {
            creatorId,
            organizationId: orgId,
            name: `Video ${token}`,
            slug: videoTopicSlug,
            sortOrder: 0,
          },
          {
            creatorId,
            organizationId: orgId,
            name: `Written ${token}`,
            slug: writtenTopicSlug,
            sortOrder: 1,
          },
        ])
        .returning({ id: categories.id });
      if (!videoTopic || !writtenTopic)
        throw new Error('failed to seed topics');
      // The video topic holds the video and one written piece; the written
      // topic holds two written pieces.
      await db.insert(contentCategories).values([
        { contentId: video, categoryId: videoTopic.id },
        { contentId: ids.after, categoryId: videoTopic.id },
        { contentId: ids.before, categoryId: writtenTopic.id },
        { contentId: ids.later, categoryId: writtenTopic.id },
      ]);
    });

    it('without one, lists every topic with all its pieces counted', async () => {
      const rows = await categoriesService.listPublicForOrg(orgId);
      expect(rows.map((row) => [row.slug, row.contentCount])).toEqual([
        [videoTopicSlug, 2],
        [writtenTopicSlug, 2],
      ]);
    });

    it('with one, lists only the topics holding that kind, counting only it', async () => {
      const video = await categoriesService.listPublicForOrg(orgId, {
        contentType: 'video',
      });
      expect(video.map((row) => [row.slug, row.contentCount])).toEqual([
        [videoTopicSlug, 1],
      ]);

      const written = await categoriesService.listPublicForOrg(orgId, {
        contentType: 'written',
      });
      expect(written.map((row) => [row.slug, row.contentCount])).toEqual([
        [videoTopicSlug, 1],
        [writtenTopicSlug, 2],
      ]);

      const audio = await categoriesService.listPublicForOrg(orgId, {
        contentType: 'audio',
      });
      expect(audio).toEqual([]);
    });
  });
});
