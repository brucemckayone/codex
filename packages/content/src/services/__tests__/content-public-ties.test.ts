/**
 * The public list's order is total (Codex-4mxee.10.10, the lead's step 5,
 * 2026-12-17): pieces that tie on what a sort compares come back in id order,
 * ascending, as the studio's list already does. The seed publishes 11 of the
 * show org's 29 pieces at one instant; with nothing to break the tie,
 * Postgres was free to hand them back in any order, page by page, and the
 * browser's copy (which sorts the same pieces itself, `publishedAt` then
 * `id`) drew them in another order than the server's first page.
 *
 * Every sort is checked, and paged: a list that is not total can repeat a
 * row on one page and skip it on the next.
 *
 * DB-BACKED. Seeds a fresh org of its own (unique slug), so no other row in
 * the database reaches these org-scoped reads; calls no `cleanupDatabase`.
 */

import { randomUUID } from 'node:crypto';
import { content, organizations } from '@codex/database/schema';
import {
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContentService } from '../content-service';

describe('the public list breaks every tie by id', () => {
  const token = `t${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  let db: Database;
  let contentService: ContentService;
  let creatorId: string;
  let orgId: string;
  /** As the seed has them: 11 pieces published at one instant. */
  const TIED_AT = new Date('2026-09-19T10:50:07.000Z');
  const tied: string[] = [];
  let newer = '';
  let older = '';

  async function seedPiece(publishedAt: Date): Promise<string> {
    const [row] = await db
      .insert(content)
      .values({
        creatorId,
        organizationId: orgId,
        // One title for all: the title sort ties too.
        title: `Piece ${token}`,
        slug: createUniqueSlug('ties'),
        contentType: 'written',
        contentBody: `body ${token}`,
        status: 'published',
        publishedAt,
        viewCount: 0,
      })
      .returning({ id: content.id });
    if (!row) throw new Error('failed to seed piece');
    return row.id;
  }

  /** Every page of a sort, `limit` at a time, joined. */
  async function paged(
    sort: 'newest' | 'oldest' | 'title' | 'popular',
    limit: number
  ): Promise<string[]> {
    const ids: string[] = [];
    for (let page = 1; page <= 20; page++) {
      const result = await contentService.listPublic({
        orgId,
        page,
        limit,
        sort,
      });
      ids.push(...result.items.map((item) => item.id));
      if (page >= result.pagination.totalPages) break;
    }
    return ids;
  }

  beforeAll(async () => {
    db = setupTestDatabase();
    contentService = new ContentService({ db, environment: 'test' });

    const [creator] = await seedTestUsers(db, 1);
    if (!creator) throw new Error('failed to seed creator');
    creatorId = creator;

    const [org] = await db
      .insert(organizations)
      .values({ name: `Ties ${token}`, slug: createUniqueSlug('ties') })
      .returning({ id: organizations.id });
    if (!org) throw new Error('failed to create org');
    orgId = org.id;

    older = await seedPiece(new Date('2026-09-01T09:00:00.000Z'));
    for (let i = 0; i < 11; i++) tied.push(await seedPiece(TIED_AT));
    newer = await seedPiece(new Date('2026-10-01T09:00:00.000Z'));
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  // uuids compare in Postgres as their bytes, which is their lowercase
  // text's order: the browser's `a.id < b.id`.
  const byId = (ids: readonly string[]) => [...ids].sort();

  it('newest: publishedAt descending, then id ascending, page after page', async () => {
    const expected = [newer, ...byId(tied), older];
    expect(await paged('newest', 50)).toEqual(expected);
    expect(await paged('newest', 4)).toEqual(expected);
  });

  it('oldest: publishedAt ascending, then id ascending', async () => {
    const expected = [older, ...byId(tied), newer];
    expect(await paged('oldest', 50)).toEqual(expected);
    expect(await paged('oldest', 4)).toEqual(expected);
  });

  it('title: one title for all, so id ascending', async () => {
    const expected = byId([older, ...tied, newer]);
    expect(await paged('title', 50)).toEqual(expected);
    expect(await paged('title', 4)).toEqual(expected);
  });

  it('popular: no views anywhere, so newest, then id', async () => {
    const expected = [newer, ...byId(tied), older];
    expect(await paged('popular', 50)).toEqual(expected);
    expect(await paged('popular', 4)).toEqual(expected);
  });
});
