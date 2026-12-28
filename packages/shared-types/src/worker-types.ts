/**
 * Shared Worker Types
 *
 * Common type definitions for all Cloudflare Workers in the Codex platform.
 * These types ensure consistency across all API workers.
 */

import type { ObservabilityClient } from '@codex/observability';

/** An address with a name. Without a name it goes as a plain string. */
type CloudflareEmailAddress = string | { email: string; name: string };

/**
 * Cloudflare's `send_email` binding, as far as we use it. Our own type, because
 * the installed `@cloudflare/workers-types` knows only the older call, which
 * takes a finished mail. A refusal is thrown, with a `code`.
 *
 * @see https://developers.cloudflare.com/email-service/api/send-emails/workers-api/
 */
export interface CloudflareEmailBinding {
  send(message: {
    to: CloudflareEmailAddress;
    from: CloudflareEmailAddress;
    subject: string;
    html: string;
    text: string;
    headers?: Record<string, string>;
  }): Promise<{ messageId: string }>;
}

/**
 * Standard Cloudflare Workers Bindings
 * Environment variables and resources available to all workers
 */
export type Bindings = {
  // ==========================================================================
  // Required Bindings (every worker needs these)
  // ==========================================================================

  /**
   * Environment name (development, staging, production)
   */
  ENVIRONMENT: string;

  /**
   * Database connection URL (Neon PostgreSQL)
   */
  DATABASE_URL: string;

  /**
   * Shared secret for worker-to-worker HMAC authentication
   */
  WORKER_SHARED_SECRET: string;

  // ==========================================================================
  // Optional Bindings (worker-specific)
  // ==========================================================================

  /**
   * Database method (PRODUCTION for connection pooling, LOCAL for direct)
   */
  DB_METHOD?: string;

  /**
   * Local database URL for development/testing
   * Used when DB_METHOD=LOCAL_PROXY to connect via Docker/Neon proxy
   * Format: postgresql://postgres:postgres@db.localtest.me:5432/main
   */
  DATABASE_URL_LOCAL_PROXY?: string;

  /**
   * Hyperdrive binding for the Neon connection (Codex-s1i7h).
   *
   * OPTIONAL AND INERT TODAY: no wrangler config declares it, so it is
   * `undefined` in every deployed worker and the database factories resolve
   * `DATABASE_URL` exactly as before. The day a Hyperdrive config exists, the
   * shared per-request client accepts its `connectionString` as an override
   * and connections ride Hyperdrive's pooler — a config-only change, which is
   * why the binding is declared before any config references it.
   */
  HYPERDRIVE?: import('@cloudflare/workers-types').Hyperdrive;

  /**
   * Hyperdrive binding with QUERY CACHING DISABLED (Codex-s1i7h).
   *
   * Hyperdrive caches read queries for 60s plus a 15s
   * stale-while-revalidate window, and does NOT purge on write — a 75s
   * staleness window. That is wrong for any route that must observe its own
   * write, or a write made moments earlier in the same session, so those
   * routes connect through this binding instead.
   *
   * The hazard is STALENESS, not cross-tenant leakage: Hyperdrive keys its
   * cache on query text plus bound parameters, and every scoped query in this
   * codebase binds its creator/org id, so two tenants never share an entry.
   * A route reading a stale row is the failure to design against.
   *
   * WHICH BINDING A ROUTE GETS IS DERIVED, NOT CHOSEN — the service registry
   * maps `policy.cache` onto it (`public`/`static`/`asset` are
   * shared-cacheable and get {@link HYPERDRIVE}; `private`, `fresh` and an
   * absent preset get this one). With 199 `procedure()` call sites, a
   * per-route judgement call would be wrong somewhere within a month.
   */
  HYPERDRIVE_UNCACHED?: import('@cloudflare/workers-types').Hyperdrive;

  /**
   * Web application URL for CORS
   */
  WEB_APP_URL?: string;

  /**
   * API URL for CORS
   */
  API_URL?: string;

  /**
   * Native Workers Rate Limiting bindings, one per preset.
   *
   * Names are the canonical `bindingName` values in
   * `RATE_LIMIT_PRESETS` (@codex/constants) and MUST match the `ratelimits`
   * entries in each worker's wrangler config. These replaced the retired
   * `RATE_LIMIT_KV` namespace, which spent a KV read AND a KV write out of the
   * account-wide 1,000-writes/day budget on every single request
   * (Codex-kgrdp.17).
   */
  RATE_LIMIT_STRICT?: import('@cloudflare/workers-types').RateLimit;
  RATE_LIMIT_STREAMING?: import('@cloudflare/workers-types').RateLimit;
  RATE_LIMIT_API?: import('@cloudflare/workers-types').RateLimit;
  RATE_LIMIT_WEB?: import('@cloudflare/workers-types').RateLimit;

  /**
   * `RateLimitDO` namespace — the SQLite Durable Object store.
   *
   * Only the `auth` preset needs it: 5 requests per 15 minutes is not
   * expressible on the native binding, whose period must be exactly 10 or 60
   * seconds. Bound on the auth worker only.
   */
  RATE_LIMIT_DO?: import('@cloudflare/workers-types').DurableObjectNamespace;

  /**
   * media-api's MediaStatusObject namespace (Codex-l2c48.9): live media
   * status for studio tabs. Bound on media-api only; reach it through
   * statusObjectFor() in @codex/worker-utils, never directly.
   */
  MEDIA_STATUS?: import('@cloudflare/workers-types').DurableObjectNamespace;

  /**
   * organization-api's FrontPurgeLater namespace (Codex-4mxee.13): one object
   * per org, which purges the org's kept Front again once every region reads
   * the write. Bound on organization-api only; reached through
   * `purgeOrgFront` in @codex/worker-utils, never directly.
   */
  FRONT_PURGE_LATER?: import('@cloudflare/workers-types').DurableObjectNamespace;

  /**
   * Session caching KV namespace
   * Used for caching authenticated sessions to reduce database load
   */
  AUTH_SESSION_KV?: import('@cloudflare/workers-types').KVNamespace;

  /**
   * Cache KV namespace
   * Used for versioned caching of user profiles, preferences, and other data
   */
  CACHE_KV?: import('@cloudflare/workers-types').KVNamespace;

  /**
   * R2 bucket binding for media storage (PRIVATE)
   * Used for HLS streams, original uploads, and other protected content
   * Access requires presigned URLs
   */
  MEDIA_BUCKET?: import('@cloudflare/workers-types').R2Bucket;

  /**
   * R2 bucket binding for public assets (PUBLIC)
   * Used for thumbnails, avatars, logos, and other publicly accessible content
   * Direct URL access without signatures
   */
  ASSETS_BUCKET?: import('@cloudflare/workers-types').R2Bucket;

  /**
   * Cloudflare Account ID for R2 endpoint
   */
  R2_ACCOUNT_ID?: string;

  /**
   * Cloudflare API token used by dev-only DevDomainService for
   * Workers Custom Domain provisioning. Optional — when absent the
   * service no-ops. Only the organization-api worker needs this binding;
   * it's included on all workers' Bindings type for simplicity.
   */
  CLOUDFLARE_API_TOKEN?: string;

  /**
   * Cloudflare Account ID used by dev-only DevDomainService alongside
   * CLOUDFLARE_API_TOKEN. Optional.
   */
  CLOUDFLARE_ACCOUNT_ID?: string;

  /**
   * R2 API token Access Key ID
   */
  R2_ACCESS_KEY_ID?: string;

  /**
   * R2 API token Secret Access Key
   */
  R2_SECRET_ACCESS_KEY?: string;

  /**
   * R2 bucket name for media storage (private bucket)
   */
  R2_BUCKET_MEDIA?: string;

  /**
   * R2 bucket name for public assets (thumbnails, avatars, logos)
   */
  R2_BUCKET_ASSETS?: string;

  /**
   * Public URL base for R2 bucket (e.g., https://cdn.revelations.studio)
   * Used to generate public URLs for logo uploads and other static assets
   */
  R2_PUBLIC_URL_BASE?: string;

  /**
   * Backblaze B2 Endpoint
   */
  B2_ENDPOINT?: string;

  /**
   * Backblaze B2 Key ID
   */
  B2_KEY_ID?: string;

  /**
   * Backblaze B2 Application Key
   */
  B2_APP_KEY?: string;

  /**
   * Backblaze B2 Bucket Name
   */
  B2_BUCKET?: string;

  /**
   * Stripe API secret key
   */
  STRIPE_SECRET_KEY?: string;

  /**
   * Stripe webhook signing secret for payment events
   */
  STRIPE_WEBHOOK_SECRET_PAYMENT?: string;

  /**
   * Stripe webhook signing secret for subscription events
   */
  STRIPE_WEBHOOK_SECRET_SUBSCRIPTION?: string;

  /**
   * Stripe webhook signing secret for Connect account events
   */
  STRIPE_WEBHOOK_SECRET_CONNECT?: string;

  /**
   * Stripe webhook signing secret for booking/checkout events
   */
  STRIPE_WEBHOOK_SECRET_BOOKING?: string;

  /**
   * Stripe webhook signing secret for dispute events
   */
  STRIPE_WEBHOOK_SECRET_DISPUTE?: string;

  /**
   * The locked Stripe Billing Portal configuration id (`bpc_...`) passed on
   * every portal session — payment methods and invoices only (Codex-2hxff.4).
   * ecom-api only. Without it the portal refuses to open.
   */
  STRIPE_PORTAL_CONFIGURATION_ID?: string;

  // ==========================================================================
  // Email / Notifications
  // ==========================================================================

  /**
   * Email sender address for notifications
   */
  FROM_EMAIL?: string;

  /**
   * Email sender name for notifications
   */
  FROM_NAME?: string;

  /**
   * Resend API key for email delivery (production)
   */
  RESEND_API_KEY?: string;

  /**
   * Cloudflare's email service. notifications-api in production only.
   */
  EMAIL?: CloudflareEmailBinding;

  /**
   * Which service sends: `cloudflare`, or Resend for anything else. When it is
   * Cloudflare, Resend is the reserve.
   */
  EMAIL_SERVICE?: string;

  /**
   * Addresses that already go through Cloudflare while Resend sends the rest,
   * with commas between them. A secret, because they are people's addresses.
   * NEVER a plain var of this name in wrangler.jsonc: that deletes the secret.
   */
  EMAIL_TRY_CLOUDFLARE?: string;

  /**
   * MailHog URL for email testing (development)
   */
  MAILHOG_URL?: string;

  /**
   * Use mock email provider (console logging)
   */
  USE_MOCK_EMAIL?: string;

  // ==========================================================================
  // RunPod Transcoding Service
  // ==========================================================================

  /**
   * RunPod API key for authentication
   */
  RUNPOD_API_KEY?: string;

  /**
   * RunPod serverless endpoint ID
   */
  RUNPOD_ENDPOINT_ID?: string;

  /**
   * The max workers the RunPod endpoint should have (default 5). RunPod
   * scales an idle endpoint down (2 after 3 days, 0 = paused after 7);
   * media-api raises it back to this.
   */
  RUNPOD_WORKERS_MAX?: string;

  /**
   * RunPod webhook signing secret (HMAC-SHA256)
   * Used to verify incoming webhook callbacks from RunPod
   */
  RUNPOD_WEBHOOK_SECRET?: string;

  /**
   * Base URL for RunPod webhook callbacks
   * e.g., https://api.example.com - used to construct webhook URLs
   */
  RUNPOD_WEBHOOK_BASE_URL?: string;

  /**
   * RunPod API base URL override (for tests)
   */
  RUNPOD_API_URL?: string;

  /**
   * Direct URL for the transcoding endpoint (local dev).
   * When set, bypasses RunPod API URL construction and calls this URL as-is.
   * e.g. http://localhost:8000/runsync for a locally running container.
   */
  RUNPOD_DIRECT_URL?: string;

  /**
   * Override webhook callback URL for transcoding (local dev).
   * When set, the transcoder calls this URL instead of API_URL.
   * e.g. http://host.docker.internal:4002 for Docker → host networking.
   */
  TRANSCODING_WEBHOOK_URL?: string;

  // ==========================================================================
  // Worker-to-Worker Communication
  // ==========================================================================

  /**
   * Media API worker URL for triggering transcoding
   * Used by content-api to call media-api internal endpoints
   */
  MEDIA_API_URL?: string;

  // ==========================================================================
  // Cloudflare Cache Purge
  // ==========================================================================

  /**
   * Cloudflare Zone ID of the zone serving `R2_PUBLIC_URL_BASE`, for cache
   * purges. identity-api purges a deleted account's avatars with it
   * (Codex-kk9nv.15); unset there, the purge is skipped and logged.
   */
  CF_ZONE_ID?: string;

  /**
   * Cloudflare API token with that zone's Cache Purge permission and nothing
   * else. A secret, set beside `CF_ZONE_ID`.
   */
  CF_API_TOKEN?: string;
};

