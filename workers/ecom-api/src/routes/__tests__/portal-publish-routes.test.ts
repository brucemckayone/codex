/**
 * The portal maker's publish: who may ask, what of the request reaches the
 * service, and what comes back. The real `procedure()` runs; the two memberships
 * stand in the test KV, where the check reads them first.
 */
import {
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import {
  BusinessLogicError,
  PreconditionFailedError,
} from '@codex/service-errors';
import { membershipCacheKey } from '@codex/worker-utils';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { maker, made } = vi.hoisted(() => ({
  maker: { publish: vi.fn() },
  made: vi.fn(),
}));
vi.mock('@codex/access', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codex/access')>()),
  PortalMakerService: vi.fn((config: unknown) => {
    made(config);
    return maker;
  }),
}));

// Below the mock on purpose: the registry must resolve the mocked class.
import { PortalNotPublishedError } from '@codex/access';
import { PortalPlanPrices } from '@codex/subscription';
import portalPublish from '../portal-publish';

const ME = '7a1d0f2e-3b4c-4d5e-8f60-0000000000b1';
const SPACE = '3c111111-1111-4111-8111-1111111111b1';
const NOT_MINE = '3c111111-1111-4111-8111-1111111111b2';
const PORTAL = '2c000000-0000-4000-8000-0000000000b1';
const asked = { rev: 3, liveRev: 'a'.repeat(64) };

beforeEach(async () => {
  vi.clearAllMocks();
  maker.publish.mockResolvedValue({ notice: null });
  for (const [space, role] of [
    [SPACE, 'admin'],
    [NOT_MINE, 'creator'],
  ] as const)
    await env.CACHE_KV?.put(
      membershipCacheKey(space, ME),
      JSON.stringify({
        role,
        status: 'active',
        joinedAt: new Date(0).toISOString(),
      })
    );
});

async function publish(
  body: unknown = asked,
  { space = SPACE, signedIn = true, key = 'no real one' } = {}
) {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    if (signedIn) {
      c.set('user', { id: ME, email: 'publish@test.test', role: 'creator' });
      c.set('session', { id: 'sess_publish', userId: ME });
    }
    await next();
  });
  app.route('/studio/portals', portalPublish);
  const ec = createExecutionContext();
  const res = await app.fetch(
    new Request(
      `http://ecom-api.test/studio/portals/${PORTAL}/publish?organizationId=${space}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    ),
    { ...env, ENVIRONMENT: 'development', STRIPE_SECRET_KEY: key },
    ec
  );
  await waitOnExecutionContext(ec);
  return res;
}

it('is asked of the space of the session, by who is signed in', async () => {
  const res = await publish();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ data: { notice: null } });
  expect(maker.publish.mock.calls).toEqual([[SPACE, PORTAL, ME, asked]]);
});

it('is for the space’s managers alone', async () => {
  expect((await publish(asked, { signedIn: false })).status).toBe(401);
  expect((await publish(asked, { space: NOT_MINE })).status).toBe(403);
  expect(maker.publish).not.toHaveBeenCalled();
});

it('names a draft, and what it goes over', async () => {
  for (const body of [
    { rev: 3 },
    { liveRev: '' },
    { ...asked, rev: -1 },
    { ...asked, liveRev: 'a'.repeat(65) },
    { ...asked, doc: {} },
  ])
    expect((await publish(body)).status, JSON.stringify(body)).toBe(400);
  expect(maker.publish).not.toHaveBeenCalled();
});

it('is given who sets a price at the payment provider, where the key is', async () => {
  await publish();
  await publish(asked, { key: '' });
  // As a yes or no: a comparison that fails prints all it was given, and the
  // payment client and the database together are more than the runtime holds.
  expect(
    made.mock.calls.map(([config]) => config.plans instanceof PortalPlanPrices)
  ).toEqual([true, false]);
  expect(made.mock.calls[1]?.[0].plans).toBeNull();
});

describe('refused', () => {
  it.each([
    [
      new PreconditionFailedError('Changed', { rev: 5, did: 'saved' }),
      412,
      { details: { rev: 5, did: 'saved' } },
    ],
    [
      new PreconditionFailedError('Changed', { liveRev: 'b' }),
      412,
      { details: { liveRev: 'b' } },
    ],
    [
      new BusinessLogicError('Needs', { needs: ['name'] }),
      422,
      { details: { needs: ['name'] } },
    ],
    [
      new PortalNotPublishedError(new Error('secret')),
      503,
      { code: 'PORTAL_NOT_PUBLISHED' },
    ],
    // Nobody knows whether it was: it can't be taken for the one above.
    [new Error('secret'), 500, { code: 'INTERNAL_ERROR' }],
  ])('%s says so, and what it was told', async (error, status, answer) => {
    maker.publish.mockRejectedValue(error);
    const res = await publish();
    expect(res.status).toBe(status);
    const said = await res.text();
    expect(JSON.parse(said)).toMatchObject({ error: answer });
    expect(said).not.toContain('secret');
  });
});

it('has every list of the space asked for again, on a failure too', async () => {
  const versions = () =>
    Promise.all(
      ['journeys', 'content'].map((of) =>
        env.CACHE_KV?.get(`cache:version:org:${SPACE}:${of}`)
      )
    );
  for (const fails of [false, true]) {
    if (fails) maker.publish.mockRejectedValue(new Error('no answer'));
    const before = await versions();
    await publish();
    const after = await versions();
    for (const at of [0, 1]) expect(after[at]).not.toBe(before[at]);
  }
});
