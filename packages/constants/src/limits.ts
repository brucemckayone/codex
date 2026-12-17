export const IP_ADDRESSES = {
  LOOPBACK: '127.0.0.1',
  ANY: '0.0.0.0',
} as const;

export const PAGINATION = {
  DEFAULT: 20,
  MAX: 100,
} as const;

export const FILE_SIZES = {
  LOGO_MAX_BYTES: 5 * 1024 * 1024, // 5MB
  IMAGE_MAX_BYTES: 5 * 1024 * 1024, // 5MB (for avatars, thumbnails, etc.)
  MEDIA_MAX_BYTES: 5 * 1024 * 1024 * 1024, // 5GB (video/audio uploads)
  MEDIA_MIN_BYTES: 1024, // 1KB minimum (reject empty/corrupt uploads)
  /**
   * The most content-api's worker upload route takes: Cloudflare refuses a
   * request body over 100 MB, so a larger file uploads only to its presigned
   * R2 URL (the studio reports a failed direct upload instead of retrying it
   * through the worker).
   */
  WORKER_UPLOAD_MAX_BYTES: 90 * 1024 * 1024,
} as const;

export const VIDEO_PROGRESS = {
  COMPLETION_THRESHOLD: 0.95, // 95%
} as const;

/**
 * Cloudflare's own published IP ranges (https://www.cloudflare.com/ips/).
 *
 * These are also the addresses a Worker's outbound `fetch()` egresses from, so
 * a `CF-Connecting-IP` inside one of them is NOT an end user — it is another
 * Worker (or a Cloudflare WARP client). Measured 2026-08-27: a single address
 * in `2a06:98c0::/29` was 34% of all zone traffic and 78% of traffic to the
 * auth host, because the SvelteKit login action calls the auth worker
 * server-side.
 *
 * Lives beside the rate-limit presets because it exists solely to keep an
 * untrustworthy transport address out of a rate-limit key (Codex-kgrdp.16).
 */
export const CLOUDFLARE_EGRESS_PREFIXES = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
] as const;

/**
 * Single greppable signal emitted on EVERY rate-limit fail-open.
 *
 * The KV limiter warned once and continued, which is why a completely
 * unenforced auth limiter sat in production unnoticed. Alert on this string.
 */
export const RATE_LIMIT_FAIL_OPEN_SIGNAL = 'rate_limit.fail_open';

/** Reasons a rate-limit check fell open. Every one is an operational fault. */
export const RATE_LIMIT_FAIL_OPEN_REASONS = {
  /** Preset wants the native binding but `env` has no binding bound. */
  MISSING_BINDING: 'missing-binding',
  /** Preset wants the Durable Object but `env` has no namespace bound. */
  MISSING_NAMESPACE: 'missing-namespace',
  /** The subject resolver could not name a subject it trusts. */
  NO_SUBJECT: 'no-subject',
  /** The store itself threw or timed out. */
  BACKEND_ERROR: 'backend-error',
} as const;

export type RateLimitFailOpenReason =
  (typeof RATE_LIMIT_FAIL_OPEN_REASONS)[keyof typeof RATE_LIMIT_FAIL_OPEN_REASONS];

/**
 * How many Durable Object instances the arbitrary-window store shards across.
 *
 * Bounded on purpose: one DO per subject would let attacker-supplied emails
 * mint unbounded instances whose expired rows nothing ever prunes. Sharding
 * means every call also GCs its shard.
 */
export const RATE_LIMIT_DO_SHARDS = 16;

/**
 * The only two `simple.period` values Cloudflare's Workers Rate Limiting
 * binding accepts. Anything else is rejected at deploy time.
 */
export const RATE_LIMIT_BINDING_PERIODS = [10, 60] as const;
export type RateLimitBindingPeriod =
  (typeof RATE_LIMIT_BINDING_PERIODS)[number];

