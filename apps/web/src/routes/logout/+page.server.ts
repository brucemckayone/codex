import { COOKIES } from '@codex/constants';
import { redirect } from '@sveltejs/kit';
import { invalidateAuthSession } from '$lib/server/auth-utils';
import { takeCookies } from '$lib/server/session-cookies';
import { buildPlatformUrl, getSubdomainContext } from '$lib/utils/subdomain';
import type { Actions } from './$types';

const SIGNED_OUT = '/login?logout=1';

/**
 * Where signing out leads: in a space, to that space's own sign-in, at the
 * same address. Everywhere else (the platform, the creators' pages, a reserved
 * name) to the platform's.
 */
const signInOf = (url: URL): string =>
  getSubdomainContext(url.hostname).type === 'organization'
    ? SIGNED_OUT
    : buildPlatformUrl(url, SIGNED_OUT);

export const actions: Actions = {
  default: async ({ cookies, request, platform, url }) => {
    const sessionCookie = cookies.get(COOKIES.SESSION_NAME);

    // Invalidate session server-side (DB row + KV cache)
    if (sessionCookie) {
      await invalidateAuthSession(platform, sessionCookie, url.origin);
    }

    takeCookies({ cookies, platform, request });

    redirect(303, signInOf(url));
  },
};
