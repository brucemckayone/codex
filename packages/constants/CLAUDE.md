# @codex/constants

Shared constants and utilities. Zero dependencies — safe to import anywhere.

## Service Ports & URLs

**MUST** use `buildServiceUrl(service, env)` from `@codex/urls` — NEVER hardcode ports or URLs. (`getServiceUrl` was relocated to `@codex/urls` in WP-3 and is not exported from this package.)

```ts
import { buildServiceUrl } from '@codex/urls';

const authUrl = buildServiceUrl('auth', env);       // → https://auth.revelations.studio (prod)
const contentUrl = buildServiceUrl('content', env); // → http://localhost:4001 (dev)
```

**`ServiceName`** values (type lives in `@codex/urls`): `'auth' | 'content' | 'access' | 'org' | 'ecom' | 'admin' | 'identity' | 'notifications' | 'media'`

`buildServiceUrl` (in `@codex/urls`) resolves via env vars first (`AUTH_WORKER_URL`, `API_URL`, `ORG_API_URL`, etc.), then falls back to `ENV_HOSTS` defaults. Validates env-var URLs through `validateServiceUrl()` (SSRF protection).

| Service | Port | Env var override |
|---|---|---|
| `auth` | 42069 | `AUTH_WORKER_URL` |
| `content` / `access` | 4001 | `API_URL` |
| `org` | 42071 | `ORG_API_URL` |
| `ecom` | 42072 | `ECOM_API_URL` |
| `admin` | 42073 | `ADMIN_API_URL` |
| `identity` | 42074 | `IDENTITY_API_URL` |
| `notifications` | 42075 | `NOTIFICATIONS_API_URL` |
| `media` | 4002 | `MEDIA_API_URL` |

`SERVICE_PORTS` is also exported (object of port numbers) — use for reference but not for building URLs.

## Environment

```ts
isDev(env)           // true in development/test; accepts Env object or boolean
ENV_NAMES            // { PRODUCTION, STAGING, DEV_REMOTE: 'dev', DEVELOPMENT, TEST }
validateServiceUrl(url, requireHttps?) // SSRF protection — throws on private IPs in prod
```

**SSRF protection**: blocks `javascript:`, `data:`, `file:` protocols; cloud metadata (`169.254.169.254`, `metadata.google.internal`); private IPs (10.x, 172.16-31.x, 192.168.x, 127.x) when `requireHttps=true`.

## Cookies

```ts
getCookieConfig(env?, host?, options?)  // lives in @codex/urls (cookie-config.ts) — moved out of constants in WP-5a
// Returns: { path, httpOnly, secure, sameSite, domain?, maxAge? }
// secure=true always in prod; false only for localhost/lvh.me/nip.io in dev
// domain=.revelations.studio in prod (or COOKIE_DOMAIN env var)
// domain=.lvh.me in dev when host contains lvh.me

COOKIES.SESSION_NAME  // 'codex-session'
COOKIES.SESSION_MAX_AGE  // 2592000s (30 days)
COOKIES.TOKEN_MAX_AGE    // 300s (5 minutes)
```

## Commerce

```ts
FEES.PLATFORM_PERCENT    // 1000 (10.00% in basis points)
FEES.SUBSCRIPTION_ORG_PERCENT  // 1500 (15.00%)
CURRENCY                 // { GBP: 'gbp', USD: 'usd', EUR: 'eur' }
STRIPE_EVENTS            // checkout.session.completed, customer.subscription.*, etc.
PURCHASE_STATUS          // { PENDING, COMPLETED, FAILED, REFUNDED }
SUBSCRIPTION_STATUS      // { ACTIVE, PAST_DUE, CANCELLING, CANCELLED, INCOMPLETE, PAUSED }
BILLING_INTERVAL         // { MONTH, YEAR }
CONNECT_ACCOUNT_STATUS   // { ONBOARDING, ACTIVE, RESTRICTED, DISABLED }
REFUND_WINDOW_DAYS       // 14: support's refund window, from Stripe's charge.created
STRIPE_ENV_METADATA_KEY            // 'codex_env': the environment tag on every Stripe object
STRIPE_SUPPORT_KEY_METADATA_KEY    // 'codex_support_key': a support refund's idempotency key
STRIPE_REQUESTED_BY_METADATA_KEY   // 'codex_requested_by': who in support issued a refund
```

