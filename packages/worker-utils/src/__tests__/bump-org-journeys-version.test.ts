/**
 * bumpOrgJourneysVersion: the org's portals version, and only that. It moved
 * here from content-api's routes (Codex-4mxee.3.4) so ecom-api's tier-access
 * write, which changes a portal card's `includedInTierIds`, can call it.
 *
 * Contract pinned: one bump, the portals key; no org id or no CACHE_KV means
 * no bump; a failure is logged through `obs`, never thrown.
 */

import type { KVNamespace } from '@cloudflare/workers-types';
import type { ObservabilityClient } from '@codex/observability';
import type { Bindings } from '@codex/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { bumpOrgJourneysVersion } from '../cache-fanout';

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

describe('bumpOrgJourneysVersion', () => {
  it('bumps the org portals version and nothing else', async () => {
    const h = harness();

    bumpOrgJourneysVersion(
      { CACHE_KV: h.kv } as unknown as Bindings,
      h.executionCtx,
      ORG_ID
    );
    await h.settle();

    expect(h.puts).toEqual([`cache:version:org:${ORG_ID}:journeys`]);
  });

  it('does nothing without an org id or without CACHE_KV', async () => {
    const h = harness();

    bumpOrgJourneysVersion(
      { CACHE_KV: h.kv } as unknown as Bindings,
      h.executionCtx,
      undefined
    );
    bumpOrgJourneysVersion({} as unknown as Bindings, h.executionCtx, ORG_ID);
    await h.settle();

    expect(h.puts).toEqual([]);
  });

  it('logs a failed bump through obs and never throws', async () => {
    const h = harness(new Error('kv down'));

    expect(() =>
      bumpOrgJourneysVersion(
        { CACHE_KV: h.kv } as unknown as Bindings,
        h.executionCtx,
        ORG_ID,
        h.obs as unknown as ObservabilityClient
      )
    ).not.toThrow();
    await h.settle();

    expect(h.puts).toEqual([]);
    // The cache logs its own failed invalidation, through the obs it is given.
    expect(h.obs.error).toHaveBeenCalledWith(
      'Cache invalidation failed',
      expect.objectContaining({ error: 'kv down' })
    );
  });
});
