/**
 * Tests for the server hooks: the junk-host short-circuit (measured
 * 2026-08-31), the unservable-form-action refusal, the assembled `handle`
 * sequence, the body of `handleError`, and the body and log of
 * `handleValidationError` (Codex-osuqt). The junk-host contract:
 *
 * Reserved-but-unmatched subdomains (cdn, cdn-dev, cdn-resources*, preview, …)
 * used to fall through the whole SSR pipeline and render a full 404 page —
 * 406 of 599 cdn* requests/24h were 404s on the account's most expensive
 * worker. These tests pin the contract that now terminates them:
 *
 *   - the exact measured junk hosts short-circuit;
 *   - everything real keeps its current path: apex/www/creators, org slugs
 *     (unknown ones included — they need DB resolution), the public CDN hosts
 *     cdn-assets and cdn-platform with any env suffix (cdnAssetHook serves
 *     them; it runs right after junkHostHook in the sequence), the frontend
 *     aliases codex and creators with any suffix, the platform frontends app
 *     and platform, and the staging/tunnel apexes;
 *   - the 404 is a constant edge-cacheable body, never written to the Cache
 *     API;
 *   - the assembled `handle` sequence terminates junk hosts before any
 *     session work and carries real traffic through to the router.
 *
 * The census at the bottom is the durable form: it derives the expectation
 * for EVERY reserved subdomain, so a new reserved-hostname axis fails here
 * until its junk-or-served status is decided explicitly.
 */

import {
  APP_SUBDOMAINS,
  CACHE_PRESETS,
  CDN_HOST_SUFFIXES,
  DEPLOY_HOST_SUFFIXES,
  RESERVED_SUBDOMAINS,
  TRANSIENT_HOST_SUFFIXES,
} from '@codex/constants';
import type { Handle } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { logger } from '$lib/observability';
import { createServerApi } from '$lib/server/api';
import { isPublicCdnHost } from '$lib/server/cdn-proxy';
import { FRONT_BUILD_HEADER } from '$lib/server/front-copy';
import { PORTAL_ROUTE } from '$lib/server/journeys/moved-portal';
import {
  handle,
  handleError,
  handleValidationError,
  junkHostHook,
  shouldShortCircuitHost,
  unservableActionHook,
} from './hooks.server';

// The shared mock of `$app/environment` (src/tests/mocks.ts), plus the build
// a kept Front copy names (Kit's compiled-in version).
const version = vi.hoisted(() => 'build-under-test');
vi.mock('$app/environment', () => ({
  browser: true,
  dev: false,
  building: false,
  version,
}));

// Where a portal that has left its address is now: a worker's answer.
vi.mock('$lib/server/journeys/round-d-seam', () => ({
  resolveMovedPortal: async () => 'new-name',
}));

// The real `sequence()` enters SvelteKit's per-request tracing store, which
// only exists inside a live request — `handle` cannot be driven from vitest
// directly. This mock reimplements its documented chaining (each hook's
// `resolve` is the next hook; the last resolves the input's own resolve),
// which is all the ordering tests need: the hooks arrive in the exact
// argument order of `sequence(...)` in hooks.server.ts, so reordering or
// deleting one there fails these tests. Resolve options merge as Kit's own
// do (`exports/hooks/sequence.js`): the OUTER hook's `preload` wins, and the
// inner hook's `transformPageChunk` runs before the outer one's.
vi.mock('@sveltejs/kit/hooks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sveltejs/kit/hooks')>();
  type Options = {
    preload?: (input: { type: string; path: string }) => boolean;
    transformPageChunk?: (input: { html: string; done: boolean }) => unknown;
  };
  const merged = (parent: Options, own: Options | undefined): Options => ({
    preload: parent.preload ?? own?.preload,
    transformPageChunk: async ({ html, done }) => {
      let out = html;
      if (own?.transformPageChunk)
        out =
          ((await own.transformPageChunk({ html: out, done })) as string) ?? '';
      if (parent.transformPageChunk)
        out =
          ((await parent.transformPageChunk({ html: out, done })) as string) ??
          '';
      return out;
    },
  });
  const sequence =
    (...hooks: Handle[]) =>
    async (input: Parameters<Handle>[0]): Promise<Response> => {
      // `resolve` receives the EVENT (plus optional resolve options), exactly
      // as SvelteKit's own sequence passes it — hooks call `resolve(event)`.
      type Event = Parameters<Handle>[0]['event'];
      type Chained = (event: Event, parent: Options) => Promise<Response>;
      const router = input.resolve as unknown as (
        event: Event,
        options: Options
      ) => Promise<Response>;
      let next: Chained = (event, parent) => router(event, parent);
      for (let i = hooks.length - 1; i >= 0; i -= 1) {
        const downstream = next;
        const hook = hooks[i];
        next = async (event, parent) =>
          await hook({
            event,
            resolve: ((e: Event, own?: Options) =>
              downstream(
                e,
                merged(parent, own)
              )) as Parameters<Handle>[0]['resolve'],
          });
      }
      return next(input.event, {});
    };
  return { ...actual, sequence };
});

