/**
 * A topic's reorder, edit and delete bump the org's portals version
 * (Codex-4mxee.3.4). A portal card lists its topics (`categorySlugs`, worked
 * out from its practices) in the org's topic order, and the cards are cached
 * under the portals version, so a write that moves a topic or removes one
 * must stale them.
 *
 * SHAPE. Real `procedure()` resolver, real Hono routing and the real service
 * registry, as category-delete-cover.test.ts. Stubbed: `CategoriesService`
 * and `ImageProcessingService` (no Neon, no R2), and `createDbClient`. The
 * org-space gate reads the caller's membership from the pool's KV, where it
 * is seeded; the bump is read back from the same KV.
 */

import {
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { CacheType } from '@codex/cache';
import { membershipCacheKey } from '@codex/worker-utils';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// This file's own subject: the limiter counts per subject across every file
// in this single-worker run (Codex-a6ofh.2).
const USER = {
  id: '7a1d0f2e-3b4c-4d5e-8f60-000000000043',
  email: 'topic-curator@test.com',
  role: 'creator',
};
const ORG_ID = '4d333333-3333-4333-8333-333333333001';
const CATEGORY_ID = '4d333333-3333-4333-8333-333333333002';
const OTHER_CATEGORY_ID = '4d333333-3333-4333-8333-333333333003';

const categorySpies = {
  reorder: vi.fn(),
  update: vi.fn(),
  softDelete: vi.fn(),
};
const imageSpies = { deleteDroppedStill: vi.fn() };

vi.mock('@codex/content', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/content')>();
  return { ...actual, CategoriesService: vi.fn(() => categorySpies) };
});

vi.mock('@codex/image-processing', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@codex/image-processing')>();
  return { ...actual, ImageProcessingService: vi.fn(() => imageSpies) };
});

vi.mock('@codex/database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/database')>();
  return { ...actual, createDbClient: vi.fn(() => ({})) };
});

// Below the mocks on purpose: biome's organizeImports never moves an import
// across a statement, so the real service registry resolves the mocked
// classes.
import categories from '../categories';

const testEnv = {
  ...env,
  ENVIRONMENT: 'development',
} as unknown as typeof env;

/** The version key `VersionedCache` writes for the org's portals. */
const PORTALS_VERSION_KEY = `cache:version:${CacheType.COLLECTION_ORG_JOURNEYS(ORG_ID)}`;

function cacheKv() {
  const kv = env.CACHE_KV;
  if (!kv) throw new Error('CACHE_KV is not bound in the content-api pool');
  return kv;
}

async function send(
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown
): Promise<Response> {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    c.set('user', USER);
    c.set('session', { id: 'sess_topic_portal_bump', userId: USER.id });
    await next();
  });
  app.route('/api/categories', categories);
  const ec = createExecutionContext();
  const res = await app.fetch(
    new Request(`http://content-api.test${path}`, {
      method,
      ...(body === undefined
        ? {}
        : {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }),
    }),
    testEnv,
    ec
  );
  await waitOnExecutionContext(ec);
  return res;
}

describe('topic writes bump the org portals version', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    categorySpies.reorder.mockResolvedValue(undefined);
    categorySpies.update.mockResolvedValue({
      id: CATEGORY_ID,
      coverImageKey: null,
    });
    categorySpies.softDelete.mockResolvedValue({ droppedCoverImageKey: null });
    imageSpies.deleteDroppedStill.mockResolvedValue(undefined);
    await cacheKv().put(
      membershipCacheKey(ORG_ID, USER.id),
      JSON.stringify({
        role: 'owner',
        status: 'active',
        joinedAt: new Date('2026-01-01T00:00:00Z').toISOString(),
      })
    );
    await cacheKv().delete(PORTALS_VERSION_KEY);
  });

  it('a reorder: the cards list their topics in this order', async () => {
    const res = await send(
      'POST',
      `/api/categories/reorder?organizationId=${ORG_ID}`,
      { orderedIds: [OTHER_CATEGORY_ID, CATEGORY_ID] }
    );

    expect(res.status).toBe(204);
    expect(await cacheKv().get(PORTALS_VERSION_KEY)).not.toBeNull();
  });

  it('an edit: it may move the topic’s place', async () => {
    const res = await send(
      'PATCH',
      `/api/categories/${CATEGORY_ID}?organizationId=${ORG_ID}`,
      { sortOrder: 4 }
    );

    expect(res.status).toBe(200);
    expect(await cacheKv().get(PORTALS_VERSION_KEY)).not.toBeNull();
  });

  it('a delete: the topic leaves every card that listed it', async () => {
    const res = await send(
      'DELETE',
      `/api/categories/${CATEGORY_ID}?organizationId=${ORG_ID}`
    );

    expect(res.status).toBe(204);
    expect(await cacheKv().get(PORTALS_VERSION_KEY)).not.toBeNull();
  });
});