/**
 * Rate limit presets (Codex-kgrdp.16 / .17 / .3).
 *
 * Two substrates, assigned per preset:
 *
 * - `binding` — Cloudflare's native Workers Rate Limiting binding. No storage
 *   billing and no read-modify-write, but `simple.period` must be EXACTLY 10
 *   or 60 seconds and `limit()` returns `{ success }` alone, so remaining/reset
 *   are unknowable and `X-RateLimit-Remaining` / `-Reset` cannot be emitted.
 *   Counters are per-Cloudflare-location and eventually consistent — the docs
 *   call the API "permissive". Acceptable for throttles.
 * - `durable-object` — SQLite-backed Durable Object. Arbitrary window, atomic
 *   increment, globally consistent per key, exact remaining/reset. Used for
 *   `AUTH`, whose 15-minute window the binding cannot express at all.
 *
 * `subjects` records which key kinds this preset may be counted on. It is
 * DOCUMENTATION, not an enforced whitelist — nothing reads it — and it is not a
 * default either: `rateLimit()` deliberately has no default key generator.
 * `credential` appears on `STREAMING` and `API` because two real mounts key on
 * a token rather than a session: the HLS proxy in content-api (the player
 * carries a short-lived query token, never a cookie) and `/unsubscribe/*` in
 * notifications-api (apps/web proxies both hops server-side, so the address is
 * a Cloudflare egress address and `trustedIpSubject()` correctly withholds it).
 * Anyone making this list enforceable must keep those two working. Keying a credential surface on `CF-Connecting-IP` collapsed every
 * user on the platform into one bucket because a worker-to-worker fetch puts
 * the CALLING worker's egress address in that header (Codex-kgrdp.16).
 *
 * `bindingName` is the canonical wrangler value: the `ratelimits` entry in each
 * worker's wrangler config MUST use it, and its `simple.limit` /
 * `simple.period` MUST match `maxRequests` / `periodSeconds` here — the
 * binding, not this file, is what the runtime enforces.
 *
 * There is deliberately NO canonical `namespace_id` here, because no single id
 * per preset can be correct. Two `ratelimits` entries sharing a namespace_id
 * share counters across the whole ACCOUNT, so a preset-wide id would let one
 * worker's traffic spend another's budget — and a browser action that fans out
 * to several workers would 429 at a fraction of the nominal rate — while an
 * env-wide id would let E2E traffic spend production's. That account-wide
 * coupling is the pathology this epic exists to remove. Ids are therefore
 * allocated PER WORKER AND PER ENV in the wrangler configs, on the scheme
 * documented there: env digit (1 dev, 2 test, 3 production) + two-digit worker
 * number from CLAUDE.md + preset digit (1 strict, 2 streaming, 3 api, 4 web).
 *
 * There is deliberately NO `webhook` preset. Stripe and RunPod webhooks are
 * HMAC-authenticated; a per-IP cap adds no security there and can only break a
 * legitimate retry burst (Codex-kgrdp.17).
 */
export const RATE_LIMIT_PRESETS = {
  /**
   * Auth - credential surfaces (5 requests per 15 minutes).
   *
   * Durable-Object-backed: 900s is not expressible on the binding. Counted on
   * the submitted credential, which is the subject actually under attack in
   * credential stuffing and is immune to egress collapse.
   */
  AUTH: {
    store: 'durable-object',
    subjects: ['credential', 'trusted-ip'],
    maxRequests: 5,
    windowMs: 15 * 60 * 1000, // 15 minutes
    keyPrefix: 'rl:auth:',
  },

  /**
   * Strict - sensitive mutations, e.g. commerce writes (20 requests per minute)
   */
  STRICT: {
    store: 'binding',
    subjects: ['session', 'trusted-ip'],
    maxRequests: 20,
    periodSeconds: 60,
    bindingName: 'RATE_LIMIT_STRICT',
    keyPrefix: 'rl:strict:',
  },

  /**
   * Streaming - presigned URL generation (60 requests per minute).
   * Prevents abuse while allowing legitimate HLS segment refreshes.
   */
  STREAMING: {
    store: 'binding',
    subjects: ['session', 'credential', 'trusted-ip'],
    maxRequests: 60,
    periodSeconds: 60,
    bindingName: 'RATE_LIMIT_STREAMING',
    keyPrefix: 'rl:stream:',
  },

  /**
   * API - standard API endpoints (100 requests per minute)
   */
  API: {
    store: 'binding',
    subjects: ['session', 'credential', 'trusted-ip'],
    maxRequests: 100,
    periodSeconds: 60,
    bindingName: 'RATE_LIMIT_API',
    keyPrefix: 'rl:api:',
  },

  /**
   * Web - general web traffic (300 requests per minute)
   */
  WEB: {
    store: 'binding',
    subjects: ['session', 'trusted-ip'],
    maxRequests: 300,
    periodSeconds: 60,
    bindingName: 'RATE_LIMIT_WEB',
    keyPrefix: 'rl:web:',
  },
} as const;

