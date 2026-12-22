/**
 * The Front's kept copy, the write side (Codex-4mxee.13.2, .13.3).
 *
 * organization-api owns the purge: it resolves the slug from the org id and
 * purges the org's one fixed key by URL, with three tries 1 s then 4 s apart
 * on a timeout, a 429 or a 5xx (never on a refused token), then one error
 * log naming the org, the tries and Cloudflare's codes, never the token. It
 * never throws. Every other worker asks it over the worker HMAC.
 *
 * The Cloudflare API is mocked throughout: no lane makes or uses a real token.
 */

import type { KVNamespace } from '@cloudflare/workers-types';
import { FRONT_COPY_PATH } from '@codex/constants';
import type { Bindings } from '@codex/shared-types';
import { afterEach, describe, expect, it, vi } from 'vitest';

const dbStub = vi.hoisted(() => ({
  query: { organizations: { findFirst: vi.fn() } },
}));
const createDbClient = vi.hoisted(() => vi.fn(() => dbStub));

vi.mock('@codex/database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/database')>();
  return { ...actual, createDbClient };
});

import { bumpOrgContentVersion, bumpOrgJourneysVersion } from '../cache-fanout';
import {
  FRONT_PURGE_AGAIN_MS,
  FRONT_PURGE_LATER_MAX_URLS,
  FRONT_PURGE_LATER_PATH,
  FRONT_PURGE_WAITS_MS,
  frontCopyUrl,
  frontPurgePath,
  isHeldFrontPurge,
  purgeFrontAgain,
  purgeOrgFront,
  requestFrontPurge,
  runFrontPurge,
} from '../front-copy';

const ORG_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const TOKEN = 'cf-token-never-logged';
const COPY = `https://acme.revelations.studio${FRONT_COPY_PATH}`;

type Answer =
  | { ok: true }
  | { ok: false; reason: string; status?: number; codes: number[] };

function purgerAnswering(...answers: Answer[]) {
  const purgeUrls = vi.fn(async () => answers.shift() ?? { ok: true as const });
  return { purgeUrls };
}

const fakeObs = () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
});

function collector() {
  const pending: Promise<unknown>[] = [];
  return {
    executionCtx: {
      waitUntil: (promise: Promise<unknown>) => {
        pending.push(promise);
      },
    },
    settle: async () => {
      while (pending.length > 0) await Promise.all(pending.splice(0));
    },
  };
}

const failed = (status: number | undefined, codes: number[] = []): Answer => ({
  ok: false,
  reason: status ? `HTTP ${status}` : 'timed out after 5000ms',
  ...(status ? { status } : {}),
  codes,
});

afterEach(() => {
  vi.restoreAllMocks();
  dbStub.query.organizations.findFirst.mockReset();
  createDbClient.mockClear();
});

describe('frontCopyUrl', () => {
  it("is the org's own address with the path no route serves", () => {
    expect(frontCopyUrl('production', 'acme')).toBe(COPY);
    expect(frontCopyUrl('staging', 'acme')).toBe(
      `https://acme-staging.revelations.studio${FRONT_COPY_PATH}`
    );
  });
});

