/**
 * Portals (Codex-4mxee.10.4; prototype H `view=portal`), for someone inside,
 * drawn from the browser's copy of the org's sets since part 10.10
 * (Codex-4mxee.10.10): THIS PLACE HAS NO SERVER LOAD, so a move here asks the
 * server nothing. Its first page is drawn by the server from the sets the
 * frame brings: the org's portals awaited (the heading's count and the grid
 * are the page), your portals and what opens the cards streamed, as the old
 * load awaited and streamed them.
 *
 * H gives a visitor no Portals page (its `view=portal` draws the Front), so a
 * visitor is sent to the org's own address. The page is this person's, so it
 * is never shared-cached.
 */
import { redirect } from '@sveltejs/kit';
import { drawPlace } from '$lib/org-copy/ensure-drawn';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ parent, route, setHeaders }) => {
  const { org, inside, sets, setsLater } = await parent();
  if (!inside) redirect(303, '/');
  await drawPlace({ route, setHeaders }, org, { sets, setsLater });
  return {};
};