/**
 * Cache-Control presets (Codex-yf2fc).
 *
 * ONE vocabulary shared by the workers and by apps/web, so a route's caching
 * posture is a named decision rather than a hand-written header string. Each
 * value is a complete `Cache-Control` header value: a worker emits it with
 * `c.header('Cache-Control', CACHE_PRESETS.public)`, apps/web with
 * `setHeaders({ 'Cache-Control': CACHE_PRESETS.private })`.
 *
 * The seven names, and what each one asserts about the RESPONSE BODY.
 *
 * VIEWER-INVARIANT — the body is identical for every viewer, so any shared
 * cache may store it and serve it to anyone for the freshness window. These
 * three differ only in HOW LONG, and the length is set by who is waiting for a
 * change to become visible:
 *
 * - `public` — 60s browser + CDN. A human may be looking at this page waiting
 *   for a publish to appear; see the bound below.
 * - `static` — 1h browser + CDN, plus a day of `stale-while-revalidate`.
 *   Documents read by CRAWLERS on their own cadence (the two sitemaps).
 * - `asset` — 1h browser, 24h CDN. Content-addressed bytes streamed through
 *   the R2 proxies, where the KEY changes when the bytes change.
 * - `front` — 15 minutes at the edge, never in a browser: the kept copy of an
 *   org's Front, stored by apps/web's edge step and purged on every write that
 *   changes it. No route may declare it (see its entry).
 *
 * VIEWER-VARIANT — the body may differ per viewer, so no shared cache may
 * reuse a stored copy:
 *
 * - `per-viewer` — the body MAY differ per viewer. A shared cache may STORE
 *   it, but must revalidate with the origin before serving it to anyone.
 * - `private` — only the viewer's own browser may store it. No shared cache
 *   may hold a copy at all.
 * - `fresh` — nothing anywhere may store it, not even the browser's disk.
 *
 * THE TEST AN AUTHOR APPLIES IS VIEWER-INVARIANCE, NOT WINDOW LENGTH. What
 * licenses `public` / `static` / `asset` on a response is that every viewer
 * would receive the same bytes — never that the number looks small enough to
 * be harmless. A 60s shared window on a body that varies by viewer is the leak
 * this vocabulary exists to stop; a 24h shared window on a body that cannot
 * vary is not a leak at all. Ask "would two different viewers get the same
 * bytes?", not "is this window short?".
 *
 * Which auth levels may declare which preset is enforced by the procedure
 * types, NOT here. The short version: `auth: 'required' | 'worker' |
 * 'platform_owner'` may only be `private` or `fresh`; `public`, `static` and
 * `asset` are open to `auth: 'none'` (`front` is open to no route at all); and `auth: 'optional'`
 * may be `public` only alongside an explicit `variesBySession: false`, because
 * `optional` covers both routes that ignore the session entirely (the journeys
 * portal reads) and routes that branch on it, and no type can tell them apart.
 * Nothing declared at all means `private` — the safe reading is the default.
 *
 * THE 60s WINDOW ON `public` IS BOUNDED BY THE INVALIDATION MECHANISM, NOT BY
 * THE HIT RATE. Content freshness on this platform is event-driven: a publish
 * writes one KV version bump and every `VersionedCache` entry for that org
 * stales at once (see `public-cache.ts` for that contract). No such event can
 * reach a CDN or a browser — an HTTP cache can only expire on the clock. So a shared-cache
 * window is a window during which a publish is INVISIBLE, and it must not
 * outlive the mechanism that is supposed to make the publish visible. 60s is
 * the value content-api already chose on exactly these grounds; apps/web's
 * unused presets said 300s. 60s wins, and the deltas are recorded on the
 * presets below.
 *
 * THAT ARGUMENT ONLY BITES WHEN A HUMAN IS WAITING TO SEE THE CHANGE. It is
 * why `static` and `asset` carry far longer windows without contradicting the
 * paragraph above, and why neither is a licence to stretch `public`:
 *
 * - `static` is read by crawlers on their own cadence. A crawler that indexes
 *   yesterday's sitemap is the normal case, not a defect — nobody is refreshing
 *   the page wondering why the publish has not appeared. `stale-while-revalidate`
 *   is acceptable HERE and only here for the same reason: the extra day of
 *   staleness it licenses is a day of crawler traffic no human is watching. The
 *   leak-guard test pins it to this one preset.
 * - `asset` is content-addressed. The R2 key changes when the bytes change, so
 *   a stored copy can never go stale — it can only be superseded, by a request
 *   for a different key. There is no invisible-publish window to bound, which
 *   is what makes 24h at the edge defensible where 60s is the ceiling on
 *   `public`.
 *
 * An earlier version of this comment said the sitemap routes "keep their own
 * inline header and stay outside this vocabulary rather than stretching
 * `public`". That was a convention with nothing enforcing it, and
 * `scripts/checks/check-data-access-contract.mjs` disagreed with it the moment
 * it ran: a hand-written header is a value nobody can change centrally, however
 * good the prose beside it. The gate is right — what was incomplete was the
 * vocabulary, so the two windows are named here instead.
 *
 * Keys are the preset names EXACTLY as authors write them in a route
 * declaration, so `per-viewer` is hyphenated rather than SCREAMING_SNAKE like
 * the rate-limit presets — the string in the config and the key in this object
 * must be the same token, or the vocabulary has two spellings.
 */
