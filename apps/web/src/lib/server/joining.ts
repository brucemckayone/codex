/**
 * Joining from a page and coming back to it. A person signs up on a space,
 * confirms their email, perhaps on another phone, and is in, on the page they
 * left. Where the space's own look draws these pages they have joined that
 * space too, and follow it (`followThisSpace`). The page travels as `redirect`, in the form
 * and then in the email's link, and `safeReturnPath` is asked at every step.
 */

import { HEADERS } from '@codex/constants';
import { safeReturnPath } from '@codex/urls';
import type { Cookies } from '@sveltejs/kit';
import { lookOf, mayChooseLook } from '$lib/look/look';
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

/** For the request that confirms an email: the welcome it sends leads here. */
export const confirmedAt = (url: URL): Record<string, string> =>
  opensHere(url, '/');

/** For the request that sends the link for a new password. */
export const forgottenFrom = (url: URL): Record<string, string> =>
  opensHere(url, '/reset-password');

/** For the request that changes a password: the email that says so is this space's. */
export const passwordChangedAt = (url: URL): Record<string, string> =>
  opensHere(url, '/');

/** Where somebody goes with no page to go back to: For you, or the Library. */
export function homeOf(url: URL): string {
  return getSubdomainContext(url.hostname).type === 'organization'
    ? '/'
    : '/library';
}

/**
 * Follow the space this address belongs to, as the person whose session was
 * just set. Whose space it is comes from the address and never from a field,
 * so nobody can be made to follow another.
 *
 * ONLY WHERE THE PAGE SAYS SO: where the space's look draws these pages, and
 * signing up is joining the space. Today's sign-up page says nothing of it,
 * and the creator counts their followers (a number: they are shown no names).
 * So everywhere else nothing is asked and nobody is followed (`null`), and a
 * look that cannot be read counts as none: a follow that is missing is one
 * press, one that nobody was told of cannot be untold.
 *
 * A failure is logged and answered as `false`: they are in either way, and
 * Join is there to press.
 */
export async function followThisSpace(
  url: URL,
  platform: App.Platform | undefined,
  cookies: Cookies
): Promise<boolean | null> {
  const here = getSubdomainContext(url.hostname);
  if (here.type !== 'organization' || !mayChooseLook(here.slug)) return null;
  try {
    const api = createServerApi(platform, cookies);
    const space = await api.org.getPublicInfo(here.slug);
    if (!space) throw new Error('No space at this address');
    if (lookOf(space) !== 'drawn') return null;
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
