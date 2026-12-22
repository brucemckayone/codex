export const COOKIES = {
  SESSION_NAME: 'codex-session',
  SESSION_MAX_AGE: 60 * 60 * 24 * 7, // 7 days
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
