/**
 * `POST /api/access/content/can-view`: which of a page's pieces are open to
 * the person asking.
 *
 * SHAPE. Real `procedure()` and Hono routing; only `ContentAccessService` is
 * stubbed (no Neon). What is open to whom is pinned in @codex/access
 * (`list-viewable.integration.test.ts`).
 */
import { createExecutionContext, env } from 'cloudflare:test';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// This file's own subject: the limiter counts per subject across every file.
const USER = {
  id: '7a1d0f2e-3b4c-4d5e-8f60-0000000000c4',
  email: 'reader@test.com',
  role: 'customer',
};
const accessSpies = { listViewable: vi.fn() };
vi.mock('@codex/access', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codex/access')>()),
  ContentAccessService: vi.fn(() => accessSpies),
}));

import contentAccess from '../content-access';

const testEnv = { ...env, ENVIRONMENT: 'development' } as unknown as typeof env;
const id = (n: number) =>
  `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`;

async function ask(body: unknown, signedIn = true): Promise<Response> {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    if (signedIn) {
      c.set('user', USER);
      c.set('session', { id: 'sess_test', userId: USER.id });
    }
    await next();
  });
  app.route('/api/access', contentAccess);
  return app.fetch(
    new Request('http://content-api.test/api/access/content/can-view', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    testEnv,
    createExecutionContext()
  );
}

describe('POST /api/access/content/can-view', () => {
  beforeEach(() => {
    accessSpies.listViewable.mockReset().mockResolvedValue([id(2)]);
  });

  it('asks about the signed-in person alone, and names only what is open to them', async () => {
    const res = await ask({ contentIds: [id(1), id(2)], userId: 'another' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { canView: [id(2)] } });
    expect(accessSpies.listViewable.mock.calls).toEqual([
      [USER.id, [id(1), id(2)]],
    ]);
  });

  it('refuses somebody signed out', async () => {
    expect((await ask({ contentIds: [id(1)] }, false)).status).toBe(401);
    expect(accessSpies.listViewable).not.toHaveBeenCalled();
  });

  it.each([
    ['no piece', { contentIds: [] }],
    ['25 pieces', { contentIds: Array.from({ length: 25 }, (_, n) => id(n)) }],
    ['what is no id', { contentIds: ['../me'] }],
    ['nothing at all', {}],
  ])('refuses %s', async (_, body) => {
    expect((await ask(body)).status).toBe(400);
    expect(accessSpies.listViewable).not.toHaveBeenCalled();
  });

  it('takes 24', async () => {
    const contentIds = Array.from({ length: 24 }, (_, n) => id(n));
    expect((await ask({ contentIds })).status).toBe(200);
  });
});
