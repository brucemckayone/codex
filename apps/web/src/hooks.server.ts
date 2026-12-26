/**
 * Server-side hooks for session validation and security
 *
 * Runs on every request to:
 * 1. Terminate junk reserved hosts (cdn*, preview, …) with a cached 404
 * 2. Serve public CDN assets that the wildcard route shadows off R2
 * 3. Refuse a POST naming a form action no page can have (?/default,
 *    ?/valueOf, …) with a 404, before any session work
 * 3a. Send a signed-out visitor an org's kept Front, or keep the page drawn
 *    for one ($lib/server/front-copy)
 * 4. Generate request ID for tracing and validate session with Auth Worker
 * 5. Apply security headers
 * 6. Handle global errors
 */

import { APP_SUBDOMAINS, CACHE_PRESETS, COOKIES } from '@codex/constants';
import type {
  Handle,
  HandleServerError,
  HandleValidationError,
} from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { nanoid } from 'nanoid';
import { dev } from '$app/environment';
import { logger } from '$lib/observability';
import { createServerApi } from '$lib/server/api';
import { isPublicCdnHost, tryServeCdnAsset } from '$lib/server/cdn-proxy';
import {
  clientErrorBody,
  logRefusedRemoteInput,
  logUnhandledError,
} from '$lib/server/error-log-context';
import {
  isNativeFormSubmit,
  namedFormAction,
  namesUnservableAction,
} from '$lib/server/form-action';
import { frontCopyHook } from '$lib/server/front-copy';
import { headPreloadsHook } from '$lib/server/head-preloads';
import { movedPortalHook } from '$lib/server/journeys/moved-portal';
import { bringCookies, type WhoIsHere } from '$lib/server/session-cookies';
import { validationErrorFor } from '$lib/server/validation-error';
import { getSubdomainContext } from '$lib/utils/subdomain';

/**
 * Is this hostname a frontend alias of THIS worker? `codex` and `creators`
 * (plus their `-staging` / preview variants) are reserved, but they sit on
 * dedicated (non-wildcard) routes in `apps/web/wrangler.jsonc` that point at
 * this same worker — the reroute hook serves them real pages. The junk-host
 * filter below must never intercept them.
 */
function isAppFrontendHost(hostname: string): boolean {
  const firstLabel = hostname.split('.')[0];
  return APP_SUBDOMAINS.some(
    (app) => firstLabel === app || firstLabel.startsWith(`${app}-`)
  );
}

/**
 * Reserved labels this worker serves real pages for — the exhaust list that
 * keeps the junk filter below off live product surface. Every entry is a
 * verified-live hostname, not a hypothetical:
 * - `app` / `platform` — the platform frontends (the "Platform frontends"
 *   group in `STATIC_RESERVED_SUBDOMAINS`). `app` is additionally whitelisted
 *   as a PRODUCTION checkout-redirect domain (`ALLOWED_REDIRECT_DOMAINS` in
 *   packages/validation/src/schemas/purchase.ts): Stripe sends paying
 *   customers back to `app.*` success URLs, so a day-cached constant 404
 *   here would break a live payment flow.
 * - `staging` — the staging apex (staging.revelations.studio).
 * - `local` — the Cloudflare tunnel apex (local.revelations.studio).
 */
const SERVED_RESERVED_SUBDOMAINS = new Set([
  'app',
  'platform',
  'staging',
  'local',
]);

