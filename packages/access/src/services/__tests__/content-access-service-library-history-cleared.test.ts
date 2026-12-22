/**
 * "Clear your history" on the library read (Codex-4mxee.7.2): each item of
 * Your library carries when the person last cleared their History at the
 * piece's org (`org_visits.history_cleared_at`), and History lists only what
 * was finished after it.
 *
 * Pins: the viewer's own clear at an org reaches their items there; another
 * person at the same org is untouched; the viewer's items at another org are
 * untouched; one item per piece (the visit row never repeats a row).
 *
 * DB-BACKED. Seeds two orgs, two people and pieces of their own (unique
 * slugs) and calls no `cleanupDatabase`.
 */

import type { R2SigningClient } from '@codex/cloudflare-clients';
import {
  content,
  organizationMemberships,
  organizations,
  orgVisits,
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

const CLEARED_AT = new Date('2026-12-14T16:00:00.000Z');

describe('listUserLibrary — when History was last cleared', () => {
  let db: Database;
  let accessService: ContentAccessService;
  let viewerId: string;
  let otherId: string;
  let clearedOrgId: string;
  let elsewhereOrgId: string;

  async function seedOrg(name: string): Promise<string> {
    const [org] = await db
      .insert(organizations)
      .values({ name, slug: createUniqueSlug('lib-cleared-org') })
      .returning({ id: organizations.id });
    if (!org) throw new Error('Failed to seed org');
    return org.id;
  }

  async function seedPiece(orgId: string): Promise<string> {
    const [row] = await db
      .insert(content)
      .values({
        creatorId: viewerId,
        organizationId: orgId,
        title: 'Library cleared piece',
        slug: createUniqueSlug('lib-cleared'),
        contentType: 'written',
        contentBody: 'body',
        status: 'published',
        publishedAt: new Date(),
      })
      .returning({ id: content.id });
    if (!row) throw new Error('Failed to seed piece');
    return row.id;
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

    const [viewer, other] = await seedTestUsers(db, 2);
    if (!viewer || !other) throw new Error('Failed to seed users');
    viewerId = viewer;
    otherId = other;

    clearedOrgId = await seedOrg('Library cleared org');
    elsewhereOrgId = await seedOrg('Library elsewhere org');
    // Team memberships put each org's content in both libraries (an org has
    // one active owner, so the other person is an admin).
    await db.insert(organizationMemberships).values([
      {
        userId: viewerId,
        organizationId: clearedOrgId,
        role: 'owner',
        status: 'active',
      },
      {
        userId: viewerId,
        organizationId: elsewhereOrgId,
        role: 'owner',
        status: 'active',
      },
      {
        userId: otherId,
        organizationId: clearedOrgId,
        role: 'admin',
        status: 'active',
      },
    ]);

    await seedPiece(clearedOrgId);
    await seedPiece(clearedOrgId);
    await seedPiece(elsewhereOrgId);

    // The viewer cleared their History at one org; the other person has a
    // visit row there too, never cleared.
    await db.insert(orgVisits).values([
      {
        userId: viewerId,
        organizationId: clearedOrgId,
        lastSeenAt: CLEARED_AT,
        historyClearedAt: CLEARED_AT,
      },
      {
        userId: otherId,
        organizationId: clearedOrgId,
        lastSeenAt: CLEARED_AT,
      },
    ]);
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  const list = (userId: string, organizationId: string) =>
    accessService.listUserLibrary(userId, {
      organizationId,
      page: 1,
      limit: 50,
      filter: 'all',
      sortBy: 'recent',
      contentType: 'all',
      accessType: 'all',
      search: '',
    });

  it("carries the viewer's own clear on every item at that org, once each", async () => {
    const result = await list(viewerId, clearedOrgId);

    expect(result.items).toHaveLength(2);
    for (const item of result.items) {
      expect(item.historyClearedAt).toBe(CLEARED_AT.toISOString());
    }
  });

  it("leaves another person's items at the same org uncleared", async () => {
    const result = await list(otherId, clearedOrgId);

    expect(result.items).toHaveLength(2);
    for (const item of result.items) {
      expect(item.historyClearedAt).toBeNull();
    }
  });

  it("leaves the viewer's items at another org uncleared", async () => {
    const result = await list(viewerId, elsewhereOrgId);

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.historyClearedAt).toBeNull();
  });
});
