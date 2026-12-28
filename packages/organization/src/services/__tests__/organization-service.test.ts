/**
 * Organization Service Tests
 *
 * Comprehensive test suite for OrganizationService covering:
 * - Organization creation (valid, slug uniqueness)
 * - Organization retrieval (by id, by slug)
 * - Organization updates (fields, slug conflicts)
 * - Organization deletion (soft delete)
 * - List operations (pagination, search, sorting)
 * - Slug validation and availability
 * - Error handling
 *
 * Test Count: 20+ tests
 *
 * Database Isolation:
 * - Uses neon-testing for ephemeral branch per test file
 * - No cleanup needed between tests - fresh database for this file
 * - Tests are fully isolated and idempotent
 */

import * as schema from '@codex/database/schema';
import {
  createTestContentInput,
  createTestSubscriptionInput,
  createTestTierInput,
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  takeFirst,
  teardownTestDatabase,
  validateDatabaseConnection,
} from '@codex/test-utils';
import type { CreateOrganizationInput } from '@codex/validation';
import { eq } from 'drizzle-orm';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  ConflictError,
  MemberNotFoundError,
  NotFoundError,
  OrganizationNotFoundError,
  OwnershipTransferRequiredError,
} from '../../errors';
import {
  type MemberDeparture,
  OrganizationService,
} from '../organization-service';

/**
 * Stands in for the `R2_PUBLIC_URL_BASE` binding (Codex-8so68). Mirrors the
 * value in `workers/organization-api/wrangler.jsonc`.
 */
const ASSET_CDN_BASE = 'https://cdn-assets.revelations.studio';

// Uses workflow-level Neon branch in CI, LOCAL_PROXY locally

