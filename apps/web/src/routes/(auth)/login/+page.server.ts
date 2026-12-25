import { COOKIES, HEADERS, MIME_TYPES } from '@codex/constants';
import { getCookieConfig, safeReturnPath } from '@codex/urls';
import { authLoginSchema } from '@codex/validation';
import { fail, isRedirect, redirect } from '@sveltejs/kit';
import { logger } from '$lib/observability';
import { serverApiUrl } from '$lib/server/api';
import { extractSessionToken } from '$lib/server/auth-utils';
import { joinedFrom } from '$lib/server/joining';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
  const back = safeReturnPath(url.searchParams.get('redirect'));
  // Signed in already: on to the page they were going to.
  if (locals.user) {
    throw redirect(303, back ?? '/library');
  }

  return { redirect: back };
};

export const actions: Actions = {
  default: async ({ request, url, cookies, platform }) => {
    const data = await request.formData();
    const email = data.get('email');
    const password = data.get('password');

    // 1. Validate Input
    const result = authLoginSchema.safeParse({ email, password });

    if (!result.success) {
      const errors = result.error.flatten().fieldErrors;
      return fail(400, {
        email,
        errors: {
          email: errors.email?.[0],
          password: errors.password?.[0],
        },
      });
    }

    try {
      // 2. Call Auth Worker
      // We use raw fetch here because we need access to the Set-Cookie header.
      // Forward the browser Origin so BetterAuth's trustedOrigins check
      // accepts the server-side fetch — without it BetterAuth rejects with
      // "Missing or null Origin".
      const authUrl = serverApiUrl(platform, 'auth');
      const incomingOrigin = request.headers.get('origin');
      const incomingHost = request.headers.get('host');
      const forwardedOrigin =
        incomingOrigin ??
        (incomingHost ? `http://${incomingHost}` : 'http://lvh.me:5173');
      const res = await fetch(`${authUrl}/api/auth/sign-in/email`, {
        method: 'POST',
        headers: {
          [HEADERS.CONTENT_TYPE]: MIME_TYPES.APPLICATION.JSON,
          Origin: forwardedOrigin,
          // Not confirmed yet, they are sent the link again: it comes back here.
          ...joinedFrom(url, data.get('redirect')),
        },
        body: JSON.stringify({
          email: result.data.email,
          password: result.data.password,
        }),
      });

      if (!res.ok) {
        const error = (await res.json().catch(() => ({}))) as {
          message?: string;
        };

        if (res.status === 403) {
          return fail(403, {
            email,
            emailUnverified: true,
            error:
              "Your email hasn't been verified yet. We've sent a new verification link to your inbox.",
          });
        }

        if (res.status === 401) {
          return fail(401, {
            email,
            error: 'Invalid email or password',
          });
        }

        if (res.status === 429) {
          return fail(429, {
            email,
            error: 'Too many login attempts. Please try again later.',
          });
        }

        return fail(res.status, {
          email,
          error: error.message || 'Login failed. Please try again.',
        });
      }

      // 3. Set Session Cookie
      // BetterAuth uses 'better-auth.session_token' as cookie name internally,
      // regardless of cookie.name config. Extract the token and set our own cookie.
      const sessionToken = extractSessionToken(res);
      if (sessionToken) {
        const cookieConfig = getCookieConfig(
          platform?.env,
          request.headers.get('host') ?? undefined,
          {
            maxAge: COOKIES.SESSION_MAX_AGE,
          }
        );
        cookies.set(COOKIES.SESSION_NAME, sessionToken, cookieConfig);
      }

      // 4. Back to the page they came from, when it is one of ours.
      throw redirect(303, safeReturnPath(data.get('redirect')) ?? '/library');
    } catch (err) {
      if (isRedirect(err)) throw err;

      logger.error('Login error', {
        error: err instanceof Error ? err.message : String(err),
      });
      return fail(500, {
        email,
        error: 'An unexpected error occurred. Please try again.',
      });
    }
  },
};
