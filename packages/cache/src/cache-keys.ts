/**
 * Cache Key Management
 *
 * Centralized cache key builders and constants.
 * Ensures consistency across the platform.
 */

/**
 * Default prefix for all cache keys
 */
const CACHE_PREFIX = 'cache';

/**
 * Version used for an entity that has never been invalidated.
 *
 * A version key exists ONLY once `invalidate()` has written one — the read path
 * never creates one (Codex-kgrdp.5). Until then every read and write for that
 * entity resolves to this fixed base version, so a first read still lands in a
 * durable data slot and the read after it hits, all without spending a KV write
 * on bookkeeping.
 *
 * `delete()` has always used `'0'` as its fallback, so this is the value the
 * key space was already built around — naming it makes `get()`, `set()` and
 * `delete()` provably agree on which slot they are talking about.
 */
export const BASE_VERSION = '0';

/**
 * Cache type identifiers for different data categories
 *
 * These are used as the "type" parameter in buildCacheKey()
 * to create namespaced cache keys like: cache:user:profile:{userId}
 */
export const CacheType = {
  // --- Entity-level types (data cache + client manifest) ---

  /** User profile data (name, email, username, bio, etc.) */
  USER_PROFILE: 'user:profile',

  /**
   * PUBLIC creator profile — the anonymous-readable subset only
   * (`id`, `name`, `image`, `bio`, `socialLinks`). Keyed by USER ID, so the
   * `invalidate(userId)` calls that `IdentityService` already makes on profile
   * update, avatar upload and creator upgrade clear it for free.
   *
   * Deliberately NOT `USER_PROFILE`: that entry carries the user's `email`,
   * and reusing it for an unauthenticated endpoint would put a PII-bearing
   * object one careless `return` away from the public. Nothing sensitive is
   * ever written into this slot, so the endpoint is safe by construction
   * rather than by the caller remembering to project.
   */
  USER_PUBLIC_PROFILE: 'user:public-profile',

  /**
   * `username` -> user id, for the public profile lookup. Separate hop because
   * the profile itself is keyed by id (see above); a username changes far less
   * often than a profile does, so this slot absorbs the repeated
   * username-resolution reads that would otherwise hit Neon on every
   * anonymous profile view.
   */
  USERNAME_TO_ID: 'user:username-to-id',

  /**
   * Server KV only — the id the `USERNAME_TO_ID` slot is read and invalidated
   * under, for a lowercased username. Prefixed because version ids share one
   * namespace and a username and an org slug use the same characters: bare, a
   * user taking an org's slug as their username bumped that org's config and
   * stats, and an org renamed to a username bumped that user's lookup
   * (Codex-kk9nv.9). Neither can contain `:`, so this never collides.
   */
  USERNAME_LOOKUP: (username: string): string => `username:${username}`,

  /** User notification preferences */
  USER_PREFERENCES: 'user:preferences',

  /**
   * Organization configuration and settings: the org's public info. v2
   * (Codex-376dl): `introVideoUrl` (a stored URL of the FULL master playlist,
   * with the creator and media ids in its path) is gone and `introFilm`
   * replaces it; the bump keeps old slots, which still carry it, from being
   * read for their 4h TTL.
   */
  ORG_CONFIG: 'org:config:v2',

  /**
   * Organization public aggregate statistics (content counts, creators,
   * duration). v3 (Codex-i1o4a): what is only inside a portal is no longer
   * counted; the bump keeps numbers counted the old way from being served.
   */
  ORG_STATS: 'org:stats:v3',

  /**
   * Organization public creators (paginated, includes content counts + recent
   * content). v2 (Codex-ot6vj): course-only practices no longer counted or
   * listed; the bump keeps old slots, which still show them, from being read.
   * It also renames the cache-stats series: the label is now `org:creators:v2`
   * (`cacheStatsLabel` keeps a `vN` segment, which is not a number).
   */
  ORG_CREATORS: 'org:creators:v2',

  /**
   * The questions a space wrote for under its plans (public). Kept under the
   * slug, whose version every brand save moves before it answers.
   */
  ORG_PRICING_QUESTIONS: 'org:pricing-questions',

  /** Organization member lists */
  ORG_MEMBERS: 'org:members',

  /** Content metadata (title, description, visibility, etc.) */
  CONTENT_METADATA: 'content:metadata',

  /** Content access control data */
  CONTENT_ACCESS: 'content:access',

  /**
   * Organization subscription tiers (sorted list, public). `v2` since the
   * list carries only its seven public columns (Codex-2emws): the bump keeps
   * old slots, which still hold Stripe product and price ids, from being read
   * for their 24h TTL.
   */
  ORG_TIERS: 'org:tiers:v2',

  /**
   * A course's offer as every viewer sees it (Codex-4mxee.10.18 step 8): its
   * one-off price, its subscription plan and the org tiers that include it
   * (`SharedCourseOffer`). Keyed by the stable course id, never a slug.
   * Never the viewer's `entitled`: that is read per request.
   *
   * Every write to an input bumps the course's version once it has
   * committed (worker-utils `courseOfferCache`): the course's price, its
   * plan, its tiers, and any tier's name, prices or contents (every course
   * of the org). TTL: 1 hour, a bound if a bump is ever lost, never the
   * invalidation itself.
   */
  COURSE_OFFER: 'course:offer',

  /**
   * Whether a person follows one org (organization-api `GET /followers/me`,
   * Codex-4mxee.10.18 step 12): a type, read under the person's own version
   * `COLLECTION_USER_LIBRARY(userId)`. The user id is in the key's id and the
   * org id in its type, so one person's answer, or one org's, is never
   * another's. Every write to the follow and its bump: worker-utils
   * `person-standing.ts`.
   */
  PERSON_FOLLOWING: (orgId: string): string => `person:following:${orgId}`,

  /**
   * A person's ACTIVE membership row at one org, its role and when it began
   * (organization-api `GET /members/my-membership`, step 12), read like
   * {@link PERSON_FOLLOWING}. Never the ownership offer beside it: that is
   * read live, as it turns on the time and on the offerer's name.
   */
  PERSON_MEMBERSHIP: (orgId: string): string => `person:membership:${orgId}`,

  /**
   * Stripe Connect account status (per-org).
   * Includes `requirements` payload for the studio monetisation page so the
   * UI can render `currently_due` + `current_deadline` + `errors` without
   * hitting Stripe on every page view.
   *
   * TTL: 10 min. Invalidated by ecom-api on `account.updated` webhook so the
   * worst-case staleness is bounded by the webhook delivery latency.
   */
  CONNECT_STATUS: 'connect:status',

  /**
   * A creator's own Stripe balance for Studio → Earnings (Codex-2hxff.29,
   * .30): available, pending, the next bank payout, a covered take-back and a
   * balance below zero. Keyed by user id. Two Stripe reads on a miss.
   *
   * TTL: 10 min. The daily bank payout job invalidates it after a payout or a
   * negative-balance change, and `account.updated` already does.
   */
  CONNECT_BALANCE: 'connect:balance',

  /** User session data (complements BetterAuth KV cache) */
  USER_SESSION: 'user:session',

  /**
   * Fee versions — the platform level's dated versions, newest first, plus
   * whether a rise there is waiting (`FeeVersionList`, `@codex/payments`).
   * Read by FeeConfigService in @codex/purchase (Codex-2hxff.33).
   *
   * New keys, not the old `fee:platform`/`fee:org`/`fee:override`: the
   * payload changed from one current row to a list, and a reshaped payload
   * needs a key the old slots can't answer. Those carried the 600 s default
   * TTL, so they are gone within ten minutes of the deploy.
   *
   * TTL: one day, or one hour while a rise at the level waits. Every admin
   * write and support's "told another way" invalidate the level; only
   * notifications-api's daily run, which has no CACHE_KV, sets a date
   * without invalidating, and the hour bounds how late a reader sees it (the
   * date is at least 30 days away). A dated version needs no invalidation at
   * its start: it is already in the list (data design §5).
   */
  FEE_VERSIONS_PLATFORM: 'fee-versions:platform',

  /** Fee versions — one organisation's. See FEE_VERSIONS_PLATFORM. */
  FEE_VERSIONS_ORG: 'fee-versions:org',

  /** Fee versions — one creator's in one organisation. See FEE_VERSIONS_PLATFORM. */
  FEE_VERSIONS_OVERRIDE: 'fee-versions:override',

  // --- Collection version identifiers ---
  // These IDs are passed to cache.invalidate() to bump a collection version.
  // They do NOT store cached data — they store a version timestamp used for
  // invalidating all cached items in that collection.

  /**
   * Server KV only — content catalogue is server-authoritative.
   * Bumped when any content is published, unpublished, or updated.
   * Not tracked in client manifest (SSR re-renders correctly on every request).
   */
  COLLECTION_CONTENT_PUBLISHED: 'content:published',

  /**
   * Server KV only — org-specific content list.
   * Bumped when content in this org is published/unpublished/updated.
   * Not tracked in client manifest.
   */
  COLLECTION_ORG_CONTENT: (orgId: string): string => `org:${orgId}:content`,

  /**
   * Server KV only — the id an org's public creators list (`ORG_CREATORS`) is
   * cached under. Its own, not the org's slug: the list changes on every
   * listed member's profile write, and bumping the slug for those evicted the
   * org's config and stats with it (Codex-kk9nv.9). Anything that changes the
   * org or its membership bumps both, through `invalidateOrgPublicCaches`.
   */
  COLLECTION_ORG_CREATORS: (slug: string): string => `org:${slug}:creators`,

  /**
   * Client manifest + server KV — user-scoped library.
   * Bumped when a purchase completes, so another device's library goes stale.
   * Tracked in client manifest for cross-device staleness detection.
   */
  COLLECTION_USER_LIBRARY: (userId: string): string => `user:${userId}:library`,

  /**
   * Client manifest + server KV — user-scoped subscription per org.
   * Bumped when subscription changes (checkout, tier change, cancel, reactivate).
   * Tracked in client manifest for cross-device staleness detection.
   */
  COLLECTION_USER_SUBSCRIPTION: (userId: string, orgId: string): string =>
    `user:${userId}:subscription:${orgId}`,

  /**
   * Server KV only — per-space category taxonomy (org landing "Browse by
   * topic"). ORG space keys by `organizationId`; PERSONAL creator space keys by
   * `creatorId`. Bumped when a category is created/updated/deleted/reordered,
   * AND when content is published/unpublished/deleted (that changes the set of
   * topics with ≥1 published item on the public list). Not tracked in the
   * client manifest — public topic cards SSR from the server-authoritative KV
   * slot.
   */
  CATEGORIES: (
    organizationId: string | null | undefined,
    creatorId?: string
  ): string =>
    organizationId
      ? `categories:org:${organizationId}`
      : `categories:creator:${creatorId ?? ''}`,

  /**
   * Server KV only — an org's PUBLIC portal (journey) discovery lists: the
   * landing page's featured rail + portals rail, and /explore's portals rail.
   *
   * Bumped by BOTH sides, because a portal card is part page, part course and
   * part CONTENT:
   * - a journey write (page save/publish, offer price, featured toggle, cover
   *   put/delete, curriculum save) — the page/course half; and
   * - content publish/unpublish/delete — the content half. `practiceCount` and
   *   `stageCount` on each card come from `loadPublishedCurriculumCounts`, which
   *   counts only practices whose content is PUBLISHED, so unpublishing one
   *   practice changes a card that names no content at all.
   *
   * Deliberately a SEPARATE key from {@link COLLECTION_ORG_CONTENT} rather than
   * riding it, mirroring {@link CATEGORIES}: both are content-derived public
   * reads, and both want a content publish to reach them WITHOUT a portal
   * publish staling every cached content filter combo in the org.
   *
   * Not tracked in the client manifest — portal rails SSR from this
   * server-authoritative slot and carry no per-user state. The per-user reads
   * (`/api/journeys/enrolled`) are NOT cached here: enrolled progress changes on
   * every completion, so it is read live.
   */
  COLLECTION_ORG_JOURNEYS: (orgId: string): string => `org:${orgId}:journeys`,

  /**
   * The version of an org's plans (its subscription tiers): a SIGNAL key, with
   * no data under it (Codex-4mxee.10.9). The tiers list itself is cached under
   * the org's id (`ORG_TIERS`), and a tier write puts the new list straight
   * into that slot without moving the org's version (Codex-kgrdp.8: the org's
   * members and settings share that version). So nothing told a reader the
   * plans had changed. Every tier write (organization-api `warmTierCache`) and
   * the Stripe Dashboard sync-back (ecom-api) bump this; the browser's copy of
   * the org's sets is checked against it.
   */
  COLLECTION_ORG_TIERS: (orgId: string): string => `org:${orgId}:tiers`,
} as const;