describe('runFrontPurge', () => {
  it('purges the URL of each address once, when the first try lands', async () => {
    const purger = purgerAnswering({ ok: true });
    const sleep = vi.fn(async () => {});

    const outcome = await runFrontPurge({
      orgId: ORG_ID,
      urls: [COPY],
      purger,
      obs: fakeObs() as never,
      sleep,
    });

    expect(outcome).toEqual({ purged: true, tries: 1 });
    expect(purger.purgeUrls).toHaveBeenCalledWith([COPY]);
    expect(sleep).not.toHaveBeenCalled();
  });

  it.each([
    ['a timeout', undefined],
    ['a 429', 429],
    ['a 5xx', 503],
  ])('tries again after %s, 1 s then 4 s apart', async (_what, status) => {
    const purger = purgerAnswering(failed(status), failed(status), {
      ok: true,
    });
    const sleep = vi.fn(async () => {});
    const obs = fakeObs();

    const outcome = await runFrontPurge({
      orgId: ORG_ID,
      urls: [COPY],
      purger,
      obs: obs as never,
      sleep,
    });

    expect(outcome).toEqual({ purged: true, tries: 3 });
    expect(sleep.mock.calls).toEqual([[1_000], [4_000]]);
    expect(FRONT_PURGE_WAITS_MS).toEqual([1_000, 4_000]);
    expect(obs.error).not.toHaveBeenCalled();
  });

  it('never tries again on a refused token, and logs it once', async () => {
    const purger = purgerAnswering(failed(403, [10000]));
    const sleep = vi.fn(async () => {});
    const obs = fakeObs();

    const outcome = await runFrontPurge({
      orgId: ORG_ID,
      urls: [COPY],
      purger,
      obs: obs as never,
      sleep,
    });

    expect(outcome).toEqual({ purged: false, tries: 1 });
    expect(purger.purgeUrls).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
    expect(obs.error).toHaveBeenCalledTimes(1);
    expect(obs.error).toHaveBeenCalledWith(
      'front copy: purge failed',
      expect.objectContaining({
        orgId: ORG_ID,
        tries: 1,
        status: 403,
        codes: [10000],
      })
    );
  });

  it('gives up after three tries with one error naming the org, the tries and the codes, never the token', async () => {
    const purger = purgerAnswering(
      failed(502, [1]),
      failed(503, [2]),
      failed(504, [3])
    );
    const obs = fakeObs();

    const outcome = await runFrontPurge({
      orgId: ORG_ID,
      urls: [COPY],
      purger,
      obs: obs as never,
      sleep: async () => {},
    });

    expect(outcome).toEqual({ purged: false, tries: 3 });
    expect(purger.purgeUrls).toHaveBeenCalledTimes(3);
    expect(obs.error).toHaveBeenCalledTimes(1);
    expect(obs.error).toHaveBeenCalledWith(
      'front copy: purge failed',
      expect.objectContaining({
        orgId: ORG_ID,
        tries: 3,
        status: 504,
        codes: [3],
      })
    );
    expect(JSON.stringify(obs.error.mock.calls)).not.toContain(TOKEN);
  });
});

describe('purgeOrgFront (organization-api)', () => {
  const env = (extra: Partial<Bindings> = {}) =>
    ({
      ENVIRONMENT: 'production',
      CF_ZONE_ID: 'zone-1',
      CF_API_TOKEN: TOKEN,
      ...extra,
    }) as unknown as Bindings;

  it('resolves the slug from the org id and purges its copy in waitUntil', async () => {
    dbStub.query.organizations.findFirst.mockResolvedValue({ slug: 'acme' });
    const purger = purgerAnswering({ ok: true });
    const c = collector();

    purgeOrgFront(
      { env: env(), executionCtx: c.executionCtx },
      ORG_ID,
      undefined,
      {
        purger,
      }
    );
    await c.settle();

    expect(purger.purgeUrls).toHaveBeenCalledWith([COPY]);
  });

  it('on a rename purges the old address too, in one request, without a DB read', async () => {
    const purger = purgerAnswering({ ok: true });
    const c = collector();

    purgeOrgFront(
      { env: env(), executionCtx: c.executionCtx },
      ORG_ID,
      undefined,
      {
        slugs: ['acme', 'old-acme'],
        purger,
      }
    );
    await c.settle();

    expect(createDbClient).not.toHaveBeenCalled();
    expect(purger.purgeUrls).toHaveBeenCalledWith([
      COPY,
      `https://old-acme.revelations.studio${FRONT_COPY_PATH}`,
    ]);
  });

  it('builds the Cloudflare purger from the zone id and token, sending the token only to Cloudflare', async () => {
    dbStub.query.organizations.findFirst.mockResolvedValue({ slug: 'acme' });
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ success: true })));
    const c = collector();

    purgeOrgFront(
      { env: env(), executionCtx: c.executionCtx },
      ORG_ID,
      undefined
    );
    await c.settle();

    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe(
      'https://api.cloudflare.com/client/v4/zones/zone-1/purge_cache'
    );
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      files: [COPY],
    });
  });

  it('without the zone id or token sends nothing, and says so at error in production', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const obs = fakeObs();
    const c = collector();

    purgeOrgFront(
      { env: env({ CF_API_TOKEN: undefined }), executionCtx: c.executionCtx },
      ORG_ID,
      obs as never
    );
    await c.settle();

    expect(fetch).not.toHaveBeenCalled();
    expect(createDbClient).not.toHaveBeenCalled();
    expect(obs.error).toHaveBeenCalledWith(
      'front copy: purge not configured',
      expect.objectContaining({ orgId: ORG_ID })
    );
  });

  it('never throws, and logs a failed slug read', async () => {
    dbStub.query.organizations.findFirst.mockRejectedValue(
      new Error('neon down')
    );
    const purger = purgerAnswering();
    const obs = fakeObs();
    const c = collector();

    expect(() =>
      purgeOrgFront(
        { env: env(), executionCtx: c.executionCtx },
        ORG_ID,
        obs as never,
        {
          purger,
        }
      )
    ).not.toThrow();
    await c.settle();

    expect(purger.purgeUrls).not.toHaveBeenCalled();
    expect(obs.error).toHaveBeenCalledWith(
      'front copy: purge failed',
      expect.objectContaining({ orgId: ORG_ID, error: 'neon down' })
    );
  });

  it('sends nothing for an org the database does not have', async () => {
    dbStub.query.organizations.findFirst.mockResolvedValue(undefined);
    const purger = purgerAnswering();
    const c = collector();

    purgeOrgFront(
      { env: env(), executionCtx: c.executionCtx },
      ORG_ID,
      undefined,
      {
        purger,
      }
    );
    await c.settle();

    expect(purger.purgeUrls).not.toHaveBeenCalled();
  });
});