describe('OrganizationService', () => {
  let db: Database;
  let service: OrganizationService;
  let defaultTestUserId: string;

  beforeAll(async () => {
    db = setupTestDatabase();

    // Validate database connection before running tests
    // This helps catch connection issues early with better error messages
    try {
      await validateDatabaseConnection(db);
    } catch (error) {
      console.warn(
        'Database connection failed - tests will be skipped:',
        (error as Error).message
      );
      throw error; // Re-throw to fail the test suite if database is expected but not available
    }

    // Codex-8so68: `logoUrl` must resolve to the asset CDN named by the
    // worker's `R2_PUBLIC_URL_BASE` binding. Without a base the logo gate
    // fails closed, so the service under test needs one — and every logo
    // fixture below must sit under it.
    service = new OrganizationService({
      db,
      environment: 'test',
      r2PublicUrlBase: ASSET_CDN_BASE,
    });

    // Seed a default test user for create() calls that need a userId
    const [userId] = await seedTestUsers(db, 1);
    defaultTestUserId = userId;
  });

  // No cleanup needed between tests - neon-testing provides fresh database per file

  afterAll(async () => {
    await teardownTestDatabase();
  });

  describe('create', () => {
    it('should create organization with valid data', async () => {
      const input: CreateOrganizationInput = {
        name: 'Test Organization',
        slug: createUniqueSlug('test-org'),
        description: 'A test organization',
        logoUrl: `${ASSET_CDN_BASE}/logos/test-org/lg.webp`,
        websiteUrl: 'https://example.com',
      };

      const result = await service.create(input, defaultTestUserId);

      expect(result.id).toBeDefined();
      expect(result.name).toBe(input.name);
      expect(result.slug).toBe(input.slug);
      expect(result.description).toBe(input.description);
      expect(result.logoUrl).toBe(input.logoUrl);
      expect(result.websiteUrl).toBe(input.websiteUrl);
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
      expect(result.deletedAt).toBeNull();
    });

    it('should create organization with minimal data', async () => {
      const input: CreateOrganizationInput = {
        name: 'Minimal Org',
        slug: createUniqueSlug('minimal'),
      };

      const result = await service.create(input, defaultTestUserId);

      expect(result.name).toBe(input.name);
      expect(result.slug).toBe(input.slug);
      expect(result.description).toBeNull();
      expect(result.logoUrl).toBeNull();
      expect(result.websiteUrl).toBeNull();
    });

    it('should auto-create owner membership for the creating user', async () => {
      const org = await service.create(
        { name: 'Owner Test Org', slug: createUniqueSlug('owner-test') },
        defaultTestUserId
      );

      const membership = await service.getMyMembership(
        org.id,
        defaultTestUserId
      );

      expect(membership.role).toBe('owner');
      // MyMembershipResponse's `status`, read from the real row (Codex-4mxee.10.8).
      expect(membership.status).toBe('active');
      expect(membership.joinedAt).not.toBeNull();
      expect(membership.pendingOwnershipOffer).toBeNull();
    });

    // Codex-2hxff.2: the owner membership and the ownership period that the
    // money follows are written together, starting when the org does.
    it("opens the creator's ownership period at the org's creation", async () => {
      const org = await service.create(
        { name: 'Period Test Org', slug: createUniqueSlug('period-test') },
        defaultTestUserId
      );

      const periods = await db.query.organizationOwnershipPeriods.findMany({
        where: (p, { eq }) => eq(p.organizationId, org.id),
      });

      expect(periods).toHaveLength(1);
      expect(periods[0]).toMatchObject({
        userId: defaultTestUserId,
        source: 'created',
        endedAt: null,
      });
      expect(periods[0]?.startedAt.getTime()).toBe(org.createdAt.getTime());
    });

    it('should throw ConflictError for duplicate slug', async () => {
      const slug = createUniqueSlug('duplicate');

      await service.create(
        {
          name: 'First Org',
          slug,
        },
        defaultTestUserId
      );

      await expect(
        service.create(
          {
            name: 'Second Org',
            slug, // Same slug
          },
          defaultTestUserId
        )
      ).rejects.toThrow(ConflictError);
    });
  });

  describe('get', () => {
    it('should retrieve organization by id', async () => {
      const created = await service.create(
        {
          name: 'Test Org',
          slug: createUniqueSlug('test'),
        },
        defaultTestUserId
      );

      const result = await service.get(created.id);

      expect(result).not.toBeNull();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(created.name);
    });

    it('should return null for non-existent organization', async () => {
      const result = await service.get('00000000-0000-0000-0000-000000000000');

      expect(result).toBeNull();
    });

    it('should return null for soft-deleted organization', async () => {
      const created = await service.create(
        {
          name: 'To Delete',
          slug: createUniqueSlug('delete'),
        },
        defaultTestUserId
      );

      await service.delete(created.id);
      const result = await service.get(created.id);

      expect(result).toBeNull();
    });
  });

  describe('getBySlug', () => {
    it('should retrieve organization by slug', async () => {
      const slug = createUniqueSlug('test-slug');
      const created = await service.create(
        {
          name: 'Test Org',
          slug,
        },
        defaultTestUserId
      );

      const result = await service.getBySlug(slug);

      expect(result).not.toBeNull();
      expect(result?.id).toBe(created.id);
      expect(result?.slug).toBe(slug);
    });

    it('should be case-insensitive', async () => {
      const slug = createUniqueSlug('case-test');
      await service.create(
        {
          name: 'Test Org',
          slug: slug.toLowerCase(),
        },
        defaultTestUserId
      );

      const result = await service.getBySlug(slug.toUpperCase());

      expect(result).not.toBeNull();
    });

    it('should return null for non-existent slug', async () => {
      const result = await service.getBySlug('non-existent-slug');

      expect(result).toBeNull();
    });

    it('should return null for soft-deleted organization', async () => {
      const slug = createUniqueSlug('deleted');
      const created = await service.create(
        {
          name: 'To Delete',
          slug,
        },
        defaultTestUserId
      );

      await service.delete(created.id);
      const result = await service.getBySlug(slug);

      expect(result).toBeNull();
    });
  });

  describe('update', () => {
    it('should update organization name', async () => {
      const created = await service.create(
        {
          name: 'Original Name',
          slug: createUniqueSlug('test'),
        },
        defaultTestUserId
      );

      const updated = await service.update(created.id, {
        name: 'Updated Name',
      });

      expect(updated.name).toBe('Updated Name');
      expect(updated.updatedAt.getTime()).toBeGreaterThan(
        created.updatedAt.getTime()
      );
    });

    it('should update organization description', async () => {
      const created = await service.create(
        {
          name: 'Test',
          slug: createUniqueSlug('test'),
        },
        defaultTestUserId
      );

      const updated = await service.update(created.id, {
        description: 'New description',
      });

      expect(updated.description).toBe('New description');
    });

    it('should update organization slug', async () => {
      const created = await service.create(
        {
          name: 'Test',
          slug: createUniqueSlug('old-slug'),
        },
        defaultTestUserId
      );

      const newSlug = createUniqueSlug('new-slug');
      const updated = await service.update(created.id, {
        slug: newSlug,
      });

      expect(updated.slug).toBe(newSlug);
    });

    it('should throw OrganizationNotFoundError if organization does not exist', async () => {
      await expect(
        service.update('00000000-0000-0000-0000-000000000000', {
          name: 'New Name',
        })
      ).rejects.toThrow(OrganizationNotFoundError);
    });

    it('should throw ConflictError if updating to existing slug', async () => {
      const slug1 = createUniqueSlug('slug1');
      const slug2 = createUniqueSlug('slug2');

      await service.create({ name: 'Org 1', slug: slug1 }, defaultTestUserId);
      const org2 = await service.create(
        { name: 'Org 2', slug: slug2 },
        defaultTestUserId
      );

      await expect(
        service.update(org2.id, { slug: slug1 }) // Try to use slug1
      ).rejects.toThrow(ConflictError);
    });

    it('should update multiple fields at once', async () => {
      const created = await service.create(
        {
          name: 'Test',
          slug: createUniqueSlug('test'),
        },
        defaultTestUserId
      );

      const updated = await service.update(created.id, {
        name: 'New Name',
        description: 'New Description',
        logoUrl: `${ASSET_CDN_BASE}/logos/test-org/new-lg.webp`,
        websiteUrl: 'https://example.com/new-site',
      });

      expect(updated.name).toBe('New Name');
      expect(updated.description).toBe('New Description');
      expect(updated.logoUrl).toBe(
        `${ASSET_CDN_BASE}/logos/test-org/new-lg.webp`
      );
      expect(updated.websiteUrl).toBe('https://example.com/new-site');
    });
  });

  describe('delete', () => {
    it('should soft delete organization', async () => {
      const created = await service.create(
        {
          name: 'To Delete',
          slug: createUniqueSlug('delete'),
        },
        defaultTestUserId
      );

      await service.delete(created.id);

      const result = await service.get(created.id);
      expect(result).toBeNull();
    });

    it('refuses while somebody has a plan in it, and not once that has ended', async () => {
      const { id } = await service.create(
        { name: 'With plans', slug: createUniqueSlug('delete-plans') },
        defaultTestUserId
      );
      const tier = takeFirst(
        await db
          .insert(schema.subscriptionTiers)
          .values(createTestTierInput(id))
          .returning()
      );
      const [memberId] = await seedTestUsers(db, 1);
      const plan = takeFirst(
        await db
          .insert(schema.subscriptions)
          .values(
            createTestSubscriptionInput(memberId ?? '', id, tier.id, {
              status: 'cancelling',
            })
          )
          .returning()
      );

      await expect(service.delete(id)).rejects.toMatchObject({
        code: 'SPACE_HAS_PLANS',
        statusCode: 409,
      });
      expect(await service.get(id)).not.toBeNull();

      await db
        .update(schema.subscriptions)
        .set({ status: 'cancelled', endedAt: new Date() })
        .where(eq(schema.subscriptions.id, plan.id));
      await service.delete(id);
      expect(await service.get(id)).toBeNull();
    });

    it('should throw OrganizationNotFoundError if organization does not exist', async () => {
      await expect(
        service.delete('00000000-0000-0000-0000-000000000000')
      ).rejects.toThrow(OrganizationNotFoundError);
    });

    it('should throw OrganizationNotFoundError if already deleted', async () => {
      const created = await service.create(
        {
          name: 'To Delete',
          slug: createUniqueSlug('delete'),
        },
        defaultTestUserId
      );

      await service.delete(created.id);

      await expect(service.delete(created.id)).rejects.toThrow(
        OrganizationNotFoundError
      );
    });
  });

  describe('list', () => {
    // Store created organization IDs for this suite
    let createdOrgIds: string[];

    beforeEach(async () => {
      // Create test organizations and track their IDs
      createdOrgIds = [];
      for (let i = 0; i < 5; i++) {
        const org = await service.create(
          {
            name: `Organization ${i}`,
            slug: createUniqueSlug(`org-${i}`),
            description: `Description for org ${i}`,
          },
          defaultTestUserId
        );
        createdOrgIds.push(org.id);
      }
    });

    it('should list all organizations', async () => {
      const result = await service.list();

      // Verify we have at least the organizations we created
      expect(result.items.length).toBeGreaterThanOrEqual(5);
      expect(result.pagination.total).toBeGreaterThanOrEqual(5);
      expect(result.pagination.page).toBe(1);

      // Verify our created organizations are in the list
      const ourOrgIds = createdOrgIds;
      for (const orgId of ourOrgIds) {
        expect(result.items.some((org) => org.id === orgId)).toBe(true);
      }
    });

    it('should paginate organization list', async () => {
      // Create isolated test data with unique prefix for filtering
      const testPrefix = `paginate-test-${Date.now()}`;
      const createdIds: string[] = [];

      for (let i = 0; i < 5; i++) {
        const org = await service.create(
          {
            name: `${testPrefix} Org ${i}`,
            slug: createUniqueSlug(`paginate-${i}`),
          },
          defaultTestUserId
        );
        createdIds.push(org.id);
      }

      // Query only our test data using search filter
      const page1 = await service.list(
        { search: testPrefix },
        { page: 1, limit: 2 }
      );
      const page2 = await service.list(
        { search: testPrefix },
        { page: 2, limit: 2 }
      );

      expect(page1.items).toHaveLength(2);
      expect(page1.pagination.total).toBe(5);
      expect(page1.pagination.totalPages).toBe(3);

      expect(page2.items).toHaveLength(2);
      expect(page1.items[0]!.id).not.toBe(page2.items[0]!.id);

      // Verify all returned items are from our test data
      const allReturnedIds = [...page1.items, ...page2.items].map((o) => o.id);
      for (const id of allReturnedIds) {
        expect(createdIds).toContain(id);
      }
    });

    it('should search by name', async () => {
      await service.create(
        {
          name: 'Unique Search Term',
          slug: createUniqueSlug('unique'),
        },
        defaultTestUserId
      );

      const result = await service.list({ search: 'Unique Search' });

      expect(result.items.length).toBeGreaterThan(0);
      expect(result.items.some((org) => org.name.includes('Unique'))).toBe(
        true
      );
    });

    it('should search by description', async () => {
      const result = await service.list({ search: 'Description for org 1' });

      expect(result.items.length).toBeGreaterThan(0);
    });

    it('should not return soft-deleted organizations', async () => {
      // Get the organization before deletion
      const orgBefore = await service.get(createdOrgIds[0]!);
      expect(orgBefore).toBeDefined();
      expect(orgBefore?.deletedAt).toBeNull();

      // Delete the organization
      await service.delete(createdOrgIds[0]!);

      // Verify it's gone
      const orgAfter = await service.get(createdOrgIds[0]!);
      expect(orgAfter).toBeNull();

      // Verify it doesn't appear in list
      const list = await service.list();
      expect(list.items.some((org) => org.id === createdOrgIds[0]!)).toBe(
        false
      );
    });
  });

  describe('isSlugAvailable', () => {
    it('should return true for available slug', async () => {
      const available = await service.isSlugAvailable('new-unique-slug');

      expect(available).toBe(true);
    });

    it('should return false for taken slug', async () => {
      const slug = createUniqueSlug('taken');
      await service.create(
        {
          name: 'Test',
          slug,
        },
        defaultTestUserId
      );

      const available = await service.isSlugAvailable(slug);

      expect(available).toBe(false);
    });

    it('should be case-insensitive', async () => {
      const slug = createUniqueSlug('test-case');
      await service.create(
        {
          name: 'Test',
          slug: slug.toLowerCase(),
        },
        defaultTestUserId
      );

      const available = await service.isSlugAvailable(slug.toUpperCase());

      expect(available).toBe(false);
    });

    it('should return true for deleted organization slug', async () => {
      const slug = createUniqueSlug('deleted');
      const created = await service.create(
        {
          name: 'To Delete',
          slug,
        },
        defaultTestUserId
      );

      await service.delete(created.id);

      const available = await service.isSlugAvailable(slug);

      expect(available).toBe(true);
    });
  });

  describe('pagination determinism', () => {
    it('should return consistent order across pages with identical timestamps', async () => {
      // Create isolated test data with unique prefix for filtering
      const testPrefix = `determ-test-${Date.now()}`;

      // Create multiple organizations rapidly to potentially have identical timestamps
      const orgs = await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          service.create(
            {
              name: `${testPrefix} Org ${i}`,
              slug: createUniqueSlug(`determ-${i}`),
            },
            defaultTestUserId
          )
        )
      );

      // Get page 1 and page 2 with small page size (filtered to our test data)
      const page1 = await service.list(
        { search: testPrefix, sortBy: 'createdAt', sortOrder: 'desc' },
        { page: 1, limit: 3 }
      );
      const page2 = await service.list(
        { search: testPrefix, sortBy: 'createdAt', sortOrder: 'desc' },
        { page: 2, limit: 3 }
      );

      // Collect IDs from both pages
      const page1Ids = page1.items.map((org) => org.id);
      const page2Ids = page2.items.map((org) => org.id);
      const allIds = [...page1Ids, ...page2Ids];

      // Verify we got exactly our 6 orgs across 2 pages
      expect(page1Ids).toHaveLength(3);
      expect(page2Ids).toHaveLength(3);
      expect(allIds).toHaveLength(6);

      // Verify no duplicates exist across pages (deterministic ordering)
      const uniqueIds = new Set(allIds);
      expect(uniqueIds.size).toBe(6);

      // Verify all returned IDs are from our created orgs
      const createdIds = new Set(orgs.map((org) => org.id));
      for (const id of allIds) {
        expect(createdIds.has(id)).toBe(true);
      }
    });

    it('should maintain consistent order when fetching same page multiple times', async () => {
      // Create isolated test data with unique prefix for filtering
      const testPrefix = `consistency-test-${Date.now()}`;

      // Create test organizations (sequentially to ensure distinct timestamps)
      for (let i = 0; i < 4; i++) {
        await service.create(
          {
            name: `${testPrefix} Org ${i}`,
            slug: createUniqueSlug(`consistency-${i}`),
          },
          defaultTestUserId
        );
      }

      // Fetch the same filtered page multiple times
      const fetch1 = await service.list(
        { search: testPrefix, sortBy: 'createdAt', sortOrder: 'desc' },
        { page: 1, limit: 3 }
      );
      const fetch2 = await service.list(
        { search: testPrefix, sortBy: 'createdAt', sortOrder: 'desc' },
        { page: 1, limit: 3 }
      );
      const fetch3 = await service.list(
        { search: testPrefix, sortBy: 'createdAt', sortOrder: 'desc' },
        { page: 1, limit: 3 }
      );

      // All fetches should return items in the same order
      const ids1 = fetch1.items.map((org) => org.id);
      const ids2 = fetch2.items.map((org) => org.id);
      const ids3 = fetch3.items.map((org) => org.id);

      expect(ids1).toHaveLength(3);
      expect(ids1).toEqual(ids2);
      expect(ids2).toEqual(ids3);
    });
  });

  /**
   * Member Management Tests
   *
   * Tests for organization member CRUD operations:
   * - listMembers: Paginated member listing with filters
   * - inviteMember: Adding users to organizations
   * - updateMemberRole: Changing member roles with safety checks
   * - removeMember: Removing members with safety checks
   */
  describe('member management', () => {
    let memberMgmtTestOrgId: string;
    let memberMgmtTestUserIds: [string, string, string, string];
    let memberMgmtInviterUserId: string;

    beforeEach(async () => {
      // Create test users first (needed for org creation's auto-owner membership)
      memberMgmtTestUserIds = await seedTestUsers(db, 4);
      memberMgmtInviterUserId = memberMgmtTestUserIds[0];

      // Create test organization — auto-creates owner membership for inviter
      const org = await service.create(
        {
          name: `Test Org ${Date.now()}`,
          slug: createUniqueSlug('test-org'),
        },
        memberMgmtInviterUserId
      );
      memberMgmtTestOrgId = org.id;
    });

    describe('listMembers', () => {
      beforeEach(async () => {
        // Add initial members to organization
        await db.insert(schema.organizationMemberships).values([
          {
            organizationId: memberMgmtTestOrgId,
            userId: memberMgmtTestUserIds[1],
            role: 'admin',
            status: 'active',
            invitedBy: memberMgmtInviterUserId,
          },
          {
            organizationId: memberMgmtTestOrgId,
            userId: memberMgmtTestUserIds[2],
            role: 'member',
            status: 'active',
            invitedBy: memberMgmtInviterUserId,
          },
          {
            organizationId: memberMgmtTestOrgId,
            userId: memberMgmtTestUserIds[3],
            role: 'member',
            status: 'inactive',
            invitedBy: memberMgmtInviterUserId,
          },
        ]);
      });

      it('should return paginated list of members, excluding removed ones', async () => {
        const result = await service.listMembers(memberMgmtTestOrgId, {
          page: 1,
          limit: 10,
        });

        // The fixture seeds four memberships, but userIds[3] is 'inactive' —
        // i.e. soft-deleted by removeMember. The default list must not return
        // it, or a removed member reappears on the team page.
        expect(result.items).toHaveLength(3); // owner + admin + 1 active member
        expect(result.items.map((m) => m.userId)).not.toContain(
          memberMgmtTestUserIds[3]
        );
        expect(result.items.every((m) => m.status !== 'inactive')).toBe(true);
        expect(result.pagination.page).toBe(1);
        expect(result.pagination.limit).toBe(10);
        expect(result.pagination.total).toBe(3);
        expect(result.pagination.totalPages).toBe(1);
      });

      it('should filter members by role', async () => {
        const result = await service.listMembers(memberMgmtTestOrgId, {
          page: 1,
          limit: 10,
          role: 'admin',
        });

        expect(result.items).toHaveLength(1);
        expect(result.items[0]!.role).toBe('admin');
      });

      it('should filter members by status', async () => {
        const result = await service.listMembers(memberMgmtTestOrgId, {
          page: 1,
          limit: 10,
          status: 'active',
        });

        expect(result.items).toHaveLength(3); // owner + admin + active member
        expect(result.items.every((m) => m.status === 'active')).toBe(true);
      });

      it('should paginate correctly with small page size', async () => {
        const result = await service.listMembers(memberMgmtTestOrgId, {
          page: 1,
          limit: 2,
        });

        expect(result.items).toHaveLength(2);
        expect(result.pagination.totalPages).toBe(2);
        expect(result.pagination.page).toBe(1);
      });

      it('should have only the auto-created owner for a new organization', async () => {
        const [newUserId] = await seedTestUsers(db, 1);
        const newOrg = await service.create(
          {
            name: `New Org ${Date.now()}`,
            slug: createUniqueSlug('new-org'),
          },
          newUserId
        );

        const result = await service.listMembers(newOrg.id, {
          page: 1,
          limit: 10,
        });

        expect(result.items).toHaveLength(1);
        expect(result.pagination.total).toBe(1);
        expect(result.items[0]!.role).toBe('owner');
        expect(result.items[0]!.userId).toBe(newUserId);
      });

      it('should include user details in response', async () => {
        const result = await service.listMembers(memberMgmtTestOrgId, {
          page: 1,
          limit: 10,
        });

        expect(result.items[0]).toHaveProperty('userId');
        expect(result.items[0]).toHaveProperty('name');
        expect(result.items[0]).toHaveProperty('email');
        expect(result.items[0]).toHaveProperty('avatarUrl');
        expect(result.items[0]).toHaveProperty('role');
        expect(result.items[0]).toHaveProperty('status');
        expect(result.items[0]).toHaveProperty('joinedAt');
      });
    });

    describe('inviteMember', () => {
      // Helper to get user email
      async function getUserEmail(userId: string): Promise<string> {
        const user = await db.query.users.findFirst({
          where: (users, { eq }) => eq(users.id, userId),
          columns: { email: true },
        });
        if (!user) {
          throw new Error(`User not found: ${userId}`);
        }
        return user.email;
      }

      let newUserId: string;

      beforeEach(async () => {
        // Create a user to invite
        [newUserId] = await seedTestUsers(db, 1);
      });

      it('should create membership with valid email', async () => {
        const email = await getUserEmail(newUserId);

        const result = await service.inviteMember(
          memberMgmtTestOrgId,
          { email, role: 'member' },
          memberMgmtInviterUserId
        );

        expect(result.userId).toBe(newUserId);
        expect(result.role).toBe('member');
        expect(result.status).toBe('active');
        expect(result.joinedAt).toBeInstanceOf(Date);
        expect(result.id).toBeDefined();
      });

      it('should set role correctly', async () => {
        const email = await getUserEmail(newUserId);

        const result = await service.inviteMember(
          memberMgmtTestOrgId,
          { email, role: 'admin' },
          memberMgmtInviterUserId
        );

        expect(result.role).toBe('admin');
      });

      it('should set status to active by default', async () => {
        const email = await getUserEmail(newUserId);

        const result = await service.inviteMember(
          memberMgmtTestOrgId,
          { email, role: 'creator' },
          memberMgmtInviterUserId
        );

        expect(result.status).toBe('active');
      });

      it('should throw NotFoundError for non-existent user', async () => {
        await expect(
          service.inviteMember(
            memberMgmtTestOrgId,
            { email: 'nonexistent@example.com', role: 'member' },
            memberMgmtInviterUserId
          )
        ).rejects.toThrow(NotFoundError);
      });

      it('should throw ConflictError for duplicate member', async () => {
        const email = await getUserEmail(memberMgmtTestUserIds[1]);

        // First invite should succeed
        await service.inviteMember(
          memberMgmtTestOrgId,
          { email, role: 'member' },
          memberMgmtInviterUserId
        );

        // Second invite should fail
        await expect(
          service.inviteMember(
            memberMgmtTestOrgId,
            { email, role: 'admin' },
            memberMgmtInviterUserId
          )
        ).rejects.toThrow(ConflictError);
      });
    });

    describe('updateMemberRole', () => {
      beforeEach(async () => {
        // Add a test member
        await db.insert(schema.organizationMemberships).values({
          organizationId: memberMgmtTestOrgId,
          userId: memberMgmtTestUserIds[1],
          role: 'member',
          status: 'active',
          invitedBy: memberMgmtInviterUserId,
        });
      });

      it('should update member role', async () => {
        const result = await service.updateMemberRole(
          memberMgmtTestOrgId,
          memberMgmtTestUserIds[1],
          'admin'
        );

        expect(result.userId).toBe(memberMgmtTestUserIds[1]);
        expect(result.role).toBe('admin');
        expect(result.status).toBe('active');
      });

      // Codex-2hxff.2: one owner; ownership moves only by transfer.
      it('refuses to make anyone owner', async () => {
        await expect(
          service.updateMemberRole(
            memberMgmtTestOrgId,
            memberMgmtTestUserIds[1],
            'owner'
          )
        ).rejects.toThrow(OwnershipTransferRequiredError);
      });

      it('should throw MemberNotFoundError for non-existent member', async () => {
        await expect(
          service.updateMemberRole(
            memberMgmtTestOrgId,
            'nonexistent-user-id',
            'admin'
          )
        ).rejects.toThrow(MemberNotFoundError);
      });

      it("refuses to change the owner's role", async () => {
        await expect(
          service.updateMemberRole(
            memberMgmtTestOrgId,
            memberMgmtInviterUserId,
            'admin'
          )
        ).rejects.toThrow(OwnershipTransferRequiredError);
      });

      // uq_org_memberships_one_active_owner: a second ACTIVE owner is
      // rejected by the database itself; a removed owner's tombstone is not.
      it('the database rejects a second active owner', async () => {
        await expect(
          db.insert(schema.organizationMemberships).values({
            organizationId: memberMgmtTestOrgId,
            userId: memberMgmtTestUserIds[2],
            role: 'owner',
            status: 'active',
            invitedBy: memberMgmtInviterUserId,
          })
        ).rejects.toThrow();

        await db.insert(schema.organizationMemberships).values({
          organizationId: memberMgmtTestOrgId,
          userId: memberMgmtTestUserIds[2],
          role: 'owner',
          status: 'inactive',
          invitedBy: memberMgmtInviterUserId,
        });
      });
    });

    describe('removeMember', () => {
      beforeEach(async () => {
        // Add test members
        await db.insert(schema.organizationMemberships).values([
          {
            organizationId: memberMgmtTestOrgId,
            userId: memberMgmtTestUserIds[1],
            role: 'admin',
            status: 'active',
            invitedBy: memberMgmtInviterUserId,
          },
          {
            organizationId: memberMgmtTestOrgId,
            userId: memberMgmtTestUserIds[2],
            role: 'member',
            status: 'active',
            invitedBy: memberMgmtInviterUserId,
          },
        ]);
      });

      it('should remove member from organization', async () => {
        await service.removeMember(
          memberMgmtTestOrgId,
          memberMgmtTestUserIds[1]
        );

        // removeMember soft-deletes: the row stays for audit, status flips to inactive
        const membership = await db.query.organizationMemberships.findFirst({
          where: (memberships, { and, eq }) =>
            and(
              eq(memberships.organizationId, memberMgmtTestOrgId),
              eq(memberships.userId, memberMgmtTestUserIds[1])
            ),
        });

        expect(membership?.status).toBe('inactive');
      });

      it('should throw MemberNotFoundError for non-existent member', async () => {
        await expect(
          service.removeMember(memberMgmtTestOrgId, 'nonexistent-user-id')
        ).rejects.toThrow(MemberNotFoundError);
      });

      // The owner transfers ownership before they can leave (Codex-2hxff.2).
      it('refuses to remove the owner', async () => {
        await expect(
          service.removeMember(memberMgmtTestOrgId, memberMgmtInviterUserId)
        ).rejects.toThrow(OwnershipTransferRequiredError);
      });

      // Owner decision AGR-09, "End on removal" (Codex-2hxff.18).
      it("ends the member's agreements in that organisation, and only theirs, then hands the follow-up what it ended", async () => {
        const removed = memberMgmtTestUserIds[1];
        const stays = memberMgmtTestUserIds[2];
        const otherOrg = await service.create(
          { name: `Other Org ${Date.now()}`, slug: createUniqueSlug('other') },
          memberMgmtTestUserIds[3]
        );
        await db.insert(schema.organizationMemberships).values({
          organizationId: otherOrg.id,
          userId: removed,
          role: 'creator',
          status: 'active',
        });
        const agreementRow = (
          organizationId: string,
          creatorId: string,
          revenueType: 'subscription' | 'content_purchase' = 'subscription'
        ) => ({
          organizationId,
          creatorId,
          revenueType,
          organizationFeePercentage: 7000,
          status: 'active' as const,
          effectiveFrom: new Date(Date.now() - 86_400_000),
        });
        const [subscriptionShare, purchaseShare, colleague, elsewhere] =
          await db
            .insert(schema.creatorOrganizationAgreements)
            .values([
              agreementRow(memberMgmtTestOrgId, removed),
              agreementRow(memberMgmtTestOrgId, removed, 'content_purchase'),
              agreementRow(memberMgmtTestOrgId, stays),
              agreementRow(otherOrg.id, removed),
            ])
            .returning();
        if (!subscriptionShare || !purchaseShare || !colleague || !elsewhere) {
          throw new Error('agreements not inserted');
        }
        // Open offers: the removed creator's must not survive to be accepted.
        const openProposal = (creatorId: string) => ({
          organizationId: memberMgmtTestOrgId,
          creatorId,
          revenueType: 'subscription',
          roundNumber: 1,
          proposedByUserId: memberMgmtInviterUserId,
          proposedByRole: 'owner',
          proposedCreatorSharePercent: 2000,
          proposedEffectiveFrom: new Date(),
          status: 'open',
        });
        const [leavingOffer, colleagueOffer] = await db
          .insert(schema.agreementProposals)
          .values([openProposal(removed), openProposal(stays)])
          .returning();
        if (!leavingOffer || !colleagueOffer) {
          throw new Error('proposals not inserted');
        }

        const notified: MemberDeparture[] = [];
        const sent: Promise<unknown>[] = [];
        const removing = new OrganizationService({
          db,
          environment: 'test',
          r2PublicUrlBase: ASSET_CDN_BASE,
          onMemberRemoved: async (departure) => {
            notified.push(departure);
          },
          waitUntil: (promise) => sent.push(promise),
        });

        await removing.removeMember(memberMgmtTestOrgId, removed);
        await Promise.all(sent);

        const rows = await db.query.creatorOrganizationAgreements.findMany({
          where: (agreements, { inArray }) =>
            inArray(agreements.id, [
              subscriptionShare.id,
              purchaseShare.id,
              colleague.id,
              elsewhere.id,
            ]),
        });
        const byId = new Map(rows.map((row) => [row.id, row]));
        const membership = await db.query.organizationMemberships.findFirst({
          where: (memberships, { and, eq }) =>
            and(
              eq(memberships.organizationId, memberMgmtTestOrgId),
              eq(memberships.userId, removed)
            ),
        });
        for (const ended of [subscriptionShare, purchaseShare]) {
          const row = byId.get(ended.id);
          expect(row?.status).toBe('terminated');
          // Ended at the removal moment itself, the membership's own stamp.
          expect(row?.terminatedAt?.getTime()).toBe(
            membership?.updatedAt.getTime()
          );
          expect(row?.terminatedByUserId).toBeNull();
          expect(row?.terminationReason).toBe(
            'No longer a member of the organisation'
          );
        }
        expect(byId.get(colleague.id)?.status).toBe('active');
        expect(byId.get(elsewhere.id)?.status).toBe('active');

        const offers = await db.query.agreementProposals.findMany({
          where: (proposals, { inArray }) =>
            inArray(proposals.id, [leavingOffer.id, colleagueOffer.id]),
        });
        const offerStatus = new Map(offers.map((o) => [o.id, o.status]));
        expect(offerStatus.get(leavingOffer.id)).toBe('withdrawn');
        expect(offerStatus.get(colleagueOffer.id)).toBe('open');

        expect(notified).toHaveLength(1);
        expect(
          notified[0]?.endedAgreements.map((agreement) => agreement.id).sort()
        ).toEqual([subscriptionShare.id, purchaseShare.id].sort());
      });

      // Owner decision 2026-10-21 (Codex-2hxff.64): nothing of the removed
      // creator's in that organisation stays on sale.
      it("takes the member's published content and courses there off sale, and nothing else", async () => {
        const removed = memberMgmtTestUserIds[1];
        const stays = memberMgmtTestUserIds[2];
        const otherOrg = await service.create(
          { name: `Other Org ${Date.now()}`, slug: createUniqueSlug('other') },
          memberMgmtTestUserIds[3]
        );
        const item = async (
          creatorId: string,
          organizationId: string | null,
          overrides: { status?: string; deletedAt?: Date } = {}
        ) => {
          const [row] = await db
            .insert(schema.content)
            .values(
              createTestContentInput(creatorId, {
                organizationId,
                status: overrides.status ?? 'published',
                publishedAt:
                  (overrides.status ?? 'published') === 'published'
                    ? new Date(Date.now() - 86_400_000)
                    : null,
                deletedAt: overrides.deletedAt ?? null,
              })
            )
            .returning({ id: schema.content.id });
          if (!row) throw new Error('content not inserted');
          return row.id;
        };
        const onSale = await item(removed, memberMgmtTestOrgId);
        const draft = await item(removed, memberMgmtTestOrgId, {
          status: 'draft',
        });
        const deleted = await item(removed, memberMgmtTestOrgId, {
          deletedAt: new Date(),
        });
        const colleagues = await item(stays, memberMgmtTestOrgId);
        const elsewhere = await item(removed, otherOrg.id);
        const personal = await item(removed, null);

        const course = async (
          creatorId: string,
          organizationId = memberMgmtTestOrgId
        ) => {
          const [row] = await db
            .insert(schema.courses)
            .values({
              organizationId,
              creatorId,
              slug: createUniqueSlug('course'),
              title: 'A course',
              status: 'published',
              publishedAt: new Date(Date.now() - 86_400_000),
            })
            .returning({ id: schema.courses.id });
          if (!row) throw new Error('course not inserted');
          return row.id;
        };
        const theirCourse = await course(removed);
        const colleaguesCourse = await course(stays);
        const theirCourseElsewhere = await course(removed, otherOrg.id);
        const page = async (courseId: string, status: string) => {
          const [row] = await db
            .insert(schema.landingPages)
            .values({
              organizationId: memberMgmtTestOrgId,
              creatorId: memberMgmtInviterUserId,
              pageType: 'course',
              slug: createUniqueSlug('page'),
              title: 'A page',
              status,
              subjectType: 'course',
              subjectId: courseId,
            })
            .returning({ id: schema.landingPages.id });
          if (!row) throw new Error('page not inserted');
          return row.id;
        };
        const sellingPage = await page(theirCourse, 'published');
        const draftPage = await page(theirCourse, 'draft');
        const colleaguesPage = await page(colleaguesCourse, 'published');

        const notified: MemberDeparture[] = [];
        const sent: Promise<unknown>[] = [];
        const removing = new OrganizationService({
          db,
          environment: 'test',
          r2PublicUrlBase: ASSET_CDN_BASE,
          onMemberRemoved: async (departure) => {
            notified.push(departure);
          },
          waitUntil: (promise) => sent.push(promise),
        });
        await removing.removeMember(memberMgmtTestOrgId, removed);
        await Promise.all(sent);

        const contentRows = await db.query.content.findMany({
          where: (c, { inArray }) =>
            inArray(c.id, [
              onSale,
              draft,
              deleted,
              colleagues,
              elsewhere,
              personal,
            ]),
        });
        const contentById = new Map(contentRows.map((row) => [row.id, row]));
        const at = notified[0]?.at.getTime();
        expect(contentById.get(onSale)?.status).toBe('archived');
        expect(contentById.get(onSale)?.offSaleAt?.getTime()).toBe(at);
        for (const id of [colleagues, elsewhere, personal, deleted]) {
          expect(contentById.get(id)?.status).toBe('published');
          expect(contentById.get(id)?.offSaleAt).toBeNull();
        }
        expect(contentById.get(draft)?.status).toBe('draft');

        const courseRows = await db.query.courses.findMany({
          where: (c, { inArray }) =>
            inArray(c.id, [
              theirCourse,
              colleaguesCourse,
              theirCourseElsewhere,
            ]),
        });
        const courseById = new Map(courseRows.map((row) => [row.id, row]));
        expect(courseById.get(theirCourse)?.status).toBe('archived');
        expect(courseById.get(theirCourse)?.offSaleAt?.getTime()).toBe(at);
        expect(courseById.get(colleaguesCourse)?.status).toBe('published');
        expect(courseById.get(theirCourseElsewhere)?.status).toBe('published');
        expect(courseById.get(theirCourseElsewhere)?.offSaleAt).toBeNull();

        // The course and the page that sold it move together.
        const pageRows = await db.query.landingPages.findMany({
          where: (p, { inArray }) =>
            inArray(p.id, [sellingPage, draftPage, colleaguesPage]),
        });
        const pageStatus = new Map(pageRows.map((row) => [row.id, row.status]));
        expect(pageStatus.get(sellingPage)).toBe('archived');
        expect(pageStatus.get(draftPage)).toBe('draft');
        expect(pageStatus.get(colleaguesPage)).toBe('published');

        expect(notified[0]?.catalogue).toEqual({
          contentIds: [onSale],
          courseIds: [theirCourse],
          endedPlanCourseIds: [],
        });
      });

      it('a refused removal of the owner ends nothing and sends nothing', async () => {
        await db.insert(schema.creatorOrganizationAgreements).values({
          organizationId: memberMgmtTestOrgId,
          creatorId: memberMgmtInviterUserId,
          revenueType: 'subscription',
          organizationFeePercentage: 7000,
          status: 'active',
          effectiveFrom: new Date(Date.now() - 86_400_000),
        });
        const notify = vi.fn(async () => {});
        const removing = new OrganizationService({
          db,
          environment: 'test',
          r2PublicUrlBase: ASSET_CDN_BASE,
          onMemberRemoved: notify,
        });

        await expect(
          removing.removeMember(memberMgmtTestOrgId, memberMgmtInviterUserId)
        ).rejects.toThrow(OwnershipTransferRequiredError);

        const agreements =
          await db.query.creatorOrganizationAgreements.findMany({
            where: (a, { and, eq }) =>
              and(
                eq(a.organizationId, memberMgmtTestOrgId),
                eq(a.creatorId, memberMgmtInviterUserId)
              ),
          });
        expect(agreements.map((a) => a.status)).toEqual(['active']);
        expect(notify).not.toHaveBeenCalled();
      });

      it('a removal still succeeds when its follow-up fails', async () => {
        const removed = memberMgmtTestUserIds[1];
        await db.insert(schema.creatorOrganizationAgreements).values({
          organizationId: memberMgmtTestOrgId,
          creatorId: removed,
          revenueType: 'subscription',
          organizationFeePercentage: 7000,
          status: 'active',
          effectiveFrom: new Date(Date.now() - 86_400_000),
        });
        const sent: Promise<unknown>[] = [];
        const removing = new OrganizationService({
          db,
          environment: 'test',
          r2PublicUrlBase: ASSET_CDN_BASE,
          onMemberRemoved: async () => {
            throw new Error('mail service down');
          },
          waitUntil: (promise) => sent.push(promise),
        });

        await expect(
          removing.removeMember(memberMgmtTestOrgId, removed)
        ).resolves.toBeUndefined();
        // The failure is caught and logged, never an unhandled rejection.
        await expect(Promise.all(sent)).resolves.toBeDefined();

        const membership = await db.query.organizationMemberships.findFirst({
          where: (memberships, { and, eq }) =>
            and(
              eq(memberships.organizationId, memberMgmtTestOrgId),
              eq(memberships.userId, removed)
            ),
        });
        expect(membership?.status).toBe('inactive');
      });

      it('should allow removing non-owner members', async () => {
        await service.removeMember(
          memberMgmtTestOrgId,
          memberMgmtTestUserIds[2]
        );

        const membership = await db.query.organizationMemberships.findFirst({
          where: (memberships, { and, eq }) =>
            and(
              eq(memberships.organizationId, memberMgmtTestOrgId),
              eq(memberships.userId, memberMgmtTestUserIds[2])
            ),
        });

        expect(membership?.status).toBe('inactive');
      });

      /**
       * Regression: the removal is a SOFT delete, so the read view has to
       * exclude the tombstone or the member reappears the instant the team
       * page refreshes and removal reads as a silent no-op.
       *
       * The existing tests above all assert the DB row directly, which is why
       * this survived — the write was always correct. These assert the
       * round-trip through the path the UI actually calls.
       */
      it('should drop a removed member from listMembers', async () => {
        const before = await service.listMembers(memberMgmtTestOrgId, {
          page: 1,
          limit: 50,
        });
        expect(before.items.map((m) => m.userId)).toContain(
          memberMgmtTestUserIds[1]
        );

        await service.removeMember(
          memberMgmtTestOrgId,
          memberMgmtTestUserIds[1]
        );

        const after = await service.listMembers(memberMgmtTestOrgId, {
          page: 1,
          limit: 50,
        });
        expect(after.items.map((m) => m.userId)).not.toContain(
          memberMgmtTestUserIds[1]
        );
        expect(after.pagination.total).toBe(before.pagination.total - 1);
      });

      it('should keep invited members visible in listMembers', async () => {
        // Negative control for the filter predicate: it must exclude the
        // 'inactive' tombstone WITHOUT allow-listing only 'active', because
        // MemberTable renders pending invites as ordinary rows.
        const [invitedUserId] = await seedTestUsers(db, 1);
        await db.insert(schema.organizationMemberships).values({
          organizationId: memberMgmtTestOrgId,
          userId: invitedUserId,
          role: 'member',
          status: 'invited',
          invitedBy: memberMgmtInviterUserId,
        });

        const result = await service.listMembers(memberMgmtTestOrgId, {
          page: 1,
          limit: 50,
        });

        expect(result.items.map((m) => m.userId)).toContain(invitedUserId);
      });

      it('should still return inactive members when status is asked for explicitly', async () => {
        await service.removeMember(
          memberMgmtTestOrgId,
          memberMgmtTestUserIds[2]
        );

        const result = await service.listMembers(memberMgmtTestOrgId, {
          page: 1,
          limit: 50,
          status: 'inactive',
        });

        expect(result.items.map((m) => m.userId)).toContain(
          memberMgmtTestUserIds[2]
        );
      });
    });
  });

  describe('getPublicCreators', () => {
    let creatorsTestOrgId: string;
    let creatorsTestOrgSlug: string;
    const creatorsTestUserIds: string[] = [];

    beforeAll(async () => {
      // Create test users
      const userIds = await seedTestUsers(db, 5);
      creatorsTestUserIds.push(...userIds);

      // Create test organization — auto-creates owner membership for creatorsTestUserIds[0]!
      const org = await service.create(
        {
          name: 'Test Creators Org',
          slug: createUniqueSlug('test-creators'),
        },
        creatorsTestUserIds[0]!
      );
      creatorsTestOrgId = org.id;
      creatorsTestOrgSlug = org.slug;

      // Add additional users as members with different roles (owner already exists)
      await db.insert(schema.organizationMemberships).values([
        {
          organizationId: creatorsTestOrgId,
          userId: creatorsTestUserIds[1]!,
          role: 'admin',
          status: 'active',
        },
        {
          organizationId: creatorsTestOrgId,
          userId: creatorsTestUserIds[2]!,
          role: 'creator',
          status: 'active',
        },
        {
          organizationId: creatorsTestOrgId,
          userId: creatorsTestUserIds[3]!,
          role: 'subscriber',
          status: 'active',
        },
        {
          organizationId: creatorsTestOrgId,
          userId: creatorsTestUserIds[4]!,
          role: 'creator',
          status: 'inactive',
        },
      ]);

      // Add some published content for testing contentCount
      await db.insert(schema.content).values([
        {
          creatorId: creatorsTestUserIds[0]!,
          organizationId: creatorsTestOrgId,
          title: 'Published Content 1',
          slug: `pub-content-${Date.now()}-1`,
          contentType: 'video',
          status: 'published',
        },
        {
          creatorId: creatorsTestUserIds[0]!,
          organizationId: creatorsTestOrgId,
          title: 'Published Content 2',
          slug: `pub-content-${Date.now()}-2`,
          contentType: 'video',
          status: 'published',
        },
        {
          creatorId: creatorsTestUserIds[1]!,
          organizationId: creatorsTestOrgId,
          title: 'Admin Published Content',
          slug: `pub-content-${Date.now()}-3`,
          contentType: 'video',
          status: 'published',
        },
        // Draft content should not count — covers the status='draft' filter
        // path. The previous "Private Content" seed (visibility='private') was
        // removed when the schema migrated from `visibility` to `accessType`;
        // creator[2] should remain at zero counted items so the contentCount
        // assertion below holds.
        {
          creatorId: creatorsTestUserIds[2]!,
          organizationId: creatorsTestOrgId,
          title: 'Draft Content',
          slug: `draft-content-${Date.now()}`,
          contentType: 'video',
          status: 'draft',
        },
        // A published course-only practice must neither count nor show
        // (Codex-ot6vj): it lives only inside its course. The owner's count
        // below stays 2 only while the filter holds.
        {
          creatorId: creatorsTestUserIds[0]!,
          organizationId: creatorsTestOrgId,
          title: 'Course-only Practice',
          slug: `course-only-${Date.now()}`,
          contentType: 'written',
          status: 'published',
          courseOnly: true,
        },
      ]);
    });

    it('never counts or lists a course-only practice (Codex-ot6vj)', async () => {
      const result = await service.getPublicCreators(creatorsTestOrgSlug);

      const owner = result.items.find((m) => m.role === 'owner');
      expect(owner?.contentCount).toBe(2);
      // The calibration: the owner's recent content is listed at all.
      expect(owner?.recentContent.length).toBe(2);
      expect(
        owner?.recentContent.some((c) => c.title === 'Course-only Practice')
      ).toBe(false);
    });

    it('should return paginated creators for organization', async () => {
      const result = await service.getPublicCreators(creatorsTestOrgSlug, {
        page: 1,
        limit: 10,
      });

      expect(result.items).toBeDefined();
      expect(result.pagination).toBeDefined();
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(10);
    });

    it('should only include active members with owner/admin/creator roles', async () => {
      const result = await service.getPublicCreators(creatorsTestOrgSlug);

      // Should include owner, admin, and active creator (3 people)
      // Should exclude subscriber and inactive member
      expect(result.items).toHaveLength(3);
      expect(result.items.some((m) => m.role === 'owner')).toBe(true);
      expect(result.items.some((m) => m.role === 'admin')).toBe(true);
      expect(result.items.some((m) => m.role === 'creator')).toBe(true);
      expect(result.items.every((m) => m.role !== 'subscriber')).toBe(true);
    });

    it('should include contentCount for each creator', async () => {
      const result = await service.getPublicCreators(creatorsTestOrgSlug);

      expect(
        result.items.every((item) => typeof item.contentCount === 'number')
      ).toBe(true);

      // Owner should have 2 published content items
      const owner = result.items.find((m) => m.role === 'owner');
      expect(owner?.contentCount).toBe(2);

      // Admin should have 1 published content item
      const admin = result.items.find((m) => m.role === 'admin');
      expect(admin?.contentCount).toBe(1);

      // Creator with no published content should have 0
      const creator = result.items.find(
        (m) => m.role === 'creator' && m.contentCount === 0
      );
      expect(creator).toBeDefined();
    });

    it('should return ISO date string for joinedAt', async () => {
      const result = await service.getPublicCreators(creatorsTestOrgSlug);

      expect(
        result.items.every((item) => typeof item.joinedAt === 'string')
      ).toBe(true);
      // Should be a valid ISO date string
      expect(() => new Date(result.items[0]!.joinedAt)).not.toThrow();
    });

    it('should support pagination', async () => {
      const page1 = await service.getPublicCreators(creatorsTestOrgSlug, {
        page: 1,
        limit: 2,
      });

      expect(page1.items).toHaveLength(2);
      expect(page1.pagination.page).toBe(1);
      expect(page1.pagination.limit).toBe(2);
      expect(page1.pagination.total).toBe(3);
      expect(page1.pagination.totalPages).toBe(2);
    });

    it('should return correct pagination metadata', async () => {
      const result = await service.getPublicCreators(creatorsTestOrgSlug, {
        page: 1,
        limit: 2,
      });

      expect(result.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
    });

    it('should use default pagination when not provided', async () => {
      const result = await service.getPublicCreators(creatorsTestOrgSlug);

      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(20); // PAGINATION.DEFAULT_LIMIT
    });

    it('should throw OrganizationNotFoundError for non-existent org', async () => {
      await expect(
        service.getPublicCreators('non-existent-org-slug')
      ).rejects.toThrow(OrganizationNotFoundError);
    });

    it('should not include emails or internal user identifiers', async () => {
      // The public response intentionally exposes `id` (the user UUID) so the
      // client can build profile-drawer / creator-page URLs. The privacy
      // contract is "no PII", not "no identifiers" — email and the raw
      // userId alias must not appear.
      const result = await service.getPublicCreators(creatorsTestOrgSlug);

      expect(result.items.every((item) => !('email' in item))).toBe(true);
      expect(result.items.every((item) => !('userId' in item))).toBe(true);
    });

    it('should return creators ordered by joinedAt', async () => {
      const result = await service.getPublicCreators(creatorsTestOrgSlug);

      // Verify we have items and they're ordered by joinedAt (ascending)
      expect(result.items.length).toBeGreaterThan(0);
      const joinedAtDates = result.items.map((i) =>
        new Date(i.joinedAt).getTime()
      );
      const sortedDates = [...joinedAtDates].sort((a, b) => a - b);
      expect(joinedAtDates).toEqual(sortedDates);
    });
  });

  // Codex-kk9nv.8: deleteAccount soft-deletes and scrubs the user. A
  // membership it did not end (every one before the fix) kept them on the
  // public creators list as a "Deleted User" card with no avatar.
  describe('a deleted account on the creators list', () => {
    let slug: string;
    let liveCreatorId: string;

    beforeAll(async () => {
      const [ownerId, liveId, deletedId] = await seedTestUsers(db, 3);
      liveCreatorId = liveId!;
      const org = await service.create(
        {
          name: 'Deleted Creator Org',
          slug: createUniqueSlug('deleted-creator'),
        },
        ownerId!
      );
      slug = org.slug;
      await db.insert(schema.organizationMemberships).values([
        {
          organizationId: org.id,
          userId: liveId!,
          role: 'creator',
          status: 'active',
        },
        {
          organizationId: org.id,
          userId: deletedId!,
          role: 'creator',
          status: 'active',
        },
      ]);
      // The membership stays active: the row shape a deletion left behind.
      await db
        .update(schema.users)
        .set({ deletedAt: new Date(), name: 'Deleted User' })
        .where(eq(schema.users.id, deletedId!));
    });

    it('is not listed, and the total counts only live accounts', async () => {
      const result = await service.getPublicCreators(slug);

      expect(result.items.map((item) => item.name)).not.toContain(
        'Deleted User'
      );
      // The owner and the live creator.
      expect(result.items).toHaveLength(2);
      expect(result.items.some((item) => item.id === liveCreatorId)).toBe(true);
      expect(result.pagination.total).toBe(2);
    });

    it("is not counted in the org's public creator count", async () => {
      const stats = await service.getPublicStats(slug);

      expect(stats.creators).toBe(2);
    });
  });

  // Codex-pd8m1: the search palette sent a search the list ignored, so its
  // Creators section showed the org's first five whatever was typed.
  describe('searching the creators list', () => {
    let slug: string;
    let priyaHandle: string;

    beforeAll(async () => {
      const [ownerId, priyaId, samId, subscriberId] = await seedTestUsers(
        db,
        4
      );
      priyaHandle = createUniqueSlug('ppatel');
      const people = [
        { id: ownerId!, name: 'Orla Owner', username: createUniqueSlug('oo') },
        { id: priyaId!, name: 'Priya Patel', username: priyaHandle },
        // `%`, `_` and `\` are LIKE metacharacters: each must match itself.
        {
          id: samId!,
          name: 'Sam 100% Real\\Deal',
          username: createUniqueSlug('sr'),
        },
        {
          id: subscriberId!,
          name: 'Priya Subscriber',
          username: createUniqueSlug('ps'),
        },
      ];
      for (const { id, name, username } of people) {
        await db
          .update(schema.users)
          .set({ name, username })
          .where(eq(schema.users.id, id));
      }
      const org = await service.create(
        {
          name: 'Creator Search Org',
          slug: createUniqueSlug('creator-search'),
        },
        ownerId!
      );
      slug = org.slug;
      await db.insert(schema.organizationMemberships).values([
        {
          organizationId: org.id,
          userId: priyaId!,
          role: 'creator',
          status: 'active',
        },
        {
          organizationId: org.id,
          userId: samId!,
          role: 'creator',
          status: 'active',
        },
        // Matches the search, but a subscriber is never on the list.
        {
          organizationId: org.id,
          userId: subscriberId!,
          role: 'subscriber',
          status: 'active',
        },
      ]);
    });

    const SAM = 'Sam 100% Real\\Deal';
    const searchFor = (search: string) =>
      service.getPublicCreators(slug, { page: 1, limit: 20, search });

    it('lists every creator when there is no search', async () => {
      const result = await service.getPublicCreators(slug);

      expect(result.items.map((item) => item.name).sort()).toEqual([
        'Orla Owner',
        'Priya Patel',
        SAM,
      ]);
      expect(result.pagination.total).toBe(3);
    });

    it('matches a name case-insensitively, and the total counts only matches', async () => {
      const result = await searchFor('PRIYA');

      expect(result.items.map((item) => item.name)).toEqual(['Priya Patel']);
      expect(result.pagination.total).toBe(1);
    });

    it('matches a username', async () => {
      const result = await searchFor(priyaHandle.slice(0, 10));

      expect(result.items.map((item) => item.username)).toEqual([priyaHandle]);
    });

    it('matches %, _ and \\ as themselves, not as LIKE syntax', async () => {
      const percent = await searchFor('%');
      const backslash = await searchFor('\\');
      const underscore = await searchFor('_');

      expect(percent.items.map((item) => item.name)).toEqual([SAM]);
      // Unescaped, `%\%` ends in a literal %, which this name does not.
      expect(backslash.items.map((item) => item.name)).toEqual([SAM]);
      expect(underscore.items).toEqual([]);
      expect(underscore.pagination.total).toBe(0);
    });
  });

  describe('getPublicMembers', () => {
    let membersTestOrgId: string;
    let membersTestOrgSlug: string;
    const membersTestUserIds: string[] = [];

    beforeAll(async () => {
      // Create test users
      const userIds = await seedTestUsers(db, 6);
      membersTestUserIds.push(...userIds);

      // Create test organization — auto-creates owner membership for membersTestUserIds[0]!
      const org = await service.create(
        {
          name: 'Test Members Org',
          slug: createUniqueSlug('test-members'),
        },
        membersTestUserIds[0]!
      );
      membersTestOrgId = org.id;
      membersTestOrgSlug = org.slug;

      // Add additional users as members with different roles (owner already exists)
      await db.insert(schema.organizationMemberships).values([
        {
          organizationId: membersTestOrgId,
          userId: membersTestUserIds[1]!,
          role: 'admin',
          status: 'active',
        },
        {
          organizationId: membersTestOrgId,
          userId: membersTestUserIds[2]!,
          role: 'creator',
          status: 'active',
        },
        {
          organizationId: membersTestOrgId,
          userId: membersTestUserIds[3]!,
          role: 'subscriber',
          status: 'active',
        },
        {
          organizationId: membersTestOrgId,
          userId: membersTestUserIds[4]!,
          role: 'member',
          status: 'active',
        },
        {
          organizationId: membersTestOrgId,
          userId: membersTestUserIds[5]!,
          role: 'member',
          status: 'inactive',
        },
      ]);
    });

    it('should return paginated members for organization', async () => {
      const result = await service.getPublicMembers(membersTestOrgSlug, {
        page: 1,
        limit: 10,
      });

      expect(result.items).toBeDefined();
      expect(result.pagination).toBeDefined();
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(10);
    });

    it('should only include active members (all roles)', async () => {
      const result = await service.getPublicMembers(membersTestOrgSlug);

      // Should include all active roles (owner, admin, creator, subscriber, member)
      // Should exclude inactive member
      expect(result.items).toHaveLength(5);
      expect(result.items.some((m) => m.role === 'owner')).toBe(true);
      expect(result.items.some((m) => m.role === 'admin')).toBe(true);
      expect(result.items.some((m) => m.role === 'creator')).toBe(true);
      expect(result.items.some((m) => m.role === 'subscriber')).toBe(true);
      expect(result.items.some((m) => m.role === 'member')).toBe(true);
    });

    it('should return public-safe fields only (no emails, no internal IDs)', async () => {
      const result = await service.getPublicMembers(membersTestOrgSlug);

      expect(result.items.every((item) => !('email' in item))).toBe(true);
      expect(result.items.every((item) => !('id' in item))).toBe(true);
      expect(result.items.every((item) => !('userId' in item))).toBe(true);
      expect(result.items.every((item) => !('contentCount' in item))).toBe(
        true
      );
    });

    it('should return required fields (name, avatarUrl, role, joinedAt)', async () => {
      const result = await service.getPublicMembers(membersTestOrgSlug);

      expect(result.items.every((item) => typeof item.name === 'string')).toBe(
        true
      );
      expect(result.items.every((item) => typeof item.role === 'string')).toBe(
        true
      );
      expect(
        result.items.every((item) => typeof item.joinedAt === 'string')
      ).toBe(true);
      expect(
        result.items.every(
          (item) =>
            item.avatarUrl === null || typeof item.avatarUrl === 'string'
        )
      ).toBe(true);
    });

    it('should support pagination', async () => {
      const page1 = await service.getPublicMembers(membersTestOrgSlug, {
        page: 1,
        limit: 2,
      });

      expect(page1.items).toHaveLength(2);
      expect(page1.pagination.page).toBe(1);
      expect(page1.pagination.limit).toBe(2);
      expect(page1.pagination.total).toBe(5);
      expect(page1.pagination.totalPages).toBe(3);
    });

    it('should filter by role when provided', async () => {
      const result = await service.getPublicMembers(membersTestOrgSlug, {
        page: 1,
        limit: 10,
        role: 'subscriber',
      });

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.role).toBe('subscriber');
      expect(result.pagination.total).toBe(1);
    });

    it('should return correct pagination metadata', async () => {
      const result = await service.getPublicMembers(membersTestOrgSlug, {
        page: 1,
        limit: 2,
      });

      expect(result.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 5,
        totalPages: 3,
      });
    });

    it('should use default pagination when not provided', async () => {
      const result = await service.getPublicMembers(membersTestOrgSlug);

      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(20); // PAGINATION.DEFAULT_LIMIT
    });

    it('should throw OrganizationNotFoundError for non-existent org', async () => {
      await expect(
        service.getPublicMembers('non-existent-org-slug')
      ).rejects.toThrow(OrganizationNotFoundError);
    });

    it('should return members ordered by joinedAt', async () => {
      const result = await service.getPublicMembers(membersTestOrgSlug);

      // Verify we have items and they're ordered by joinedAt (ascending)
      expect(result.items.length).toBeGreaterThan(0);
      const joinedAtDates = result.items.map((i) =>
        new Date(i.joinedAt).getTime()
      );
      const sortedDates = [...joinedAtDates].sort((a, b) => a - b);
      expect(joinedAtDates).toEqual(sortedDates);
    });

    it('should have only the auto-created owner for a new organization', async () => {
      const [newUserId] = await seedTestUsers(db, 1);
      const newOrg = await service.create(
        {
          name: 'New Org',
          slug: createUniqueSlug('new-org-members'),
        },
        newUserId
      );

      const result = await service.getPublicMembers(newOrg.slug);

      expect(result.items).toHaveLength(1);
      expect(result.pagination.total).toBe(1);
      expect(result.items[0]!.role).toBe('owner');
    });
  });

  // Codex-2hxff.91 review L7: a CLOSED item (behind the tier switch, in no
  // tier a new subscriber can join, not on sale) is hidden from the public
  // catalogue, so no public count or creator card may show it either.
  describe('a CLOSED item in the public counts', () => {
    let slug: string;
    let creatorUserId: string;
    let tierId: string;
    let closedId: string;
    let closedSlug: string;

    beforeAll(async () => {
      const [ownerId, creatorId] = await seedTestUsers(db, 2);
      creatorUserId = creatorId!;
      const org = await service.create(
        { name: 'Closed Count Org', slug: createUniqueSlug('closed-count') },
        ownerId!
      );
      slug = org.slug;
      await db.insert(schema.organizationMemberships).values({
        organizationId: org.id,
        userId: creatorUserId,
        role: 'creator',
        status: 'active',
      });
      const [tier] = await db
        .insert(schema.subscriptionTiers)
        .values(createTestTierInput(org.id, { sortOrder: 1 }))
        .returning({ id: schema.subscriptionTiers.id });
      tierId = tier!.id;

      const item = async (overrides: Record<string, unknown>) => {
        const [row] = await db
          .insert(schema.content)
          .values(
            createTestContentInput(creatorUserId, {
              organizationId: org.id,
              contentType: 'written',
              status: 'published',
              publishedAt: new Date(),
              ...overrides,
            })
          )
          .returning({ id: schema.content.id, slug: schema.content.slug });
        return row!;
      };
      await item({ isFree: true });
      // Closed but on sale: listed, as any paid item, so it is counted.
      await item({
        isFree: false,
        isTierGated: true,
        isPurchasable: true,
        priceCents: 900,
      });
      const closed = await item({ isFree: false, isTierGated: true });
      closedId = closed.id;
      closedSlug = closed.slug;
    });

    const creatorCard = async () =>
      (await service.getPublicCreators(slug)).items.find(
        (c) => c.id === creatorUserId
      );

    it('leaves it out of the creator card count and gallery, and the org stats', async () => {
      const card = await creatorCard();
      expect(card?.contentCount).toBe(2);
      expect(card?.recentContent.map((c) => c.slug)).not.toContain(closedSlug);
      const stats = await service.getPublicStats(slug);
      expect(stats.content.total).toBe(2);
      expect(stats.content.written).toBe(2);
    });

    it('counts it once a tier includes it', async () => {
      await db.insert(schema.contentTierAccess).values({
        contentId: closedId,
        tierId,
        organizationId: (await db.query.organizations.findFirst({
          where: eq(schema.organizations.slug, slug),
          columns: { id: true },
        }))!.id,
      });

      const card = await creatorCard();
      expect(card?.contentCount).toBe(3);
      expect(card?.recentContent.map((c) => c.slug)).toContain(closedSlug);
      expect((await service.getPublicStats(slug)).content.total).toBe(3);
    });
  });
});
