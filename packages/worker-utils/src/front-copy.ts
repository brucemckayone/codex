/**
 * The Front's kept copy, the write side (Codex-4mxee.13.2, .13.3).
 *
 * apps/web keeps one copy of each org's Front for visitors who are not signed
 * in, under the org's own address with {@link FRONT_COPY_PATH}, for 15
 * minutes (`CACHE_PRESETS.front`). A write that changes what the Front shows
 * drops that copy in every data centre with one purge by URL, and the next
 * visit there draws a new one.
 *
 * ONE OWNER. organization-api purges: it holds the zone's purge token and
 * resolves the slug from the org id itself ({@link purgeOrgFront}). Every
 * other worker asks it over the worker HMAC with the org id alone
 * ({@link requestFrontPurge}), as content-api asks media-api to transcode.
 *
 * TWICE. A KV read in another region can give the old value for up to a
 * minute after a write, so a visit there can draw a copy from the old data
 * after the first purge has gone. organization-api purges again
 * {@link FRONT_PURGE_AGAIN_MS} after the write (the owner, 2026-12-17: "Clear
 * it again a minute later"), from a Durable Object alarm, `FrontPurgeLater`:
 * `waitUntil` lasts at most 30 s after the response.
 *
 * A purge follows a write that has already happened, so nothing here throws
 * or fails that write. A purge that does not land leaves the old page for at
 * most the copy's 15 minutes, only for people who are not signed in, and is
 * logged once at error.
 */

import { CdnCachePurger } from '@codex/cloudflare-clients';
import { FRONT_COPY_ENVIRONMENTS, FRONT_COPY_PATH } from '@codex/constants';
import { createDbClient, eq, messageForLog, schema } from '@codex/database';
import { ObservabilityClient } from '@codex/observability';
import { workerFetch } from '@codex/security';
import type { Bindings } from '@codex/shared-types';
import {
  buildOrgUrlFromEnv,
  buildServiceUrl,
  type EnvName,
  isEnvName,
} from '@codex/urls';
import type { MemberCacheCtx } from './cache-fanout';

/** organization-api's purge route, as its mount and every caller write it. */
export const FRONT_PURGE_ROUTE = '/internal/organizations/:id/front/purge';

/** {@link FRONT_PURGE_ROUTE} for one org. */
export function frontPurgePath(orgId: string): string {
  return FRONT_PURGE_ROUTE.replace(':id', encodeURIComponent(orgId));
}

/**
 * The waits between tries: three tries, 1 s then 4 s apart. With the
 * purger's 5 s timeout a purge that never lands is given up within 20 s,
 * inside the 30 s `waitUntil` allows after the response.
 */
export const FRONT_PURGE_WAITS_MS = [1_000, 4_000] as const;

/**
 * When the second purge runs, after the last write: 65 s. Cloudflare KV is
 * eventually consistent, and a read in another region can return the old
 * value for up to 60 s; by 65 s every region reads the write, so a copy
 * drawn in between is dropped and the next visit draws from the new data.
 */
export const FRONT_PURGE_AGAIN_MS = 65_000;

/** FrontPurgeLater's one route: hold these addresses, purge them again later. */
export const FRONT_PURGE_LATER_PATH = '/schedule';

/**
 * The most addresses FrontPurgeLater holds for one org: the purger's own cap
 * for one request (`purgeUrls`, 30). A burst of renames keeps the newest.
 */
export const FRONT_PURGE_LATER_MAX_URLS = 30;

/** What FrontPurgeLater holds for one org until its alarm. */
export interface HeldFrontPurge {
  orgId: string;
  urls: string[];
}

