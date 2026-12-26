/**
 * Joining from a page and coming back to it. A person signs up on a space,
 * confirms their email, perhaps on another phone, and is in: following that
 * space, on the page they left. The page travels as `redirect`, in the form
 * and then in the email's link, and `safeReturnPath` is asked at every step.
 */

import { HEADERS } from '@codex/constants';
import { safeReturnPath } from '@codex/urls';
import type { Cookies } from '@sveltejs/kit';
import { logger } from '$lib/observability';
import { getSubdomainContext } from '$lib/utils/subdomain';
import { createServerApi } from './api';

/** This path, carrying the page to go back to when there is one. */
export function withReturn(path: string, page: string | null): string {
  return page === null ? path : `${path}?redirect=${encodeURIComponent(page)}`;
}

/**
 * The header that tells the auth worker where the link in an email should
 * open: at this address, whichever space's it is.
 */
const opensHere = (url: URL, path: string): Record<string, string> => ({
  [HEADERS.JOINED_FROM]: `${url.origin}${path}`,
});

/**
 * For every request that may send "confirm your email": its link opens here,
 * with the page to go back to.
 */
export function joinedFrom(
  url: URL,
  redirect: unknown
): Record<string, string> {
  const page = safeReturnPath(redirect);
  return opensHere(url, withReturn('/verify-email', page));
}

/** For the request that sends the link for a new password. */
export const forgottenFrom = (url: URL): Record<string, string> =>
  opensHere(url, '/reset-password');

/** Where somebody goes with no page to go back to: For you, or the Library. */
export function homeOf(url: URL): string {
  return getSubdomainContext(url.hostname).type === 'organization'
    ? '/'
    : '/library';
}

/**
 * Follow the space this address belongs to, as the person whose session was
 * just set. Whose space it is comes from the address and never from a field,
 * so nobody can be made to follow another. `null` where there is nobody to
 * follow. A failure is logged and answered as `false`: they have joined either
 * way, and Follow is there to press.
 */
export async function followThisSpace(
  url: URL,
  platform: App.Platform | undefined,
  cookies: Cookies
): Promise<boolean | null> {
  const here = getSubdomainContext(url.hostname);
  if (here.type !== 'organization') return null;
  try {
    const api = createServerApi(platform, cookies);
    const space = await api.org.getPublicInfo(here.slug);
    if (!space) throw new Error('No space at this address');
    await api.org.follow(space.id);
    return true;
  } catch (err) {
    logger.error('Joined, but the space was not followed', {
      slug: here.slug,
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}
