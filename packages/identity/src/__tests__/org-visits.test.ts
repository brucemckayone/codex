import type { R2Service } from '@codex/cloudflare-clients';
import type { Database } from '@codex/database';
import { orgVisits } from '@codex/database/schema';
import { NotFoundError } from '@codex/service-errors';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IdentityService,
  ORG_VISIT_NEW_AFTER_MS,
} from '../services/identity-service';

/**
 * Unit tests for `recordOrgVisit` (Codex-4mxee.3.1, D1 decisions 1-2).
 *
 * The rule runs in ONE upsert, so it is pinned here by what the service hands
 * the driver: the org check, the insert for a first visit, and the conflict
 * update's SQL with its boundary parameter. What the database then does with
 * it, both sides of the six-hour boundary, is `org-visits.integration.test.ts`.
 */

const USER_ID = 'user-123';
const ORG_ID = '6f1c1d52-6d0e-4c43-9a52-6a3f8c2f7b11';
const NOW = new Date('2026-12-11T08:00:00.000Z');

let valuesArg: Record<string, unknown> | undefined;
let conflictArg:
  | { target: unknown; set: Record<string, SQL | unknown> }
  | undefined;
let returnedRow: Record<string, unknown>;
const findOrg = vi.fn();

const mockDb = {
  query: { organizations: { findFirst: findOrg } },
  insert: vi.fn(() => ({
    values: (v: Record<string, unknown>) => {
      valuesArg = v;
      return {
        onConflictDoUpdate: (cfg: {
          target: unknown;
          set: Record<string, unknown>;
        }) => {
          conflictArg = cfg;
          return { returning: async () => [returnedRow] };
        },
      };
    },
  })),
} as unknown as Database;

function render(value: unknown) {
  return new PgDialect().sqlToQuery(value as SQL);
}

describe('IdentityService.recordOrgVisit', () => {
  let service: IdentityService;

  beforeEach(() => {
    vi.clearAllMocks();
    valuesArg = undefined;
    conflictArg = undefined;
    findOrg.mockResolvedValue({ id: ORG_ID });
    returnedRow = { sinceAt: null, lastSeenAt: NOW };
    service = new IdentityService({
      db: mockDb,
      environment: 'test',
      r2Service: { put: vi.fn(), delete: vi.fn() } as unknown as R2Service,
      r2PublicUrlBase: 'https://cdn.test',
    });
  });

  it('moves on after six hours away: the decided gap', () => {
    expect(ORG_VISIT_NEW_AFTER_MS).toBe(6 * 60 * 60 * 1000);
  });

  it("writes a first visit as the person's own row, with nothing to count from", async () => {
    await service.recordOrgVisit(USER_ID, ORG_ID, NOW);

    expect(mockDb.insert).toHaveBeenCalledWith(orgVisits);
    expect(valuesArg).toEqual({
      userId: USER_ID,
      organizationId: ORG_ID,
      lastSeenAt: NOW,
    });
    // One row per person per org.
    expect(conflictArg?.target).toEqual([
      orgVisits.userId,
      orgVisits.organizationId,
    ]);
  });

  it('moves since on to the previous visit only when it ended six hours or more before now', async () => {
    await service.recordOrgVisit(USER_ID, ORG_ID, NOW);

    const since = render(conflictArg?.set.sinceAt);
    expect(since.sql).toBe(
      'CASE WHEN "org_visits"."last_seen_at" <= $1::timestamptz THEN "org_visits"."last_seen_at" ELSE "org_visits"."since_at" END'
    );
    // `<=` against exactly six hours before now: away six hours is a new visit.
    expect(since.params).toEqual([
      new Date(NOW.getTime() - ORG_VISIT_NEW_AFTER_MS).toISOString(),
    ]);
    expect(since.params).toEqual(['2026-12-11T02:00:00.000Z']);
  });

  it('always takes the last visit to now, never backwards', async () => {
    await service.recordOrgVisit(USER_ID, ORG_ID, NOW);

    const lastSeen = render(conflictArg?.set.lastSeenAt);
    expect(lastSeen.sql).toBe(
      'GREATEST("org_visits"."last_seen_at", $1::timestamptz)'
    );
    expect(lastSeen.params).toEqual([NOW.toISOString()]);
  });

  it('answers with where "new since" starts and this visit', async () => {
    const since = new Date('2026-12-10T13:00:00.000Z');
    returnedRow = { sinceAt: since, lastSeenAt: NOW, userId: USER_ID };

    await expect(service.recordOrgVisit(USER_ID, ORG_ID, NOW)).resolves.toEqual(
      { sinceAt: since, lastSeenAt: NOW }
    );
  });

  it('is a NotFoundError for an unknown or deleted org, and writes nothing', async () => {
    findOrg.mockResolvedValue(undefined);

    await expect(
      service.recordOrgVisit(USER_ID, ORG_ID, NOW)
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(mockDb.insert).not.toHaveBeenCalled();
  });
});
