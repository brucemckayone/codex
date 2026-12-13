/**
 * `POST /api/user/visits/:orgId` records the signed-in person's visit to an
 * org's site and answers where "New since you were last here" starts
 * (Codex-4mxee.3.1, D1 decisions 1-2).
 *
 * SHAPE. Real `procedure()` resolver and Hono routing; `IdentityService` is
 * stubbed and the Neon factories are substituted so no connection opens. What
 * is asserted is who the visit is recorded for (the session's user, never a
 * param), the envelope, and the refusals. The six-hour rule itself is pinned
 * in @codex/identity (`org-visits.test.ts`, `org-visits.integration.test.ts`).
 */

import { createExecutionContext, env } from 'cloudflare:test';
import { NotFoundError } from '@codex/service-errors';
import type { Bindings } from '@codex/shared-types';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// This file's own subject: the limiter counts per subject across the run.
const USER = {
  id: 'VisitRouteUser0000000000000000a1',
  email: 'visitor@test.invalid',
  role: 'customer',
};
const ORG_ID = '6f1c1d52-6d0e-4c43-9a52-6a3f8c2f7b11';

// NO vi.mock ON @codex/worker-utils (it deadlocks the pool's runtime init; see
// `membership-cache-waituntil.test.ts`). The registry reaches IdentityService
// through the `@codex/identity` specifier, so mocking that is enough.
const { recordOrgVisit } = vi.hoisted(() => ({ recordOrgVisit: vi.fn() }));

vi.mock('@codex/identity', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/identity')>();
  return {
    ...actual,
    IdentityService: class {
      recordOrgVisit = recordOrgVisit;
    },
  };
});

vi.mock('@codex/database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/database')>();
  return {
    ...actual,
    createPerRequestDbClient: () => ({ db: {}, cleanup: async () => {} }),
    createDbClient: () => ({}),
  };
});

import userRoutes from '../users';

function dispatch(orgId: string, signedIn = true): Promise<Response> {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    if (signedIn) {
      c.set('user', USER);
      c.set('session', { id: 'sess_visit', userId: USER.id });
    }
    await next();
  });
  app.route('/api/user', userRoutes);
  return Promise.resolve(
    app.fetch(
      new Request(`http://identity-api.test/api/user/visits/${orgId}`, {
        method: 'POST',
      }),
      { ...env } as unknown as Bindings,
      createExecutionContext()
    )
  );
}

describe('POST /api/user/visits/:orgId (Codex-4mxee.3.1)', () => {
  beforeEach(() => {
    recordOrgVisit.mockReset();
  });

  it("records the session's person's visit and answers where new since starts", async () => {
    recordOrgVisit.mockResolvedValue({
      sinceAt: new Date('2026-12-07T13:00:00.000Z'),
      lastSeenAt: new Date('2026-12-08T08:00:00.000Z'),
    });

    const res = await dispatch(ORG_ID);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: {
        sinceAt: '2026-12-07T13:00:00.000Z',
        lastSeenAt: '2026-12-08T08:00:00.000Z',
      },
    });
    expect(recordOrgVisit).toHaveBeenCalledWith(USER.id, ORG_ID);
  });

  it('answers a first visit with since null', async () => {
    recordOrgVisit.mockResolvedValue({
      sinceAt: null,
      lastSeenAt: new Date('2026-12-07T09:00:00.000Z'),
    });

    const res = await dispatch(ORG_ID);

    expect(await res.json()).toEqual({
      data: { sinceAt: null, lastSeenAt: '2026-12-07T09:00:00.000Z' },
    });
  });

  it('is a 404 for an unknown or deleted org', async () => {
    recordOrgVisit.mockRejectedValue(
      new NotFoundError('Organization not found', { organizationId: ORG_ID })
    );

    const res = await dispatch(ORG_ID);

    expect(res.status).toBe(404);
  });

  it('refuses a visitor who is not signed in', async () => {
    const res = await dispatch(ORG_ID, false);

    expect(res.status).toBe(401);
    expect(recordOrgVisit).not.toHaveBeenCalled();
  });

  it('refuses an org id that is not a uuid', async () => {
    const res = await dispatch('not-a-uuid');

    expect(res.status).toBe(400);
    expect(recordOrgVisit).not.toHaveBeenCalled();
  });
});
