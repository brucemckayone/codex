/**
 * Closing a space: who may see what it would do, who may do it, and what of the
 * request reaches the service. The real `procedure()` runs; the memberships
 * stand in the test KV, where the check reads them first.
 */
import {
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { membershipCacheKey } from '@codex/worker-utils';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { closing } = vi.hoisted(() => ({
  closing: {
    read: vi.fn(),
    forecast: vi.fn(),
    start: vi.fn(),
    carryOnNow: vi.fn(),
    letGo: vi.fn(),
  },
}));
vi.mock('@codex/subscription', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codex/subscription')>()),
  SpaceClosingService: vi.fn(() => closing),
}));

// A platform owner's own space is looked up before the route: here, none.
vi.mock('@codex/database', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codex/database')>()),
  createDbClient: vi.fn(() => ({
    query: {
      organizationMemberships: { findFirst: vi.fn(async () => undefined) },
    },
  })),
}));

// Below the mocks on purpose: the registry must resolve the mocked class.
import { SpaceNameMismatchError } from '@codex/subscription';
import spaceClosing from '../space-closing';

const ME = '7a1d0f2e-3b4c-4d5e-8f60-0000000000c1';
const MINE = '3c111111-1111-4111-8111-1111111111c1';
const roles = {
  admin: '3c111111-1111-4111-8111-1111111111c2',
  creator: '3c111111-1111-4111-8111-1111111111c3',
  subscriber: '3c111111-1111-4111-8111-1111111111c4',
};
const progress = { plans: 3, left: 3, held: 0 };
const forecast = { plans: 3, refundCents: 1200, fromEarningsCents: 1080 };

beforeEach(async () => {
  vi.clearAllMocks();
  closing.read.mockResolvedValue({ state: 'open', progress });
  closing.forecast.mockResolvedValue(forecast);
  closing.start.mockResolvedValue(progress);
  closing.carryOnNow.mockResolvedValue(undefined);
  closing.letGo.mockResolvedValue(2);
  for (const [role, space] of [
    ['owner', MINE] as const,
    ...Object.entries(roles),
  ])
    await env.CACHE_KV?.put(
      membershipCacheKey(space, ME),
      JSON.stringify({
        role,
        status: 'active',
        joinedAt: new Date(0).toISOString(),
      })
    );
});

async function ask(
  method: 'GET' | 'POST',
  {
    space = MINE,
    signedIn = true,
    role = 'creator',
    path = '',
    body = { name: 'MARROW' } as unknown,
  } = {}
) {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    if (signedIn) {
      c.set('user', { id: ME, email: 'closing@test.test', role });
      c.set('session', { id: 'sess_closing', userId: ME });
    }
    await next();
  });
  app.route('/studio/space/closing', spaceClosing);
  const ec = createExecutionContext();
  const res = await app.fetch(
    new Request(
      `http://ecom-api.test/studio/space/closing${path}?organizationId=${space}`,
      method === 'GET'
        ? {}
        : {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
    ),
    { ...env, ENVIRONMENT: 'development', STRIPE_SECRET_KEY: 'no real one' },
    ec
  );
  await waitOnExecutionContext(ec);
  return res;
}
const untouched = () => {
  for (const [name, fn] of Object.entries(closing))
    expect(fn, name).not.toHaveBeenCalled();
};

describe('the owner', () => {
  it('sees what closing it would do', async () => {
    const res = await ask('GET');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: { state: 'open', progress, forecast },
    });
    expect(closing.read).toHaveBeenCalledWith(MINE);
    expect(closing.forecast).toHaveBeenCalledWith(MINE);
  });

  it.each([
    'closing',
    'closed',
  ])('sees how far it is, once it is %s', async (state) => {
    closing.read.mockResolvedValue({ state, progress });
    expect(await (await ask('GET')).json()).toEqual({
      data: { state, progress, forecast: null },
    });
    expect(closing.forecast).not.toHaveBeenCalled();
  });

  it('closes it by its name, and it goes on after the answer', async () => {
    const res = await ask('POST', { body: { name: ' MARROW ' } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { state: 'closing', progress } });
    expect(closing.start.mock.calls).toEqual([
      [{ organizationId: MINE, ownerId: ME, typedName: 'MARROW' }],
    ]);
    expect(closing.carryOnNow.mock.calls).toEqual([[MINE]]);
  });

  it('is told when the name is another, and nothing is begun', async () => {
    closing.start.mockRejectedValue(new SpaceNameMismatchError());
    const res = await ask('POST');
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: 'CONFIRM_NAME_MISMATCH' },
    });
    expect(closing.carryOnNow).not.toHaveBeenCalled();
  });

  it('must type a name', async () => {
    for (const body of [{}, { name: '' }, { name: '  ' }, { name: 7 }])
      expect((await ask('POST', { body })).status, JSON.stringify(body)).toBe(
        400
      );
    untouched();
  });
});

describe('nobody else', () => {
  it.each(Object.entries(roles))('its %s', async (_, space) => {
    expect((await ask('GET', { space })).status).toBe(403);
    expect((await ask('POST', { space })).status).toBe(403);
    untouched();
  });

  it('not even the platform’s own owner, in a space that is not theirs', async () => {
    const asked = { space: roles.admin, role: 'platform_owner' };
    expect((await ask('GET', asked)).status).toBe(403);
    expect((await ask('POST', asked)).status).toBe(403);
    untouched();
  });

  it('somebody who is not signed in', async () => {
    expect((await ask('GET', { signedIn: false })).status).toBe(401);
    expect((await ask('POST', { signedIn: false })).status).toBe(401);
    untouched();
  });
});

describe('letting held plans go', () => {
  it("is support's: not even the owner may", async () => {
    expect((await ask('POST', { path: '/held' })).status).toBe(403);
    untouched();
  });

  it('tries them again after the answer', async () => {
    const res = await ask('POST', { path: '/held', role: 'platform_owner' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { freed: 2 } });
    expect(closing.letGo.mock.calls).toEqual([[MINE]]);
    expect(closing.carryOnNow.mock.calls).toEqual([[MINE]]);
  });
});
