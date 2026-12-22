/**
 * dispatchOrgPublicInvalidation: the orgs a write names by id and slug get
 * their public caches invalidated, then their Front purged (Codex-4mxee.13),
 * through `requestFrontPurge`, the path every other write uses. content-api's
 * media edit calls it when the item is an org's intro film, whose title is on
 * the org's public info.
 *
 * The purge comes after the caches: the Front drawn after it reads the org's
 * public info, so a purge first would let the old title be kept again.
 */

import type { KVNamespace } from '@cloudflare/workers-types';
import type { Bindings } from '@codex/shared-types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dispatchOrgPublicInvalidation } from '../cache-fanout';
import { frontPurgePath } from '../front-copy';

const ORG_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const OTHER_ID = '9b2f3c1d-2e4f-4a6b-8c0d-1e2f3a4b5c6d';

function harness() {
  const puts: string[] = [];
  const kv = {
    get: vi.fn(async () => null),
    put: vi.fn(async (key: string) => {
      puts.push(key);
    }),
    delete: vi.fn(),
    list: vi.fn(),
    getWithMetadata: vi.fn(),
  } as unknown as KVNamespace & { put: ReturnType<typeof vi.fn> };
  const pending: Promise<unknown>[] = [];
  const executionCtx = {
    waitUntil: (promise: Promise<unknown>) => {
      pending.push(promise);
    },
  };
  const settle = async () => {
    while (pending.length > 0) await Promise.all(pending.splice(0));
  };
  const fetched = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(null, { status: 204 }));
  const env = (withKv = true) =>
    ({
      ...(withKv ? { CACHE_KV: kv } : {}),
      ENVIRONMENT: 'production',
      WORKER_SHARED_SECRET: 'test-shared-secret-of-sufficient-length-0123',
    }) as unknown as Bindings;
  return { kv, puts, executionCtx, settle, fetched, env };
}

const askedUrls = (fetched: { mock: { calls: unknown[][] } }): string[] =>
  fetched.mock.calls.map((call) => String(call[0]));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('dispatchOrgPublicInvalidation', () => {
  it("invalidates each org's public caches, then asks for its Front to be purged", async () => {
    const h = harness();

    dispatchOrgPublicInvalidation(
      { env: h.env(), executionCtx: h.executionCtx },
      [
        { id: ORG_ID, slug: 'acme' },
        { id: OTHER_ID, slug: 'other' },
      ]
    );
    await h.settle();

    expect([...h.puts].sort()).toEqual(
      [
        'cache:version:acme',
        'cache:version:org:acme:creators',
        'cache:version:other',
        'cache:version:org:other:creators',
      ].sort()
    );
    const urls = askedUrls(h.fetched);
    expect(urls).toHaveLength(2);
    expect(urls.some((u) => u.endsWith(frontPurgePath(ORG_ID)))).toBe(true);
    expect(urls.some((u) => u.endsWith(frontPurgePath(OTHER_ID)))).toBe(true);
    const lastPut = Math.max(...h.kv.put.mock.invocationCallOrder);
    expect(Math.min(...h.fetched.mock.invocationCallOrder)).toBeGreaterThan(
      lastPut
    );
  });

  it('asks nothing for no org', async () => {
    const h = harness();

    dispatchOrgPublicInvalidation(
      { env: h.env(), executionCtx: h.executionCtx },
      []
    );
    await h.settle();

    expect(h.puts).toEqual([]);
    expect(h.fetched).not.toHaveBeenCalled();
  });

  it('still asks for the purge with no cache bound: the copy is kept either way', async () => {
    const h = harness();

    dispatchOrgPublicInvalidation(
      { env: h.env(false), executionCtx: h.executionCtx },
      [{ id: ORG_ID, slug: 'acme' }]
    );
    await h.settle();

    expect(askedUrls(h.fetched)).toHaveLength(1);
  });
});
