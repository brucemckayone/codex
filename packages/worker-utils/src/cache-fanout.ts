/**
 * Cache-fanout helpers that need access to `@codex/database`.
 *
 * R14 (denoise iter-011): cache-fanout helpers MUST live in `@codex/cache`
 * or `@codex/worker-utils` — they MUST NOT be inlined as route helpers.
 *
 * `invalidateOrgSlugCache` lives here (rather than in `@codex/cache`) because
 * it resolves `orgId → slug` via Drizzle. Keeping the DB-touching helper out
 * of `@codex/cache` preserves cache's "thin foundation over KV" charter; the
 * KV-only sibling `invalidateUserLibrary` stays in `@codex/cache`.
 *
 * The membership fan-out (`invalidateMemberCaches` and its parts) lives
 * here too (Codex-2hxff.44): organization-api's member and ownership routes
 * and admin-api's support owner reassign all bust the same caches, and the
 * admin copy, re-typed inline, had drifted (no org-slug bust, a silent catch).
 */

import {
  CacheType,
  type InvalidationLogger,
  invalidateOrgPublicCaches,
  invalidateUserLibrary,
  VersionedCache,
  type WaitUntilFn,
} from '@codex/cache';
import type { Database } from '@codex/database';
import { and, createDbClient, eq, isNull, schema } from '@codex/database';
import { ObservabilityClient } from '@codex/observability';
import type {
  Bindings,
  CourseOfferCache,
  SharedCourseOffer,
} from '@codex/shared-types';
import { requestFrontPurge } from './front-copy';
import { membershipCacheKey } from './procedure/org-helpers';

/**
 * Arguments for {@link invalidateOrgSlugCache}.
 */
export interface InvalidateOrgSlugCacheArgs {
  /** Drizzle client — required so the helper can resolve `orgId → slug`. */
  db: Database;
  /** A pre-built `VersionedCache` keyed against `CACHE_KV`. */
  cache: VersionedCache;
  /** Organization id whose slug-keyed public cache should be invalidated. */
  orgId: string;
  /** Optional logger for fire-and-forget failures. */
  logger?: InvalidationLogger;
}

/**
 * Resolve an organisation slug from `orgId` and invalidate the org's public
 * caches: its config and stats, keyed by the slug, and its creators list,
 * which has its own id (`invalidateOrgPublicCaches`, Codex-kk9nv.9).
 *
 * Returns once the invalidation has completed (or swallowed an error). The
 * caller is responsible for wrapping in `executionCtx.waitUntil(...)` if it
 * does not want to block the response. Internally swallows any error — the
 * slug cache expires via TTL, so a missed bump is non-critical.
 *
 * Replaces two inline call sites (content-api `bumpOrgContentVersion` and
 * organization-api `invalidateOrgSlugCache`) per R14.
 */
