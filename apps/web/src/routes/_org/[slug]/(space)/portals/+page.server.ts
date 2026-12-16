/**
 * Portals (Codex-4mxee.10.4; prototype H `view=portal`): the place the
 * sidebar's Portals, the dock's and the bar's lead to, for someone inside.
 * H gives a visitor no Portals page (its `view=portal` draws the Front), so a
 * visitor is sent to the org's own address. The reads are this person's
 * (their portals, what opens the cards), so the page is never shared-cached.
 */
import { redirect } from '@sveltejs/kit';
import { CACHE_HEADERS } from '$lib/server/cache';
import { readPlace } from '$lib/server/org-place';
import { loadPortalsPage } from '$lib/server/portals-page';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({
  params,
  parent,
  locals,
  depends,
  platform,
  cookies,
  setHeaders,
}) => {
  // From this request, not parent(), so a move does not re-run the org
  // layout (Codex-4mxee.10.8): see $lib/server/org-place.
  const { api, org, inside } = await readPlace({
    params,
    locals,
    platform,
    cookies,
    depends,
    parent,
  });
  if (!inside) redirect(303, '/');
  setHeaders(CACHE_HEADERS.PRIVATE);
  return loadPortalsPage(api, org.id);
};
