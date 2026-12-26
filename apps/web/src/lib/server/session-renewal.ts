/**
 * Somebody who keeps coming stays signed in (Codex-tcyer).
 *
 * BetterAuth renews a session on a visit once it is a day old
 * (`COOKIES.SESSION_RENEW_AGE`) and sends the cookie anew, but to whoever
 * asked, and that is our server. The browser's own cookie is ours
 * (`COOKIES.SESSION_NAME`) and was given once, at signing in: without this it
 * runs out a week later, however often they came.
 */
import { COOKIES } from '@codex/constants';
import { getCookieConfig } from '@codex/urls';
import type { RequestEvent } from '@sveltejs/kit';
import type { SessionData } from '$lib/types';

/**
 * How long after a renewal an answer may still bring the cookie. The visit
 * that renewed it may have been lost, or been answered with a page that must
 * not carry one; the ones that follow it are not.
 */
const FOLLOWS_MS = 5 * 60_000;

/** Renewed a moment ago. Signing in sets both times together: no renewal. */
function justRenewed(
  { createdAt, updatedAt }: Pick<SessionData, 'createdAt' | 'updatedAt'>,
  now: number
): boolean {
  const renewed = new Date(updatedAt).getTime();
  return (
    renewed - new Date(createdAt).getTime() > FOLLOWS_MS &&
    now - renewed < FOLLOWS_MS
  );
}

/** Nobody but this browser may keep it. Saying nothing is not enough. */
const isPrivate = (headers: Headers): boolean =>
  /\b(?:private|no-store)\b/.test(headers.get('cache-control') ?? '');

/** It says something of the cookie already: signed out, or in as another. */
const saysItsOwn = (headers: Headers): boolean =>
  headers
    .getSetCookie()
    .some((cookie) => cookie.startsWith(`${COOKIES.SESSION_NAME}=`));

/** Give the browser its cookie again, for as long as the session was renewed. */
export function followRenewal(
  { cookies, platform, request }: RequestEvent,
  session: SessionData | null | undefined,
  { headers }: Response,
  now = Date.now()
): void {
  const held = cookies.get(COOKIES.SESSION_NAME);
  if (!held || !session || !justRenewed(session, now)) return;
  if (!isPrivate(headers) || saysItsOwn(headers)) return;
  headers.append(
    'set-cookie',
    cookies.serialize(
      COOKIES.SESSION_NAME,
      held,
      getCookieConfig(platform?.env, request.headers.get('host') ?? undefined, {
        maxAge: COOKIES.SESSION_MAX_AGE,
      })
    )
  );
}