describe('requestFrontPurge (content-api, admin-api, ecom-api)', () => {
  const env = (extra: Partial<Bindings> = {}) =>
    ({
      ENVIRONMENT: 'production',
      ORG_API_URL: 'https://organization-api.test',
      WORKER_SHARED_SECRET: 'worker-secret',
      ...extra,
    }) as unknown as Bindings;

  it("asks organization-api's route, signed, with the org id alone", async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }));
    const c = collector();

    requestFrontPurge(
      { env: env(), executionCtx: c.executionCtx },
      ORG_ID,
      undefined
    );
    await c.settle();

    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe(`https://organization-api.test${frontPurgePath(ORG_ID)}`);
    expect(frontPurgePath(ORG_ID)).toBe(
      `/internal/organizations/${ORG_ID}/front/purge`
    );
    expect((init as RequestInit).method).toBe('POST');
    expect(
      new Headers((init as RequestInit).headers).get('X-Worker-Signature')
    ).toBeTruthy();
  });

  it('asks nothing without an org id', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const c = collector();

    requestFrontPurge(
      { env: env(), executionCtx: c.executionCtx },
      null,
      undefined
    );
    await c.settle();

    expect(fetch).not.toHaveBeenCalled();
  });

  it('logs a refusal and an unreachable organization-api, never throwing', async () => {
    const obs = fakeObs();
    const c = collector();
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('no', { status: 401 }))
      .mockRejectedValueOnce(new TypeError('fetch failed'));

    requestFrontPurge(
      { env: env(), executionCtx: c.executionCtx },
      ORG_ID,
      obs as never
    );
    requestFrontPurge(
      { env: env(), executionCtx: c.executionCtx },
      ORG_ID,
      obs as never
    );
    await c.settle();

    expect(obs.error).toHaveBeenCalledWith(
      'front copy: purge refused by organization-api',
      expect.objectContaining({ orgId: ORG_ID, status: 401 })
    );
    expect(obs.error).toHaveBeenCalledWith(
      'front copy: organization-api unreachable',
      expect.objectContaining({ orgId: ORG_ID, error: 'fetch failed' })
    );
  });

  it('without the worker secret asks nothing, and says so at error in production', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const obs = fakeObs();
    const c = collector();

    requestFrontPurge(
      {
        env: env({ WORKER_SHARED_SECRET: undefined }),
        executionCtx: c.executionCtx,
      },
      ORG_ID,
      obs as never
    );
    await c.settle();

    expect(fetch).not.toHaveBeenCalled();
    expect(obs.error).toHaveBeenCalledWith(
      'front copy: purge not asked, no worker secret',
      expect.objectContaining({ orgId: ORG_ID })
    );
  });
});