/**
 * Pure decision for the junk-host hook: should this hostname be terminated
 * with a bare 404 before any SvelteKit work happens?
 *
 * True ONLY for reserved infrastructure subdomains that nothing in this app
 * serves — scanner traffic to `cdn`, `cdn-dev`, `cdn-resources*`, `cdn-media*`,
 * `preview`, `api`, … which otherwise burns a full SSR pass (session
 * validation, reroute, rendered 404 page) on the account's most expensive
 * worker. Everything else keeps its exact current path:
 * - apex / www / unknown hosts → platform context, never reserved;
 * - `creators` → creator context, never reserved;
 * - organization slugs (incl. unknown ones — they NEED the DB resolution to
 *   produce the normal org 404 page, never 404 them here);
 * - public CDN hosts `cdn-assets*` / `cdn-platform*` → served from R2 by
 *   cdnAssetHook, which runs right after this hook;
 * - frontend aliases of this worker (`codex*`, `creators*`) → dedicated
 *   routes above;
 * - the reserved labels this worker actually serves →
 *   SERVED_RESERVED_SUBDOMAINS.
 */
export function shouldShortCircuitHost(hostname: string): boolean {
  const context = getSubdomainContext(hostname);
  if (context.type !== 'reserved') return false;
  if (isPublicCdnHost(hostname)) return false;
  if (isAppFrontendHost(hostname)) return false;
  return !SERVED_RESERVED_SUBDOMAINS.has(context.subdomain);
}

/**
 * Junk-host short-circuit hook (measured 2026-08-31).
 *
 * Requests to reserved-but-unmatched subdomains used to fall through the whole
 * pipeline and render a full 404 page — 406 of 599 cdn* requests/24h were
 * 404s. This hook answers them at the edge with a constant 404 and a day-long
 * edge cache window, so repeat probes never re-invoke the worker.
 *
 * `cdn-resources*` / `cdn-media*` landing here is the private-bucket security
 * control WORKING (see cdn-proxy.ts header) — same 404 verdict, now cheap.
 * Do not try to serve them.
 *
 * Like cdnAssetHook, this response deliberately carries no session validation
 * and no app security headers: there is no user, no page, and the body is a
 * constant.
 */
export const junkHostHook: Handle = async ({ event, resolve }) => {
  if (!shouldShortCircuitHost(event.url.hostname)) return resolve(event);

  const response = new Response('Not Found', {
    status: 404,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      // `CACHE_PRESETS.asset` — the existing public window (24h edge), the
      // same preset cdnAssetHook's responses carry. A hand-written
      // `public, max-age=86400, s-maxage=86400` is off-vocabulary and fails
      // check-data-access-contract (RULE 3, no waivers by design).
      'cache-control': CACHE_PRESETS.asset,
    },
  });

  // NO CACHE-API WRITE HERE, deliberately — one was removed on 2026-09-08.
  // It did `caches.open('junk-host-404')` then `put(request, response.clone())`
  // on every GET, and NOTHING EVER READ IT BACK: that was the only Cache API
  // call in all of apps/web, and there is no `cache.match` anywhere. So it was
  // write-only, and because it was AWAITED it added its own latency to the very
  // response it existed to make cheap.
  //
  // Not worth reinstating with a matching read either. The body is the constant
  // below — building it is cheaper than a cache lookup, and the cost this hook
  // exists to avoid (the worker invocation) is already paid before any hook can
  // run. Edge caching for these belongs in a zone Cache Rule, not worker code.
  return response;
};

/**
 * Public CDN asset hook (WP-2 · Codex-fc5oh.2)
 *
 * The production `*.revelations.studio/*` worker route shadows the R2 custom
 * domains cdn-assets / cdn-platform (worker routes win over R2 custom domains).
 * This hook serves those public assets straight from the bound R2 bucket so
 * thumbnails/logos/branding resolve instead of 500ing in SvelteKit.
 *
 * Runs right after the junk-host filter and short-circuits — a public asset
 * must never trigger session validation or carry app security headers. See
 * cdn-proxy.ts for why only the public buckets are handled here.
 */
const cdnAssetHook: Handle = async ({ event, resolve }) => {
  const response = await tryServeCdnAsset(event);
  return response ?? resolve(event);
};