export const CACHE_PRESETS = {
  /**
   * Public - the body does not vary by viewer (60s browser + CDN).
   *
   * Byte-identical to what `public.ts` and `journeys-cache.ts` already emit, so
   * adopting it there changes nothing. The 300s in apps/web's `DYNAMIC_PUBLIC`
   * is the value that loses: it was never emitted (that preset has no callers),
   * and 300s is five times the KV invalidation window it would be papering over.
   */
  public: 'public, max-age=60, s-maxage=60',

  /**
   * Static - viewer-invariant documents on a crawler's cadence (1h + 1d SWR).
   *
   * The two `sitemap.xml` routes (platform-wide and per-org) and any equivalent
   * document whose only readers are crawlers. Byte-identical to what the
   * platform sitemap and apps/web's `CACHE_HEADERS.STATIC_PUBLIC` already
   * emitted by hand.
   *
   * THE PER-ORG SITEMAP'S 1800s IS THE VALUE THAT LOSES, and its stated reason
   * ("org content churns faster") does not survive the crawler argument: a
   * crawler's own revisit interval is hours to days, so halving a 3600s edge
   * window changes nothing any crawler can observe while costing an extra
   * origin render per hit. One window, one decision.
   *
   * THE ONLY PRESET CARRYING `stale-while-revalidate`, and the leak guard in
   * `__tests__/cache-presets.test.ts` pins it to this name alone. It licenses a
   * shared cache to serve an already-expired body for a further 24h while it
   * refreshes behind the scenes — an extension of the invisible-publish window
   * with no purge path, which is precisely what `public` must never have. It is
   * safe here only because no human is waiting on this body.
   */
  static: 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',

  /**
   * Asset - content-addressed bytes through the R2 proxies (1h browser, 24h CDN).
   *
   * `apps/web/src/lib/server/cdn-proxy.ts` and the local `dev-cdn` worker, both
   * of which stream an R2 object straight through on a path that bypasses the
   * bucket's own custom-domain cache rule. Byte-identical to what cdn-proxy
   * already emitted; dev-cdn's `public, max-age=3600` gains the shared window,
   * which is inert locally (nothing shared sits in front of a dev worker) and
   * makes the two proxies one decision rather than two.
   *
   * THE 24x ASYMMETRY IS DELIBERATE, not a typo for 3600. The shared copy is
   * what bounds R2 egress cost, and there is no correctness argument on the
   * other side of that trade: the key encodes the bytes, so a stored copy is
   * never stale — new bytes are a new key and therefore a new cache entry, and
   * a superseded key is simply never requested again. Shortening `s-maxage` to
   * 3600 would make the CDN re-fetch from R2 24 times more often and buy
   * nothing.
   *
   * It also keeps the worker path consistent with the buckets' own declared
   * rule: `edgeTtl: 86400` / `browserTtl: 3600` for the production asset
   * buckets in `.github/config/r2-infrastructure.json`, so an object served
   * through here caches exactly as its bucket intends. The preview buckets
   * declare a shorter 3600/300 and the worker path has never distinguished
   * them; that predates this preset and is not changed by it.
   */
  asset: 'public, max-age=3600, s-maxage=86400',

  /**
   * Per-viewer - a shared cache may store it, but never reuse it blind.
   *
   * `no-cache` is doing the real work here: RFC 9111 lets a shared cache STORE
   * a `no-cache` response but forbids serving it to any other request without
   * forwarding that request to the origin for validation. That is precisely
   * "cacheable for anonymous visitors, revalidated per viewer" — an anonymous
   * burst can be absorbed as 304s, and a signed-in viewer always gets their own
   * body. `max-age=0` is belt-and-braces for an intermediary that honours only
   * the freshness directive.
   *
   * NOTE THE MISSING `s-maxage`, and do not put one back. apps/web's
   * `DYNAMIC_PUBLIC_REVALIDATE` was
   * `public, max-age=0, s-maxage=300, stale-while-revalidate=3600` (verified
   * against commit f65cf5e7 — quote it in full, because dropping the
   * `stale-while-revalidate` under-states it by the 3600s a shared cache was
   * additionally licensed to serve the expired body) and was REMOVED from the
   * platform landing page for leaking: `max-age=0` fixes only the browser half,
   * while `s-maxage=300` still lets the edge hand one viewer's stored render to
   * the next, because shared caches key on URL and NEVER on Cookie. CI caught it
   * deterministically — miniflare's CF cache emulation honours `s-maxage` for
   * HTML by URL key alone. See the comment at the top of
   * `apps/web/src/routes/(platform)/+page.server.ts`.
   */
  'per-viewer': 'public, max-age=0, no-cache',

  /**
   * Private - the viewer's own browser only (the default when nothing is said).
   *
   * Byte-identical to what apps/web's `CACHE_HEADERS.PRIVATE` already emitted,
   * so adopting it there changed no bytes on any response. (Deliberately no
   * count of that object's entries here — it is a list under active edit, and a
   * number stated from across a package boundary goes stale silently.)
   * `no-cache` rather than a `max-age` so the browser revalidates on
   * every navigation instead of re-rendering a stale auth state from its own
   * disk.
   */
  private: 'private, no-cache',

  /**
   * Fresh - never stored anywhere, by anyone.
   *
   * For bodies that are not merely per-viewer but per-REQUEST: the HLS playlists
   * in `content-access.ts` embed short-lived presigned URLs and a per-user
   * token, so a copy on the browser's own disk outlives the credential in it.
   * Byte-identical to what that route already emits.
   */
  fresh: 'private, no-store',

  /**
   * Front - the kept copy of an org's Front, at the edge alone (Codex-4mxee.13).
   *
   * NOT A RESPONSE POLICY ANY ROUTE MAY DECLARE: no auth level's
   * `CachePresetForAuth` in worker-utils admits it, and apps/web's
   * `CACHE_HEADERS` has no entry for it. It is written by one caller, the edge
   * step in apps/web's `hooks.server.ts`, on the copy it stores with
   * `cache.put()` under the org's fixed key (`FRONT_COPY_PATH`), and a copy is
   * sent to a browser as `private` instead.
   *
   * VIEWER-INVARIANT BY CONSTRUCTION: a copy is made only from a GET of `/`
   * with no session cookie and no query, when no cookie was read, no read was
   * marked as failed, and nothing set a cookie.
   *
   * THE 900s IS THE ONE SHARED WINDOW WITH A PURGE PATH, which is what lets it
   * be 15 times `public`'s: every write that changes the Front purges the copy
   * by URL (`purgeOrgFront`, `requestFrontPurge` in worker-utils), so the
   * window bounds a purge that did not land, not a publish.
   * `max-age=0` keeps the signed-out page out of any browser that fetches the
   * copy's own address.
   */
  front: 'public, max-age=0, s-maxage=900',
} as const;

