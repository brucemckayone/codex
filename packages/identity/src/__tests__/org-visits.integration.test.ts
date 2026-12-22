/**
 * Last visit, one row per person per org (Codex-4mxee.3.1, D1 decisions 1-2),
 * against a real database: the six-hour rule both sides of its boundary.
 *
 * The figure in data-1.html: Mon 9:00 a visit; Mon 13:00, 4 h later, the same
 * visit, so "since" stays; Tue 8:00, 19 h later, a new visit, so since = Mon
 * 13:00. Here the clock is the service's `now` parameter.
 *
 * DB-backed: run on a throwaway database. `@codex/test-utils` is not a
 * dependency of this package, so the file seeds and removes only its own rows
 * through `@codex/database`'s own client (never `cleanupDatabase`).
 */

import type { R2Service } from '@codex/cloudflare-clients';
import { dbWs } from '@codex/database';
import { organizations, orgVisits, users } from '@codex/database/schema';
import { NotFoundError } from '@codex/service-errors';
import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  IdentityService,
  ORG_VISIT_NEW_AFTER_MS,
} from '../services/identity-service';

const db = dbWs;
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const VIEWER = `test-visit-viewer-${SUFFIX}`;
const OTHER = `test-visit-other-${SUFFIX}`;

const MON_0900 = new Date('2026-12-07T09:00:00.000Z');
const MON_1300 = new Date('2026-12-07T13:00:00.000Z');
const SIX_HOURS = ORG_VISIT_NEW_AFTER_MS;

describe('recordOrgVisit against the database', () => {
  let service: IdentityService;
  let orgId: string;
  let otherOrgId: string;
  let deletedOrgId: string;

  beforeAll(async () => {
    service = new IdentityService({
      // The WS client is a superset of the HTTP one the service is typed for.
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
    const orgs = await db
      .insert(organizations)
      .values([
        { name: 'Visit Org', slug: `visit-org-${SUFFIX}` },
        { name: 'Other Org', slug: `visit-other-${SUFFIX}` },
        {
          name: 'Gone Org',
          slug: `visit-gone-${SUFFIX}`,
          deletedAt: new Date(),
        },
      ])
      .returning({ id: organizations.id });
    const [a, b, c] = orgs;
    if (!a || !b || !c) throw new Error('Failed to seed orgs');
    orgId = a.id;
    otherOrgId = b.id;
    deletedOrgId = c.id;
  });

  afterAll(async () => {
    // Only this file's rows; the visits go with them (ON DELETE CASCADE).
    await db
      .delete(organizations)
      .where(inArray(organizations.id, [orgId, otherOrgId, deletedOrgId]));
    await db.delete(users).where(inArray(users.id, [VIEWER, OTHER]));
  });

  const rowsOf = (userId: string, organizationId: string) =>
    db
      .select()
      .from(orgVisits)
      .where(
        and(
          eq(orgVisits.userId, userId),
          eq(orgVisits.organizationId, organizationId)
        )
      );

  it('a first visit has nothing to count from', async () => {
    const visit = await service.recordOrgVisit(VIEWER, orgId, MON_0900);

    expect(visit).toEqual({ sinceAt: null, lastSeenAt: MON_0900 });
  });

  it('back 4 hours later is the same visit: since stays, last seen moves', async () => {
    const visit = await service.recordOrgVisit(VIEWER, orgId, MON_1300);

    expect(visit).toEqual({ sinceAt: null, lastSeenAt: MON_1300 });
  });

  it('one millisecond short of six hours away is still the same visit', async () => {
    const at = new Date(MON_1300.getTime() + SIX_HOURS - 1);
    const visit = await service.recordOrgVisit(VIEWER, orgId, at);

    expect(visit).toEqual({ sinceAt: null, lastSeenAt: at });
  });

  it('six hours away exactly is a new visit: since moves on to the last one', async () => {
    const previous = new Date(MON_1300.getTime() + SIX_HOURS - 1);
    const at = new Date(previous.getTime() + SIX_HOURS);
    const visit = await service.recordOrgVisit(VIEWER, orgId, at);

    expect(visit).toEqual({ sinceAt: previous, lastSeenAt: at });
  });

  it('within the new visit, since holds', async () => {
    const previous = new Date(MON_1300.getTime() + SIX_HOURS - 1);
    const visitStart = new Date(previous.getTime() + SIX_HOURS);
    const at = new Date(visitStart.getTime() + 60 * 60 * 1000);
    const visit = await service.recordOrgVisit(VIEWER, orgId, at);

    expect(visit).toEqual({ sinceAt: previous, lastSeenAt: at });
  });

  it('a late request with an older clock never takes last seen backwards', async () => {
    const [before] = await rowsOf(VIEWER, orgId);
    if (!before) throw new Error('no row');

    const visit = await service.recordOrgVisit(VIEWER, orgId, MON_0900);

    expect(visit.lastSeenAt).toEqual(before.lastSeenAt);
    expect(visit.sinceAt).toEqual(before.sinceAt);
  });

  it('keeps one row per person per org, each its own', async () => {
    await service.recordOrgVisit(OTHER, orgId, MON_0900);
    await service.recordOrgVisit(VIEWER, otherOrgId, MON_0900);

    expect(await rowsOf(VIEWER, orgId)).toHaveLength(1);
    const [theirs] = await rowsOf(OTHER, orgId);
    expect(theirs?.lastSeenAt).toEqual(MON_0900);
    expect(theirs?.sinceAt).toBeNull();
    const [elsewhere] = await rowsOf(VIEWER, otherOrgId);
    expect(elsewhere?.sinceAt).toBeNull();
  });

  it('is a NotFoundError for a deleted org or one that does not exist', async () => {
    await expect(
      service.recordOrgVisit(VIEWER, deletedOrgId, MON_0900)
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      service.recordOrgVisit(VIEWER, crypto.randomUUID(), MON_0900)
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(await rowsOf(VIEWER, deletedOrgId)).toHaveLength(0);
  });
});
