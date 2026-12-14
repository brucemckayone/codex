import type { R2Service } from '@codex/cloudflare-clients';
import type { Database } from '@codex/database';
import { orgVisits } from '@codex/database/schema';
import { NotFoundError } from '@codex/service-errors';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IdentityService } from '../services/identity-service';

/**
 * Unit tests for `clearOrgHistory` (Codex-4mxee.7.2): "Clear your history" in
 * Your library sets ONE date on the person's own visit row for one org, and
 * writes nothing else (no playback row is touched, nothing is deleted).
 *
 * Pinned by what the service hands the driver. What the database then keeps
 * apart (another person, another org) is `org-history-clear.integration.test.ts`.
 */

const USER_ID = 'user-123';
const ORG_ID = '6f1c1d52-6d0e-4c43-9a52-6a3f8c2f7b11';
const NOW = new Date('2026-12-14T16:00:00.000Z');

let valuesArg: Record<string, unknown> | undefined;
let conflictArg: { target: unknown; set: Record<string, unknown> } | undefined;
const findOrg = vi.fn();
const update = vi.fn();
const invalidate = vi.fn(async () => {});
const del = vi.fn();

const mockDb = {
  query: { organizations: { findFirst: findOrg } },
  update,
  delete: del,
  insert: vi.fn(() => ({
    values: (v: Record<string, unknown>) => {
      valuesArg = v;
      return {
        onConflictDoUpdate: (cfg: {
          target: unknown;
          set: Record<string, unknown>;
        }) => {
          conflictArg = cfg;
          return { returning: async () => [{ historyClearedAt: NOW }] };
        },
      };
    },
  })),
} as unknown as Database;

describe('IdentityService.clearOrgHistory', () => {
  let service: IdentityService;

  beforeEach(() => {
    vi.clearAllMocks();
    valuesArg = undefined;
    conflictArg = undefined;
    findOrg.mockResolvedValue({ id: ORG_ID });
    service = new IdentityService({
      db: mockDb,
      environment: 'test',
      r2Service: { put: vi.fn(), delete: vi.fn() } as unknown as R2Service,
      r2PublicUrlBase: 'https://cdn.test',
      cache: { invalidate } as unknown as ConstructorParameters<
        typeof IdentityService
      >[0]['cache'],
    });
  });

  it("sets the date on the person's own row for this org, and only that", async () => {
    await expect(
      service.clearOrgHistory(USER_ID, ORG_ID, NOW)
    ).resolves.toEqual({
      historyClearedAt: NOW,
    });

    expect(mockDb.insert).toHaveBeenCalledWith(orgVisits);
    // One row per person per org: the person's own, for this org.
    expect(conflictArg?.target).toEqual([
      orgVisits.userId,
      orgVisits.organizationId,
    ]);
    // An existing row changes in one column alone.
    expect(conflictArg?.set).toEqual({ historyClearedAt: NOW });
    // A person with no row yet is on the site now, so the row starts as a visit.
    expect(valuesArg).toEqual({
      userId: USER_ID,
      organizationId: ORG_ID,
      lastSeenAt: NOW,
      historyClearedAt: NOW,
    });
    // The person's library version moves on, so every device reads it again.
    expect(invalidate).toHaveBeenCalledWith(`user:${USER_ID}:library`);
    // Nothing else is written: no playback rows, no deletes.
    expect(update).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
  });

  it('refuses an org that does not exist or is deleted, writing nothing', async () => {
    findOrg.mockResolvedValue(undefined);

    await expect(
      service.clearOrgHistory(USER_ID, ORG_ID, NOW)
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(mockDb.insert).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('a library version that cannot be moved on never undoes the clear', async () => {
    invalidate.mockRejectedValueOnce(new Error('kv down'));
    await expect(
      service.clearOrgHistory(USER_ID, ORG_ID, NOW)
    ).resolves.toEqual({ historyClearedAt: NOW });
  });
});