**Support refund metadata** (Codex-2hxff.28): a support refund carries `codex_support_key`, so a retried submission finds the refund it already made, and `codex_requested_by`, which `supportRequesterOf` (`@codex/purchase`) reads into `refunds.requested_by_user_id`. Use these constants on both sides, never the literals.

**Default currency is GBP (£)**, not USD.

**`REFUND_WINDOW_DAYS`** (Codex-2hxff.28, owner decision Q1): support can refund a payment for 14 × 24 hours after Stripe's `charge.created`, so a renewal's window runs from that renewal. Read it only through `refundWindow(chargeCreatedSeconds, now)` in `@codex/payments`, so the page and the refund route cannot disagree. Only the support refund route enforces it: Dashboard refunds and the platform's own refunds (duplicates, early cancels, the early-fraud refund) are not support decisions.

## Limits & File Sizes

```ts
PAGINATION           // { DEFAULT: 20, MAX: 100 }
FILE_SIZES           // { LOGO_MAX_BYTES: 5MB, IMAGE_MAX_BYTES: 5MB, MEDIA_MAX_BYTES: 5GB, MEDIA_MIN_BYTES: 1KB }
R2_DEFAULTS          // { MAX_RETRIES: 3, BASE_DELAY_MS: 100, MAX_EXPIRY_SECONDS: 604800 }
STREAMING            // { DEFAULT_EXPIRY_SECONDS: 3600 }
CACHE_TTL            // { BRAND_CACHE_SECONDS: 604800, ORG_PUBLIC_INFO_SECONDS: 1800 }
VIDEO_PROGRESS       // { COMPLETION_THRESHOLD: 0.95 }
```

## Rate Limit Presets

Used by `@codex/security`'s `RATE_LIMIT_PRESETS`:

```ts
RATE_LIMIT_PRESETS   // { AUTH, STRICT, STREAMING, API, WEB } — no WEBHOOK preset (webhooks are HMAC-authenticated; a per-IP cap only breaks retries)
// AUTH: 5/15min, STRICT: 20/min, STREAMING: 60/min, API: 100/min, WEB: 300/min
```

## Cache Presets

The ONE caching vocabulary for both data-access layers. Workers name a preset on
the `procedure()` policy; `apps/web` names the same one via `CACHE_HEADERS`. It
lives here, and imports nothing, precisely so a Worker can reach it — the previous
table lived in `apps/web/src/lib/server/cache.ts`, which imports
`@cloudflare/workers-types`, so no worker could.

```ts
CACHE_PRESETS   // { public, static, asset, per-viewer, private, fresh }
type CachePresetName

R2_OVERWRITTEN_OBJECT_CACHE_CONTROL  // stored ON an object, not sent per request
```

Presets are named by **who may store the body**, not by window length. The test an
author applies is viewer-INVARIANCE: *would two different viewers get the same
bytes?*

| preset | for |
|---|---|
| `public` | body identical for every viewer (60s — see below) |
| `static` | crawler-read documents; staleness not user-visible. The only preset carrying `stale-while-revalidate` |
| `asset` | content-addressed media; the key changes when the bytes do, so a stored copy can only be superseded, never stale |
| `per-viewer` | may differ per viewer; a shared cache may STORE but must revalidate before reuse |
| `private` | the viewer's own browser only. **The default when nothing is declared** |
| `fresh` | stored nowhere, by anyone (per-REQUEST bodies — presigned URLs, per-user tokens) |

Which auth level may declare which is enforced in the TYPE system by
`@codex/worker-utils`, not here:

```
auth 'none'                                   -> any preset
auth 'optional'                               -> per-viewer | private | fresh
                                              -> public ONLY with variesBySession: false
auth 'required' | 'worker' | 'platform_owner' -> private | fresh
```