/**
 * Refuses a POST naming a form action no page can have (Codex-osuqt): Kit's
 * reserved `default`, or an `Object.prototype` member such as `?/valueOf`
 * (`namesUnservableAction`). Most of those threw inside SvelteKit, a tracked
 * 500 any client could cause. Refused here with a 404 before Kit dispatches
 * it, so no error-log rule has to guess which 500s were these.
 *
 * A `use:enhance` submit gets an ActionResult-shaped JSON body, which Kit's
 * `deserialize` can read; a native submit gets plain text. Logged as a
 * warning naming the action, which is one of a closed set, never the client's
 * own text. Like junkHostHook, the response carries no app security headers
 * or request id on purpose: the body is a constant and there is no page. Runs
 * before the session hook, so a refused probe costs no session lookup.
 */
export const unservableActionHook: Handle = async ({ event, resolve }) => {
  if (!namesUnservableAction(event.request)) return resolve(event);

  logger.warn('Form action refused before dispatch', {
    host: event.url.host,
    url: event.url.pathname,
    method: event.request.method,
    refusedAction: namedFormAction(event.request),
  });
  if (isNativeFormSubmit(event.request)) {
    return new Response('Not Found', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }
  return Response.json(
    { type: 'error', error: { message: 'Not Found', code: 'NOT_FOUND' } },
    { status: 404 }
  );
};

/**
 * Session validation hook
 * Runs on every request, validates session with Auth Worker
 */
const sessionHook: Handle = async ({ event, resolve }) => {
  // Generate request ID for tracing
  event.locals.requestId = nanoid(10);

  // Extract session cookie
  const sessionCookie = event.cookies.get(COOKIES.SESSION_NAME);
  let here: WhoIsHere = null;

  if (sessionCookie) {
    try {
      // Use modern API helper with cookies for type safety
      const api = createServerApi(event.platform, event.cookies);
      const timer = logger.startTimer('session-validation', { threshold: 500 });
      const data = await api.auth.getSession();
      timer.end({ path: event.url.pathname });

      // BetterAuth returns { user, session } on success, or null when
      // the session cookie is invalid/expired (still HTTP 200)
      event.locals.user = data?.user ?? null;
      event.locals.session = data?.session ?? null;
      event.locals.userId = data?.user?.id ?? null;
      here = data?.user
        ? { userId: data.user.id, session: data.session }
        : null;
    } catch (error) {
      // Auth worker unavailable - log and treat as unauthenticated
      logger.error('Session validation failed', {
        requestId: event.locals.requestId,
        error: error instanceof Error ? error.message : String(error),
      });
      event.locals.user = null;
      event.locals.session = null;
      event.locals.userId = null;
      here = undefined;
    }
  } else {
    event.locals.user = null;
    event.locals.session = null;
    event.locals.userId = null;
  }

  const response = await resolve(event);
  bringCookies(event, here, response);
  return response;
};

/**
 * Security headers hook
 * Applies security headers to all responses
 */
const securityHook: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);

  // Add security headers
  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Take ownership of Permissions-Policy so platform/edge defaults (Cloudflare's
  // auto-injected `browsing-topics=()`) don't leak into the response and trigger
  // "Unrecognized feature" warnings in browsers without Topics API. Mirrors the
  // value `packages/security` emits for workers.
  response.headers.set(
    'Permissions-Policy',
    'geolocation=(), microphone=(), camera=(), payment=()'
  );
  response.headers.set('X-Request-Id', event.locals.requestId);

  // A remote function's response is never stored (Codex-877bi). Kit marks
  // only a remote call's ERROR `no-store`, and a remote function cannot set a
  // header itself (`setHeaders` throws inside one), so a successful call, such
  // as a signed stream URL whose token outlives a refund, went out with no
  // Cache-Control. Every remote function here answers one viewer, and a
  // response with no validators is never reused: this only keeps it off disk.
  if (event.isRemoteRequest) {
    response.headers.set('Cache-Control', CACHE_PRESETS.fresh);
  }

  // HSTS: 2-year max-age + subdomains. Production-only — pinning HTTPS on
  // a developer's browser via lvh.me would block local HTTP dev, and
  // preview/staging deploys without zone-level HSTS get worker-level
  // protection from this header.
  if (!dev) {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=63072000; includeSubDomains'
    );
  }

  return response;
};

