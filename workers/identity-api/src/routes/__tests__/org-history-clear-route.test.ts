/**
 * `POST /api/user/history/clear` is "Clear your history" in Your library
 * (Codex-4mxee.7.2): it sets the date on the signed-in person's visit row for
 * one org, and History there lists only what they finish after it.
 *
 * SHAPE. Real `procedure()` resolver and Hono routing; `IdentityService` is
 * stubbed and the Neon factories are substituted so no connection opens, as in
 * `org-visits-route.test.ts`. What is asserted is whose row is cleared (the
 * session's user, never a body field), the envelope, and the refusals. The
 * write itself is pinned in @codex/identity (`org-history-clear.test.ts`,
 * `org-history-clear.integration.test.ts`).
 */

import { createExecutionContext, env } from 'cloudflare:test';
import { NotFoundError } from '@codex/service-errors';
import type { Bindings } from '@codex/shared-types';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// This file's own subject: the limiter counts per subject across the run.
const USER = {
  id: 'HistoryClearUser00000000000000a1',
  email: 'clearer@test.invalid',
  role: 'customer',
};
const ORG_ID = '6f1c1d52-6d0e-4c43-9a52-6a3f8c2f7b11';

// NO vi.mock ON @codex/worker-utils (it deadlocks the pool's runtime init; see
// `membership-cache-waituntil.test.ts`).
const { clearOrgHistory } = vi.hoisted(() => ({ clearOrgHistory: vi.fn() }));

vi.mock('@codex/identity', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/identity')>();
  return {
    ...actual,
    IdentityService: class {
      clearOrgHistory = clearOrgHistory;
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

function dispatch(body: unknown, signedIn = true): Promise<Response> {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    if (signedIn) {
      c.set('user', USER);
      c.set('session', { id: 'sess_clear', userId: USER.id });
    }
    await next();
  });
  app.route('/api/user', userRoutes);
  return Promise.resolve(
    app.fetch(
      new Request('http://identity-api.test/api/user/history/clear', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
      { ...env } as unknown as Bindings,
      createExecutionContext()
    )
  );
}

describe('POST /api/user/history/clear (Codex-4mxee.7.2)', () => {
  beforeEach(() => {
    clearOrgHistory.mockReset();
  });

  it("clears the session's person's history at the named org and answers the date", async () => {
    clearOrgHistory.mockResolvedValue({
      historyClearedAt: new Date('2026-12-14T16:00:00.000Z'),
    });

    const res = await dispatch({ organizationId: ORG_ID });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: { historyClearedAt: '2026-12-14T16:00:00.000Z' },
    });
    expect(clearOrgHistory).toHaveBeenCalledWith(USER.id, ORG_ID);
  });

  it('never clears for a person named in the body', async () => {
    clearOrgHistory.mockResolvedValue({
      historyClearedAt: new Date('2026-12-14T16:00:00.000Z'),
    });

    await dispatch({ organizationId: ORG_ID, userId: 'someone-else' });

    expect(clearOrgHistory).toHaveBeenCalledWith(USER.id, ORG_ID);
  });

  it('is a 404 for an unknown or deleted org', async () => {
    clearOrgHistory.mockRejectedValue(
      new NotFoundError('Organization not found', { organizationId: ORG_ID })
    );

    const res = await dispatch({ organizationId: ORG_ID });

    expect(res.status).toBe(404);
  });

  it('refuses a visitor who is not signed in', async () => {
    const res = await dispatch({ organizationId: ORG_ID }, false);

    expect(res.status).toBe(401);
    expect(clearOrgHistory).not.toHaveBeenCalled();
  });

  it('refuses a body without an org uuid', async () => {
    for (const body of [{}, { organizationId: 'not-a-uuid' }]) {
      const res = await dispatch(body);
      expect(res.status).toBe(400);
    }
    expect(clearOrgHistory).not.toHaveBeenCalled();
  });
});
