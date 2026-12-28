import { HEADERS, isReservedSubdomain } from '@codex/constants';
import { parseHost, safeReturnPath } from '@codex/urls';

/**
 * The links in our emails that ask for something: confirm your email, choose a
 * new password; and the welcome's. Each opens a page of the web app, on the
 * space the person asked from, so that it works on another phone, where a
 * cookie would not.
 *
 * The web app says where that is in a header (`HEADERS.JOINED_FROM`), beside
 * the request that sends the email. Anybody can send that, so nothing in it is
 * used as it came: its host has to be this platform's or a space on it. For
 * anything else the link opens on the platform, as it does when nothing was
 * said. It never stops the request, which BetterAuth's own `callbackURL` and
 * `redirectTo` would.
 */

/**
 * "Confirm your email". It carries the page the person was on (`redirect` in
 * the address sent), when that is one of that host's own.
 */
export function confirmationLink(
  webAppUrl: string,
  token: string,
  request: Request | undefined
): string {
  const { link, from } = linkTo('/verify-email', webAppUrl, token, request);
  const page = safeReturnPath(from?.searchParams.get('redirect'));
  if (page) link.searchParams.set('redirect', page);
  return link.href;
}

/**
 * "Choose a new password". Our own page and not the `url` BetterAuth offers,
 * which is its own address under `/api/auth`: the web app serves nothing there.
 */
export function newPasswordLink(
  webAppUrl: string,
  token: string,
  request: Request | undefined
): string {
  return linkTo('/reset-password', webAppUrl, token, request).link.href;
}

/**
 * The welcome's two links, for somebody whose email is now confirmed: the
 * space they confirmed it on, where they joined, or the platform.
 */
export function welcomeLinks(
  webAppUrl: string,
  request: Request | undefined
): { loginUrl: string; exploreUrl: string } {
  // No address of ours to go by, as in a worker that was never given one.
  if (!webAppUrl) return { loginUrl: '/login', exploreUrl: '' };
  const platform = new URL(webAppUrl);
  const { origin } =
    askedFrom(request?.headers.get(HEADERS.JOINED_FROM), platform) ?? platform;
  return { loginUrl: `${origin}/login`, exploreUrl: origin };
}

/** The space it was asked for from, by its slug; null for the platform or the creators' address. */
export function spaceAskedFrom(
  webAppUrl: string,
  headers: Headers | undefined
): string | null {
  if (!webAppUrl) return null;
  const from = askedFrom(headers?.get(HEADERS.JOINED_FROM), new URL(webAppUrl));
  const slug = from && parseHost(from.host).subdomain;
  return slug && !isReservedSubdomain(slug) ? slug : null;
}

/** `path` with the token, where it was asked for, or on the platform. */
function linkTo(
  path: string,
  webAppUrl: string,
  token: string,
  request: Request | undefined
): { link: URL; from: URL | null } {
  const platform = new URL(webAppUrl);
  const from = askedFrom(request?.headers.get(HEADERS.JOINED_FROM), platform);
  // Its origin and nothing else of it: an address may carry a name and a password.
  const link = new URL(path, (from ?? platform).origin);
  link.searchParams.set('token', token);
  return { link, from };
}

/** The address sent, when it is on this platform's own host or one of its spaces. */
function askedFrom(sent: string | null | undefined, platform: URL): URL | null {
  if (!sent) return null;
  let url: URL;
  try {
    url = new URL(sent);
  } catch {
    return null;
  }
  const here = parseHost(platform.host);
  const there = parseHost(url.host);
  if (url.protocol !== platform.protocol) return null;
  // Two copies of the app on one computer differ by the port; elsewhere it is one.
  if (url.port !== platform.port && here.env !== 'development') return null;
  if (url.hostname === platform.hostname) return url;

  const ours =
    there.env !== null &&
    there.env === here.env &&
    there.baseDomain === here.baseDomain &&
    there.subdomain !== null &&
    (there.subdomain === 'creators' || !isReservedSubdomain(there.subdomain));
  return ours ? url : null;
}
