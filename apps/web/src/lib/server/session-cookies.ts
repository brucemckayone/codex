/**
 * The two cookies of somebody signed in, kept true on every answer.
 *
 * THE SESSION'S (Codex-tcyer). BetterAuth renews a session on a visit once it
 * is a day old (`COOKIES.SESSION_RENEW_AGE`) and sends the cookie anew, but to
 * whoever asked, and that is our server. The browser's own is ours and was
 * given once, at signing in: without this it runs out, however often they came.
 *
 * WHO IT IS (Codex-8edn4). The session's cookie is closed to our pages, so a
 * page the browser brings back could not tell that they had signed out. This
 * one says whose it is, and opens nothing (`$lib/auth/whose-page`).
 */
import { COOKIES, type CookieConfig } from '@codex/constants';
import { getCookieConfig } from '@codex/urls';
import type { RequestEvent } from '@sveltejs/kit';
import type { SessionData } from '$lib/types';

/**
 * How long after a renewal an answer may still bring the cookie. The visit
 * that renewed it may have been lost, or been answered with a page that must
 * not carry one; the ones that follow it are not.
 */
const FOLLOWS_MS = 5 * 60_000;

/** What the auth worker said: them, or nobody. Undefined: it was not heard. */
export type WhoIsHere =
  | { userId: string; session: SessionData | null | undefined }
  | null
  | undefined;

type Asked = Pick<RequestEvent, 'cookies' | 'platform' | 'request'>;

const config = (
  { platform, request }: Pick<Asked, 'platform' | 'request'>,
  more: Partial<CookieConfig> = {}
) =>
  getCookieConfig(
    platform?.env,
    request.headers.get('host') ?? undefined,
    more
  );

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

/** What the answer sets already of either: signed out, or in as another. */
const saysItsOwn = (headers: Headers): boolean =>
  headers
    .getSetCookie()
    .some(
      (cookie) =>
        cookie.startsWith(`${COOKIES.SESSION_NAME}=`) ||
        cookie.startsWith(`${COOKIES.WHO_NAME}=`)
    );

/** Put right what the browser holds of who is here, with this answer. */
export function bringCookies(
  asked: Asked,
  here: WhoIsHere,
  { headers }: Response,
  now = Date.now()
): void {
  const keeps = headers.get('cache-control') ?? '';
  // Never on an answer that others may be given too.
  if (here === undefined || /\b(?:public|s-maxage)\b/.test(keeps)) return;
  if (saysItsOwn(headers)) return;

  const { cookies } = asked;
  const bring = (name: string, value: string, more: Partial<CookieConfig>) =>
    headers.append(
      'set-cookie',
      cookies.serialize(name, value, config(asked, more))
    );
  const said = cookies.get(COOKIES.WHO_NAME);
  if (!here) {
    if (said) bring(COOKIES.WHO_NAME, '', { httpOnly: false, maxAge: 0 });
    return;
  }

  const maxAge = COOKIES.SESSION_MAX_AGE;
  const held = cookies.get(COOKIES.SESSION_NAME);
  const renewed = !!here.session && justRenewed(here.session, now);
  if (said !== here.userId || renewed) {
    bring(COOKIES.WHO_NAME, here.userId, { httpOnly: false, maxAge });
  }
  // This one opens everything they have: only where the answer says that
  // nobody else may keep it. Saying nothing is not enough.
  if (held && renewed && /\b(?:private|no-store)\b/.test(keeps)) {
    bring(COOKIES.SESSION_NAME, held, { maxAge });
  }
}

/** Signed out, or gone: the browser holds nothing of them. */
export function takeCookies(asked: Asked): void {
  // `secure` as they were given: Kit adds it by itself, and a browser on plain
  // http takes no notice of a cookie that says it.
  const { path, domain, secure } = config(asked);
  asked.cookies.delete(COOKIES.SESSION_NAME, { path, domain, secure });
  asked.cookies.delete(COOKIES.WHO_NAME, { path, domain, secure });
}