describe('only where copies are kept', () => {
  it.each([
    'development',
    'test',
    undefined,
  ])('in %s, purges nothing and asks nothing', async (environment) => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const purger = purgerAnswering();
    const c = collector();
    const env = {
      ENVIRONMENT: environment,
      CF_ZONE_ID: 'zone-1',
      CF_API_TOKEN: TOKEN,
      WORKER_SHARED_SECRET: 'worker-secret',
    } as unknown as Bindings;

    purgeOrgFront({ env, executionCtx: c.executionCtx }, ORG_ID, undefined, {
      slugs: ['acme'],
      purger,
    });
    requestFrontPurge({ env, executionCtx: c.executionCtx }, ORG_ID, undefined);
    await c.settle();

    expect(purger.purgeUrls).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    'production',
    'staging',
    'dev',
  ])('in %s, purges', async (environment) => {
    const purger = purgerAnswering({ ok: true });
    const c = collector();
    const env = { ENVIRONMENT: environment } as unknown as Bindings;

    purgeOrgFront({ env, executionCtx: c.executionCtx }, ORG_ID, undefined, {
      slugs: ['acme'],
      purger,
    });
    await c.settle();

    expect(purger.purgeUrls).toHaveBeenCalledTimes(1);
  });
});

describe('the shared fan-outs ask for the purge', () => {
  const kv = {
    get: vi.fn(async () => null),
    put: vi.fn(async () => {}),
    delete: vi.fn(),
    list: vi.fn(),
    getWithMetadata: vi.fn(),
  } as unknown as KVNamespace;
  const env = {
    ENVIRONMENT: 'production',
    ORG_API_URL: 'https://organization-api.test',
    WORKER_SHARED_SECRET: 'worker-secret',
    CACHE_KV: kv,
  } as unknown as Bindings;
  const asked = (fetch: { mock: { calls: unknown[][] } }) =>
    fetch.mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.endsWith('/front/purge'));

  it('a content change (bumpOrgContentVersion) asks once for its org', async () => {
    dbStub.query.organizations.findFirst.mockResolvedValue({ slug: 'acme' });
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }));
    const c = collector();

    bumpOrgContentVersion(env, c.executionCtx, ORG_ID);
    await c.settle();

    expect(asked(fetch)).toEqual([
      `https://organization-api.test${frontPurgePath(ORG_ID)}`,
    ]);
  });

  it('a portal change (bumpOrgJourneysVersion) asks once for its org', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }));
    const c = collector();

    bumpOrgJourneysVersion(env, c.executionCtx, ORG_ID);
    await c.settle();

    expect(asked(fetch)).toEqual([
      `https://organization-api.test${frontPurgePath(ORG_ID)}`,
    ]);
  });
});

// ── The second purge (the owner, 2026-12-17: "Clear it again a minute later")

/** A FrontPurgeLater namespace that records each schedule and answers `status`. */
function laterNamespace(status = 204) {
  const calls: { name: string; url: string; body: unknown }[] = [];
  const namespace = {
    idFromName: (name: string) => ({ name }),
    get: (id: { name: string }) => ({
      fetch: async (url: string, init: RequestInit) => {
        calls.push({ name: id.name, url, body: JSON.parse(String(init.body)) });
        return new Response(null, { status });
      },
    }),
  };
  return { namespace, calls };
}