/**
 * Cache type enum for type safety — string values only (excludes function members)
 */
export type CacheType = Extract<
  (typeof CacheType)[keyof typeof CacheType],
  string
>;

/**
 * Build a cache key for a specific entity
 *
 * The version is NOT included here - VersionedCache adds it automatically.
 *
 * @param type - The type of data being cached (from CacheType)
 * @param id - The unique identifier for the entity (userId, orgId, etc.)
 * @returns A cache key without version (e.g., "cache:user:profile:abc123")
 *
 * @example
 * ```typescript
 * buildCacheKey(CacheType.USER_PROFILE, 'user-123');
 * // Returns: "cache:user:profile:user-123"
 * ```
 */
export function buildCacheKey(type: CacheType, id: string): string {
  return `${CACHE_PREFIX}:${type}:${id}`;
}

/**
 * Build the version key for an entity
 *
 * Version keys store the current version number for an entity.
 * When the version changes, all old cache keys become stale.
 *
 * @param id - The unique identifier for the entity
 * @returns A version key (e.g., "cache:version:user-123")
 *
 * @example
 * ```typescript
 * buildVersionKey('user-123');
 * // Returns: "cache:version:user-123"
 * ```
 */
export function buildVersionKey(id: string): string {
  return `${CACHE_PREFIX}:version:${id}`;
}

/**
 * Build a fully-versioned cache key
 *
 * This is used internally by VersionedCache to construct
 * the final key that includes the version number.
 *
 * @param prefix - Cache prefix (usually CACHE_PREFIX)
 * @param type - The type of data being cached
 * @param id - The unique identifier for the entity
 * @param version - The current version number
 * @returns A fully-qualified cache key (e.g., "cache:user:profile:user-123:v1712345678")
 *
 * @example
 * ```typescript
 * buildVersionedCacheKey('cache', 'user:profile', 'user-123', '1712345678');
 * // Returns: "cache:user:profile:user-123:v1712345678"
 * ```
 */
export function buildVersionedCacheKey(
  prefix: string,
  type: string,
  id: string,
  version: string
): string {
  return `${prefix}:${type}:${id}:v${version}`;
}
