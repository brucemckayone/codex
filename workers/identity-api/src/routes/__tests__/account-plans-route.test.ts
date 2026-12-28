/**
 * `GET /api/user/account/plans` answers the plans of the signed-in person,
 * and `DELETE /api/user/account` says which of them keeps the account.
 *
 * SHAPE. As `org-visits-route.test.ts`: real `procedure()` and Hono routing,
 * `IdentityService` stubbed, no connection opened. Which plans those are is
 * pinned in @codex/identity.
 */

import { createExecutionContext, env } from 'cloudflare:test';
import type { AccountPlan, Bindings } from '@codex/shared-types';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// This file's own subject: the limiter counts per subject across the run.
const USER = {
  id: 'PlansRouteUser0000000000000000a1',
  email: 'member@test.invalid',
  role: 'customer',
};
const PLAN: AccountPlan = {
  id: '6f1c1d52-6d0e-4c43-9a52-6a3f8c2f7b11',
  kind: 'membership',
  name: 'Gold',
  interval: 'month',
  state: 'renews',
  renewsAt: '2027-01-14T09:00:00.000Z',
  openUntil: null,
  space: { name: 'Bone Deep', slug: 'bone-deep', closed: false },
};

// NO vi.mock ON @codex/worker-utils (it deadlocks the pool's runtime init; see
// `membership-cache-waituntil.test.ts`).
const { listAccountPlans, deleteAccount } = vi.hoisted(() => ({
  listAccountPlans: vi.fn(),
  deleteAccount: vi.fn(),
}));

vi.mock('@codex/identity', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/identity')>();
  return {
    ...actual,
    IdentityService: class {
      listAccountPlans = listAccountPlans;
      deleteAccount = deleteAccount;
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

import { AccountHasRenewingPlansError } from '@codex/identity';
import userRoutes from '../users';

function dispatch(
  path: string,
  init: RequestInit = {},
  signedIn = true
): Promise<Response> {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    if (signedIn) {
      c.set('user', USER);
      c.set('session', { id: 'sess_plans', userId: USER.id });
    }
    await next();
  });
  app.route('/api/user', userRoutes);
  return Promise.resolve(
    app.fetch(
      new Request(`http://identity-api.test/api/user${path}`, init),
      { ...env } as unknown as Bindings,
      createExecutionContext()
    )
  );
}

describe('the plans that keep an account', () => {
  beforeEach(() => {
    listAccountPlans.mockReset();
    deleteAccount.mockReset();
  });

  it("answers the session's person's plans", async () => {
    listAccountPlans.mockResolvedValue([PLAN]);

    const res = await dispatch('/account/plans');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { plans: [PLAN] } });
    expect(listAccountPlans).toHaveBeenCalledExactlyOnceWith(USER.id);
  });

  it('refuses a visitor who is not signed in', async () => {
    const res = await dispatch('/account/plans', {}, false);

    expect(res.status).toBe(401);
    expect(listAccountPlans).not.toHaveBeenCalled();
  });

  it('the deletion is a 422 that names the plan', async () => {
    deleteAccount.mockRejectedValue(new AccountHasRenewingPlansError([PLAN]));

    const res = await dispatch('/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });

    expect(res.status).toBe(422);
    const { error } = (await res.json()) as {
      error: { message: string; details: unknown };
    };
    expect(error.message).toBe(
      "Your account wasn't deleted. Gold at Bone Deep still renews. End it first, then come back here."
    );
    expect(error.details).toEqual({
      code: 'ACCOUNT_HAS_RENEWING_PLANS',
      plans: ['Gold at Bone Deep'],
    });
  });
});
