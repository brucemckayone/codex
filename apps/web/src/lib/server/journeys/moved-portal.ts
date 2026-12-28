/**
 * A portal's address that nothing answers at. Its creator may have changed it:
 * then every link to the old one leads on, to the same page of the portal where
 * it is now, with whatever else the link carried.
 *
 * Asked by the server hook, once a portal's page has answered "not found": no
 * load knows of it and no other visit pays for it. A move inside the app is not
 * seen here, for its answer is data and never a 404. `SpaceError` loads such a
 * page once as a whole, and that comes by here.
 *
 * A temporary redirect that nobody may keep, on purpose. A browser remembers a
 * permanent one, and a creator who changes an address and then changes it back
 * would leave it going round between the two.
 */
import { CACHE_PRESETS } from '@codex/constants';
import type { Handle, RequestEvent } from '@sveltejs/kit';
import { logger } from '$lib/observability';
import { resolveMovedPortal } from './round-d-seam';

/** The sales page's route; every other page of a portal is under it. */
export const PORTAL_ROUTE = '/_org/[slug]/(space)/journeys/[journeySlug]';

export const movedPortalHook: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);
  if (response.status !== 404 || !asksForAPortal(event)) return response;

  const to = await whereItIsNow(event);
  if (!to) return response;

  const headers = new Headers({
    location: to,
    'cache-control': CACHE_PRESETS.fresh,
  });
  for (const cookie of response.headers.getSetCookie()) {
    headers.append('set-cookie', cookie);
  }
  // The page that was drawn is read by nobody now. A failure to drop it takes
  // nothing from the visitor.
  void response.body?.cancel().catch(() => {});
  return new Response(null, { status: 302, headers });
};

function asksForAPortal({ request, route }: RequestEvent): boolean {
  return (
    (request.method === 'GET' || request.method === 'HEAD') &&
    (route.id === PORTAL_ROUTE ||
      route.id?.startsWith(`${PORTAL_ROUTE}/`) === true)
  );
}

/** The same page of the portal at its address of today, or null. */
async function whereItIsNow(event: RequestEvent): Promise<string | null> {
  const { params, url } = event;
  const left = params.journeySlug;
  const here = `/journeys/${left}`;
  if (!left || !url.pathname.startsWith(here)) return null;
  try {
    const now = await resolveMovedPortal(event, left);
    if (!now) return null;
    return `/journeys/${encodeURIComponent(now)}${url.pathname.slice(here.length)}${url.search}`;
  } catch (error) {
    // "Not found" is drawn already, and is what they had before this was asked.
    logger.error('A moved portal could not be looked for', {
      requestId: event.locals.requestId,
      url: url.pathname,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
