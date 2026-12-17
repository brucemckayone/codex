/**
 * A free piece's 30-second preview, for anyone (Codex-4mxee.12.4, D2
 * decision 5): `GET /api/access/content/:id/preview`.
 *
 * WHY. The Front's "Play a 30-second preview" is pressed by someone signed
 * out, and every stream of a piece needs a session. This route answers the
 * preview clip's address, on press, only for a piece the service finds
 * plainly free; for anything else it answers the same null, so a paid piece's
 * preview is never handed out here and nothing says why.
 *
 * SHAPE. Real `procedure()` and Hono routing, anonymous (no user middleware);
 * only `ContentAccessService` is stubbed. The piece rule itself (published,
 * live, ready, plainly free) is pinned in packages/access
 * free-preview.integration.test.ts (DB-backed).
 */

import { createExecutionContext, env } from 'cloudflare:test';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const CONTENT_ID = '4d000000-0000-4000-8000-000000000005';
const CDN = 'https://cdn.test';
const PREVIEW_KEY = 'creator_x/hls/media_x/preview/preview.m3u8';

const accessSpies = { getFreePreview: vi.fn() };

vi.mock('@codex/access', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/access')>();
  return {
    ...actual,
    ContentAccessService: vi.fn(() => accessSpies),
  };
});

// Below the mock on purpose, so the routes resolve the mocked service.
import contentAccess from '../content-access';

// The service is a spy, so no query runs; the registry still builds its db
// client, so a URL that names nothing stands in for `.dev.vars.test`'s.
const testEnv = {
  ...env,
  ENVIRONMENT: 'development',
  R2_PUBLIC_URL_BASE: CDN,
  DB_METHOD: 'LOCAL_PROXY',
  DATABASE_URL_LOCAL_PROXY: 'postgres://unused:unused@127.0.0.1:1/unused',
} as unknown as typeof env;

async function preview(
  id = CONTENT_ID,
  bindings: typeof env = testEnv
): Promise<Response> {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.route('/api/access', contentAccess);
  return app.fetch(
    new Request(`http://content-api.test/api/access/content/${id}/preview`),
    bindings,
    createExecutionContext()
  );
}

beforeEach(() => {
  accessSpies.getFreePreview.mockReset();
});

describe('GET /api/access/content/:id/preview', () => {
  it('answers a free piece’s preview address to someone signed out', async () => {
    accessSpies.getFreePreview.mockResolvedValue({
      kind: 'video',
      previewKey: PREVIEW_KEY,
      durationSeconds: 1340,
    });

    const res = await preview();

    expect(res.status).toBe(200);
    expect(accessSpies.getFreePreview).toHaveBeenCalledWith(CONTENT_ID);
    expect(await res.json()).toEqual({
      data: {
        previewUrl: `${CDN}/${PREVIEW_KEY}`,
        kind: 'video',
        // The clip, not the piece: never more than 30 seconds.
        durationSeconds: 30,
      },
    });
    // Never kept: the next press must see the piece's access as it is then.
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });

  it('keeps a recording shorter than the clip at its own length', async () => {
    accessSpies.getFreePreview.mockResolvedValue({
      kind: 'audio',
      previewKey: PREVIEW_KEY,
      durationSeconds: 12,
    });
    const body = (await (await preview()).json()) as {
      data: { durationSeconds: number; kind: string };
    };
    expect(body.data).toMatchObject({ kind: 'audio', durationSeconds: 12 });
  });

  it('refuses a piece that is not free with null data, not an error', async () => {
    // The service's one null covers not free, not published, not ready and
    // no preview alike; the route adds nothing that could tell them apart.
    accessSpies.getFreePreview.mockResolvedValue(null);

    const res = await preview();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: null });
  });

  it('answers null, never a bare key, when no public host is configured', async () => {
    accessSpies.getFreePreview.mockResolvedValue({
      kind: 'video',
      previewKey: PREVIEW_KEY,
      durationSeconds: 60,
    });
    const res = await preview(CONTENT_ID, {
      ...testEnv,
      R2_PUBLIC_URL_BASE: undefined,
    } as unknown as typeof env);
    expect(await res.json()).toEqual({ data: null });
  });

  it('refuses an id that is not a uuid before asking the service', async () => {
    const res = await preview('not-a-uuid');
    expect(res.status).toBe(400);
    expect(accessSpies.getFreePreview).not.toHaveBeenCalled();
  });
});
