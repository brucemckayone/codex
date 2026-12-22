/**
 * "Clear your history" (Codex-4mxee.7.2) against a real database: the date
 * lands on the person's own row for one org, and nowhere else.
 *
 *  - clearing your own history sets your row's `history_cleared_at`;
 *  - another person's history at the same org stays as it was;
 *  - your history at another org stays as it was;
 *  - the row's visit fields are left alone.
 *
 * (A finish after the clear showing again is the read's rule: Your library
 * and the sidebar list a finish only when it is after the date; pinned in
 * apps/web `library/parts.test.ts` and `sidebar-lists.test.ts`.)
 *
 * DB-backed: run on a throwaway database. It seeds and removes only its own
 * rows through `@codex/database`'s own client (never `cleanupDatabase`), as
 * `org-visits.integration.test.ts` does.
 */

import type { R2Service } from '@codex/cloudflare-clients';
import { dbWs } from '@codex/database';
import { organizations, orgVisits, users } from '@codex/database/schema';
import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { IdentityService } from '../services/identity-service';

const db = dbWs;
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const VIEWER = `test-hist-viewer-${SUFFIX}`;
const OTHER = `test-hist-other-${SUFFIX}`;

const VISIT = new Date('2026-12-07T09:00:00.000Z');
const CLEAR = new Date('2026-12-14T16:00:00.000Z');

describe('clearOrgHistory against the database', () => {
  let service: IdentityService;
  let orgId: string;
  let otherOrgId: string;

  beforeAll(async () => {
    service = new IdentityService({
      db: db as unknown as ConstructorParameters<
        typeof IdentityService
      >[0]['db'],
      environment: 'test',
      r2Service: { put: vi.fn(), delete: vi.fn() } as unknown as R2Service,
      r2PublicUrlBase: 'https://cdn.test',
    });

    const now = new Date();
    await db.insert(users).values(
      [VIEWER, OTHER].map((id) => ({
        id,
        name: id,
        email: `${id}@test.invalid`,
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      }))
    );
    const [a, b] = await db
      .insert(organizations)
      .values([
        { name: 'History Org', slug: `hist-org-${SUFFIX}` },
        { name: 'Other History Org', slug: `hist-other-${SUFFIX}` },
      ])
      .returning({ id: organizations.id });
    if (!a || !b) throw new Error('Failed to seed orgs');
    orgId = a.id;
    otherOrgId = b.id;

    // Everyone has visited both orgs.
    await db.insert(orgVisits).values(
      [VIEWER, OTHER].flatMap((userId) =>
        [orgId, otherOrgId].map((organizationId) => ({
          userId,
          organizationId,
          lastSeenAt: VISIT,
        }))
      )
    );
  });

  afterAll(async () => {
    // Only this file's rows; the visits go with them (ON DELETE CASCADE).
    await db
      .delete(organizations)
      .where(inArray(organizations.id, [orgId, otherOrgId]));
    await db.delete(users).where(inArray(users.id, [VIEWER, OTHER]));
  });

  const rowOf = async (userId: string, organizationId: string) => {
    const [row] = await db
      .select()
      .from(orgVisits)
      .where(
        and(
          eq(orgVisits.userId, userId),
          eq(orgVisits.organizationId, organizationId)
        )
      );
    return row;
  };

  it('sets your own date at this org, leaving the visit as it was', async () => {
    await expect(
      service.clearOrgHistory(VIEWER, orgId, CLEAR)
    ).resolves.toEqual({ historyClearedAt: CLEAR });

    const row = await rowOf(VIEWER, orgId);
    expect(row?.historyClearedAt?.toISOString()).toBe(CLEAR.toISOString());
    expect(row?.lastSeenAt.toISOString()).toBe(VISIT.toISOString());
  });

  it("another person's history at the same org stays put", async () => {
    expect((await rowOf(OTHER, orgId))?.historyClearedAt).toBeNull();
  });

  it('your history at another org stays put', async () => {
    expect((await rowOf(VIEWER, otherOrgId))?.historyClearedAt).toBeNull();
  });

  it('a second clear moves the date on', async () => {
    const later = new Date('2026-12-20T10:00:00.000Z');
    await service.clearOrgHistory(VIEWER, orgId, later);
    expect((await rowOf(VIEWER, orgId))?.historyClearedAt?.toISOString()).toBe(
      later.toISOString()
    );
  });
});
