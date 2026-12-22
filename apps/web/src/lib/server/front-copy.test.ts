/**
 * The Front's kept copy, the read side (Codex-4mxee.13.1, .13.4): which
 * requests may be sent a copy and which may make one, what a hit sends, and
 * that a miss keeps its page only once it has streamed whole, with nothing
 * marked, no cookie read and none set.
 *
 * The cache is a Map behind the Cache API's `match` and `put`, and
 * `waitUntil` collects its promises, so what was kept is read back.
 */

import { CACHE_PRESETS, COOKIES, FRONT_COPY_PATH } from '@codex/constants';
import type { RequestEvent } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';
import {
  copyPlan,
  FRONT_BUILD_HEADER,
  frontCopyHook,
  markNotKept,
} from './front-copy';

// The build a copy names: Kit's compiled-in version, fixed here (the shared
// mock of `$app/environment` has none).
const BUILD = vi.hoisted(() => 'build-under-test');
vi.mock('$app/environment', () => ({
  browser: false,
  dev: false,
  building: false,
  version: BUILD,
}));

const ORG = 'https://acme.revelations.studio';
const KEY = `${ORG}${FRONT_COPY_PATH}`;
const PAGE = '<!doctype html><html><body>the front</body></html>';

function fakeCache() {
  const store = new Map<string, Response>();
  return {
    store,
    match: vi.fn(async (request: Request) => store.get(request.url)?.clone()),
    put: vi.fn(async (request: Request, response: Response) => {
      store.set(request.url, response);
    }),
  };
}

interface EventOptions {
  url?: string;
  method?: string;
  environment?: string;
  cookies?: Record<string, string>;
  isDataRequest?: boolean;
  cache?: ReturnType<typeof fakeCache>;
}

function fakeEvent(options: EventOptions = {}) {
  const cache = options.cache ?? fakeCache();
  const pending: Promise<unknown>[] = [];
  const jar = options.cookies ?? {};
  const url = new URL(options.url ?? `${ORG}/`);
  const event = {
    url,
    request: new Request(url, { method: options.method ?? 'GET' }),
    isDataRequest: options.isDataRequest ?? false,
    isRemoteRequest: false,
    locals: {} as App.Locals,
    cookies: {
      get: (name: string) => jar[name],
      getAll: () =>
        Object.entries(jar).map(([name, value]) => ({ name, value })),
    },
    platform: {
      env: { ENVIRONMENT: options.environment ?? 'production' },
      caches: { default: cache },
      context: {
        waitUntil: (promise: Promise<unknown>) => {
          pending.push(promise);
        },
      },
    },
  } as unknown as RequestEvent;
  const settle = async () => {
    while (pending.length > 0) await Promise.all(pending.splice(0));
  };
  return { event, cache, settle };
}

const page = (headers: Record<string, string> = {}, status = 200) =>
  new Response(PAGE, {
    status,
    headers: {
      'content-type': 'text/html',
      'cache-control': CACHE_PRESETS.private,
      'x-request-id': 'drawn-req',
      ...headers,
    },
  });

/** A copy as one is kept, from this build unless said otherwise. */
const keptCopy = (build = BUILD) =>
  new Response(PAGE, {
    status: 200,
    headers: {
      'content-type': 'text/html',
      'cache-control': CACHE_PRESETS.front,
      'x-request-id': 'stored-req',
      [FRONT_BUILD_HEADER]: build,
    },
  });

describe('copyPlan', () => {
  it("keeps and serves a GET of an org's / with no session cookie and no query", () => {
    const plan = copyPlan(fakeEvent().event);

    expect(plan?.key.url).toBe(KEY);
    expect(plan?.keep).toBe(true);
  });

  it('serves, but never makes, a copy for a query of utm tags and click ids', () => {
    const plan = copyPlan(
      fakeEvent({ url: `${ORG}/?utm_source=x&utm_campaign=y&gclid=z` }).event
    );

    expect(plan?.key.url).toBe(KEY);
    expect(plan?.keep).toBe(false);
  });

  it.each([
    ['any other query', { url: `${ORG}/?tab=offer` }],
    ['a session cookie', { cookies: { [COOKIES.SESSION_NAME]: 's' } }],
    ['another path', { url: `${ORG}/explore` }],
    ['the platform host', { url: 'https://revelations.studio/' }],
    ['a POST', { method: 'POST' }],
    ['a data request', { isDataRequest: true }],
    ['the test environment', { environment: 'test' }],
    ['a local run', { environment: 'development' }],
  ] as const)('draws live, and keeps nothing, for %s', (_why, options) => {
    expect(copyPlan(fakeEvent(options).event)).toBeNull();
  });
});

