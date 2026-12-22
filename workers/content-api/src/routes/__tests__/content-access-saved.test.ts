/**
 * `/api/access/user/saved` — Saved, with the account (Codex-4mxee.3.2).
 *
 * SHAPE. Real `procedure()` resolver and Hono routing; only
 * `ContentAccessService` and the library bump are stubbed (no Neon, no KV), so
 * the assertions are whose Saved the service is told to touch (the session's
 * person, never a param), the envelopes, the library bump only when something
 * changed, and the refusals. The rule for what may be saved is pinned in
 * @codex/access.
 */

import { createExecutionContext, env } from 'cloudflare:test';
import { NotFoundError } from '@codex/service-errors';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// This file's own subject: the limiter counts per subject across the run.
const USER = {
  id: '7a1d0f2e-3b4c-4d5e-8f60-000000000034',
  email: 'saver@test.com',
  role: 'customer',
};
const CONTENT_ID = '0b9c5a7e-2f4d-4c1e-9a3b-5d6e7f8a9b02';
const ORG_ID = '6f1c1d52-6d0e-4c43-9a52-6a3f8c2f7b11';

const accessSpies = {
  saveItem: vi.fn(),
  unsaveItem: vi.fn(),
  listSavedItems: vi.fn(),
};

const { invalidateUserLibrary } = vi.hoisted(() => ({
  invalidateUserLibrary: vi.fn(),
}));

vi.mock('@codex/access', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/access')>();
  return {
    ...actual,
    ContentAccessService: vi.fn(() => accessSpies),
  };
});

vi.mock('@codex/cache', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/cache')>();
  return { ...actual, invalidateUserLibrary };
});

// Below the mocks on purpose (see content-access-withdrawn.test.ts).
import contentAccess from '../content-access';

const testEnv = { ...env, ENVIRONMENT: 'development' } as unknown as typeof env;

function call(
  method: string,
  path: string,
  signedIn = true
): Promise<Response> {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    if (signedIn) {
      c.set('user', USER);
      c.set('session', { id: 'sess_saved', userId: USER.id });
    }
    await next();
  });
  app.route('/api/access', contentAccess);
  return Promise.resolve(
    app.fetch(
      new Request(`http://content-api.test/api/access${path}`, { method }),
      testEnv,
      createExecutionContext()
    )
  );
}

beforeEach(() => {
  for (const spy of Object.values(accessSpies)) spy.mockReset();
  invalidateUserLibrary.mockClear();
});

describe('PUT /api/access/user/saved/:id', () => {
  it("saves to the session person's Saved and bumps their library", async () => {
    accessSpies.saveItem.mockResolvedValue(true);

    const res = await call('PUT', `/user/saved/${CONTENT_ID}`);

    expect(res.status).toBe(204);
    expect(accessSpies.saveItem).toHaveBeenCalledWith(USER.id, CONTENT_ID);
    expect(invalidateUserLibrary).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER.id })
    );
  });

  it('bumps nothing when the piece was already saved', async () => {
    accessSpies.saveItem.mockResolvedValue(false);

    const res = await call('PUT', `/user/saved/${CONTENT_ID}`);

    expect(res.status).toBe(204);
    expect(invalidateUserLibrary).not.toHaveBeenCalled();
  });

  it('is a 404 for a piece the person may not see', async () => {
    accessSpies.saveItem.mockRejectedValue(
      new NotFoundError('Content not found', { contentId: CONTENT_ID })
    );

    const res = await call('PUT', `/user/saved/${CONTENT_ID}`);

    expect(res.status).toBe(404);
    expect(invalidateUserLibrary).not.toHaveBeenCalled();
  });

  it('a save that fails, not refused, may have landed: it still bumps', async () => {
    accessSpies.saveItem.mockRejectedValue(new Error('connection reset'));

    const res = await call('PUT', `/user/saved/${CONTENT_ID}`);

    expect(res.status).toBe(500);
    expect(invalidateUserLibrary).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER.id })
    );
  });

  it('refuses a visitor who is not signed in, and an id that is not a uuid', async () => {
    expect((await call('PUT', `/user/saved/${CONTENT_ID}`, false)).status).toBe(
      401
    );
    expect((await call('PUT', '/user/saved/not-a-uuid')).status).toBe(400);
    expect(accessSpies.saveItem).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/access/user/saved/:id', () => {
  it('removes it and bumps the library when it was saved', async () => {
    accessSpies.unsaveItem.mockResolvedValue(true);

    const res = await call('DELETE', `/user/saved/${CONTENT_ID}`);

    expect(res.status).toBe(204);
    expect(accessSpies.unsaveItem).toHaveBeenCalledWith(USER.id, CONTENT_ID);
    expect(invalidateUserLibrary).toHaveBeenCalledOnce();
  });

  it('is still a 204, bumping nothing, when it was not saved', async () => {
    accessSpies.unsaveItem.mockResolvedValue(false);

    const res = await call('DELETE', `/user/saved/${CONTENT_ID}`);

    expect(res.status).toBe(204);
    expect(invalidateUserLibrary).not.toHaveBeenCalled();
  });
});

describe('GET /api/access/user/saved', () => {
  it("answers the session person's Saved in the list envelope", async () => {
    const item = {
      savedAt: '2026-12-11T09:00:00.000Z',
      content: { id: CONTENT_ID, slug: 'breathwork', title: 'Breathwork' },
    };
    accessSpies.listSavedItems.mockResolvedValue({
      items: [item],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    const res = await call('GET', `/user/saved?organizationId=${ORG_ID}`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      items: [item],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    expect(accessSpies.listSavedItems).toHaveBeenCalledWith(
      USER.id,
      expect.objectContaining({ page: 1, limit: 20, organizationId: ORG_ID })
    );
  });

  it('refuses a visitor who is not signed in', async () => {
    expect((await call('GET', '/user/saved', false)).status).toBe(401);
    expect(accessSpies.listSavedItems).not.toHaveBeenCalled();
  });
});
