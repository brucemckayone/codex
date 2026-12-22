/**
 * `registry.identity` purges the Front of each org that lists the person,
 * through `requestFrontPurge`, the path every other write uses
 * (Codex-4mxee.13): a signed POST to organization-api's purge route, in the
 * request's `waitUntil`.
 *
 * user-surfaces-invalidation.test.ts proves the service asks once per
 * listing org, after the caches. Nothing proved the registry hands it the
 * hook: without it every profile, avatar and account write would leave each
 * org's kept Front showing the old card, and every other suite would pass.
 *
 * DATABASE-FREE: the DB client is constructed, never queried (same env shape
 * as identity-cdn-purge-wiring.test.ts). No network: `fetch` is stubbed.
 */
import type { Bindings } from '@codex/shared-types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { frontPurgePath } from '../../front-copy';
import { createServiceRegistry } from '../service-registry';

const ORG_ID = '11111111-1111-4111-8111-111111111111';

function testEnv(environment: string) {
  return {
    DB_METHOD: 'NEON_BRANCH',
    DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/never-connected',
    ENVIRONMENT: environment,
    WEB_APP_URL: 'https://app.example.test',
    ASSETS_BUCKET: {},
    R2_PUBLIC_URL_BASE: 'https://cdn.example.test',
    WORKER_SHARED_SECRET: 'test-shared-secret-of-sufficient-length-0123',
  } as unknown as Bindings;
}

async function identityFrom(env: Bindings, withCtx = true) {
  const ctx = {
    waitUntil: vi.fn(),
    passThroughOnException: vi.fn(),
  } as unknown as ExecutionContext & { waitUntil: ReturnType<typeof vi.fn> };
  const { registry, cleanup } = await createServiceRegistry(
    env,
    undefined,
    undefined,
    withCtx ? ctx : undefined
  );
  const hook = (registry.identity as unknown as Record<string, unknown>)
    .purgeFront as ((orgId: string) => void) | undefined;
  return { hook, ctx, cleanup };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('registry.identity wires the Front purge (Codex-4mxee.13)', () => {
  it("asks organization-api to purge the org's Front, in the request's waitUntil", async () => {
    const fetchSpy = vi.fn(async () => new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', fetchSpy);
    const { hook, ctx, cleanup } = await identityFrom(testEnv('production'));
    try {
      expect(hook).toBeTypeOf('function');
      hook?.(ORG_ID);
      expect(ctx.waitUntil).toHaveBeenCalledTimes(1);
      await ctx.waitUntil.mock.calls[0]?.[0];
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = fetchSpy.mock.calls[0] as unknown as [
        string,
        RequestInit,
      ];
      expect(url.endsWith(frontPurgePath(ORG_ID))).toBe(true);
      expect(init.method).toBe('POST');
    } finally {
      await cleanup();
    }
  });

  it('asks nothing where no copy is kept (a local run)', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { hook, ctx, cleanup } = await identityFrom(testEnv('development'));
    try {
      hook?.(ORG_ID);
      expect(ctx.waitUntil).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      await cleanup();
    }
  });

  it('wires no hook without an execution context to keep the ask alive', async () => {
    const { hook, cleanup } = await identityFrom(testEnv('production'), false);
    try {
      expect(hook).toBeUndefined();
    } finally {
      await cleanup();
    }
  });
});