`variesBySession: false` is an ASSERTION about the handler, not a hint:
`auth: 'optional'` covers routes that ignore the session (safely shared-cacheable)
and routes that branch on it (publicly caching those hands one member's data to the
next visitor). No type can tell them apart, so the author states it — and the
dangerous reading is the default.

**Why `public` is only 60s.** Freshness here is event-driven: a publish bumps one
KV version and every `VersionedCache` entry for that org stales at once. No such
event can reach a CDN, so a shared window is a window during which a publish is
INVISIBLE, and it must not outlive the mechanism meant to make the publish visible.
That argument does not generalise, which is why `static` and `asset` may hold longer
windows.

**Why `per-viewer` has no `s-maxage`, and must never gain one.** `apps/web`'s
deleted `DYNAMIC_PUBLIC_REVALIDATE` was `public, max-age=0, s-maxage=300,
stale-while-revalidate=3600`. `max-age=0` fixes only the BROWSER half; `s-maxage`
still lets the edge hand one viewer's stored render to the next, because shared
caches key on URL and NEVER on Cookie. CI reproduced it on 2026-05-28. `no-cache` is
what makes `per-viewer` safe: RFC 9111 lets a shared cache store the body but
forbids serving it to anyone else without revalidating at origin.

Enforced by `scripts/checks/check-data-access-contract.mjs` in the static-analysis
job, which has NO waiver list by design. If a response genuinely needs a window the
vocabulary lacks, ADD A PRESET here with its reasoning — do not hand-write the
value at the call site.

## MIME Types & Headers

```ts
MIME_TYPES           // { APPLICATION: { JSON }, IMAGE: { ... }, VIDEO: { ... }, ... }
HEADERS              // { CONTENT_TYPE, WORKER_SIGNATURE, WORKER_TIMESTAMP, ... }
SUPPORTED_IMAGE_MIME_TYPES  // Set of allowed image MIME types
SUPPORTED_MEDIA_MIME_TYPES  // Set of allowed video/audio MIME types
MIME_TO_EXTENSION    // Map from MIME type to file extension
```

## Content & Database Constants

```ts
CONTENT_STATUS       // { DRAFT, PUBLISHED, ARCHIVED }
MEDIA_STATUS         // { PENDING, PROCESSING, READY, FAILED }
CONTENT_TYPES        // { VIDEO, AUDIO, WRITTEN }
MEDIA_TYPES          // { VIDEO, AUDIO }
VISIBILITY           // { PUBLIC, MEMBERS, PURCHASERS, PRIVATE }
ACCESS_TYPES         // { FREE, PAID, MEMBERS_ONLY, ... }
CONTENT_ACCESS_TYPE  // content access type constants
isGrantableContent(c) // can a support grant open it? paid or tier only — mirrors decideContentAccess (Codex-2hxff.21)
isPublicContent(p)    // may its body go out unchecked? isFree AND no gate (all six) — the public API and the detail pages share it (Codex-039vo)

ORGANIZATION_ROLES   // { OWNER, ADMIN, CREATOR, SUBSCRIBER, MEMBER }
ORGANIZATION_STATUS  // org status constants
DB_METHODS           // { LOCAL_PROXY, NEON_BRANCH, PRODUCTION }
POSTGRES_ERROR_CODES // { UNIQUE_VIOLATION: '23505', FOREIGN_KEY_VIOLATION: '23503', NOT_NULL_VIOLATION: '23502' }
```

## URLs & Subdomains

```ts
DOMAINS              // { PROD: 'revelations.studio', STAGING: 'staging.revelations.studio', DEV_REMOTE: 'dev.revelations.studio', DEV: 'lvh.me', LOCAL: 'localhost' }
RESERVED_SUBDOMAINS  // Array of reserved org slug names (cdn, api, auth, www, admin, etc.)
RESERVED_SUBDOMAINS_SET  // Set<string> for O(1) lookups
PLATFORM_SUPPORT_EMAIL   // 'support@revelations.studio': every "Contact support" mailto in apps/web
```