describe('purgeOrgFront: the second purge (FrontPurgeLater)', () => {
  const env = (extra: Partial<Bindings> = {}) =>
    ({
      ENVIRONMENT: 'production',
      CF_ZONE_ID: 'zone-1',
      CF_API_TOKEN: TOKEN,
      ...extra,
    }) as unknown as Bindings;

  it('waits past the minute a KV read elsewhere can still be old', () => {
    expect(FRONT_PURGE_AGAIN_MS).toBeGreaterThan(60_000);
  });

  it("hands the same addresses to the org's own object, and purges once now", async () => {
    dbStub.query.organizations.findFirst.mockResolvedValue({ slug: 'acme' });
    const purger = purgerAnswering({ ok: true });
    const later = laterNamespace();
    const c = collector();

    purgeOrgFront(
      {
        env: env({ FRONT_PURGE_LATER: later.namespace as never }),
        executionCtx: c.executionCtx,
      },
      ORG_ID,
      undefined,
      { purger }
    );
    await c.settle();

    expect(purger.purgeUrls).toHaveBeenCalledTimes(1);
    expect(later.calls).toEqual([
      {
        name: ORG_ID,
        url: `https://front-purge-later.internal${FRONT_PURGE_LATER_PATH}`,
        body: { orgId: ORG_ID, urls: [COPY] },
      },
    ]);
  });

  it('asks for no second purge where no copy is kept', async () => {
    const purger = purgerAnswering({ ok: true });
    const later = laterNamespace();
    const c = collector();

    purgeOrgFront(
      {
        env: env({
          ENVIRONMENT: 'development',
          FRONT_PURGE_LATER: later.namespace as never,
        }),
        executionCtx: c.executionCtx,
      },
      ORG_ID,
      undefined,
      { purger, slugs: ['acme'] }
    );
    await c.settle();

    expect(purger.purgeUrls).not.toHaveBeenCalled();
    expect(later.calls).toEqual([]);
  });

  it('without the binding still purges once, and says so at error in production', async () => {
    const purger = purgerAnswering({ ok: true });
    const obs = fakeObs();
    const c = collector();

    purgeOrgFront(
      { env: env(), executionCtx: c.executionCtx },
      ORG_ID,
      obs as never,
      { purger, slugs: ['acme'] }
    );
    await c.settle();

    expect(purger.purgeUrls).toHaveBeenCalledWith([COPY]);
    expect(obs.error).toHaveBeenCalledWith(
      'front copy: second purge not configured',
      expect.objectContaining({ orgId: ORG_ID })
    );
  });

  it('logs an object that refuses the schedule, never throwing', async () => {
    const purger = purgerAnswering({ ok: true });
    const later = laterNamespace(500);
    const obs = fakeObs();
    const c = collector();

    purgeOrgFront(
      {
        env: env({ FRONT_PURGE_LATER: later.namespace as never }),
        executionCtx: c.executionCtx,
      },
      ORG_ID,
      obs as never,
      { purger, slugs: ['acme'] }
    );
    await c.settle();

    expect(purger.purgeUrls).toHaveBeenCalledTimes(1);
    expect(obs.error).toHaveBeenCalledWith(
      'front copy: second purge not scheduled',
      expect.objectContaining({ orgId: ORG_ID, status: 500 })
    );
  });
});

describe('purgeFrontAgain (the alarm)', () => {
  const env = (extra: Partial<Bindings> = {}) =>
    ({
      ENVIRONMENT: 'production',
      CF_ZONE_ID: 'zone-1',
      CF_API_TOKEN: TOKEN,
      ...extra,
    }) as unknown as Bindings;

  it('purges the held addresses once more', async () => {
    const purger = purgerAnswering({ ok: true });

    const result = await purgeFrontAgain(
      env(),
      { orgId: ORG_ID, urls: [COPY] },
      { purger }
    );

    expect(result).toEqual({ purged: true, tries: 1 });
    expect(purger.purgeUrls).toHaveBeenCalledWith([COPY]);
  });

  it('says a failure is the second purge', async () => {
    const purger = purgerAnswering(failed(403, [10000]));
    const obs = fakeObs();

    await purgeFrontAgain(
      env(),
      { orgId: ORG_ID, urls: [COPY] },
      { purger, obs: obs as never }
    );

    expect(obs.error).toHaveBeenCalledWith(
      'front copy: purge failed',
      expect.objectContaining({ orgId: ORG_ID, again: true, status: 403 })
    );
  });

  it('without the token sends nothing', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const obs = fakeObs();

    const result = await purgeFrontAgain(
      env({ CF_API_TOKEN: undefined }),
      { orgId: ORG_ID, urls: [COPY] },
      { obs: obs as never }
    );

    expect(result).toEqual({ purged: false, tries: 0 });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('isHeldFrontPurge', () => {
  it('takes an org id and its addresses', () => {
    expect(isHeldFrontPurge({ orgId: ORG_ID, urls: [COPY] })).toBe(true);
  });

  it('refuses anything else', () => {
    const many = Array.from(
      { length: FRONT_PURGE_LATER_MAX_URLS + 1 },
      (_, i) => `${COPY}?${i}`
    );
    for (const body of [
      null,
      'x',
      { urls: [COPY] },
      { orgId: '', urls: [COPY] },
      { orgId: ORG_ID },
      { orgId: ORG_ID, urls: [] },
      { orgId: ORG_ID, urls: many },
      { orgId: ORG_ID, urls: ['javascript:alert(1)'] },
      { orgId: ORG_ID, urls: [42] },
    ]) {
      expect(isHeldFrontPurge(body)).toBe(false);
    }
  });
});
