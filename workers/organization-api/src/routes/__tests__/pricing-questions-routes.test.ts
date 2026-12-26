/**
 * `GET /api/organizations/public/:slug/pricing-questions` (Codex-a66cp): a
 * space's own questions under its plans, for anybody.
 *
 * They were read through the settings alone, which refuse a buyer, so nobody
 * but the space's team was shown them.
 *
 * SHAPE, as front-settings-routes.test.ts: the real `procedure()`, both real
 * routers over one KV, the caller's membership a warm KV entry; the two
 * services are spies, so no database is asked.
 */

import {
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getPublicPricingQuestions = vi.hoisted(() => vi.fn());
vi.mock('@codex/organization', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/organization')>();
  return {
    ...actual,
    OrganizationService: vi.fn(() => ({ getPublicPricingQuestions })),
  };
});
vi.mock('@codex/platform-settings', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@codex/platform-settings')>();
  return {
    ...actual,
    PlatformSettingsFacade: vi.fn(() => ({
      getBranding: vi.fn(async () => ({ pricingFaq: null })),
      updateBranding: vi.fn(async () => ({ pricingFaq: null })),
    })),
  };
});

const SLUG = 'hollow-oak';
// A save finds the slug to stale by the space's id.
vi.mock('@codex/database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/database')>();
  return {
    ...actual,
    createDbClient: vi.fn(() => ({
      query: {
        organizationMemberships: { findFirst: vi.fn(async () => undefined) },
        organizations: { findFirst: vi.fn(async () => ({ slug: SLUG })) },
      },
    })),
  };
});
vi.mock('@codex/worker-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/worker-utils')>();
  return { ...actual, purgeOrgFront: vi.fn() };
});

// Imported AFTER the mocks so the real registry resolves the mocked classes.
import { InternalServiceError, NotFoundError } from '@codex/service-errors';
import { membershipCacheKey } from '@codex/worker-utils';
import organizations from '../organizations';
import settings from '../settings';

const ORG_ID = '6e555555-5555-4555-8555-555555555556';
const OWNER = {
  id: 'questionsowner1',
  email: 'owner@test.com',
  role: 'creator',
  name: 'Owner',
  emailVerified: true,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
};
const question = (n: number) => ({
  id: `q-${n}`,
  question: `Question ${n}?`,
  answer: `Answer ${n}.`,
  order: n,
});

let store: Map<string, string>;
const kv = {
  get: async (key: string, type?: string) => {
    const raw = store.get(key);
    if (raw === undefined) return null;
    return type === 'json' ? JSON.parse(raw) : raw;
  },
  put: async (key: string, value: string) => void store.set(key, value),
  delete: async (key: string) => void store.delete(key),
  list: async () => ({ keys: [], list_complete: true }),
};

async function send(path: string, init: RequestInit = {}, signedIn = false) {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    if (signedIn) {
      c.set('user', OWNER);
      c.set('session', { id: 'sess', userId: OWNER.id });
    }
    await next();
  });
  app.route('/api/organizations/:id/settings', settings);
  app.route('/api/organizations', organizations);
  const ec = createExecutionContext();
  const res = await app.fetch(
    new Request(`http://organization-api.test/api/organizations${path}`, init),
    {
      ...env,
      ENVIRONMENT: 'test',
      CACHE_KV: kv,
      DB_METHOD: 'LOCAL_PROXY',
      DATABASE_URL_LOCAL_PROXY: 'postgres://unused:unused@127.0.0.1:1/unused',
    } as unknown as typeof env,
    ec
  );
  await waitOnExecutionContext(ec);
  return res;
}
const read = () => send(`/public/${SLUG}/pricing-questions`);
/** What KV holds under this read's own name. */
const kept = () =>
  [...store]
    .filter(([key]) => key.includes('pricing-questions'))
    .map(([, value]) => JSON.parse(value));

beforeEach(() => {
  store = new Map();
  getPublicPricingQuestions.mockReset();
  getPublicPricingQuestions.mockResolvedValue([question(0), question(1)]);
});

describe("a space's own pricing questions", () => {
  it('are answered to somebody who is not signed in, and nothing else is', async () => {
    const res = await read();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: { questions: [question(0), question(1)] },
    });
    expect(getPublicPricingQuestions).toHaveBeenCalledExactlyOnceWith(SLUG);
  });

  it('that it never wrote are an empty list', async () => {
    getPublicPricingQuestions.mockResolvedValue([]);
    const res = await read();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { questions: [] } });
  });

  it('of a space that is not there, or is deleted, are a 404, and one made a minute later has its own', async () => {
    getPublicPricingQuestions.mockRejectedValueOnce(
      new NotFoundError('Organization not found')
    );
    expect((await read()).status).toBe(404);
    expect(kept()).toEqual([]);
    expect(await (await read()).json()).toEqual({
      data: { questions: [question(0), question(1)] },
    });
  });

  it('that could not be read are an error and never "wrote none", and it is not kept', async () => {
    getPublicPricingQuestions.mockRejectedValueOnce(
      new InternalServiceError('Stored pricing questions are not legible')
    );
    const refused = await read();
    expect(refused.status).toBe(500);
    expect(await refused.json()).not.toHaveProperty('data');
    expect(kept()).toEqual([]);
    expect(await (await read()).json()).toEqual({
      data: { questions: [question(0), question(1)] },
    });
  });

  it('are kept as the list itself, never as the text it is stored as', async () => {
    await read();
    expect(kept()).toEqual([{ questions: [question(0), question(1)] }]);
  });

  it('are kept, and a save in the studio shows on the very next read', async () => {
    await read();
    await read();
    expect(getPublicPricingQuestions).toHaveBeenCalledTimes(1);

    store.set(
      membershipCacheKey(ORG_ID, OWNER.id),
      JSON.stringify({
        role: 'owner',
        status: 'active',
        joinedAt: '2026-01-01',
      })
    );
    getPublicPricingQuestions.mockResolvedValue([question(7)]);
    const saved = await send(
      `/${ORG_ID}/settings/branding`,
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pricingFaq: null }),
      },
      true
    );
    expect(saved.status).toBe(200);

    expect(await (await read()).json()).toEqual({
      data: { questions: [question(7)] },
    });
  });

  it('leave the settings themselves shut to a visitor', async () => {
    expect((await send(`/${ORG_ID}/settings/branding`)).status).toBe(401);
  });
});
