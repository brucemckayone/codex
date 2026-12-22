/**
 * PUT /studio/courses/:courseId/tier-access (Codex-4mxee.3.4): a portal card
 * names the memberships that include it (`includedInTierIds`), and
 * content-api caches the org's cards under its portals version. So this
 * write, the studio's portal-access write, bumps that version, as
 * content-api's portal writes do.
 *
 * Through the REAL `procedure()` resolver, as
 * course-plan-price-changes-routes.test.ts: a middleware injects the session
 * user, the caller's membership is seeded in the pool's KV under the key the
 * reader builds, and `CourseAccessService` is a spy object. The bump is read
 * back from the pool's real CACHE_KV.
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

const courseAccessSpies = {
  setTierAccess: vi.fn(),
};

vi.mock('@codex/access', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/access')>();
  return {
    ...actual,
    CourseAccessService: vi.fn(() => courseAccessSpies),
  };
});

// Import AFTER the mock so the real service registry resolves the mocked class.
import courseMonetisation from '../course-monetisation';

const OWNER = {
  id: '5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e',
  email: 'tier-access-owner@test.com',
  role: 'creator',
};
const ORG = '6c7d8e9f-0a1b-4c2d-9e3f-4a5b6c7d8e9f';
const COURSE = '7d8e9f0a-1b2c-4d3e-8f4a-5b6c7d8e9f0a';
const TIER = '8e9f0a1b-2c3d-4e4f-9a5b-6c7d8e9f0a1b';

/** The version key `VersionedCache` writes for the org's portals. */
const PORTALS_VERSION_KEY = `cache:version:${CacheType.COLLECTION_ORG_JOURNEYS(ORG)}`;

function cacheKv() {
  const kv = env.CACHE_KV;
  if (!kv) throw new Error('CACHE_KV is not bound in the ecom-api test pool');
  return kv;
}

async function put(path: string, body: unknown) {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    c.set('user', OWNER);
    c.set('session', { id: 'sess_course_tier_access', userId: OWNER.id });
    await next();
  });
  app.route('/studio/courses', courseMonetisation);
  const ec = createExecutionContext();
  const res = await app.fetch(
    new Request(`http://ecom-api.test${path}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    env,
    ec
  );
  await waitOnExecutionContext(ec);
  return res;
}

const PATH = `/studio/courses/${COURSE}/tier-access?organizationId=${ORG}`;

beforeEach(async () => {
  vi.clearAllMocks();
  courseAccessSpies.setTierAccess.mockResolvedValue(undefined);
  await cacheKv().put(
    membershipCacheKey(ORG, OWNER.id),
    JSON.stringify({
      role: 'owner',
      status: 'active',
      joinedAt: new Date('2026-01-01T00:00:00Z').toISOString(),
    })
  );
  await cacheKv().delete(PORTALS_VERSION_KEY);
});

describe('PUT /studio/courses/:courseId/tier-access', () => {
  it('sets the tiers for the resolved org and bumps the org portals version', async () => {
    const res = await put(PATH, { tierIds: [TIER] });

    // The route returns null with no `successStatus`: `{ data: null }`, 200.
    expect(res.status).toBe(200);
    expect(courseAccessSpies.setTierAccess).toHaveBeenCalledExactlyOnceWith(
      ORG,
      COURSE,
      [TIER]
    );
    expect(await cacheKv().get(PORTALS_VERSION_KEY)).not.toBeNull();
  });

  it('still bumps when the write rejects, and keeps the write’s own error', async () => {
    // A write can commit and still report failure (Codex-kk9nv.16).
    courseAccessSpies.setTierAccess.mockRejectedValueOnce(
      new Error('read-back failed')
    );

    const res = await put(PATH, { tierIds: [] });

    expect(res.status).toBe(500);
    expect(await cacheKv().get(PORTALS_VERSION_KEY)).not.toBeNull();
  });
});
