/**
 * getMyMembership answers the access check without the banner read
 * (Codex-2hxff.42).
 *
 * NO DATABASE. The membership read and the ownership-offer read are two
 * separate queries, so a stub `db` can fail one and not the other:
 *   - `query.organizationMemberships.findFirst` is the access check;
 *   - `select().from().innerJoin().where().limit()` is the offer banner
 *     (`getPendingOwnershipOffer`, run for real against the stub).
 *
 * The first case is the stub's own control: a successful offer read must
 * come back as the banner. If the chain stopped matching the real query, the
 * offer read would throw a TypeError, be answered as "no offer", and the
 * failure case below would pass for the wrong reason.
 */

import { InternalServiceError } from '@codex/service-errors';
import { describe, expect, it, vi } from 'vitest';
import type { OrganizationServiceConfig } from '../organization-service';
import { OrganizationService } from '../organization-service';

const ORG_ID = 'org-membership-1';
const USER_ID = 'user-owner-1';
const JOINED_AT = new Date('2026-01-02T03:04:05.000Z');
const EXPIRES_AT = new Date('2026-11-01T00:00:00.000Z');

interface StubOptions {
  membershipError?: Error;
  offerError?: Error;
  /** No active membership row: the caller is not a member. */
  noRow?: boolean;
}

function makeService({ membershipError, offerError, noRow }: StubOptions = {}) {
  const limit = vi.fn(() =>
    offerError
      ? Promise.reject(offerError)
      : Promise.resolve([
          {
            offerId: 'offer-1',
            offeredByName: 'Previous Owner',
            expiresAt: EXPIRES_AT,
          },
        ])
  );
  const chain = {
    from: () => chain,
    innerJoin: () => chain,
    where: () => chain,
    limit,
  };
  const select = vi.fn(() => chain);
  const db = {
    query: {
      organizationMemberships: {
        findFirst: vi.fn(() =>
          membershipError
            ? Promise.reject(membershipError)
            : Promise.resolve(
                noRow ? undefined : { role: 'owner', createdAt: JOINED_AT }
              )
        ),
      },
    },
    select,
  };
  const service = new OrganizationService({
    db: db as unknown as OrganizationServiceConfig['db'],
    environment: 'test',
  });
  // `obs` is protected on BaseService; reach it structurally for the spy.
  const obs = (
    service as unknown as { obs: { error: (...a: unknown[]) => void } }
  ).obs;
  return { service, select, error: vi.spyOn(obs, 'error') };
}