/**
 * Context Variables
 * Data set during request processing by middleware
 *
 * NOTE: This is an interface (not type) to allow declaration merging.
 * Service packages augment this interface to add their service types:
 * - @codex/content adds: contentService, mediaItemService
 * - @codex/access adds: contentAccessService
 */
export interface Variables {
  /**
   * Authenticated user session
   * Set by requireAuth middleware
   */
  session?: SessionData;

  /**
   * Authenticated user data
   * Set by requireAuth middleware
   */
  user?: UserData;

  /**
   * Observability client
   * Set by observability middleware
   */
  obs?: ObservabilityClient;

  /**
   * Request ID for tracking and correlation
   * Set by request tracking middleware
   */
  requestId?: string;

  /**
   * Client IP address
   * Extracted from Cloudflare headers
   */
  clientIP?: string;

  /**
   * User agent string
   * For security auditing and analytics
   */
  userAgent?: string;

  /**
   * Worker authentication flag
   * Set when request authenticated via worker-to-worker HMAC
   */
  workerAuth?: boolean;

  /**
   * Organization context (for multi-tenant operations)
   * Set when route is organization-scoped
   */
  organizationId?: string;

  /**
   * User's role within the organization
   * Set by withPolicy middleware when requireOrgMembership is true
   */
  organizationRole?: string;

