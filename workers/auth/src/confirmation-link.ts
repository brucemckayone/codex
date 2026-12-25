import { HEADERS, isReservedSubdomain } from '@codex/constants';
import { parseHost, safeReturnPath } from '@codex/urls';

/**
 * The link in "confirm your email". It opens on the space the person joined
 * from and carries the page they were on, so that it works on another phone,
 * where a cookie would not.
 *
 * The web app says where that is in a header (`HEADERS.JOINED_FROM`), beside
 * the sign up, the sign in or the new link it asks for: its own
 * `/verify-email`, with the page as `redirect`. Anybody can send those, so
 * nothing in it is used as it came. The host has to be this platform's or a
 * space on it, and the page one of that host's own. For anything else the link
 * opens on the platform, as it does when nothing was said: it never stops
 * somebody joining, which BetterAuth's own `callbackURL` would.
 */
export function confirmationLink(
  webAppUrl: string,
  token: string,
  request: Request | undefined
): string {
  const platform = new URL(webAppUrl);
  const from = joinedFrom(request?.headers.get(HEADERS.JOINED_FROM), platform);
  // Its origin and nothing else of it: an address may carry a name and a password.
  const link = new URL('/verify-email', (from ?? platform).origin);
  link.searchParams.set('token', token);
  const page = safeReturnPath(from?.searchParams.get('redirect'));
  if (page) link.searchParams.set('redirect', page);
  return link.href;
}

/** The address sent, when it is on this platform's own host or one of its spaces. */
function joinedFrom(
  sent: string | null | undefined,
  platform: URL
): URL | null {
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
