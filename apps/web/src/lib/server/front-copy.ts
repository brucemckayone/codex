/**
 * The Front's kept copy, the read side (Codex-4mxee.13.1, .13.4).
 *
 * One copy of each org's Front, for everyone who is not signed in, in each
 * data centre's cache under one fixed key: the org's own address with
 * `FRONT_COPY_PATH`, a path no route serves. A visit that finds it is sent the
 * copy and nothing else runs: no session lookup, no worker call, no drawing.
 * A visit that misses is drawn and streamed as always, and its page is kept
 * afterwards when it is whole.
 *
 * WHAT IS KEPT. Only the page of a GET of `/` on an org's address with no
 * session cookie and no query, drawn with a 200 as HTML, when nothing set a
 * cookie, no cookie the page read had a value, and no read that failed and
 * fell back to an empty value marked the request ({@link markNotKept}). The
 * marks are final only when the body has streamed to its end (Kit closes a
 * streamed body after every promise the loads returned has settled), so the
 * body is split in two: one half goes to the browser as it is drawn, the
 * other is read to its end in `waitUntil` and kept only then.
 *
 * WHAT IS SENT. Every response a browser gets from here stays private: a hit
 * goes out `CACHE_PRESETS.private` with a new request id, a miss goes out as
 * the page drew it. Only the stored copy carries `CACHE_PRESETS.front`, 15
 * minutes at the edge, tagged `front` so one purge by tag clears every org's.
 * A copy from an older build counts as a miss: a deploy removes the old
 * build's scripts. A query of utm_ tags and click ids alone may be sent a
 * copy, never make one.
 *
 * WHAT CLEARS IT. Every write that changes what the Front shows purges the
 * org's key by URL (organization-api, `purgeOrgFront` in worker-utils).
 *
 * WHERE. Only where a purge can reach the copy (`FRONT_COPY_ENVIRONMENTS`):
 * a local run and the test environment keep nothing, so a write there is seen
 * at once.
 */

import {
  CACHE_PRESETS,
  COOKIES,
  FRONT_COPY_ENVIRONMENTS,
  FRONT_COPY_PATH,
} from '@codex/constants';
import type { Cookies, Handle, RequestEvent } from '@sveltejs/kit';
import { nanoid } from 'nanoid';
import { version } from '$app/environment';
import { logger } from '$lib/observability';
import { getSubdomainContext } from '$lib/utils/subdomain';

/** The header a kept copy carries naming the build that drew it. */
export const FRONT_BUILD_HEADER = 'x-front-build';

/** The tag every copy is kept under: one purge by tag clears them all. */
export const FRONT_CACHE_TAG = 'front';

/** Click ids an ad or a share link adds; with utm_ tags, served, never kept. */
const CLICK_IDS = new Set([
  'gclid',
  'gbraid',
  'wbraid',
  'dclid',
  'fbclid',
  'msclkid',
  'ttclid',
  'twclid',
  'li_fat_id',
  'yclid',
  'igshid',
]);

/**
 * Mark this request's page as not to be kept: a read failed and its part
 * fell back to an empty value, so the page is not whole. `why` names the part
 * for a reader of the code; nothing logs it.
 */
export function markNotKept(locals: App.Locals, why: string): void {
  if (locals.notKept) locals.notKept.push(why);
  else locals.notKept = [why];
}

/** What the edge step may do for this request: serve a copy, and keep one. */
interface CopyPlan {
  key: Request;
  /** A copy may be made from this request (no query at all). */
  keep: boolean;
}

/**
 * The plan for this request, or null when it is drawn live and never kept:
 * anything but a GET of an org's `/` with no session cookie, outside the
 * environments that keep copies, or with a query other than campaign tags.
 */