export async function invalidateOrgSlugCache(
  args: InvalidateOrgSlugCacheArgs
): Promise<void> {
  const { db, cache, orgId, logger } = args;
  if (!orgId) return;
  try {
    const org = await db.query.organizations.findFirst({
      where: eq(schema.organizations.id, orgId),
      columns: { slug: true },
    });
    if (org?.slug) {
      await invalidateOrgPublicCaches(cache, org.slug);
    }
  } catch (error: unknown) {
    // Non-critical — slug cache expires via TTL.
    logger?.warn('cache: org-slug invalidate failed', {
      orgId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * The slice of a `procedure()` context the membership fan-out needs; a route
 * passes its own `ctx`.
 */
export interface MemberCacheCtx {
  env: Bindings;
  executionCtx: { waitUntil: WaitUntilFn };
}

/**
 * Invalidate the per-user membership cache after a mutation.
 *
 * DELETES THE KEY THE READER ACTUALLY READS. `checkOrganizationMembership()`
 * (./procedure/org-helpers.ts) is a write-through cache with NO VERSION
 * CHECK: it does a bare `kv.get(membershipCacheKey(orgId, userId), 'json')`
 * and returns whatever it finds. It also carries a 60s `expirationTtl` as
 * defence in depth — a bound on residual access if this invalidation ever
 * regresses again, not a substitute for it. Within that window the only
 * thing that dislodges a stale entry is deleting that exact key, which is
 * what this does.
 *
 * WHY NOT `VersionedCache.invalidate()`. It was, from 2d1c065a until
 * c1c3d6c1's `kv.delete` was restored (Codex-rxjwp), and the invalidation was
 * dead for all three member mutations. `VersionedCache.invalidate(id)` does one
 * `kv.put(buildVersionKey(id), …)` — it writes
 * `cache:version:membership:{orgId}:{userId}` and leaves
 * `membership:{orgId}:{userId}` untouched. Nothing reads that version key
 * (there is no membership `CacheType`; the reader is not version-aware), so
 * the bump was a KV write nobody consumed, while a removed member kept their
 * access until the entry was overwritten by some other path.
 *
 * THE KEY IS BUILT BY THE READER'S OWN BUILDER, `membershipCacheKey`, never
 * re-typed: two independent definitions of the same key format is the same
 * defect in a slower form.
 *
 * Fire-and-forget via `waitUntil` — it never blocks the mutation response
 * and never throws. A failed delete leaves the old role readable for up to
 * the entry's 60s TTL, so it is logged with the org and user ids
 * (Codex-2hxff.44); before, an empty catch left no trace. `obs` is a
 * required argument, and an undefined one (`ctx.obs` is typed so) falls back
 * to a client of this module's own, so the failure is never silent.
 */
export function invalidateMembershipCache(
  ctx: MemberCacheCtx,
  orgId: string,
  userId: string,
  obs: ObservabilityClient | undefined
): void {
  const kv = ctx.env.CACHE_KV;
  if (!kv) return;
  ctx.executionCtx.waitUntil(
    kv.delete(membershipCacheKey(orgId, userId)).catch((error: unknown) => {
      orFallback(ctx, obs).warn('cache: membership delete failed', {
        orgId,
        userId,
        error: error instanceof Error ? error.message : String(error),
      });
    })
  );
}

/**
 * Invalidate the org's slug-keyed public caches (org info, stats, creators)
 * after a membership change: {@link invalidateOrgSlugCache}, resolving the
 * slug from `orgId`, dispatched through `waitUntil`. A failed invalidation is
 * logged by that helper, never thrown.
 */
export function dispatchOrgSlugInvalidation(
  ctx: MemberCacheCtx,
  orgId: string,
  obs?: ObservabilityClient
): void {
  if (!ctx.env.CACHE_KV) return;
  const cache = new VersionedCache({
    kv: ctx.env.CACHE_KV,
    waitUntil: (promise) => ctx.executionCtx.waitUntil(promise),
    // The cache logs a failed invalidation only through its own obs.
    obs,
  });
  const db = createDbClient(ctx.env);
  ctx.executionCtx.waitUntil(
    invalidateOrgSlugCache({ db, cache, orgId, logger: obs })
  );
}

/**
 * Invalidate the public caches of orgs the caller already holds by id and
 * slug, then ask for each one's Front to be purged (`requestFrontPurge`,
 * Codex-4mxee.13), dispatched through `waitUntil`: content-api's media edit,
 * when the item is an org's intro film (its title is on the org's public
 * info, Codex-376dl). The purge waits for the caches, so the Front drawn
 * after it reads the new info. The cache logs a failed invalidation through
 * `obs` and never throws, nor does the purge's ask, so the write it follows
 * cannot fail.
 */
export function dispatchOrgPublicInvalidation(
  ctx: MemberCacheCtx,
  orgs: readonly { id: string; slug: string }[],
  obs?: ObservabilityClient
): void {
  if (orgs.length === 0) return;
  const kv = ctx.env.CACHE_KV;
  const cache = kv
    ? new VersionedCache({
        kv,
        waitUntil: (promise) => ctx.executionCtx.waitUntil(promise),
        obs,
      })
    : null;
  ctx.executionCtx.waitUntil(
    Promise.all(
      orgs.map(async ({ id, slug }) => {
        if (cache) await invalidateOrgPublicCaches(cache, slug);
        requestFrontPurge(ctx, id, obs);
      })
    )
  );
}

/**
 * Everything a content change needs bumped, for the org that owns it: the
 * org's content collection version, its slug-keyed public caches
 * ({@link invalidateOrgSlugCache}: org info, stats, creators), the public
 * topic list and the portal (journey) rails. Called after publish, unpublish
 * and delete, by content-api's routes and admin-api's three content routes
 * (Codex-ficsq), so a piece an admin publishes refreshes the same org caches
 * as a piece its creator publishes. The per-user library fan-out
 * (content-api's `fanContentInvalidation`) is not part of it.
 *
 * Fire-and-forget via `waitUntil`: it does not block the response, and it
 * never throws (the thumbnail route calls it from a `.finally()`, where a
 * throw would replace the upload's own error). Returns at once without an org
 * id or `CACHE_KV`. A failed bump is logged through `obs` as a warning.
 */
export function bumpOrgContentVersion(
  env: Bindings,
  executionCtx: { waitUntil: WaitUntilFn },
  organizationId: string | null | undefined,
  obs?: ObservabilityClient
): void {
  // The org's kept Front shows its content (Codex-4mxee.13.3): asked of
  // organization-api before the KV guard, which says nothing about it.
  requestFrontPurge({ env, executionCtx }, organizationId, obs);
  if (!organizationId || !env.CACHE_KV) return;
  executionCtx.waitUntil(
    invalidateOrgContentCaches(env, executionCtx, organizationId, obs)
  );
}

/**
 * The KV half of {@link bumpOrgContentVersion}, without its ask for a purge
 * of the Front: the org content collection, its slug-keyed public caches, the
 * topic list and the portal rails. For organization-api, which owns that
 * purge (Codex-4mxee.13): a write there that changes the org's content waits
 * for this, then calls `purgeOrgFront`, so the copy it drops is drawn again
 * from fresh caches.
 *
 * Resolves once every bump is written; never rejects (a failed bump is logged
 * through `obs` as a warning). Resolves at once without an org id or
 * `CACHE_KV`.
 */
export function invalidateOrgContentCaches(
  env: Bindings,
  executionCtx: { waitUntil: WaitUntilFn },
  organizationId: string | null | undefined,
  obs?: ObservabilityClient
): Promise<void> {
  if (!organizationId || !env.CACHE_KV) return Promise.resolve();
  // Given `obs`, because the cache swallows a failed invalidation and logs it
  // only through its own client: the `.catch` below never sees one.
  const cache = new VersionedCache({
    kv: env.CACHE_KV,
    waitUntil: (promise) => executionCtx.waitUntil(promise),
    obs,
  });
  // Invalidate slug-keyed cache (stats, creators, public info) — shared
  // helper resolves orgId → slug and swallows transient failures. Started in
  // a promise of its own, so a client that cannot be built (missing config)
  // lands in the `.catch` below instead of throwing to the caller, and the
  // other bumps still run.
  const bySlug = Promise.resolve().then(() =>
    invalidateOrgSlugCache({
      db: createDbClient(env),
      cache,
      orgId: organizationId,
      logger: obs,
    })
  );
  return Promise.all([
    // Invalidate org content collection version
    cache.invalidate(CacheType.COLLECTION_ORG_CONTENT(organizationId)),
    bySlug,
    // Invalidate the public topic list: publish/unpublish/delete changes the
    // set of categories with ≥1 published item, so a cached "Browse by topic"
    // list could otherwise show empty or missing topics until TTL.
    cache.invalidate(CacheType.CATEGORIES(organizationId)),
    // Invalidate the public portal (journey) rails for the same reason
    // (Codex-72k55): each card's `practiceCount`/`stageCount` counts only
    // practices whose content is PUBLISHED, so publishing or unpublishing one
    // practice changes cards that name no content at all. Without this bump a
    // portal advertises "8 practices" while only 7 are reachable.
    cache.invalidate(CacheType.COLLECTION_ORG_JOURNEYS(organizationId)),
  ])
    .then(() => undefined)
    .catch((err: unknown) => {
      obs?.warn('Cache invalidation failed', {
        organizationId,
        error: err instanceof Error ? err.message : String(err),
      });
    });
}

/**
 * Bump the org's portal (journey) version after a write that changes a portal
 * card: every cached portal list of the org (`COLLECTION_ORG_JOURNEYS`) goes
 * stale in one KV write. Moved here from content-api's routes
 * (Codex-4mxee.3.4) so ecom-api's tier-access write, which changes a card's
 * `includedInTierIds`, can call it too.
 *
 * Unlike {@link bumpOrgContentVersion} it touches neither the slug-keyed org
 * caches nor the org content collection: a cover, page or tier-access write
 * changes a portal, not content. A write that changes content as well (a
 * curriculum save sets `courseOnly`) calls {@link bumpOrgContentVersion},
 * which bumps the portals too.
 *
 * Fire-and-forget via `waitUntil`; never throws, a failure is logged through
 * `obs` as a warning (it costs at most the portal TTL of staleness). Returns at
 * once without an org id or `CACHE_KV`. Call after the DB write, also when it
 * throws: a write can commit and still report failure (Codex-kk9nv.16).
 */
export function bumpOrgJourneysVersion(
  env: Bindings,
  executionCtx: { waitUntil: WaitUntilFn },
  organizationId: string | null | undefined,
  obs?: ObservabilityClient
): void {
  // The org's kept Front shows its portals (Codex-4mxee.13.3).
  requestFrontPurge({ env, executionCtx }, organizationId, obs);
  if (!organizationId || !env.CACHE_KV) return;
  // Given `obs`: the cache logs a failed invalidation only through its own
  // client, so the `.catch` below never sees one.
  const cache = new VersionedCache({
    kv: env.CACHE_KV,
    waitUntil: (promise) => executionCtx.waitUntil(promise),
    obs,
  });
  executionCtx.waitUntil(
    cache
      .invalidate(CacheType.COLLECTION_ORG_JOURNEYS(organizationId))
      .catch((err: unknown) => {
        obs?.warn('Portal cache invalidation failed', {
          organizationId,
          error: err instanceof Error ? err.message : String(err),
        });
      })
  );
}

/**
 * Everything a role change busts: for each user, the membership entry the
 * policy reads and their library (management roles unlock team-only
 * content, Codex-c01do); and, once, the org's slug-keyed public caches. An
 * ownership change passes both the new and the previous owner, so the
 * org-slug pass, which opens a DB client, runs once and not per user
 * (Codex-2hxff.46). A null id (an ownerless org had no previous owner) and a
 * repeated one are skipped. Every part logs its failure, through `obs` or,
 * when that is undefined, this module's own.
 */
export function invalidateMemberCaches(
  ctx: MemberCacheCtx,
  orgId: string,
  userIds: readonly (string | null)[],
  obs: ObservabilityClient | undefined
): void {
  const logger = orFallback(ctx, obs);
  const users = new Set(userIds.filter((id): id is string => Boolean(id)));
  for (const userId of users) {
    invalidateMembershipCache(ctx, orgId, userId, logger);
    invalidateUserLibrary({
      kv: ctx.env.CACHE_KV,
      waitUntil: ctx.executionCtx.waitUntil.bind(ctx.executionCtx),
      userId,
      logger,
    });
  }
  dispatchOrgSlugInvalidation(ctx, orgId, logger);
}

/**
 * The caller's client, or one of this module's own: a failed membership
 * invalidation is never silent (Codex-2hxff.44). `ctx.obs` is typed
 * `ObservabilityClient | undefined`, though createWorker always sets it.
 */
function orFallback(
  ctx: MemberCacheCtx,
  obs: ObservabilityClient | undefined
): ObservabilityClient {
  return obs ?? new ObservabilityClient('cache-fanout', ctx.env.ENVIRONMENT);
}

/** How long a course's shared offer is kept if a bump were ever lost: a bound, never the invalidation. */
const COURSE_OFFER_TTL_S = 60 * 60;

/** What {@link courseOfferCache} is built from: the registry's own. */
export interface CourseOfferCacheArgs {
  /** The registry's cache (its `waitUntil` carries the data slot's write). */
  cache: VersionedCache;
  /** Carries each version bump past the response. */
  waitUntil: WaitUntilFn;
  /** The request's client, read only to name an org's courses. */
  db: () => Database;
  logger?: InvalidationLogger;
}

/**
 * A course's shared offer, cached by its stable course id
 * (`CacheType.COURSE_OFFER`, Codex-4mxee.10.18 step 8), and the bumps every
 * write to one of its inputs makes once it has committed. The service
 * registry builds one per request and hands it to the services that read or
 * write an input (`CourseOfferCache`):
 *
 * - `read`: cache-aside on the course id. A fetch that fails caches nothing
 *   and its error reaches the caller as it is (`VersionedCache.get`).
 * - `changed`: bump each course's version, through `waitUntil`. Never throws.
 * - `changedInOrg`: a tier's write may change any course of the org (its
 *   name, its prices, which courses it includes), so every live course of
 *   the org is bumped. The read of the org's courses is awaited, so it ends
 *   before the request's database does; a failure is logged, never thrown.
 *
 * The viewer's `entitled` is never in it: it is not in `SharedCourseOffer`.
 */
export function courseOfferCache(args: CourseOfferCacheArgs): CourseOfferCache {
  const { cache, waitUntil, db, logger } = args;
  const changed = (courseIds: Iterable<string>): void => {
    for (const courseId of new Set(courseIds)) {
      waitUntil(
        cache.invalidate(courseId).catch((error: unknown) => {
          logger?.warn('cache: course offer invalidate failed', {
            courseId,
            error: error instanceof Error ? error.message : String(error),
          });
        })
      );
    }
  };
  return {
    read: (courseId, fetch) =>
      cache.get<SharedCourseOffer>(courseId, CacheType.COURSE_OFFER, fetch, {
        ttl: COURSE_OFFER_TTL_S,
      }),
    changed,
    changedInOrg: async (organizationId) => {
      try {
        const rows = await db()
          .select({ id: schema.courses.id })
          .from(schema.courses)
          .where(
            and(
              eq(schema.courses.organizationId, organizationId),
              isNull(schema.courses.deletedAt)
            )
          );
        changed(rows.map((row) => row.id));
      } catch (error: unknown) {
        logger?.warn('cache: org course offers invalidate failed', {
          organizationId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    },
  };
}