/** Minimal hook input: url + request + a resolve that stands in for the whole
 * rest of the chain (cdnAssetHook, sessionHook, securityHook, cdnRewriteHook). */
function makeHookEvent(opts: { host: string; method?: string }) {
  const url = new URL(`https://${opts.host}/some/probe/path`);
  const request = new Request(url, { method: opts.method ?? 'GET' });
  const resolve = vi.fn(async () => new Response('rendered page'));
  const input = {
    event: { url, request },
    resolve,
  } as unknown as Parameters<typeof junkHostHook>[0];
  return { input, resolve, request };
}

/** Minimal input for driving the real `handle` sequence end to end: the
 * resolve stand-in for the router plus the event pieces sessionHook and
 * securityHook touch (cookies.get returning undefined skips the auth call). */
function makeSequenceInput(opts: {
  host: string;
  path?: string;
  method?: string;
  isRemoteRequest?: boolean;
  routed?: () => Response;
}) {
  const url = new URL(`https://${opts.host}${opts.path ?? '/some/probe/path'}`);
  const event = {
    url,
    request: new Request(url, { method: opts.method ?? 'GET' }),
    cookies: { get: vi.fn(() => undefined) },
    // Loosely typed: the assertions below read locals.requestId, which only
    // exists once the real sessionHook has run.
    locals: {} as Record<string, unknown>,
    isRemoteRequest: opts.isRemoteRequest ?? false,
  };
  const routed = opts.routed ?? (() => new Response('rendered page'));
  const resolve = vi.fn(async () => routed());
  const input = {
    event,
    resolve,
  } as unknown as Parameters<typeof handle>[0];
  return { input, resolve, event };
}