export function copyPlan(event: RequestEvent): CopyPlan | null {
  const environment = event.platform?.env?.ENVIRONMENT;
  if (!environment || !FRONT_COPY_ENVIRONMENTS.includes(environment)) {
    return null;
  }
  if (event.request.method !== 'GET') return null;
  if (event.isDataRequest || event.isRemoteRequest) return null;
  if (event.url.pathname !== '/') return null;
  if (getSubdomainContext(event.url.hostname).type !== 'organization') {
    return null;
  }
  if (event.cookies.get(COOKIES.SESSION_NAME)) return null;
  const params = [...event.url.searchParams.keys()];
  if (!params.every((name) => name.startsWith('utm_') || CLICK_IDS.has(name))) {
    return null;
  }
  return {
    key: new Request(`${event.url.origin}${FRONT_COPY_PATH}`),
    keep: params.length === 0,
  };
}

/** A kept copy, sent to this browser: private, with this request's own id. */
function sendCopy(copy: Response): Response {
  const headers = new Headers(copy.headers);
  headers.set('cache-control', CACHE_PRESETS.private);
  headers.set('x-request-id', nanoid(10));
  headers.delete(FRONT_BUILD_HEADER);
  headers.delete('cache-tag');
  return new Response(copy.body, { status: copy.status, headers });
}

/**
 * Watch the page's cookie reads: any read that finds a value makes the page
 * one person's (a remembered fold, a last kind), so it is not kept. Returns
 * whether one did.
 */
function watchCookieReads(cookies: Cookies): () => boolean {
  const get = cookies.get.bind(cookies);
  const getAll = cookies.getAll.bind(cookies);
  let read = false;
  cookies.get = (name, opts) => {
    const value = get(name, opts);
    if (value !== undefined) read = true;
    return value;
  };
  cookies.getAll = (opts) => {
    const all = getAll(opts);
    if (all.length > 0) read = true;
    return all;
  };
  return () => read;
}

function keepable(response: Response): boolean {
  return (
    response.status === 200 &&
    response.body !== null &&
    (response.headers.get('content-type') ?? '').includes('text/html') &&
    !response.headers.has('set-cookie')
  );
}

/**
 * Read the second half of the page to its end, then keep it when nothing was
 * marked, no cookie was read: only then is it whole and everyone's.
 */
async function keepWhenWhole(
  cache: Cache,
  key: Request,
  body: ReadableStream<Uint8Array>,
  drawn: Response,
  event: RequestEvent,
  cookieRead: () => boolean
): Promise<void> {
  const bytes = await new Response(body).arrayBuffer();
  if (event.locals.notKept?.length || cookieRead()) return;
  const headers = new Headers(drawn.headers);
  headers.set('cache-control', CACHE_PRESETS.front);
  headers.set('cache-tag', FRONT_CACHE_TAG);
  headers.set(FRONT_BUILD_HEADER, version);
  await cache.put(key, new Response(bytes, { status: 200, headers }));
}

/**
 * The edge step: in the server hooks after the cheap refusals and before the
 * session step, so a hit costs one cache lookup and nothing else. A cache
 * that fails (to look up or to keep) costs only the copy: the page is drawn.
 */
export const frontCopyHook: Handle = async ({ event, resolve }) => {
  const plan = copyPlan(event);
  const platform = event.platform;
  const cache = platform?.caches?.default;
  if (!plan || !platform || !cache) return resolve(event);

  const copy = await cache.match(plan.key).catch((error: unknown) => {
    logger.warn('Front copy: lookup failed, drawing the page', {
      host: event.url.host,
      error: error instanceof Error ? error.message : String(error),
    });
    return undefined;
  });
  if (
    copy &&
    copy.status === 200 &&
    copy.headers.get(FRONT_BUILD_HEADER) === version
  ) {
    return sendCopy(copy);
  }
  if (!plan.keep) return resolve(event);

  const cookieRead = watchCookieReads(event.cookies);
  const drawn = await resolve(event);
  if (!keepable(drawn) || !drawn.body) return drawn;

  const [toBrowser, toCopy] = drawn.body.tee();
  platform.context.waitUntil(
    keepWhenWhole(cache, plan.key, toCopy, drawn, event, cookieRead).catch(
      (error: unknown) => {
        // Not kept: the next visit draws the page again.
        logger.warn('Front copy: not kept', {
          host: event.url.host,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    )
  );
  return new Response(toBrowser, {
    status: drawn.status,
    statusText: drawn.statusText,
    headers: drawn.headers,
  });
};
