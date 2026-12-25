import { COOKIES } from '@codex/constants';
import { getCookieConfig } from '@codex/urls';
import type { Cookies } from '@sveltejs/kit';
import { logger } from '$lib/observability';
import { buildAuthForwardingCookie, serverApiUrl } from './api';

/**
 * Extract session token from Set-Cookie header on an auth worker response.
 *
 * BetterAuth sets `better-auth.session_token` internally regardless of
 * cookie name config. We also check for the platform cookie name and
 * their __Secure- prefixed variants.
 */
export function extractSessionToken(res: Response): string | null {
  // Use getSetCookie() if available, otherwise fallback to get
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : ([res.headers.get('set-cookie')].filter(Boolean) as string[]);

  if (!setCookies || setCookies.length === 0) return null;

  // Join them for the regex to work over all of them, or test individually
  const cookieString = setCookies.join('; ');

  // Try platform cookie name first, then BetterAuth's internal name
  const patterns = [
    new RegExp(`${COOKIES.SESSION_NAME}=([^;]+)`),
    new RegExp(`__Secure-${COOKIES.SESSION_NAME}=([^;]+)`),
    /better-auth\.session_token=([^;]+)/,
    /__Secure-better-auth\.session_token=([^;]+)/,
  ];

  for (const pattern of patterns) {
    const match = cookieString.match(pattern);
    if (match) return match[1];
  }

  return null;
}

/**
 * Invalidate a session server-side by calling BetterAuth's sign-out endpoint.
 * Deletes the session from PostgreSQL and KV cache.
 *
 * `origin` is the page's own (`url.origin`). BetterAuth answers 403 to a
 * request that carries a session cookie and no trusted Origin, and a fetch
 * from the server sends none by itself: without it the browser forgot the
 * cookie while the session it named stayed usable until it ran out.
 *
 * Never throws: the person is signed out here either way. A refusal is
 * logged, as an unreachable worker is.
 */
export async function invalidateAuthSession(
  platform: App.Platform | undefined,
  sessionCookie: string,
  origin: string
): Promise<void> {
  try {
    const authUrl = serverApiUrl(platform, 'auth');
    const response = await fetch(`${authUrl}/api/auth/sign-out`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: buildAuthForwardingCookie(sessionCookie),
        Origin: origin,
      },
      body: '{}',
    });
    if (!response.ok) {
      logger.error(
        'Sign-out refused by the auth worker; the session lives on',
        {
          status: response.status,
        }
      );
    }
  } catch (err) {
    logger.warn('Failed to invalidate auth session server-side', {
      error: err instanceof Error ? err.message : 'unknown',
    });
  }
}

/**
 * Fallback: extract session token from a JSON response body.
 * Used when the auth worker returns a token in the body instead
 * of a Set-Cookie header (e.g. verify-email with auto-sign-in).
 */
export function extractSessionTokenFromBody(
  body: Record<string, unknown>
): string | null {
  if (typeof body.token === 'string') return body.token;

  const session = body.session;
  if (session && typeof session === 'object' && session !== null) {
    const token = (session as Record<string, unknown>).token;
    if (typeof token === 'string') return token;
  }

  return null;
}

/**
 * Take the session cookie away from this browser, with the domain it was set
 * on. For a session that a worker has refused: until it is gone, everything
 * that asks only the hook goes on answering "signed in".
 */
export function forgetSession(
  cookies: Cookies,
  platform: App.Platform | undefined,
  url: URL
): void {
  const { path, domain } = getCookieConfig(platform?.env, url.host);
  cookies.delete(COOKIES.SESSION_NAME, { path, domain });
}