  /**
   * Full organization membership details
   * Set by withPolicy middleware when requireOrgMembership is true
   */
  organizationMembership?: {
    role: string;
    status: string;
    joinedAt: Date;
  };

  /**
   * Raw request body stored by middleware
   * Used by webhook handlers that need to verify signatures before parsing JSON
   * Set by signature verification middleware (e.g., verifyRunpodSignature)
   */
  rawBody?: string;
}

/**
 * User session data — canonical wire shape for `ctx.session` (Hono Variables).
 *
 * Matches what `requireAuth`/`optionalAuth` in @codex/security populate via
 * `c.set('session', ...)`. Narrow + index-signature-free so handlers reading
 * `ctx.session.<field>` get real type checking (no silent-undefined trap).
 *
 * History: this type previously declared `token?: string` and a
 * `[key: string]: unknown` index signature, which masked the divergence with
 * @codex/security's strict `SessionAuthRow` shape. iter-004 F4 documented
 * the bug; the canonical shape narrowing is the fix.
 */
export type SessionData = {
  id: string;
  userId: string;
  token: string;
  expiresAt: Date | string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
};

/**
 * User profile data
 * Full user profile returned by getProfile API endpoint
 * Single source of truth for profile-related types across all workers
 */
export type UserProfile = {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  /** Profile image URL (also aliased as avatarUrl in some contexts) */
  image: string | null;
  /**
   * Whether `image` is the user's own upload, not their sign-in provider's
   * picture. Only an upload can be removed (Codex-kk9nv.10).
   */
  hasCustomAvatar: boolean;
  /** Username handle */
  username: string | null;
  /** User bio/description */
  bio: string | null;
  /** Social media links */
  socialLinks: {
    website?: string;
    twitter?: string;
    youtube?: string;
    instagram?: string;
  } | null;
};

