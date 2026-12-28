/** A space that is gone leaves no list, and no address, in the cache. */
import type { KVNamespace } from '@cloudflare/workers-types';
import type { Bindings } from '@codex/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { forgetClosedSpace } from '../closed-space';
import { orgSlugCacheKey } from '../procedure/org-helpers';

const SPACE = { id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', slug: 'acme' };

function harness(broken = false) {
  const puts: string[] = [];
  const deletes: string[] = [];
  const work = async (list: string[], key: string) => {
    if (broken) throw new Error('KV is down');
    list.push(key);
  };
  const kv = {
    get: vi.fn(async () => null),
    put: vi.fn((key: string) => work(puts, key)),
    delete: vi.fn((key: string) => work(deletes, key)),
  } as unknown as KVNamespace;
  const pending: Promise<unknown>[] = [];
  const executionCtx = {
    waitUntil: (promise: Promise<unknown>) => void pending.push(promise),
  };
  const settle = async () => {
    while (pending.length > 0) await Promise.all(pending.splice(0));
  };
  return { kv, puts, deletes, executionCtx, settle, pending };
}

describe('forgetClosedSpace', () => {
  it('drops its lists, its topics and its address', async () => {
    const h = harness();
    forgetClosedSpace(
      {
        env: { CACHE_KV: h.kv } as unknown as Bindings,
        executionCtx: h.executionCtx,
      },
      SPACE
    );
    await h.settle();
    expect([...h.puts].sort()).toEqual(
      [
        'cache:version:acme',
        'cache:version:org:acme:creators',
        `cache:version:org:${SPACE.id}:content`,
        `cache:version:categories:org:${SPACE.id}`,
      ].sort()
    );
    expect(h.deletes).toEqual([orgSlugCacheKey(SPACE.slug)]);
  });

  it('a cache that is down stops nothing', async () => {
    const h = harness(true);
    forgetClosedSpace(
      {
        env: { CACHE_KV: h.kv } as unknown as Bindings,
        executionCtx: h.executionCtx,
      },
      SPACE
    );
    await expect(h.settle()).resolves.toBeUndefined();
  });

  it('without a cache there is nothing to do', () => {
    const h = harness();
    forgetClosedSpace(
      { env: {} as Bindings, executionCtx: h.executionCtx },
      SPACE
    );
    expect(h.pending).toHaveLength(0);
  });
});