/** The seven preset names, as authors write them in a route declaration. */
export type CachePresetName = keyof typeof CACHE_PRESETS;

/**
 * `Cache-Control` STORED ON an R2 object whose key is overwritten in place.
 *
 * DELIBERATELY NOT A `CACHE_PRESETS` ENTRY, and the distinction is the whole
 * point of it living here separately. `CACHE_PRESETS` is a vocabulary of
 * PER-REQUEST RESPONSE policies, indexed by viewer-variance: `CachePresetName`
 * is what a route declares as `procedure({ policy: { cache } })`, it is
 * type-gated per auth level by `AllowedCache` in worker-utils, and
 * `selectHyperdrive` branches on it. This value is none of those things
 * — it is metadata written at PUT time onto a stored blob by
 * `r2.put(key, body, {}, { cacheControl })`, on an object that no auth level
 * can declare and no request resolves. Adding it to `CACHE_PRESETS` would make
 * an object-metadata string declarable as a route's response policy and would
 * put it in front of the Hyperdrive selector, which is a widening of that
 * vocabulary, not a use of it. `scripts/checks/check-data-access-contract.mjs`
 * RULE 3 makes the same distinction from the other side: its subject-exclusion
 * (c) is "R2 STORED-OBJECT METADATA … the presets, every one of which is about
 * viewer-variance, cannot express it".
 *
 * THE INVARIANT IT ENCODES: the key is REWRITTEN IN PLACE and is not
 * content-addressed. The org logo's key is a pure function of the org —
 * `logos/{orgId}/logo.{ext}` — with no timestamp, uuid or content hash, and
 * the public URL is `${r2PublicUrlBase}/${key}` with no version query.
 * Re-uploading writes NEW BYTES AT THE SAME URL.
 *
 * Until Codex-kk9nv.5 every still was keyed the same way
 * (`getContentThumbnailKey`, `getUserAvatarKey`,
 * `categories/{id}/cover/{size}.webp`,
 * `courses/{id}/{cover,hero,signature}/{size}.webp`), and those files are
 * still stored with this value. A still uploaded since then goes to a new
 * folder and is stored with {@link R2_IMMUTABLE_OBJECT_CACHE_CONTROL}.
 *
 * WHY EACH DIRECTIVE, given that:
 *
 * - NOT `immutable`, ever. This was `public, max-age=31536000, immutable` in
 *   `@codex/image-processing` and `public, max-age=31536000` in
 *   `@codex/platform-settings` until Codex-p3rre. Under RFC 8246 `immutable`
 *   tells a cache it MUST NOT revalidate for the whole window — not even on a
 *   user-initiated reload — so a replaced image kept serving the superseded
 *   bytes for up to a year, with no purge path. Both sites justified it with a
 *   claim about unique-per-upload filenames that the key builders contradict.
 * - `must-revalidate` is the exact inverse: past the window a cache MUST ask
 *   R2 before reusing a stored copy. R2 answers a conditional GET with a 304,
 *   so an unchanged image costs headers rather than bytes, and a replaced one
 *   is picked up on the first request after the window. The superseded bytes
 *   stop being SERVABLE rather than merely becoming "stale".
 * - `max-age=3600` is the browser window this platform has already chosen
 *   twice for these same bytes: `CACHE_PRESETS.asset` (the response the R2
 *   proxies emit over them) declares `max-age=3600`, and the production assets
 *   bucket declares `browserTtl: 3600` in
 *   `.github/config/r2-infrastructure.json`.
 * - NO `s-maxage`, deliberately. `CACHE_PRESETS.asset` pairs its 3600s browser
 *   window with 24h at the edge, and its stated licence for that asymmetry is
 *   that the bytes are CONTENT-ADDRESSED — "the key encodes the bytes, so a
 *   stored copy is never stale". That is precisely what is FALSE here, so the
 *   longer shared window is not available to these objects. With no `s-maxage`
 *   a shared cache falls back to `max-age`, so one hour bounds EVERY cache and
 *   not merely the browser.
 *
 * `public` is correct and is not the risk: these objects are viewer-invariant,
 * so no viewer can be served another's bytes. What is bounded here is how long
 * a SUPERSEDED image stays servable.
 *
 * OUT OF REACH FROM HERE: the production assets bucket also carries a
 * Cloudflare cache rule (`cacheEverything`, `edgeTtl: 86400`) that can override
 * what an object declares at the edge. That is bucket infrastructure, not
 * object metadata, and no value written at PUT time can constrain it.
 */