/** A body FrontPurgeLater takes: an org id and 1 to 30 http(s) addresses. */
export function isHeldFrontPurge(value: unknown): value is HeldFrontPurge {
  if (typeof value !== 'object' || value === null) return false;
  const { orgId, urls } = value as { orgId?: unknown; urls?: unknown };
  return (
    typeof orgId === 'string' &&
    orgId.length > 0 &&
    Array.isArray(urls) &&
    urls.length > 0 &&
    urls.length <= FRONT_PURGE_LATER_MAX_URLS &&
    urls.every((url) => typeof url === 'string' && /^https?:\/\//.test(url))
  );
}

/** The key a copy is kept under: the org's own address, at the copy path. */
export function frontCopyUrl(environment: EnvName, slug: string): string {
  return buildOrgUrlFromEnv(environment, slug, FRONT_COPY_PATH);
}

type FrontPurger = Pick<CdnCachePurger, 'purgeUrls'>;

export interface FrontPurgeRun {
  orgId: string;
  /** Every address to drop, in one request: the org's, and its old one on a rename. */
  urls: readonly string[];
  purger: FrontPurger;
  obs: ObservabilityClient;
  /** Test seam; a timer otherwise. */
  sleep?: (ms: number) => Promise<void>;
  /** The second purge (FrontPurgeLater's alarm), so its failure says so. */
  again?: boolean;
}

/**
 * A failure another try may cure: a timeout or a network failure (no
 * status), a 429 or a 5xx. Never a refused token (401, 403) or any other
 * refusal, which every later try would meet too.
 */
function triesAgain(status: number | undefined): boolean {
  return status === undefined || status === 429 || status >= 500;
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Purge the copies by URL, trying again as {@link FRONT_PURGE_WAITS_MS}
 * says, then log one error naming the org, the tries, the last status and
 * Cloudflare's error codes. The token is never in what is logged: it lives
 * only in the purger's request header. Never throws.
 */
export async function runFrontPurge(
  run: FrontPurgeRun
): Promise<{ purged: boolean; tries: number }> {
  const sleep = run.sleep ?? wait;
  let tries = 0;
  for (;;) {
    tries += 1;
    const result = await run.purger.purgeUrls(run.urls);
    if (result.ok) return { purged: true, tries };
    const last = tries > FRONT_PURGE_WAITS_MS.length;
    if (last || !triesAgain(result.status)) {
      run.obs.error('front copy: purge failed', {
        orgId: run.orgId,
        tries,
        status: result.status,
        codes: result.codes,
        reason: result.reason,
        ...(run.again ? { again: true } : {}),
      });
      return { purged: false, tries };
    }
    await sleep(FRONT_PURGE_WAITS_MS[tries - 1] ?? 0);
  }
}

/** The environment, when its web worker keeps copies of the Front. */
function keptIn(env: Bindings): EnvName | undefined {
  const environment = env.ENVIRONMENT;
  return environment &&
    isEnvName(environment) &&
    FRONT_COPY_ENVIRONMENTS.includes(environment)
    ? environment
    : undefined;
}

/** The zone's purger, when the owner has set its id and token. */
function purgerFrom(env: Bindings): FrontPurger | undefined {
  return env.CF_ZONE_ID && env.CF_API_TOKEN
    ? new CdnCachePurger({ zoneId: env.CF_ZONE_ID, apiToken: env.CF_API_TOKEN })
    : undefined;
}

function loggerFor(env: Bindings, obs: ObservabilityClient | undefined) {
  return obs ?? new ObservabilityClient('front-copy', env.ENVIRONMENT);
}

/**
 * Something the purge cannot do without, missing: loud where a copy is
 * really kept (production), quiet everywhere else, where no token is set.
 */
function missing(
  env: Bindings,
  obs: ObservabilityClient,
  message: string,
  orgId: string
): void {
  if (env.ENVIRONMENT === 'production') obs.error(message, { orgId });
  else obs.debug(message, { orgId });
}

export interface PurgeOrgFrontOptions {
  /**
   * The slugs whose copies to drop, when the caller holds them: a rename
   * passes the new slug and the old, so both addresses are purged in one
   * request and no slug is read. Otherwise the slug is read from the org id.
   */
  slugs?: readonly string[];
  /** Test seam; built from `CF_ZONE_ID` and `CF_API_TOKEN` otherwise. */
  purger?: FrontPurger;
  /** Test seam for the waits between tries. */
  sleep?: (ms: number) => Promise<void>;
}

/**
 * organization-api's purge of an org's copy, after a write that changes its
 * Front: a brand or Front save, someone joining or leaving, an ownership
 * change, the org's own edit, a tier write, or a caller's request over
 * {@link FRONT_PURGE_ROUTE}. Resolves the slug from the org id (a deleted
 * org's too: its copy must go as well) and runs {@link runFrontPurge} in
 * `waitUntil`, so the write's response never waits on it. In the same
 * `waitUntil` it hands the same addresses to the org's FrontPurgeLater
 * object, which purges them again {@link FRONT_PURGE_AGAIN_MS} later.
 *
 * Only where copies are kept (`FRONT_COPY_ENVIRONMENTS`): a local run or
 * a test purges nothing. Without the zone id or token nothing is sent:
 * logged at error in production, at debug elsewhere. Never throws.
 */
export function purgeOrgFront(
  ctx: MemberCacheCtx,
  orgId: string,
  obs: ObservabilityClient | undefined,
  options: PurgeOrgFrontOptions = {}
): void {
  const env = ctx.env;
  const environment = keptIn(env);
  if (!environment) return;
  const log = loggerFor(env, obs);
  const purger = options.purger ?? purgerFrom(env);
  if (!purger) {
    missing(env, log, 'front copy: purge not configured', orgId);
    return;
  }
  const purge = async () => {
    const slugs = options.slugs ?? (await slugOf(env, orgId));
    const urls = [...new Set(slugs)].map((slug) =>
      frontCopyUrl(environment, slug)
    );
    if (urls.length === 0) return;
    await Promise.all([
      runFrontPurge({
        orgId,
        urls,
        purger,
        obs: log,
        sleep: options.sleep,
      }),
      purgeAgainLater(env, { orgId, urls }, log),
    ]);
  };
  ctx.executionCtx.waitUntil(
    purge().catch((error: unknown) => {
      log.error('front copy: purge failed', {
        orgId,
        tries: 0,
        error: messageForLog(error),
      });
    })
  );
}

/**
 * Hand the addresses to the org's FrontPurgeLater object (one per org id),
 * which purges them again {@link FRONT_PURGE_AGAIN_MS} after this, the last
 * write. Never throws: without the binding it is `missing`, and a refusal or
 * a failure is logged at error. The first purge runs either way.
 */
async function purgeAgainLater(
  env: Bindings,
  held: HeldFrontPurge,
  log: ObservabilityClient
): Promise<void> {
  const namespace = env.FRONT_PURGE_LATER;
  if (!namespace) {
    missing(env, log, 'front copy: second purge not configured', held.orgId);
    return;
  }
  try {
    const stub = namespace.get(namespace.idFromName(held.orgId));
    // A stub routes on the path alone; the host is never resolved.
    const response = await stub.fetch(
      `https://front-purge-later.internal${FRONT_PURGE_LATER_PATH}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(held),
      }
    );
    if (!response.ok) {
      log.error('front copy: second purge not scheduled', {
        orgId: held.orgId,
        status: response.status,
      });
    }
  } catch (error: unknown) {
    log.error('front copy: second purge not scheduled', {
      orgId: held.orgId,
      error: messageForLog(error),
    });
  }
}

export interface PurgeFrontAgainOptions {
  /** Test seam; built from `CF_ZONE_ID` and `CF_API_TOKEN` otherwise. */
  purger?: FrontPurger;
  /** Test seam for the waits between tries. */
  sleep?: (ms: number) => Promise<void>;
  obs?: ObservabilityClient;
}

/**
 * FrontPurgeLater's alarm: purge what it holds once more, with the same
 * tries as the first ({@link runFrontPurge}). Without the zone id or token
 * nothing is sent (`missing`). Never throws.
 */
export async function purgeFrontAgain(
  env: Bindings,
  held: HeldFrontPurge,
  options: PurgeFrontAgainOptions = {}
): Promise<{ purged: boolean; tries: number }> {
  const log = loggerFor(env, options.obs);
  const purger = options.purger ?? purgerFrom(env);
  if (!purger) {
    missing(env, log, 'front copy: purge not configured', held.orgId);
    return { purged: false, tries: 0 };
  }
  return runFrontPurge({
    orgId: held.orgId,
    urls: held.urls,
    purger,
    obs: log,
    sleep: options.sleep,
    again: true,
  });
}

/** The org's slug, deleted or not; none for an id the database lacks. */
async function slugOf(env: Bindings, orgId: string): Promise<string[]> {
  const org = await createDbClient(env).query.organizations.findFirst({
    where: eq(schema.organizations.id, orgId),
    columns: { slug: true },
  });
  return org?.slug ? [org.slug] : [];
}

/**
 * Ask organization-api to purge an org's copy, from any other worker: one
 * signed POST to {@link FRONT_PURGE_ROUTE} with the org id alone, in
 * `waitUntil`. organization-api answers at once and purges after, so a
 * refusal or an unreachable worker is all this can see; each is logged at
 * error, never thrown. No org id asks nothing.
 *
 * A bulk write asks once per org: its fan-out (`afterBulkChange`) calls the
 * shared bumps once for each org it touched. Only where copies are kept
 * (`FRONT_COPY_ENVIRONMENTS`): a local run or a test asks nothing, so no
 * write there makes a call to organization-api for a copy nobody keeps.
 */
export function requestFrontPurge(
  ctx: MemberCacheCtx,
  orgId: string | null | undefined,
  obs: ObservabilityClient | undefined
): void {
  if (!orgId) return;
  const env = ctx.env;
  if (!keptIn(env)) return;
  const log = loggerFor(env, obs);
  const secret = env.WORKER_SHARED_SECRET;
  if (!secret) {
    missing(env, log, 'front copy: purge not asked, no worker secret', orgId);
    return;
  }
  const ask = async () => {
    const response = await workerFetch(
      `${buildServiceUrl('org', env)}${frontPurgePath(orgId)}`,
      {
        method: 'POST',
        body: '{}',
        // organization-api answers before it purges; a hung hop must not
        // hold this worker's background time.
        signal: AbortSignal.timeout(5_000),
      },
      secret
    );
    if (!response.ok) {
      log.error('front copy: purge refused by organization-api', {
        orgId,
        status: response.status,
      });
    }
  };
  ctx.executionCtx.waitUntil(
    ask().catch((error: unknown) => {
      log.error('front copy: organization-api unreachable', {
        orgId,
        error: messageForLog(error),
      });
    })
  );
}
