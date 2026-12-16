/**
 * New since you were last here (Codex-4mxee.10.5; prototype H `view=new`):
 * the page the bar's "N new" and For you's "See all N" open, for someone
 * inside. H gives a visitor no such page (its `view=new` is for who=member),
 * so a visitor is sent to the org's own address. The reads are this person's
 * (their last visit, what opens the cards), so the page is never
 * shared-cached.
 */
import { redirect } from '@sveltejs/kit';
import { CACHE_HEADERS } from '$lib/server/cache';
import { loadNewSincePage } from '$lib/server/new-since-page';
import { readPlace } from '$lib/server/org-place';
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
  return loadNewSincePage(api, org.id, new Date());
};