describe('OrganizationService.getMyMembership', () => {
  it('carries the open offer when the banner read succeeds (stub control)', async () => {
    const { service, error } = makeService();

    const result = await service.getMyMembership(ORG_ID, USER_ID);

    expect(result).toEqual({
      role: 'owner',
      status: 'active',
      joinedAt: JOINED_AT.toISOString(),
      pendingOwnershipOffer: {
        offerId: 'offer-1',
        offeredByName: 'Previous Owner',
        expiresAt: EXPIRES_AT.toISOString(),
      },
    });
    expect(error).not.toHaveBeenCalled();
  });

  /*
   * THE RESPONSE SHAPE, pinned (Codex-4mxee.10.8). `MyMembershipResponse`
   * (`@codex/shared-types`) promises `status`, and the web's inside gate and
   * For you's team check read `status === 'active'`. This method never sent
   * it, so no one counted as a member and the org's own owner got the
   * visitor's pages; the web tests faked a `status` the API never sent. These
   * two cases pin what the route returns, since the route returns this method's
   * answer as it is (workers/organization-api/src/routes/members.ts).
   */
  it("answers status 'active' for a member: the read admits only active rows", async () => {
    const { service } = makeService();

    const result = await service.getMyMembership(ORG_ID, USER_ID);

    expect(Object.keys(result).sort()).toEqual([
      'joinedAt',
      'pendingOwnershipOffer',
      'role',
      'status',
    ]);
    expect(result.status).toBe('active');
  });

  it('answers role, status and joinedAt null, and no offer, for someone who is not a member', async () => {
    const { service, select } = makeService({ noRow: true });

    const result = await service.getMyMembership(ORG_ID, USER_ID);

    expect(result).toEqual({
      role: null,
      status: null,
      joinedAt: null,
      pendingOwnershipOffer: null,
    });
    // No membership, so no banner read.
    expect(select).not.toHaveBeenCalled();
  });

  it('a failed offer read still answers the membership, with no offer, and logs it', async () => {
    const { service, error } = makeService({
      offerError: new Error('offer read boom'),
    });

    const result = await service.getMyMembership(ORG_ID, USER_ID);

    expect(result).toEqual({
      role: 'owner',
      status: 'active',
      joinedAt: JOINED_AT.toISOString(),
      pendingOwnershipOffer: null,
    });
    // Exactly once: the offer catch logged it, and handleError never ran.
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
      'Ownership offer read failed; membership answered without it',
      {
        errorId: expect.any(String),
        organizationId: ORG_ID,
        userId: USER_ID,
        errorName: 'Error',
        errorMessage: 'offer read boom',
        code: undefined,
      }
    );
  });

  it("a failed offer read logs the driver's error under drizzle's wrapper, never the query", async () => {
    // drizzle 0.44 throws a plain-named Error whose message is the SQL and
    // every bound value; its cause is the driver's error.
    const dropped = Object.assign(new Error('Connection terminated'), {
      code: '08006',
    });
    const { service, error } = makeService({
      offerError: Object.assign(
        new Error(`Failed query: select 1\nparams: ${ORG_ID},${USER_ID}`),
        { cause: dropped }
      ),
    });

    const result = await service.getMyMembership(ORG_ID, USER_ID);

    expect(result.pendingOwnershipOffer).toBeNull();
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
      'Ownership offer read failed; membership answered without it',
      {
        errorId: expect.any(String),
        organizationId: ORG_ID,
        userId: USER_ID,
        errorName: 'Error',
        errorMessage: 'Connection terminated',
        code: '08006',
      }
    );
    expect(JSON.stringify(error.mock.calls)).not.toContain('Failed query');
  });

  it('a failed membership read still throws, and the offer is never read', async () => {
    const { service, select } = makeService({
      membershipError: new Error('membership read boom'),
    });

    await expect(
      service.getMyMembership(ORG_ID, USER_ID)
    ).rejects.toBeInstanceOf(InternalServiceError);
    expect(select).not.toHaveBeenCalled();
  });
});

/*
 * The row handed in (Codex-4mxee.10.18 step 12): organization-api caches the
 * membership row per person and org (`findActiveMembership`) and hands it to
 * `getMyMembership`, which then reads only the offer. The answer is the one
 * the method gives when it reads the row itself.
 */
describe('OrganizationService.getMyMembership with the row handed in', () => {
  const row = { role: 'owner', joinedAt: JOINED_AT.toISOString() };

  it('findActiveMembership is the row getMyMembership answers from', async () => {
    const { service } = makeService();
    expect(await service.findActiveMembership(ORG_ID, USER_ID)).toEqual(row);
    const none = makeService({ noRow: true });
    expect(await none.service.findActiveMembership(ORG_ID, USER_ID)).toBeNull();
  });

  it('answers as it does when it reads the row itself, and reads no row', async () => {
    const read = makeService();
    const handed = makeService();
    const expected = await read.service.getMyMembership(ORG_ID, USER_ID);

    const db = (
      handed.service as unknown as {
        db: { query: { organizationMemberships: { findFirst: unknown } } };
      }
    ).db;
    const result = await handed.service.getMyMembership(ORG_ID, USER_ID, {
      membership: row,
    });

    expect(result).toEqual(expected);
    expect(db.query.organizationMemberships.findFirst).not.toHaveBeenCalled();
    // The offer is still read, live.
    expect(handed.select).toHaveBeenCalledTimes(1);
  });

  it('a handed-in "no member" reads neither the row nor the offer', async () => {
    const { service, select } = makeService();
    const result = await service.getMyMembership(ORG_ID, USER_ID, {
      membership: null,
    });
    expect(result).toEqual({
      role: null,
      status: null,
      joinedAt: null,
      pendingOwnershipOffer: null,
    });
    expect(select).not.toHaveBeenCalled();
  });
});
