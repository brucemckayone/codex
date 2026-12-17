/**
 * `PATCH /api/media/:id` refreshes the public info and the Front of each org
 * whose intro film the item is (Codex-4mxee.13): the film's title is on both.
 * Nothing else refreshed them, so an org's kept Front, and the info it is
 * drawn from (4h in KV), kept the old title.
 *
 * Only for a new title: the description is on neither. The orgs are read
 * scoped to the creator (`introFilmOrgs`), after the edit has committed, and
 * handed to `dispatchOrgPublicInvalidation`, which invalidates each org's
 * caches and then asks for its purge (its own suite proves that order).
 *
 * SHAPE. Real `procedure()`, real Hono routing, real Zod parsing of the body.
 * `MediaItemService` is the stubbed seam (no Neon); the dispatch is a spy.
 */

import {
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import type { MediaItemService } from '@codex/content';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// This file's own subject: the limiter counts per subject across every file
// in this single-worker run (Codex-a6ofh.2).
const USER = {
  id: '7a1d0f2e-3b4c-4d5e-8f60-000000000031',
  email: 'creator@test.com',
  role: 'creator',
};
const MEDIA_ID = '4d000000-0000-4000-8000-000000000031';
const ORGS = [
  { id: '0e000000-0000-4000-8000-000000000031', slug: 'of-blood-and-bones' },
];

type Svc = MediaItemService;

const mediaSpies = {
  update: vi.fn(async (..._args: Parameters<Svc['update']>) => ({
    id: MEDIA_ID,
    title: 'A new title',
  })),
  introFilmOrgs: vi.fn(
    async (..._args: Parameters<Svc['introFilmOrgs']>) => ORGS
  ),
  setCache: vi.fn(),
};

vi.mock('@codex/content', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/content')>();
  return {
    ...actual,
    MediaItemService: vi.fn(() => mediaSpies),
  };
});

const dispatch = vi.hoisted(() => vi.fn());
vi.mock('@codex/worker-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/worker-utils')>();
  return { ...actual, dispatchOrgPublicInvalidation: dispatch };
});

// Below the mocks on purpose — biome's organizeImports never moves an import
// across a statement, so the registry resolves the mocked class.
import media from '../media';

const testEnv = {
  ...env,
  ENVIRONMENT: 'development',
} as unknown as typeof env;

async function patch(body: unknown): Promise<Response> {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    c.set('user', USER);
    c.set('session', { id: 'sess_test', userId: USER.id });
    await next();
  });
  app.route('/api/media', media);
  const ctx = createExecutionContext();
  const res = await app.fetch(
    new Request(`http://content-api.test/api/media/${MEDIA_ID}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    testEnv,
    ctx
  );
  await waitOnExecutionContext(ctx);
  return res;
}

describe('PATCH /api/media/:id refreshes the Front of the orgs it is the intro film of', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('names the orgs, scoped to the creator, after the edit, and refreshes each', async () => {
    const res = await patch({ title: 'A new title' });

    expect(res.status).toBe(200);
    expect(mediaSpies.introFilmOrgs).toHaveBeenCalledWith(MEDIA_ID, USER.id);
    const editedAt = mediaSpies.update.mock.invocationCallOrder[0] ?? 0;
    const readAt = mediaSpies.introFilmOrgs.mock.invocationCallOrder[0] ?? 0;
    expect(readAt).toBeGreaterThan(editedAt);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0]?.[1]).toEqual(ORGS);
  });

  it('refreshes nothing for a description alone: it is on neither', async () => {
    const res = await patch({ description: 'Longer words' });

    expect(res.status).toBe(200);
    expect(mediaSpies.introFilmOrgs).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('refreshes nothing when the edit fails', async () => {
    mediaSpies.update.mockRejectedValueOnce(new Error('neon unavailable'));

    const res = await patch({ title: 'A new title' });

    expect(res.status).toBe(500);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('still answers the edit when the org read fails', async () => {
    mediaSpies.introFilmOrgs.mockRejectedValueOnce(
      new Error('neon unavailable')
    );

    const res = await patch({ title: 'A new title' });

    expect(res.status).toBe(200);
    expect(dispatch).not.toHaveBeenCalled();
  });
});