/**
 * The ANONYMOUS-READABLE subset of a creator's profile, served by
 * `GET /api/user/public/:username` and rendered by the
 * `creators.<host>/<username>` pages.
 *
 * Deliberately NOT `Pick<UserProfile, ...>` and deliberately NOT a
 * `UserProfile` with fields omitted: this is its own contract, so widening
 * `UserProfile` later cannot silently widen what an unauthenticated caller
 * receives. In particular there is no `email` and no `username` — the caller
 * already knows the username, it asked by it.
 */
export type PublicCreatorProfile = {
  id: string;
  name: string;
  /** Custom uploaded avatar if present, else the OAuth-provider image. */
  image: string | null;
  bio: string | null;
  socialLinks: {
    website?: string;
    twitter?: string;
    youtube?: string;
    instagram?: string;
  } | null;
};

/**
 * User data — canonical wire shape for `ctx.user` (Hono Variables).
 *
 * Matches what `requireAuth`/`optionalAuth` in @codex/security populate via
 * `c.set('user', ...)` from the sessions/users join. Narrow + index-signature-free
 * so handlers reading `ctx.user.<field>` get real type checking.
 *
 * Profile fields (`username`, `bio`, `socialLinks`) are NOT on this type by
 * design — they live on `UserProfile` and come from the identity-api
 * `getProfile()` endpoint, not from session auth. Code needing those fields
 * MUST fetch them explicitly. (Pre-fix this type included them via
 * `UserProfile & ...` plus a `[key: string]: unknown` index signature; that
 * was the silent-undefined trap iter-004 F4 caught.)
 */