**`PLATFORM_SUPPORT_EMAIL`** (owner decision 2026-10-24, Codex-2hxff.60) replaced the undeliverable `support@codex.example`. It is a literal, not built from `DOMAINS.PROD`, because the domain may change and the mailbox would not move with it. Confirm the mailbox exists and is read before production (Codex-5vvwj.1). apps/web builds its links with `supportMailto(subject)` (`$lib/utils/support-mailto.ts`), never by hand.

**MUST** check `isReservedSubdomain(slug)` when validating org slugs (built into `createOrganizationSchema` in `@codex/validation`). The helper adds the `cdn-` prefix rule on top of `RESERVED_SUBDOMAINS_SET` — reading the Set directly re-opens that gap.

## Security & Observability Constants

```ts
AUTH_ROLES           // { USER: 'customer', CREATOR, ADMIN, SYSTEM, PLATFORM_OWNER }
CSP_DIRECTIVES       // CSP directive constants for security headers
SENSITIVE_KEYS       // Array of field names to redact in logs
SENSITIVE_PATTERNS   // Regex patterns for detecting sensitive data
LOG_LEVELS           // { DEBUG, INFO, WARN, ERROR }
```

## Infrastructure Keys

```ts
INFRA_KEYS.R2        // { ACCOUNT_ID, ACCESS_KEY_ID, SECRET_ACCESS_KEY, BUCKET_MEDIA }
INFRA_KEYS.STRIPE    // { SECRET_KEY, WEBHOOK_SECRET }
INFRA_KEYS.DATABASE  // { URL, URL_LOCAL_PROXY }
```

## Strict Rules

- **MUST** use `buildServiceUrl(service, env)` from `@codex/urls` — NEVER hardcode URLs or port numbers
- **MUST** use `RESERVED_SUBDOMAINS_SET` for org slug validation
- **MUST** use `getCookieConfig(env)` for cookie configuration
- **MUST** name a `CACHE_PRESETS` preset for any RESPONSE `Cache-Control` — NEVER hand-write the value; add a preset here instead
- **MUST** use `R2_OVERWRITTEN_OBJECT_CACHE_CONTROL` for `r2.put(..., { cacheControl })` on a key that is rewritten in place, and NEVER add it to `CACHE_PRESETS`. Object metadata written at PUT time is not a per-request policy: `CachePresetName` is what a route declares, is type-gated per auth level by `AllowedCache`, and is read by `selectHyperdrive` — none of which an R2 blob participates in. `check-data-access-contract.mjs` RULE 3 makes the same split in its subject-exclusion (c)
- **NEVER** put an `s-maxage` on a preset whose body can vary by viewer
- **NEVER** add side effects to this package — it must be pure constants/functions

## Reference Files

- `packages/constants/src/urls.ts` — `SERVICE_PORTS`, `DOMAINS`, `RESERVED_SUBDOMAINS`, `PLATFORM_SUPPORT_EMAIL`
- `packages/constants/src/env.ts` — `ENV_NAMES`, `isDev`, `isDevRemote`, `validateServiceUrl`, `INFRA_KEYS` (URL building moved to `@codex/urls`)
- `packages/constants/src/cookies.ts` — `COOKIES`, `CookieConfig` (`getCookieConfig` moved to `@codex/urls`)
- `packages/constants/src/limits.ts` — `PAGINATION`, `FILE_SIZES`, `RATE_LIMIT_PRESETS`, `CACHE_TTL`, `CACHE_PRESETS`, `CachePresetName`, `R2_OVERWRITTEN_OBJECT_CACHE_CONTROL`
- `packages/constants/src/commerce.ts` — `FEES`, `CURRENCY`, `STRIPE_EVENTS`, `PURCHASE_STATUS`, `REFUND_WINDOW_DAYS`
- `packages/constants/src/content.ts` — `CONTENT_STATUS`, `MEDIA_STATUS`, `CONTENT_TYPES`, `VISIBILITY`
- `packages/constants/src/mime.ts` — `MIME_TYPES`, `HEADERS`, `SUPPORTED_*_MIME_TYPES`
- `packages/constants/src/database.ts` — `POSTGRES_ERROR_CODES`, `ORGANIZATION_ROLES`, `DB_METHODS`