/** Stub the global Cache API (`typeof caches` guard in the hook reads it). */
function stubCaches(
  putImpl: (
    request: Request,
    response: Response
  ) => Promise<void> = async () => {}
) {
  const put = vi.fn(putImpl);
  const open = vi.fn(async () => ({ put }));
  vi.stubGlobal('caches', { open });
  return { put, open };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('shouldShortCircuitHost — the exact measured hosts', () => {
  const cases: [hostname: string, expected: boolean][] = [
    // Junk: reserved, nothing serves them → cheap 404
    ['cdn-resources-dev.revelations.studio', true],
    ['cdn.revelations.studio', true],
    ['cdn-dev.revelations.studio', true],
    ['preview.revelations.studio', true],
    // Public CDN → cdnAssetHook serves real assets
    ['cdn-assets.revelations.studio', false],
    ['cdn-platform-anything.revelations.studio', false],
    // Real traffic → byte-identical to today
    ['revelations.studio', false],
    ['www.revelations.studio', false],
    ['some-real-org.revelations.studio', false],
    ['app.revelations.studio', false],
    ['platform.revelations.studio', false],
  ];

  it.each(cases)('%s → %s', (hostname, expected) => {
    expect(shouldShortCircuitHost(hostname)).toBe(expected);
  });

  it('short-circuits the gated CDN hosts — the private-bucket 404 is the security control', () => {
    // cdn-resources / cdn-media are publicAccess:false buckets; their 404 is
    // the control WORKING (cdn-proxy.ts header). Same verdict, now cheap.
    expect(shouldShortCircuitHost('cdn-media.revelations.studio')).toBe(true);
    expect(shouldShortCircuitHost('cdn-resources.revelations.studio')).toBe(
      true
    );
    expect(
      shouldShortCircuitHost('cdn-resources-preview.revelations.studio')
    ).toBe(true);
  });

  it('never short-circuits a host this worker actually serves', () => {
    // Frontend aliases on dedicated routes in apps/web/wrangler.jsonc…
    expect(shouldShortCircuitHost('codex.revelations.studio')).toBe(false);
    expect(shouldShortCircuitHost('codex-staging.revelations.studio')).toBe(
      false
    );
    expect(shouldShortCircuitHost('creators.revelations.studio')).toBe(false);
    expect(shouldShortCircuitHost('creators-staging.revelations.studio')).toBe(
      false
    );
    // …the platform frontends, which render platform pages today (verified
    // 2026-08-31: app./platform. → 200 text/html). `app` is also a
    // PRODUCTION checkout-redirect domain (ALLOWED_REDIRECT_DOMAINS in
    // packages/validation/src/schemas/purchase.ts) — a cached 404 there
    // strands paying customers returning from Stripe.
    expect(shouldShortCircuitHost('app.revelations.studio')).toBe(false);
    expect(shouldShortCircuitHost('platform.revelations.studio')).toBe(false);
    // …and the recognized apex aliases that render platform pages today.
    expect(shouldShortCircuitHost('staging.revelations.studio')).toBe(false);
    expect(shouldShortCircuitHost('local.revelations.studio')).toBe(false);
    expect(shouldShortCircuitHost('dev.revelations.studio')).toBe(false);
  });

  it('censuses EVERY reserved subdomain: junk unless something serves it', () => {
    // The exempted labels, derived from the same axes that generate them —
    // `assets`/`platform` mirror PUBLIC_CDN_BINDINGS in cdn-proxy.ts (the
    // public buckets); `app`/`platform` are the platform frontends this
    // worker serves (see SERVED_RESERVED_SUBDOMAINS in hooks.server.ts);
    // `www`/`dev` never reach the reserved branch at all (www maps to
    // platform, dev is its own apex in parseHost).
    const exempted = new Set([
      ...(['assets', 'platform'] as const).flatMap((type) =>
        CDN_HOST_SUFFIXES.map((suffix) => `cdn-${type}${suffix}`)
      ),
      ...APP_SUBDOMAINS.flatMap((app) =>
        [...DEPLOY_HOST_SUFFIXES, ...TRANSIENT_HOST_SUFFIXES].map(
          (suffix) => `${app}${suffix}`
        )
      ),
      'app',
      'platform',
      'staging',
      'local',
      'www',
      'dev',
    ]);

    let junk = 0;
    for (const label of RESERVED_SUBDOMAINS) {
      const expected = !exempted.has(label);
      // The label is the assertion message: a failure names the hostname.
      expect(shouldShortCircuitHost(`${label}.revelations.studio`), label).toBe(
        expected
      );
      if (expected) junk += 1;
    }
    // The point of the hook: the junk class is non-empty and the exempted
    // class is real traffic, never empty.
    expect(junk).toBeGreaterThan(0);
    expect(exempted.size).toBeGreaterThan(0);
  });
});

describe('junkHostHook', () => {
  it('answers a junk host with a constant 404 and runs nothing downstream', async () => {
    const { input, resolve } = makeHookEvent({
      host: 'cdn-resources-dev.revelations.studio',
    });

    const response = await junkHostHook(input);

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toBe(
      'text/plain; charset=utf-8'
    );
    // The header is kept and binds the CLIENT. It does NOT make Cloudflare's
    // edge answer these — a Worker response is not edge-cached just because it
    // carries `s-maxage`; that would need a zone Cache Rule.
    expect(response.headers.get('cache-control')).toBe(CACHE_PRESETS.asset);
    expect(await response.text()).toBe('Not Found');
    // Cheap termination: not one downstream hook (session, security, render)
    // may run for a junk host. This is the whole saving — the worker invocation
    // itself is already paid before any hook can run.
    expect(resolve).not.toHaveBeenCalled();
  });

  it('writes NOTHING to the Cache API (Codex-viidc)', async () => {
    // The hook used to `put` the 404 into `caches.open('junk-host-404')` on
    // every GET. Nothing ever read it back — that was the only Cache API call
    // in apps/web and there is no `cache.match` anywhere — so the write was
    // pure cost, and being AWAITED it added latency to the response it was
    // meant to make cheap. This asserts it is gone, and will fail if anyone
    // reinstates a write without also adding the matching read.
    const { open, put } = stubCaches();
    const { input } = makeHookEvent({ host: 'cdn.revelations.studio' });

    const response = await junkHostHook(input);

    expect(response.status).toBe(404);
    expect(open).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('returns the 404 when there is no Cache API at all', async () => {
    // No vi.stubGlobal('caches') — jsdom has none. Now trivially true since the
    // hook never touches `caches`, but kept as the regression guard for the
    // runtime it was written for: this hook must not depend on a global that
    // vitest/jsdom lacks.
    const { input } = makeHookEvent({ host: 'preview.revelations.studio' });
    const response = await junkHostHook(input);
    expect(response.status).toBe(404);
  });

  it.each([
    'POST',
    'HEAD',
  ])('terminates %s on a junk host too, and writes nothing', async (method) => {
    // This used to read "skips the cache write for %s (Cache API is GET-only)".
    // That premise died with the write itself, but the METHOD coverage is still
    // a real contract: a junk host is junk whatever the verb, and no method may
    // reach a cache.
    const { open, put } = stubCaches();
    const { input, resolve } = makeHookEvent({
      host: 'cdn-dev.revelations.studio',
      method,
    });

    const response = await junkHostHook(input);

    expect(response.status).toBe(404);
    expect(resolve).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('passes real traffic through untouched — resolve() and nothing else', async () => {
    const hosts = [
      'revelations.studio',
      'www.revelations.studio',
      'creators.revelations.studio',
      'some-real-org.revelations.studio',
      'unknown-org-slug.revelations.studio',
      'codex.revelations.studio',
      'app.revelations.studio',
      'platform.revelations.studio',
      'staging.revelations.studio',
    ];
    for (const host of hosts) {
      const { put } = stubCaches();
      const { input, resolve } = makeHookEvent({ host });
      const response = await junkHostHook(input);
      expect(await response.text(), host).toBe('rendered page');
      expect(resolve, host).toHaveBeenCalledTimes(1);
      expect(put, host).not.toHaveBeenCalled();
    }
  });

  it('defers public CDN hosts so cdnAssetHook (next in the sequence) serves them', async () => {
    const hosts = [
      'cdn-assets.revelations.studio',
      'cdn-assets-preview.revelations.studio',
      'cdn-platform.revelations.studio',
      'cdn-platform-anything.revelations.studio',
    ];
    for (const host of hosts) {
      // Ordering contract: junkHostHook runs FIRST in `handle`; deferring
      // here is what lets the real asset path (cdnAssetHook, 163 x 200/day)
      // see the request.
      expect(isPublicCdnHost(host), host).toBe(true);
      expect(shouldShortCircuitHost(host), host).toBe(false);

      const { input, resolve } = makeHookEvent({ host });
      const response = await junkHostHook(input);
      expect(await response.text(), host).toBe('rendered page');
      expect(resolve, host).toHaveBeenCalledTimes(1);
    }
  });
});

describe('handle — the assembled sequence', () => {
  // The unit tests above drive junkHostHook alone; these drive the real
  // `handle` export so the ORDER is pinned, not just the deferral. `resolve`
  // stands in for the router, so "resolve never ran" means not one hook
  // behind junkHostHook (cdn assets, session validation, security, rewrite)
  // spent anything on the request.

  it('terminates a junk host before the router — no session work, no cache write', async () => {
    const { open, put } = stubCaches();
    const { input, resolve, event } = makeSequenceInput({
      host: 'cdn-resources-dev.revelations.studio',
    });

    const response = await handle(input);

    expect(response.status).toBe(404);
    expect(await response.text()).toBe('Not Found');
    // Ordering contract. `resolve` (the router) never running is only half
    // of it: sessionHook runs BEFORE the router, so the cheap-termination
    // claim is that it never ran either — observable as locals.requestId,
    // the first thing sessionHook writes. If junkHostHook moved behind
    // sessionHook, requestId would be set and this fails.
    expect(resolve).not.toHaveBeenCalled();
    expect(event.locals.requestId).toBeUndefined();
    // And nothing reaches the Cache API through the assembled sequence either.
    expect(open).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('carries real traffic through every hook to the router', async () => {
    stubCaches();
    const { input, resolve, event } = makeSequenceInput({
      host: 'app.revelations.studio',
    });

    const response = await handle(input);

    expect(await response.text()).toBe('rendered page');
    expect(resolve).toHaveBeenCalledTimes(1);
    // The full chain really ran — sessionHook stamped the request ID.
    expect(event.locals.requestId).toEqual(expect.any(String));
  });
});

// Codex-4mxee.10.19: the router is handed headPreloads' options through the
// whole sequence, so SvelteKit puts no file in the Link header and the page's
// scripts land in its head. The stand-in router offers files as Kit's render
// does, then runs the transform it was given on an app.html-shaped page.
describe('handle — the page script list goes in its head, not the Link header', () => {
  const PAGE =
    '<!doctype html><html><head><meta charset="utf-8" /><script nonce="n">theme()</script>HEAD</head><body>BODY<script type="module">start()</script></body></html>';

  it('every preload is refused, and the scripts and fonts are written before the first script', async () => {
    stubCaches();
    const { input } = makeSequenceInput({ host: 'app.revelations.studio' });
    const answers: boolean[] = [];
    const router = vi.fn(
      async (
        _event: unknown,
        options: {
          preload: (o: { type: string; path: string }) => boolean;
          transformPageChunk: (i: {
            html: string;
            done: boolean;
          }) => Promise<string>;
        }
      ) => {
        for (const offered of [
          { type: 'css', path: '/_app/immutable/assets/0.css' },
          { type: 'font', path: '/_app/immutable/assets/serif.woff2' },
          { type: 'js', path: '/_app/immutable/entry/start.js' },
          { type: 'js', path: '/_app/immutable/chunks/a.js' },
        ])
          answers.push(options.preload(offered));
        const html = await options.transformPageChunk({
          html: PAGE,
          done: true,
        });
        return new Response(html, { headers: { 'content-type': 'text/html' } });
      }
    );
    Object.assign(input, { resolve: router });

    const response = await handle(input);
    const html = await response.text();

    expect(answers).toEqual([false, false, false, false]);
    expect(response.headers.has('link')).toBe(false);
    const tags = html.slice(
      html.indexOf('<meta charset'),
      html.indexOf('<script')
    );
    expect(tags).toContain(
      '<link href="/_app/immutable/assets/serif.woff2" rel="preload" as="font" type="font/woff2" crossorigin>'
    );
    expect(
      [...tags.matchAll(/<link href="([^"]+)" rel="modulepreload">/g)].map(
        (m) => m[1]
      )
    ).toEqual([
      '/_app/immutable/entry/start.js',
      '/_app/immutable/chunks/a.js',
    ]);
    // The stylesheet's head link is the page's own; none is added for it.
    expect(html).not.toContain('0.css');
  });
});

// The rules are in `$lib/server/journeys/moved-portal.test.ts`; this holds that
// the hook is in the sequence, and that its own answer gets what every page gets.
describe('handle — a portal’s old address leads on', () => {
  it('with the headers and the request id of a page', async () => {
    const { input, event } = makeSequenceInput({
      host: 'studio-alpha.revelations.studio',
      path: '/journeys/old-name/checkout?path=purchase',
      routed: () => new Response('Nothing here', { status: 404 }),
    });
    Object.assign(event, {
      route: { id: `${PORTAL_ROUTE}/checkout` },
      params: { slug: 'studio-alpha', journeySlug: 'old-name' },
    });

    const response = await handle(input);

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(
      '/journeys/new-name/checkout?path=purchase'
    );
    expect(response.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(response.headers.get('x-request-id')).toBe(event.locals.requestId);
  });
});

// A remote function cannot set a header (Kit's `setHeaders` throws inside
// one), and Kit marks only a remote call's error `no-store`: a successful one,
// such as a refreshed signed stream URL, carried no Cache-Control at all.
describe('handle — a remote function response is never stored (Codex-877bi)', () => {
  // As Kit's `json()` sends a successful remote query: no Cache-Control.
  const remoteResult = () =>
    Response.json({ type: 'result', result: '{"streamingUrl":"…"}' });

  it('a successful remote call is sent no-store', async () => {
    const { input } = makeSequenceInput({
      host: 'studio-alpha.revelations.studio',
      path: '/_app/remote/abc123/refreshStreamingUrl',
      isRemoteRequest: true,
      routed: remoteResult,
    });

    const response = await handle(input);

    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(CACHE_PRESETS.fresh).toBe('private, no-store');
  });

  it('a page keeps its own header', async () => {
    const { input } = makeSequenceInput({
      host: 'studio-alpha.revelations.studio',
      path: '/content/practice',
      routed: () =>
        new Response('rendered page', {
          headers: { 'cache-control': CACHE_PRESETS.private },
        }),
    });

    const response = await handle(input);

    expect(response.headers.get('cache-control')).toBe(CACHE_PRESETS.private);
  });
});

// The rules are in `$lib/server/session-cookies.test.ts`; this holds that the
// hook goes by them, with what the auth worker answered.
describe('handle — what the browser holds of who is here is put right (Codex-tcyer, Codex-8edn4)', () => {
  const day = 24 * 60 * 60_000;
  type Answer = Awaited<
    ReturnType<ReturnType<typeof createServerApi>['auth']['getSession']>
  >;
  const renewed = (since: number) =>
    ({
      user: { id: 'u' },
      session: {
        createdAt: new Date(Date.now() - 3 * day).toISOString(),
        updatedAt: new Date(Date.now() - since).toISOString(),
      },
    }) as unknown as Answer;

  async function visit(
    answer: () => Promise<Answer>,
    cache: string = CACHE_PRESETS.private,
    held: Record<string, string> = { 'codex-session': 'held', 'codex-who': 'u' }
  ) {
    vi.mocked(createServerApi).mockReturnValueOnce({
      auth: { getSession: answer },
    } as unknown as ReturnType<typeof createServerApi>);
    const { input, event } = makeSequenceInput({
      host: 'studio-alpha.revelations.studio',
      path: '/library',
      routed: () =>
        new Response('page', { headers: { 'cache-control': cache } }),
    });
    Object.assign(event, {
      cookies: {
        get: (name: string) => held[name],
        serialize: (name: string, value: string) => `${name}=${value}`,
      },
    });
    return (await handle(input)).headers.getSetCookie();
  }

  it('a renewed session’s cookies go out again, and never on a shared page', async () => {
    expect(await visit(async () => renewed(0))).toEqual([
      'codex-who=u',
      'codex-session=held',
    ]);
    expect(await visit(async () => renewed(day))).toEqual([]);
    expect(await visit(async () => renewed(0), CACHE_PRESETS.public)).toEqual(
      []
    );
  });

  it('nobody is nobody, and an auth worker that does not answer is not', async () => {
    expect(await visit(async () => null)).toEqual(['codex-who=']);
    expect(
      await visit(async () => {
        throw new Error('no answer');
      })
    ).toEqual([]);
    expect(
      await visit(async () => null, CACHE_PRESETS.private, { 'codex-who': 'u' })
    ).toEqual(['codex-who=']);
  });
});

// The Front's kept copy (Codex-4mxee.13.4): the edge step sits after the
// cheap refusals and BEFORE the session step, so a hit costs one cache
// lookup and nothing else. The step's own rules are in
// `$lib/server/front-copy.test.ts`; this pins its place in the sequence.
describe('handle — the Front copy is sent before the session step', () => {
  function withPlatform(copy: Response | undefined) {
    const { input, resolve, event } = makeSequenceInput({
      host: 'acme.revelations.studio',
      path: '/',
    });
    const match = vi.fn(async () => copy);
    Object.assign(event, {
      isDataRequest: false,
      platform: {
        env: { ENVIRONMENT: 'production' },
        caches: { default: { match, put: vi.fn(async () => {}) } },
        context: { waitUntil: vi.fn() },
      },
    });
    Object.assign(event.cookies, { getAll: vi.fn(() => []) });
    return { input, resolve, event, match };
  }

  it('a hit is sent with no session work and no drawing', async () => {
    const { input, resolve, event, match } = withPlatform(
      new Response('the kept front', {
        headers: {
          'content-type': 'text/html',
          [FRONT_BUILD_HEADER]: version,
        },
      })
    );

    const response = await handle(input);

    expect(match).toHaveBeenCalledTimes(1);
    expect(await response.text()).toBe('the kept front');
    expect(response.headers.get('cache-control')).toBe(CACHE_PRESETS.private);
    expect(resolve).not.toHaveBeenCalled();
    // sessionHook's first write: it never ran.
    expect(event.locals.requestId).toBeUndefined();
  });

  it('a miss goes on through the session step to the page', async () => {
    const { input, resolve, event } = withPlatform(undefined);

    await handle(input);

    expect(resolve).toHaveBeenCalledTimes(1);
    expect(event.locals.requestId).toEqual(expect.any(String));
  });

  // Codex-4mxee.10.19: the copy keeps the drawn response's headers with its
  // body, so with the script list in the head it is kept with the links in
  // its body and no Link header, and is served so.
  it('a miss is kept with its scripts in its body and no Link header', async () => {
    const { input, event } = withPlatform(undefined);
    const put = vi.fn(async (_key: Request, _copy: Response) => {});
    const waits: Promise<unknown>[] = [];
    Object.assign(event, {
      platform: {
        env: { ENVIRONMENT: 'production' },
        caches: { default: { match: vi.fn(async () => undefined), put } },
        context: { waitUntil: (p: Promise<unknown>) => waits.push(p) },
      },
    });
    const page =
      '<!doctype html><html><head><meta charset="utf-8" /><script nonce="n">theme()</script></head><body></body></html>';
    Object.assign(input, {
      resolve: vi.fn(
        async (
          _event: unknown,
          options: {
            preload: (o: { type: string; path: string }) => boolean;
            transformPageChunk: (i: {
              html: string;
              done: boolean;
            }) => Promise<string>;
          }
        ) => {
          options.preload({
            type: 'js',
            path: '/_app/immutable/entry/start.js',
          });
          const html = await options.transformPageChunk({
            html: page,
            done: true,
          });
          return new Response(html, {
            status: 200,
            headers: { 'content-type': 'text/html' },
          });
        }
      ),
    });

    const sent = await handle(input);
    await sent.text();
    await Promise.all(waits);

    expect(put).toHaveBeenCalledTimes(1);
    const kept = put.mock.calls[0]?.[1];
    expect(kept?.headers.has('link')).toBe(false);
    expect(kept?.headers.get(FRONT_BUILD_HEADER)).toBe(version);
    expect(await kept?.text()).toContain(
      '<link href="/_app/immutable/entry/start.js" rel="modulepreload">'
    );
  });
});

// A status below 500 is SvelteKit's own refusal, so its message is safe to show:
// "An unexpected error occurred" told a visitor with a mistyped URL the
// opposite of what happened (Codex-osuqt). 500 and above keep the sanitised body.
describe('handleError — the body a visitor sees', () => {
  const errorEvent = {
    url: new URL('http://lvh.me:3000/nope'),
    request: new Request('http://lvh.me:3000/nope'),
    locals: { requestId: 'req-1' },
  };

  it("shows SvelteKit's own message for a 404", async () => {
    expect(
      await handleError({
        error: new Error('Not found: /nope'),
        event: errorEvent,
        status: 404,
        message: 'Not Found',
      } as never)
    ).toEqual({ message: 'Not Found', code: 'NOT_FOUND' });
  });

  it('keeps the sanitised body at 500', async () => {
    expect(
      await handleError({
        error: new Error('database password in a stack'),
        event: errorEvent,
        status: 500,
        message: 'Internal Error',
      } as never)
    ).toEqual({
      message: 'An unexpected error occurred',
      code: 'INTERNAL_ERROR',
    });
  });
});

// Kit refuses a remote function's input with an HttpError, which never reaches
// handleError: this hook is the only place the refusal can be logged.
describe('handleValidationError — a refused remote input', () => {
  it('logs the refused fields and still tells the caller which part failed', async () => {
    const warn = vi.spyOn(logger, 'warn');

    const body = await handleValidationError({
      issues: [{ message: 'Slug must not contain NUL', path: ['slug'] }],
      event: {
        url: new URL('http://lvh.me:3000/_app/remote/abc/getPublicContent'),
        request: new Request(
          'http://lvh.me:3000/_app/remote/abc/getPublicContent'
        ),
        locals: { requestId: 'req-1' },
        isRemoteRequest: true,
      },
    } as never);

    expect(body).toEqual({
      message: 'Slug must not contain NUL',
      code: 'VALIDATION_ERROR',
    });
    expect(warn).toHaveBeenCalledWith(
      'Remote function input refused',
      expect.objectContaining({ issues: ['slug'] })
    );
    warn.mockRestore();
  });
});

// Kit looks a form action up on a plain object and refuses an explicit
// `?/default` by throwing, so most of these POSTs were tracked 500s any client
// could cause. The hook answers them with a 404 before Kit dispatches them.
describe('unservableActionHook', () => {
  const hookInput = (href: string, method: string, accept?: string) => {
    const resolve = vi.fn(async () => new Response('rendered page'));
    const request = new Request(href, {
      method,
      headers: accept ? { accept } : undefined,
    });
    const input = {
      event: { url: new URL(href), request },
      resolve,
    } as unknown as Parameters<typeof unservableActionHook>[0];
    return { input, resolve };
  };

  it.each([
    'default',
    'valueOf',
    '__proto__',
    'constructor',
    'toString',
  ])('answers a POST naming ?/%s with a 404, before Kit sees it', async (name) => {
    const warn = vi.spyOn(logger, 'warn');
    const { input, resolve } = hookInput(
      `http://lvh.me:3000/content/first?/${name}`,
      'POST',
      'text/html,application/xhtml+xml'
    );

    const response = await unservableActionHook(input);

    expect(response.status).toBe(404);
    expect(await response.text()).toBe('Not Found');
    expect(resolve).not.toHaveBeenCalled();
    // The action is one of a closed set, so naming it is safe to log.
    expect(warn).toHaveBeenCalledWith(
      'Form action refused before dispatch',
      expect.objectContaining({ refusedAction: name, url: '/content/first' })
    );
    warn.mockRestore();
  });

  // `use:enhance` asks for JSON and runs Kit's `deserialize` on the body,
  // which would throw on plain text.
  it('answers a use:enhance submit with an ActionResult it can read', async () => {
    const { input } = hookInput(
      'http://lvh.me:3000/content/first?/valueOf',
      'POST',
      'application/json'
    );

    const response = await unservableActionHook(input);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      type: 'error',
      error: { message: 'Not Found', code: 'NOT_FOUND' },
    });
  });

  it.each([
    ['a real action', 'POST', 'http://lvh.me:3000/content/first?/purchase'],
    ['the default action (no ?/)', 'POST', 'http://lvh.me:3000/login'],
    [
      'a remote form submit',
      'POST',
      'http://lvh.me:3000/forgot-password?/remote=a1b2c3/requestReset',
    ],
    ['a GET naming ?/valueOf', 'GET', 'http://lvh.me:3000/explore?/valueOf'],
  ])('passes %s through', async (_label, method, href) => {
    const { input, resolve } = hookInput(href, method);

    await unservableActionHook(input);

    expect(resolve).toHaveBeenCalled();
  });

  // Driven through the real sequence: the refusal comes before any session
  // work, observable as locals.requestId, sessionHook's first write.
  it('refuses before the session hook runs in the real sequence', async () => {
    const { input, resolve, event } = makeSequenceInput({
      host: 'studio-alpha.lvh.me',
      path: '/content/first?/valueOf',
      method: 'POST',
    });

    const response = await handle(input);

    expect(response.status).toBe(404);
    expect(resolve).not.toHaveBeenCalled();
    expect(event.locals.requestId).toBeUndefined();
  });
});
