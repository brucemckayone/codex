/**
 * Security domain constants
 */

import { BETTER_AUTH_COOKIES, COOKIES } from './cookies';

export const CSP_DIRECTIVES = {
  DEFAULT: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:', 'https:'],
    fontSrc: ["'self'"],
    connectSrc: ["'self'"],
    frameSrc: ["'none'"],
    frameAncestors: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
  },
  PRESETS: {
    STRIPE: {
      scriptSrc: ["'self'", 'https://js.stripe.com'],
      frameSrc: ['https://js.stripe.com', 'https://hooks.stripe.com'],
      connectSrc: ["'self'", 'https://api.stripe.com'],
    },
    API: {
      defaultSrc: ["'none'"],
      scriptSrc: ["'none'"],
      styleSrc: ["'none'"],
      imgSrc: ["'none'"],
      fontSrc: ["'none'"],
      connectSrc: ["'self'"],
      frameSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'none'"],
    },
  },
} as const;

export const AUTH_COOKIES = {
  SESSION: COOKIES.SESSION_NAME,
  BETTER_AUTH: BETTER_AUTH_COOKIES.SESSION,
} as const;

export const AUTH_ROLES = {
  USER: 'customer',
  CREATOR: 'creator',
  ADMIN: 'admin',
  SYSTEM: 'system',
  PLATFORM_OWNER: 'platform_owner',
} as const;

/**
 * Platform roles that can enter the creators' Studio. The one list for the web
 * app's Studio guard and menus, and for the server: a revenue-share proposal
 * names only these accounts, because a creator negotiates there
 * (Codex-2hxff.76).
 */
export const STUDIO_ROLES: ReadonlySet<string> = new Set<string>([
  AUTH_ROLES.CREATOR,
  AUTH_ROLES.ADMIN,
  AUTH_ROLES.PLATFORM_OWNER,
]);

/**
 * Platform roles the category routes admit (content-api `categories.ts`,
 * which then checks the org). Narrower than the studio: an org studio
 * admits any team member above `member`, whatever their platform role, so
 * the web asks only for these and never sends a read it is refused
 * (Codex-a6ofh.3.3).
 */
export const CATEGORY_ROUTE_ROLES = [
  AUTH_ROLES.CREATOR,
  AUTH_ROLES.ADMIN,
] as const;

/** Whether a platform role reaches the category routes. */
export function readsCategoryRoutes(role: string | null | undefined): boolean {
  return (
    role != null && (CATEGORY_ROUTE_ROLES as readonly string[]).includes(role)
  );
}

export const BRAND_COLORS = {
  DEFAULT_BLUE: '#3B82F6',
} as const;

/**
 * Change-password: the one canonical surface a person is signed in for. The
 * auth limiter counts it on the session presented, not an email (it carries
 * none).
 */
export const BETTERAUTH_CHANGE_PASSWORD_PATH = '/api/auth/change-password';

/**
 * Canonical BetterAuth POST endpoints that MUST be rate-limited to
 * prevent brute-force / credential-stuffing on the five user-facing
 * authentication surfaces.
 *
 * Source of truth — these are the actual BetterAuth routes the
 * SvelteKit app POSTs to (see `apps/web/src/routes/(auth)/**`,
 * `apps/web/src/lib/remote/auth.remote.ts` and, for change-password,
 * `apps/web/src/lib/remote/you-profile.remote.ts`) and the routes documented
 * in `workers/auth/CLAUDE.md`.
 *
 * Rule (R9, hard): the auth worker's rate-limit middleware MUST match
 * its path-set against THIS constant — never against locally-hardcoded
 * literal paths that drift from BetterAuth's routing. Drift here was a
 * P0 blocker (login/signup/reset entirely unrate-limited in production)
 * — see denoise iter-002 F1 / Codex-ttavz.7.
 *
 * BetterAuth has many internal paths (e.g. `/api/auth/session`,
 * `/api/auth/sign-out`, `/api/auth/verify-email`) which are NOT
 * brute-force surfaces and are intentionally excluded — rate-limiting
 * them could break the SDK's polling and verification flows.
 */
export const BETTERAUTH_RATE_LIMITED_PATHS = [
  '/api/auth/sign-up/email',
  '/api/auth/sign-in/email',
  // BetterAuth core exposes `/request-password-reset` (NOT `/forget-password`).
  '/api/auth/request-password-reset',
  '/api/auth/reset-password',
  // A signed-in surface, but its current-password check is a guessing surface
  // for anyone holding a session (Codex-4mxee.10.7). BetterAuth's own
  // change-password limit only runs when its limiter is enabled; this one
  // always does, counted on the session the caller presents.
  BETTERAUTH_CHANGE_PASSWORD_PATH,
] as const;

export type BetterAuthRateLimitedPath =
  (typeof BETTERAUTH_RATE_LIMITED_PATHS)[number];

/** Pre-built Set for O(1) lookups in the rate-limit middleware. */
export const BETTERAUTH_RATE_LIMITED_PATHS_SET = new Set<string>(
  BETTERAUTH_RATE_LIMITED_PATHS
);
