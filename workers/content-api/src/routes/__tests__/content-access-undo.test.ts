/**
 * Undo on For you's Continue (Codex-4mxee.10.6; prototype H, kit/app.js
 * `data-ct-undo`):
 * - `POST /api/access/content/:id/progress/restore` undoes a removal;
 * - `POST /api/access/content/:id/progress/unfinish` undoes "Mark as finished",
 *   putting the row back as the card showed it.
 *
 * SHAPE. Real `procedure()` resolver and Hono routing; only
 * `ContentAccessService` and the library bump are stubbed (no Neon, no KV), so
 * the assertions are whose row the service is told it is, what it is told to
 * put back, the 204, the bump of THIS person's library, and the refusals. The
 * writes themselves are pinned in @codex/access.
 */

import { createExecutionContext, env } from 'cloudflare:test';
import { ConflictError, NotFoundError } from '@codex/service-errors';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// This file's own subject: the limiter counts per subject across the run.
const USER = {
  id: '7a1d0f2e-3b4c-4d5e-8f60-000000000034',
  email: 'viewer@test.com',
  role: 'customer',
};

const CONTENT_ID = '0b9c5a7e-2f4d-4c1e-9a3b-5d6e7f8a9b02';
const WAS = {
  positionSeconds: 120,
  durationSeconds: 600,
  updatedAt: '2026-12-10T09:00:00.000Z',
};

const accessSpies = {
  restoreToContinue: vi.fn(),
  unfinishPlayback: vi.fn(),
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

// Below the mocks on purpose (see content-access-dismiss.test.ts).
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

async function post(
  path: 'restore' | 'unfinish',
  id: string,
  { signedIn = true, body }: { signedIn?: boolean; body?: unknown } = {}
): Promise<Response> {
  return buildApp(signedIn).fetch(
    new Request(
      `http://content-api.test/api/access/content/${id}/progress/${path}`,
      {
        method: 'POST',
        headers: body ? { 'content-type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      }
    ),
    testEnv,
    createExecutionContext()
  );
}

beforeEach(() => {
  accessSpies.restoreToContinue.mockReset();
  accessSpies.restoreToContinue.mockResolvedValue(undefined);
  accessSpies.unfinishPlayback.mockReset();
  accessSpies.unfinishPlayback.mockResolvedValue(undefined);
  invalidateUserLibrary.mockClear();
});

describe('POST /api/access/content/:id/progress/restore (Codex-4mxee.10.6)', () => {
  it("puts the piece back in the person's own Continue and bumps their library", async () => {
    const res = await post('restore', CONTENT_ID);

    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(accessSpies.restoreToContinue).toHaveBeenCalledWith(
      USER.id,
      CONTENT_ID
    );
    expect(invalidateUserLibrary).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER.id })
    );
  });

  it('is a 404, and bumps nothing, when the person has no progress on it', async () => {
    accessSpies.restoreToContinue.mockRejectedValue(
      new NotFoundError('No progress on this content', {
        contentId: CONTENT_ID,
      })
    );

    const res = await post('restore', CONTENT_ID);

    expect(res.status).toBe(404);
    expect(invalidateUserLibrary).not.toHaveBeenCalled();
  });

  it('refuses a visitor, and an id that is not a uuid', async () => {
    expect(
      (await post('restore', CONTENT_ID, { signedIn: false })).status
    ).toBe(401);
    expect((await post('restore', 'not-a-uuid')).status).toBe(400);
    expect(accessSpies.restoreToContinue).not.toHaveBeenCalled();
  });
});

describe('POST /api/access/content/:id/progress/unfinish (Codex-4mxee.10.6)', () => {
  it("puts the person's own row back as the card showed it, and bumps their library", async () => {
    const res = await post('unfinish', CONTENT_ID, { body: WAS });

    expect(res.status).toBe(204);
    // The row is theirs: the user from the session, the piece from the path.
    expect(accessSpies.unfinishPlayback).toHaveBeenCalledWith(USER.id, {
      contentId: CONTENT_ID,
      ...WAS,
    });
    expect(invalidateUserLibrary).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER.id })
    );
  });

  it('is a 409, and bumps nothing, when nothing finished is there to undo', async () => {
    accessSpies.unfinishPlayback.mockRejectedValue(
      new ConflictError('Nothing finished to undo', { contentId: CONTENT_ID })
    );

    const res = await post('unfinish', CONTENT_ID, { body: WAS });

    expect(res.status).toBe(409);
    expect(invalidateUserLibrary).not.toHaveBeenCalled();
  });

  it('refuses a body that is not a row: a negative position, no time, a bad time', async () => {
    for (const body of [
      { ...WAS, positionSeconds: -1 },
      { positionSeconds: 120, durationSeconds: 600 },
      { ...WAS, updatedAt: 'yesterday' },
      { ...WAS, durationSeconds: 0 },
    ]) {
      expect((await post('unfinish', CONTENT_ID, { body })).status).toBe(400);
    }
    expect(accessSpies.unfinishPlayback).not.toHaveBeenCalled();
  });

  it('refuses a visitor who is not signed in', async () => {
    const res = await post('unfinish', CONTENT_ID, {
      signedIn: false,
      body: WAS,
    });

    expect(res.status).toBe(401);
    expect(accessSpies.unfinishPlayback).not.toHaveBeenCalled();
  });
});
