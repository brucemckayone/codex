/**
 * Topics on library items (Codex-4mxee.3.5): each item of Your library
 * carries its topic slugs, as the public list's items do, for the library's
 * topic filter and a topic's Carry on.
 *
 * Pins: the live categories the piece is filed under in its own space, in
 * topic order (`sortOrder`, then name); a deleted topic and a join row naming
 * another org's topic (a piece moved between spaces keeps old rows) are left
 * out; a piece with no topic carries `[]`.
 *
 * DB-BACKED. Seeds an org and pieces of its own (unique slugs) and calls no
 * `cleanupDatabase`.
 */

import type { R2SigningClient } from '@codex/cloudflare-clients';
import {
  categories,
  content,
  contentCategories,
  organizationMemberships,
  organizations,
} from '@codex/database/schema';
import type { PurchaseService } from '@codex/purchase';
import {
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ContentAccessService } from '../ContentAccessService';

describe('listUserLibrary — topics on library items', () => {
  let db: Database;
  let accessService: ContentAccessService;
  let viewerId: string;
  let organizationId: string;
  let otherOrgId: string;
  let filedId: string;
  let bareId: string;
  const slugs = { first: '', second: '', deleted: '', otherOrg: '' };

  async function seedOrg(name: string): Promise<string> {
    const [org] = await db
      .insert(organizations)
      .values({ name, slug: createUniqueSlug('lib-topics-org') })
      .returning({ id: organizations.id });
    if (!org) throw new Error('Failed to seed org');
    return org.id;
  }

  async function seedPiece(): Promise<string> {
    const [row] = await db
      .insert(content)
      .values({
        creatorId: viewerId,
        organizationId,
        title: 'Library topics piece',
        slug: createUniqueSlug('lib-topics'),
        contentType: 'written',
        contentBody: 'body',
        status: 'published',
        publishedAt: new Date(),
      })
      .returning({ id: content.id });
    if (!row) throw new Error('Failed to seed piece');
    return row.id;
  }

  async function seedTopic(
    orgId: string,
    name: string,
    sortOrder: number,
    deleted = false
  ): Promise<{ id: string; slug: string }> {
    const [row] = await db
      .insert(categories)
      .values({
        creatorId: viewerId,
        organizationId: orgId,
        name,
        slug: createUniqueSlug(name.toLowerCase()),
        sortOrder,
        ...(deleted ? { deletedAt: new Date() } : {}),
      })
      .returning({ id: categories.id, slug: categories.slug });
    if (!row) throw new Error('Failed to seed topic');
    return row;
  }

  beforeAll(async () => {
    db = setupTestDatabase();
    accessService = new ContentAccessService({
      db,
      environment: 'test',
      // No stream is signed here: the library read never calls R2.
      r2: {} as unknown as R2SigningClient,
      purchaseService: {
        verifyPurchase: vi.fn(async () => false),
      } as unknown as PurchaseService,
    });

    const [viewer] = await seedTestUsers(db, 1);
    if (!viewer) throw new Error('Failed to seed users');
    viewerId = viewer;

    organizationId = await seedOrg('Library topics org');
    otherOrgId = await seedOrg('Library topics other org');
    // An owner membership puts the org's content in the viewer's library.
    await db.insert(organizationMemberships).values({
      userId: viewerId,
      organizationId,
      role: 'owner',
      status: 'active',
    });

    filedId = await seedPiece();
    bareId = await seedPiece();

    // Seeded out of order, so the order is the topics', not the inserts'.
    const second = await seedTopic(organizationId, 'Second', 2);
    const first = await seedTopic(organizationId, 'First', 1);
    const deleted = await seedTopic(organizationId, 'Deleted', 0, true);
    const otherOrg = await seedTopic(otherOrgId, 'Elsewhere', 0);
    slugs.first = first.slug;
    slugs.second = second.slug;
    slugs.deleted = deleted.slug;
    slugs.otherOrg = otherOrg.slug;
    await db.insert(contentCategories).values(
      [second, first, deleted, otherOrg].map((topic) => ({
        contentId: filedId,
        categoryId: topic.id,
      }))
    );
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  const list = () =>
    accessService.listUserLibrary(viewerId, {
      organizationId,
      page: 1,
      limit: 50,
      filter: 'all',
      sortBy: 'recent',
      contentType: 'all',
      accessType: 'all',
      search: '',
    });

  it('carries the piece’s live topics in its own space, in topic order', async () => {
    const result = await list();
    const filed = result.items.find((i) => i.content.id === filedId);

    expect(filed?.content.categorySlugs).toEqual([slugs.first, slugs.second]);
  });

  it('a piece with no topic carries an empty list', async () => {
    const result = await list();
    const bare = result.items.find((i) => i.content.id === bareId);

    expect(bare).toBeDefined();
    expect(bare?.content.categorySlugs).toEqual([]);
  });

  // Codex-4mxee.7.2: Your library's Newest order reads it.
  it('carries when the piece was published, as an ISO string', async () => {
    const result = await list();
    const filed = result.items.find((i) => i.content.id === filedId);

    expect(filed?.content.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("an article carries its reading time, by the public list's own rule", async () => {
    const result = await list();
    const filed = result.items.find((i) => i.content.id === filedId);

    // Its body is one word: the reader's floor (READING_MIN_SECONDS).
    expect(filed?.content.readingSeconds).toBeGreaterThan(0);
  });
});
