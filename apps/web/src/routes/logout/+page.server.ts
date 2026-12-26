import { COOKIES } from '@codex/constants';
import { redirect } from '@sveltejs/kit';
import { invalidateAuthSession } from '$lib/server/auth-utils';
import { takeCookies } from '$lib/server/session-cookies';
import { buildPlatformUrl } from '$lib/utils/subdomain';
import type { Actions } from './$types';

export const actions: Actions = {
  default: async ({ cookies, request, platform, url }) => {
    const sessionCookie = cookies.get(COOKIES.SESSION_NAME);

    // Invalidate session server-side (DB row + KV cache)
    if (sessionCookie) {
      await invalidateAuthSession(platform, sessionCookie, url.origin);
    }

    takeCookies({ cookies, platform, request });

    // Redirect to platform login (handles org subdomain → platform domain)
    redirect(303, buildPlatformUrl(url, '/login?logout=1'));
  },
};