/**
 * Dev-only: rewrite CDN URLs for LAN access via nip.io
 *
 * API workers return CDN URLs as http://localhost:4100/... (via R2_PUBLIC_URL_BASE).
 * When accessing the app from a mobile device over LAN using nip.io DNS,
 * "localhost" on the phone points to the phone itself. This hook rewrites
 * those URLs to use the nip.io hostname so the mobile browser reaches dev-cdn.
 */
const cdnRewriteHook: Handle = async ({ event, resolve }) => {
  if (!dev) return resolve(event);

  const host = event.url.hostname;
  if (!host.endsWith('nip.io')) return resolve(event);

  const ipMatch = host.match(/(\d+\.\d+\.\d+\.\d+)\.nip\.io$/);
  if (!ipMatch) return resolve(event);

  const from = 'localhost:4100';
  const to = `${ipMatch[1]}.nip.io:4100`;

  const response = await resolve(event, {
    transformPageChunk: ({ html }) => html.replaceAll(from, to),
  });

  // transformPageChunk covers HTML; intercept JSON for __data.json & remote functions
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('text/html')) return response;

  if (contentType.includes('application/json')) {
    const body = await response.text();
    if (!body.includes(from)) return new Response(body, response);
    return new Response(body.replaceAll(from, to), {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  }

  return response;
};

/**
 * Combine hooks in sequence
 *
 * headPreloadsHook MUST be first ($lib/server/head-preloads, Codex-4mxee.10.19):
 * sequence() lets the OUTERMOST `preload` win and never calls an inner one,
 * so any hook ahead of it that passed `preload` would put the page's whole
 * script list back in the Link header. It does nothing before `resolve`.
 *
 * junkHostHook MUST stay the first hook that does any work: it is the cheap
 * terminator for reserved-junk hosts, and it defers (returns resolve(...))
 * for exactly the hosts the hooks behind it serve — cdnAssetHook's public CDN
 * hosts above all.
 *
 * movedPortalHook answers with a redirect of its own, so it stays inside
 * sessionHook and securityHook, which put their cookies and headers on it.
 */
export const handle = sequence(
  headPreloadsHook,
  junkHostHook,
  cdnAssetHook,
  unservableActionHook,
  // The Front's kept copy (Codex-4mxee.13.4): after the cheap refusals and
  // before the session step, so a hit costs one cache lookup and nothing else.
  frontCopyHook,
  sessionHook,
  securityHook,
  movedPortalHook,
  cdnRewriteHook
);

/**
 * Global error handler. Logs with request context (`logUnhandledError`):
 * SvelteKit refusing the request is a warning, anything else is tracked.
 */
export const handleError: HandleServerError = async ({
  error,
  event,
  status,
  message,
}) => {
  logUnhandledError(error, event, status);

  const clientError = clientErrorBody(status, message);
  if (clientError) return clientError;

  // At 500 and above: in dev mode, expose the real error message for debugging
  // (production keeps the sanitised "unexpected error" message to avoid leaking
  // internals). Below 500, the body is SvelteKit's own message in both.
  if (dev) {
    const msg = error instanceof Error ? error.message : String(error);
    return { message: msg, code: 'INTERNAL_ERROR' };
  }

  return {
    message: 'An unexpected error occurred',
    code: 'INTERNAL_ERROR',
  };
};

/**
 * A remote function's input failed its schema: say which part and why, not
 * SvelteKit's bare "Bad Request" (see `validationErrorFor`), and log it, since
 * this refusal never reaches `handleError`.
 */
export const handleValidationError: HandleValidationError = ({
  issues,
  event,
}) => {
  logRefusedRemoteInput(issues, event);
  return validationErrorFor(issues);
};