export const R2_OVERWRITTEN_OBJECT_CACHE_CONTROL =
  'public, max-age=3600, must-revalidate';

/**
 * `Cache-Control` STORED ON an R2 object that is never overwritten: every
 * still and page image since Codex-kk9nv.5. Each upload writes a new key (a
 * still's `{w}x{h}-{8 hex}` folder, a page image's fresh uuid), so the bytes
 * at a URL never change and a cache may keep them for a year without asking
 * (owner, 2026-10-21: "Cache forever"). A replaced picture is a NEW URL, so
 * nothing can serve the old one in its place, which is exactly what made
 * `immutable` wrong on the fixed keys above (Codex-p3rre).
 *
 * Not a `CACHE_PRESETS` entry, for the reason given on
 * {@link R2_OVERWRITTEN_OBJECT_CACHE_CONTROL}.
 */
export const R2_IMMUTABLE_OBJECT_CACHE_CONTROL =
  'public, max-age=31536000, immutable';

export const TIMEOUTS = {
  DEFAULT_TEST: 10000,
  LONG_TEST: 60000,
} as const;

export const STREAMING = {
  DEFAULT_EXPIRY_SECONDS: 3600, // 1 hour
} as const;

export const R2_DEFAULTS = {
  MAX_RETRIES: 3,
  BASE_DELAY_MS: 100,
  MAX_DELAY_MS: 2000,
  MAX_EXPIRY_SECONDS: 604800, // 7 days (AWS limit)
} as const;