export type UserData = {
  id: string;
  email: string;
  /** Name can be null in some auth contexts before profile is complete */
  name: string | null;
  emailVerified: boolean;
  image: string | null;
  /** User role (e.g., 'creator', 'admin', 'platform_owner', 'customer') */
  role: string;
  createdAt: Date | string;
  updatedAt: Date | string;
};

/**
 * Playback progress data for video/audio content
 * Used for tracking user position in media content
 */
export type ProgressData = {
  positionSeconds: number;
  durationSeconds: number;
  completed: boolean;
  updatedAt: string;
  /** How often they started it again; an older worker omits it. */
  restarts?: number;
};

/**
 * A content body as it is stored: TipTap JSON, or legacy markdown. Either may
 * be null, and a piece may have neither. One shape from the service through
 * the wire to the web, so "the body was not returned" (no `body`) never reads
 * as "the piece has no body" (both null). Defined here, not in @codex/access,
 * because the in-course payload in ./journeys carries it too; @codex/access
 * re-exports it.
 */
export interface ContentBodySource {
  contentBody: string | null;
  contentBodyJson: Record<string, unknown> | null;
}

/**
 * Stripe checkout session response
 * Returned from ecom-api checkout creation endpoint
 */
export type CheckoutResponse = {
  sessionId: string;
  sessionUrl: string;
};

/**
 * Standard API Error Response
 */
export type ErrorResponse = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};

/**
 * Hono Environment Type
 * Combines Bindings and Variables for type-safe context
 */
export type HonoEnv = {
  Bindings: Bindings;
  Variables: Variables;
};

/**
 * Authenticated Context
 * Context that guarantees user is present (post-auth middleware)
 */
export type AuthenticatedContext<TEnv = HonoEnv> = {
  user: Required<NonNullable<Variables['user']>>;
  session: Variables['session'];
  env: TEnv extends { Bindings: infer B } ? B : Bindings;
};

/**
 * Enriched Authenticated Context
 * Extended context with request metadata for security auditing and tracking
 *
 * Includes all standard auth context plus:
 * - Request ID for correlation
 * - Client IP for security logging
 * - User agent for analytics
 * - Organization scope (if applicable)
 *
 * Use this type in route handlers that need full request context.
 */
export type EnrichedAuthContext<TEnv = HonoEnv> = AuthenticatedContext<TEnv> & {
  /**
   * Unique request identifier
   * For tracking requests across logs and services
   */
  requestId: string;

  /**
   * Client IP address
   * Extracted from Cloudflare headers (CF-Connecting-IP)
   */
  clientIP: string;

  /**
   * User agent string
   * For security auditing and bot detection
   */
  userAgent: string;

  /**
   * Organization ID if request is organization-scoped
   * Set by middleware or extracted from request params/body
   */
  organizationId?: string;

  /**
   * User permissions/roles
   * Derived from user.role and organization membership
   */
  permissions: string[];
};
