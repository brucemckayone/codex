import { COOKIES } from '@codex/constants';
import {
  getCookieConfig,
  buildServiceUrl as getServiceUrl,
  safeReturnPath,
} from '@codex/urls';
import { logger } from '$lib/observability';
import {
  extractSessionToken,
  extractSessionTokenFromBody,
} from '$lib/server/auth-utils';
import {
  confirmedAt,
  followThisSpace,
  homeOf,
  withReturn,
} from '$lib/server/joining';
import type { PageServerLoad } from './$types';

/**
 * The link in "confirm your email". Opened the first time, it confirms the
 * address, signs the person in and, where the space draws its own joining
 * page, follows that space (`followThisSpace`): all here on the server, because
 * a mail scanner is often the first to open it, and the person must find the
 * same thing done.
 *
 * `next` is where to send them on, and is always safe to go to. Opened again,
 * the link signs nobody in (`signedIn: false`) and follows nothing, so it
 * can't undo a later unfollow: `next` is then sign in, which goes on to the
 * page they came from. That is a success: their email is confirmed.
 *
 * `why` says what helps: `expired`, the link is no use any more and a new one
 * is; `failed`, we could not ask, and the same link may work in a moment.
 */
export const load: PageServerLoad = async ({
  url,
  platform,
  cookies,
  locals,
}) => {
  const token = url.searchParams.get('token');
  const back = safeReturnPath(url.searchParams.get('redirect'));

  // Pre-fill the "resend verification" form (set at registration). Lets a user
  // request a fresh link without re-typing their address. Absent → empty field.
  const email = cookies.get(COOKIES.PENDING_VERIFICATION_EMAIL) ?? null;

  if (!token) {
    // Post-registration landing — user needs to check their inbox
    return { status: 'pending' as const, email, redirect: back };
  }

  const answer = await confirm(token, url, platform);
  if (typeof answer === 'string') {
    return { status: 'error' as const, why: answer, email, redirect: back };
  }

  const next = back ?? homeOf(url);
  if (answer.sessionToken) {
    cookies.set(
      COOKIES.SESSION_NAME,
      answer.sessionToken,
      getCookieConfig(platform?.env, url.host, {
        maxAge: COOKIES.SESSION_MAX_AGE,
      })
    );
    return {
      status: 'success' as const,
      next,
      signedIn: true,
      followed: await followThisSpace(url, platform, cookies),
    };
  }

  // Confirmed before now. Signed in already, they simply go on.
  const signedIn = locals.user != null;
  return {
    status: 'success' as const,
    next: signedIn ? next : withReturn('/login', back),
    signedIn,
    followed: null,
  };
};

/** Ask the auth worker. A session comes only with the first confirmation. */
async function confirm(
  token: string,
  url: URL,
  platform: App.Platform | undefined
): Promise<{ sessionToken: string | null } | 'expired' | 'failed'> {
  try {
    // BetterAuth exposes verify-email as a GET endpoint with token as query
    // param. `redirect: 'manual'` keeps the Set-Cookie of an answer that
    // redirects: fetch follows by default and drops it.
    const verifyUrl = new URL(
      `${getServiceUrl('auth', platform?.env)}/api/auth/verify-email`
    );
    verifyUrl.searchParams.set('token', token);
    const res = await fetch(verifyUrl.toString(), {
      redirect: 'manual',
      headers: confirmedAt(url),
    });

    // It refuses a link with a 401 or a 400. Anything else that is not a yes
    // (too many requests, a worker that is down) says nothing about the link.
    if (res.status === 400 || res.status === 401) return 'expired';
    if (!res.ok && res.status !== 302) {
      logger.error('Verify email not answered', { status: res.status });
      return 'failed';
    }

    // Set-Cookie headers first, then the response body.
    const sessionToken =
      extractSessionToken(res) ??
      extractSessionTokenFromBody(
        (await res.json().catch(() => ({}))) as Record<string, unknown>
      );
    return { sessionToken };
  } catch (err) {
    logger.error('Verify email error', {
      error: err instanceof Error ? err.message : String(err),
    });
    return 'failed';
  }
}
