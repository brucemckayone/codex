/**
 * `POST /api/access/content/:id/progress/dismiss` removes a piece from the
 * signed-in person's Continue on every device, until their next progress save
 * (Codex-4mxee.3.3, D1 decision 3).
 *
 * SHAPE. Real `procedure()` resolver and Hono routing; only
 * `ContentAccessService` and the library bump are stubbed (no Neon, no KV), so
 * the assertions are who the service is told the row belongs to, the 204, the
 * bump of THIS person's library version, and the refusals. The write itself
 * is pinned in @codex/access.
 */

import { createExecutionContext, env } from 'cloudflare:test';
import { NotFoundError } from '@codex/service-errors';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// This file's own subject. The limiter counts per subject across every file
// in this single-worker run, so a shared id runs past the api preset's 100
// a minute and later files read 429 (Codex-a6ofh.2).
const USER = {
  id: '7a1d0f2e-3b4c-4d5e-8f60-000000000033',
  email: 'viewer@test.com',
  role: 'customer',
};

const CONTENT_ID = '0b9c5a7e-2f4d-4c1e-9a3b-5d6e7f8a9b01';

const accessSpies = {
  dismissFromContinue: vi.fn(),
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

// Below the mocks on purpose: biome's organizeImports never moves an import
// across a statement, so this stays after `vi.mock` and the real service
// registry resolves the mocked class.
import contentAccess from '../content-access';

const testEnv = {
  ...env,
  ENVIRONMENT: 'development',
} as unknown as typeof env;

function buildApp(signedIn = true) {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    if (signedIn) {
      c.set('user', USER);
      c.set('session', { id: 'sess_test', userId: USER.id });
    }
    await next();
  });
  app.route('/api/access', contentAccess);
  return app;
}

async function dismiss(id: string, signedIn = true): Promise<Response> {
  return buildApp(signedIn).fetch(
    new Request(
      `http://content-api.test/api/access/content/${id}/progress/dismiss`,
      { method: 'POST' }
    ),
    testEnv,
    createExecutionContext()
  );
}

describe('POST /api/access/content/:id/progress/dismiss (Codex-4mxee.3.3)', () => {
  beforeEach(() => {
    accessSpies.dismissFromContinue.mockReset();
    accessSpies.dismissFromContinue.mockResolvedValue(undefined);
    invalidateUserLibrary.mockClear();
  });

  it("removes the piece from the person's own Continue and bumps their library", async () => {
    const res = await dismiss(CONTENT_ID);

    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    // The row is the signed-in person's: the id comes from the session, never
    // from the request.
    expect(accessSpies.dismissFromContinue).toHaveBeenCalledWith(
      USER.id,
      CONTENT_ID
    );
    expect(invalidateUserLibrary).toHaveBeenCalledOnce();
    expect(invalidateUserLibrary).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER.id })
    );
  });

  it('is a 404, and bumps nothing, when the person has no progress on it', async () => {
    accessSpies.dismissFromContinue.mockRejectedValue(
      new NotFoundError('No progress on this content', {
        contentId: CONTENT_ID,
      })
    );

    const res = await dismiss(CONTENT_ID);

    expect(res.status).toBe(404);
    expect(invalidateUserLibrary).not.toHaveBeenCalled();
  });

  it('a write that fails, not refused, may have landed: it still bumps', async () => {
    accessSpies.dismissFromContinue.mockRejectedValue(
      new Error('connection reset')
    );

    const res = await dismiss(CONTENT_ID);

    expect(res.status).toBe(500);
    expect(invalidateUserLibrary).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER.id })
    );
  });

  it('refuses a visitor who is not signed in', async () => {
    const res = await dismiss(CONTENT_ID, false);

    expect(res.status).toBe(401);
    expect(accessSpies.dismissFromContinue).not.toHaveBeenCalled();
  });

  it('refuses an id that is not a uuid', async () => {
    const res = await dismiss('not-a-uuid');

    expect(res.status).toBe(400);
    expect(accessSpies.dismissFromContinue).not.toHaveBeenCalled();
  });
});
