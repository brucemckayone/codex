export const COOKIES = {
  SESSION_NAME: 'codex-session',
  /**
   * How long somebody stays signed in after their last visit: the session's
   * life in the auth worker and the browser cookie's, which are one number.
   */
  SESSION_MAX_AGE: 60 * 60 * 24 * 30, // 30 days (owner, 2026-12-26)
  /**
   * A visit renews a session once it is this old. Shorter than SESSION_MAX_AGE,
   * always: at the same length the renewal falls due as the session runs out,
   * so it never comes (Codex-tcyer).
   */
  SESSION_RENEW_AGE: 60 * 60 * 24, // 1 day
  /**
   * Who is signed in, by their id, for our own pages to read: the session's
   * cookie is closed to them. It opens nothing. A page made for somebody else
   * is asked for anew by it (`$lib/auth/whose-page`, Codex-8edn4).
   */
  WHO_NAME: 'codex-who',
  TOKEN_MAX_AGE: 300, // 5 minutes
  // Short-lived hint set at registration so /verify-email can pre-fill the
  // "resend verification" form without putting the email in the URL.
  PENDING_VERIFICATION_EMAIL: 'codex-pending-verification-email',
} as const;

export interface CookieConfig {
  path: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'lax' | 'strict' | 'none';
  domain?: string;
  maxAge?: number;
}

// `getCookieConfig` moved to `@codex/urls/cookie-config.ts` as part of WP-5a
// (Codex-ora41) — same precedent as `getServiceUrl` migration in WP-3:
// `@codex/urls` already depends on `@codex/constants` for `Env` type +
// SERVICE_PORTS + validateServiceUrl, so a shim here would create a
// module-load cycle. Consumers migrate to:
//   import { getCookieConfig } from '@codex/urls';
//
// The `COOKIES` constants and `CookieConfig` type stay here — they're
// pure constants/types, no logic.

/**
 * BetterAuth's session cookie, by each name it takes. BetterAuth prefixes
 * every cookie with `__Secure-` when its `baseURL` is HTTPS (every deployed
 * env); only local dev (http://lvh.me) uses the bare name.
 */
export const BETTER_AUTH_COOKIES = {
  SESSION: 'better-auth.session_token',
  SECURE_SESSION: '__Secure-better-auth.session_token',
} as const;

/**
 * Every name the web app forwards a session token to the auth worker under
 * (`buildAuthForwardingCookie`), and so every name the change-password limit
 * counts: the platform's own, then BetterAuth's two. One list, so the two
 * cannot drift apart.
 */
export const FORWARDED_SESSION_COOKIES = [
  COOKIES.SESSION_NAME,
  BETTER_AUTH_COOKIES.SECURE_SESSION,
  BETTER_AUTH_COOKIES.SESSION,
] as const;