describe('frontCopyHook', () => {
  it('sends a copy from this build privately, with a new request id, and draws nothing', async () => {
    const { event, cache } = fakeEvent();
    cache.store.set(KEY, keptCopy());
    const resolve = vi.fn(async () => page());

    const res = await frontCopyHook({ event, resolve });

    expect(resolve).not.toHaveBeenCalled();
    expect(await res.text()).toBe(PAGE);
    expect(res.headers.get('cache-control')).toBe(CACHE_PRESETS.private);
    expect(res.headers.get('x-request-id')).not.toBe('stored-req');
    expect(res.headers.get(FRONT_BUILD_HEADER)).toBeNull();
  });

  it('counts a copy from an older build as a miss', async () => {
    const { event, cache } = fakeEvent();
    cache.store.set(KEY, keptCopy('an-older-build'));
    const resolve = vi.fn(async () => page());

    await frontCopyHook({ event, resolve });

    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it('on a miss streams the page as drawn, then keeps it whole for 15 minutes, tagged front', async () => {
    const { event, cache, settle } = fakeEvent();

    const res = await frontCopyHook({ event, resolve: async () => page() });
    expect(res.headers.get('cache-control')).toBe(CACHE_PRESETS.private);
    expect(await res.text()).toBe(PAGE);
    await settle();

    const kept = cache.store.get(KEY);
    expect(kept).toBeDefined();
    expect(await kept?.text()).toBe(PAGE);
    expect(kept?.headers.get('cache-control')).toBe(CACHE_PRESETS.front);
    expect(kept?.headers.get('cache-tag')).toBe('front');
    expect(kept?.headers.get(FRONT_BUILD_HEADER)).toBe(BUILD);
  });

  it('keeps nothing when a read marked the request while the page streamed', async () => {
    const { event, cache, settle } = fakeEvent();
    const encoder = new TextEncoder();
    // A streamed part fails after the response has started: the mark lands
    // before the body closes, which is when the copy is judged.
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('<!doctype html><p>first</p>'));
      },
      pull(controller) {
        markNotKept(event.locals, 'topics');
        controller.enqueue(encoder.encode('<p>later</p>'));
        controller.close();
      },
    });
    const resolve = async () =>
      new Response(body, {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });

    const res = await frontCopyHook({ event, resolve });
    await res.text();
    await settle();

    expect(cache.put).not.toHaveBeenCalled();
  });

  it.each([
    ['sets a cookie', () => page({ 'set-cookie': 'x=1' })],
    ['is not a 200', () => page({}, 404)],
    ['is not a page', () => page({ 'content-type': 'application/json' })],
  ])('keeps nothing when the response %s', async (_why, drawn) => {
    const { event, cache, settle } = fakeEvent();

    await frontCopyHook({ event, resolve: async () => drawn() });
    await settle();

    expect(cache.put).not.toHaveBeenCalled();
  });

  it('keeps nothing when the page read a cookie that had a value', async () => {
    const { event, cache, settle } = fakeEvent({
      cookies: { 'codex-sidebar-fold': 'wide' },
    });
    const resolve = async () => {
      event.cookies.get('codex-sidebar-fold');
      return page();
    };

    await frontCopyHook({ event, resolve });
    await settle();

    expect(cache.put).not.toHaveBeenCalled();
  });

  it('keeps a page whose cookie reads all found nothing', async () => {
    const { event, cache, settle } = fakeEvent();
    const resolve = async () => {
      event.cookies.get('codex-sidebar-fold');
      return page();
    };

    await frontCopyHook({ event, resolve });
    await settle();

    expect(cache.put).toHaveBeenCalledTimes(1);
  });

  it('never makes a copy from a campaign query, though it serves one', async () => {
    const { event, cache, settle } = fakeEvent({ url: `${ORG}/?utm_source=x` });

    await frontCopyHook({ event, resolve: async () => page() });
    await settle();
    expect(cache.put).not.toHaveBeenCalled();

    cache.store.set(KEY, keptCopy());
    const resolve = vi.fn(async () => page());
    await frontCopyHook({ event, resolve });
    expect(resolve).not.toHaveBeenCalled();
  });

  it('draws the page when the cache cannot be read', async () => {
    const { event, cache } = fakeEvent();
    cache.match.mockRejectedValueOnce(new Error('cache down'));
    const resolve = vi.fn(async () => page());

    const res = await frontCopyHook({ event, resolve });

    expect(resolve).toHaveBeenCalledTimes(1);
    expect(await res.text()).toBe(PAGE);
  });
});
