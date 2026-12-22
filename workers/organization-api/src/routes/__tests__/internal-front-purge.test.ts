/**
 * POST /internal/organizations/:id/front/purge (Codex-4mxee.13.2): another
 * worker's request to drop an org's kept Front. Only a worker holding the
 * shared secret may make it; the route answers 204 at once, then reads the
 * slug from the org id and purges the copy by URL in `waitUntil`.
 *
 * Real `procedure()` (so the real HMAC check) and real Hono routing. Stubbed:
 * the slug read, and Cloudflare's API (a spy on `fetch`), so no lane makes or
 * uses a real token.
 */

import {
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { FRONT_COPY_PATH, HEADERS } from '@codex/constants';
import { ObservabilityClient } from '@codex/observability';
import { generateWorkerSignature } from '@codex/security';
import type { HonoEnv } from '@codex/shared-types';
import { Hono } from 'hono';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from 'vitest';

const findOrg = vi.hoisted(() => vi.fn());

vi.mock('@codex/database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/database')>();
  return {
    ...actual,
    createDbClient: vi.fn(() => ({
      query: { organizations: { findFirst: findOrg } },
    })),
  };
});

// Below the mock on purpose: the route's helpers resolve the mocked client.
import { frontPurgePath } from '@codex/worker-utils';
import internal from '../internal';

const ORG_ID = '6e555555-5555-4555-8555-555555555555';
const SECRET = 'front-purge-test-secret';
const TOKEN = 'cf-token-from-the-test';

// Copies are kept, and so purged, only in a deployed environment; the org's
// address is built from its name.
const testEnv = {
  ...env,
  ENVIRONMENT: 'staging',
  WORKER_SHARED_SECRET: SECRET,
  CF_ZONE_ID: 'zone-test',
  CF_API_TOKEN: TOKEN,
} as unknown as typeof env;

const obs = new ObservabilityClient('organization-api-test', 'test');

async function call(
  orgId: string,
  sign: 'valid' | 'none' | 'wrong' = 'valid'
): Promise<Response> {
  const app = new Hono<HonoEnv>();
  app.use('*', async (c, next) => {
    c.set('obs', obs);
    await next();
  });
  app.route('/', internal);
  const payload = '{}';
  const timestamp = Math.floor(Date.now() / 1000);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (sign !== 'none') {
    headers[HEADERS.WORKER_SIGNATURE] = await generateWorkerSignature(
      payload,
      sign === 'wrong' ? 'not-the-shared-secret' : SECRET,
      timestamp
    );
    headers[HEADERS.WORKER_TIMESTAMP] = String(timestamp);
  }
  const ec = createExecutionContext();
  const res = await app.fetch(
    new Request(`http://organization-api.test${frontPurgePath(orgId)}`, {
      method: 'POST',
      headers,
      body: payload,
    }),
    testEnv,
    ec
  );
  await waitOnExecutionContext(ec);
  return res;
}

describe('POST /internal/organizations/:id/front/purge', () => {
  let cloudflare: MockInstance<typeof fetch>;

  beforeEach(() => {
    findOrg.mockReset().mockResolvedValue({ slug: 'acme' });
    cloudflare = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ success: true })));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['no signature', 'none'],
    ['the wrong secret', 'wrong'],
  ] as const)('refuses a call with %s, and purges nothing', async (_case, sign) => {
    const res = await call(ORG_ID, sign);

    expect(res.status).toBe(401);
    expect(findOrg).not.toHaveBeenCalled();
    expect(cloudflare).not.toHaveBeenCalled();
  });

  it('refuses an id that is not an org id', async () => {
    const res = await call('not-a-uuid');

    expect(res.status).toBe(400);
    expect(cloudflare).not.toHaveBeenCalled();
  });

  it("answers 204, then purges the org's copy by URL with the zone's token", async () => {
    const res = await call(ORG_ID);

    expect(res.status).toBe(204);
    const [url, init] = cloudflare.mock.calls[0] ?? [];
    expect(url).toBe(
      'https://api.cloudflare.com/client/v4/zones/zone-test/purge_cache'
    );
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      files: [`https://acme-staging.revelations.studio${FRONT_COPY_PATH}`],
    });
    expect(
      new Headers((init as RequestInit).headers).get('Authorization')
    ).toBe(`Bearer ${TOKEN}`);
  });

  it('still answers 204 when the purge is refused, and logs it once without the token', async () => {
    cloudflare.mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          errors: [{ code: 10000, message: 'Authentication error' }],
        }),
        { status: 403 }
      )
    );
    const errorLog = vi.spyOn(obs, 'error');

    const res = await call(ORG_ID);

    expect(res.status).toBe(204);
    expect(cloudflare).toHaveBeenCalledTimes(1);
    expect(errorLog).toHaveBeenCalledWith(
      'front copy: purge failed',
      expect.objectContaining({ orgId: ORG_ID, tries: 1, codes: [10000] })
    );
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(TOKEN);
  });
});
