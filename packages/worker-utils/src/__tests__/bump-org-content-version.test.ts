/**
 * bumpOrgContentVersion: what a content change clears for its org, and the
 * contract both workers rely on (Codex-ficsq). It moved here from
 * content-api's routes so admin-api's publish/unpublish/delete can call it.
 *
 * Contract pinned: the four bumps all happen; no org id or no CACHE_KV means
 * no bump and no DB client; a failure is logged through `obs`, never thrown.
 */

import type { KVNamespace } from '@cloudflare/workers-types';
import type { Bindings } from '@codex/shared-types';
import { describe, expect, it, vi } from 'vitest';

const dbStub = vi.hoisted(() => ({
  query: { organizations: { findFirst: vi.fn() } },
}));
const createDbClient = vi.hoisted(() => vi.fn(() => dbStub));

vi.mock('@codex/database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/database')>();
  return { ...actual, createDbClient };
});

import {
  bumpOrgContentVersion,
  invalidateOrgContentCaches,
} from '../cache-fanout';

const ORG_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

function harness(putError?: Error) {
  const puts: string[] = [];
  const kv = {
    get: vi.fn(async () => null),
    put: vi.fn(async (key: string) => {
      if (putError) throw putError;
      puts.push(key);
    }),
    delete: vi.fn(),
    list: vi.fn(),
    getWithMetadata: vi.fn(),
  } as unknown as KVNamespace;
  const pending: Promise<unknown>[] = [];
  const executionCtx = {
    waitUntil: (promise: Promise<unknown>) => {
      pending.push(promise);
    },
  };
  const settle = async () => {
    while (pending.length > 0) await Promise.all(pending.splice(0));
  };
  const obs = {
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  };
  return { kv, puts, executionCtx, settle, obs };
}

describe('bumpOrgContentVersion', () => {
  it('bumps the org content, the slug caches, the topics and the portals', async () => {
    dbStub.query.organizations.findFirst.mockResolvedValue({ slug: 'acme' });
    const h = harness();

    bumpOrgContentVersion(
      { CACHE_KV: h.kv } as unknown as Bindings,
      h.executionCtx,
      ORG_ID
    );
    await h.settle();

    expect([...h.puts].sort()).toEqual(
      [
        `cache:version:org:${ORG_ID}:content`,
        `cache:version:categories:org:${ORG_ID}`,
        `cache:version:org:${ORG_ID}:journeys`,
        'cache:version:acme',
        'cache:version:org:acme:creators',
      ].sort()
    );
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['empty', ''],
  ])('with a %s org id, bumps nothing and opens no DB client', async (_n, id) => {
    createDbClient.mockClear();
    const h = harness();

    bumpOrgContentVersion(
      { CACHE_KV: h.kv } as unknown as Bindings,
      h.executionCtx,
      id
    );
    await h.settle();

    expect(h.puts).toEqual([]);
    expect(createDbClient).not.toHaveBeenCalled();
  });

  it('without CACHE_KV, bumps nothing', async () => {
    createDbClient.mockClear();
    const h = harness();

    bumpOrgContentVersion({} as unknown as Bindings, h.executionCtx, ORG_ID);
    await h.settle();

    expect(createDbClient).not.toHaveBeenCalled();
  });

  it('does not throw when the DB client cannot be built, and the other bumps still run', async () => {
    createDbClient.mockImplementationOnce(() => {
      throw new Error('missing DATABASE_URL');
    });
    const h = harness();

    expect(() =>
      bumpOrgContentVersion(
        { CACHE_KV: h.kv } as unknown as Bindings,
        h.executionCtx,
        ORG_ID,
        h.obs as never
      )
    ).not.toThrow();
    await h.settle();

    expect(h.puts).toContain(`cache:version:org:${ORG_ID}:content`);
    expect(h.obs.warn).toHaveBeenCalledWith(
      'Cache invalidation failed',
      expect.objectContaining({ error: 'missing DATABASE_URL' })
    );
  });
});

// The bumps alone (Codex-4mxee.13): organization-api owns the Front's purge,
// so a write there that changes the org's content bumps the caches, waits for
// them, and purges the Front itself after, rather than asking itself to.
describe('invalidateOrgContentCaches', () => {
  const KEYS = [
    `cache:version:org:${ORG_ID}:content`,
    `cache:version:categories:org:${ORG_ID}`,
    `cache:version:org:${ORG_ID}:journeys`,
    'cache:version:acme',
    'cache:version:org:acme:creators',
  ].sort();

  it('resolves once every bump is written, and asks for no purge of the Front', async () => {
    dbStub.query.organizations.findFirst.mockResolvedValue({ slug: 'acme' });
    const fetched = vi.spyOn(globalThis, 'fetch');
    const h = harness();
    // Where the Front's copy is kept, with the worker secret: here
    // bumpOrgContentVersion would ask organization-api for a purge.
    await invalidateOrgContentCaches(
      {
        CACHE_KV: h.kv,
        ENVIRONMENT: 'production',
        WORKER_SHARED_SECRET: 'secret',
      } as unknown as Bindings,
      h.executionCtx,
      ORG_ID
    );
    // Written by the time it resolves, before anything is drained.
    expect([...h.puts].sort()).toEqual(KEYS);
    expect(fetched).not.toHaveBeenCalled();
    fetched.mockRestore();
  });

  it('never rejects: a bump that fails is logged, and the others still run', async () => {
    createDbClient.mockImplementationOnce(() => {
      throw new Error('missing DATABASE_URL');
    });
    const h = harness();
    await expect(
      invalidateOrgContentCaches(
        { CACHE_KV: h.kv } as unknown as Bindings,
        h.executionCtx,
        ORG_ID,
        h.obs as never
      )
    ).resolves.toBeUndefined();
    expect(h.puts).toContain(`cache:version:org:${ORG_ID}:content`);
    expect(h.obs.warn).toHaveBeenCalledWith(
      'Cache invalidation failed',
      expect.objectContaining({ error: 'missing DATABASE_URL' })
    );
  });

  it('with no org id, or no CACHE_KV, bumps nothing', async () => {
    createDbClient.mockClear();
    const h = harness();
    await invalidateOrgContentCaches(
      { CACHE_KV: h.kv } as unknown as Bindings,
      h.executionCtx,
      null
    );
    await invalidateOrgContentCaches(
      {} as unknown as Bindings,
      h.executionCtx,
      ORG_ID
    );
    expect(h.puts).toEqual([]);
    expect(createDbClient).not.toHaveBeenCalled();
  });
});