export const ANALYTICS = {
  TREND_DAYS_DEFAULT: 30,
  MAX_RANGE_DAYS: 365,
} as const;

export const CACHE_TTL = {
  BRAND_CACHE_SECONDS: 604800, // 7 days
  BRAND_CACHE_REFRESH_MS: 24 * 60 * 60 * 1000, // 24 hours
  /**
   * Slug-keyed public org reads: `/public/:slug/info`, `/stats`, `/creators`.
   *
   * WHY 4 HOURS AND NOT 30 MINUTES. Measured on production 2026-09-07 over the
   * 6h14m after the stats gauge deployed: the aggregate hit rate was 83.9%, but
   * the marginal OVERNIGHT traffic hit at exactly 50% (+10 hits / +10 misses
   * over ~4 idle hours). The log timeline shows why — isolated clusters of ~3
   * reads at 23:56, 00:15, 01:19, 01:31, 02:54, with gaps of 12–83 min. A 30
   * minute TTL expires inside the longer gaps, so each visitor missed, refetched
   * from Neon, wrote a slot, and expired again before the next one arrived. 4h
   * covers every gap observed. The KV census corroborated it exactly: the only
   * surviving data key was `org:tiers`, the one slot on `ttl: 86400`.
   *
   * WHY IT IS SAFE, verified rather than assumed:
   * - Version keys NEVER expire (Codex-kgrdp.5), so a data TTL can never
   *   outlive the version key that stales it. Raising this cannot resurrect a
   *   staled slot — that failure mode is closed by construction, not by tuning.
   * - One version key per `id`. Info and stats are versioned by the slug,
   *   the creators list by `org:{slug}:creators` (Codex-kk9nv.9), and
   *   `invalidateOrgPublicCaches(slug)` stales all three together. A listed
   *   member's profile write stales only the creators list.
   * - Every mutation path that changes these reads bumps that key: content
   *   publish/unpublish/delete (`bumpOrgContentVersion` in `@codex/worker-utils` -> `invalidateOrgSlugCache`),
   *   org settings + branding (`settings.ts`), membership (`members.ts`), and
   *   slug rename (`invalidateOrgSlugCacheEntry`).
   *
   * WHY NOT 24 HOURS. `invalidateOrgSlugCache` swallows its errors and names
   * this TTL as its backstop ("Non-critical — slug cache expires via TTL"), and
   * it runs inside `waitUntil`. So this number bounds the blast radius of a
   * FAILED bump, not of normal operation. Hours is a tolerable window for a
   * stale content count on a public page; a day is not.
   */
  ORG_PUBLIC_INFO_SECONDS: 4 * 60 * 60, // 4 hours

  /**
   * The org's public info when a part of it failed and was served as its
   * fallback, or its intro film had no R2 host to resolve against
   * (Codex-376dl). Short, so a blip clears in minutes and not after 4h; not
   * zero, so a read that keeps failing costs the database one read per org
   * per minute rather than one per page view. 60 is KV's floor for
   * `expirationTtl`. What a visitor sees can lag by up to three such
   * windows: this slot, KV's default 60s edge read cache (the read passes no
   * `cacheTtl`), and the `/info` route's `public` 60s CDN and browser cache.
   */
  ORG_PUBLIC_INFO_PARTIAL_SECONDS: 60,
} as const;
