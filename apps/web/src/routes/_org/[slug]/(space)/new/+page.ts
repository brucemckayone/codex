/**
 * New since you were last here (Codex-4mxee.10.5; prototype H `view=new`):
 * the page the bar's "N new" and For you's "See all N" open, for someone
 * inside. Drawn from the browser's copy of the org's sets since part 10.10
 * (Codex-4mxee.10.10): THIS PLACE HAS NO SERVER LOAD, so a move here asks
 * the server nothing. What came in is the catalogue's pieces published after
 * the visit your activity holds (the frame records the visit once per
 * arrival); its first page is drawn by the server from the three sets, which
 * the frame awaits for it, as the old load awaited its reads.
 *
 * H gives a visitor no such page (its `view=new` is for who=member), so a
 * visitor is sent to the org's own address. The page is this person's (their
 * last visit, what opens the cards), so it is never shared-cached.
 *
 * Where the org's look draws this page, its load brings it (`drawn`): the same
 * page over the same sets, never another read.
 */
import { redirect } from '@sveltejs/kit';
import { drawnPage } from '$lib/look/pages';
import { drawPlace } from '$lib/org-copy/ensure-drawn';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
  const { parent, route, setHeaders } = event;
  const { org, inside, sets, setsLater } = await parent();
  if (!inside) redirect(303, '/');
  const [drawn] = await Promise.all([
    drawnPage(event, () => import('$lib/look/drawn/pages/New.svelte')),
    drawPlace({ route, setHeaders }, org, { sets, setsLater }),
  ]);
  return { drawn };
};
