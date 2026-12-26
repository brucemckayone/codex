/**
 * Watch, Listen and Read (Codex-4mxee.6.1), drawn from the browser's copy of
 * the org's sets since part 10.9 (Codex-4mxee.10.9): THIS PLACE HAS NO SERVER
 * LOAD. That is how it says it has nothing to wait for: a move here asks the
 * server nothing (SvelteKit fetches a route's data only for a server load
 * that must run, and the frame's does not re-run on a move). The move test,
 * `e2e/org/moves.spec.ts`, holds it to that.
 *
 * On a first page the frame's load brings the sets and the server draws the
 * page complete, as before. On a move the page draws from the copy
 * (`$lib/org-copy`). Only when the browser holds none of the parts it draws
 * (it arrived on the studio, which brings none, and its storage was empty)
 * does this ask for the sets once, as the old server load did; when the
 * first page was a place the frame streams them to, it waits for that
 * answer instead (`ensureDrawn`).
 *
 * A visitor is sent to Explore filtered to the kind, as before. The page is
 * this person's (what opens the cards), so it is never shared-cached.
 *
 * Where the org's look draws Explore, its load brings that page (`drawn`):
 * one page for everything and for each kind, over the same sets.
 */
import { redirect } from '@sveltejs/kit';
import { isKindRoute, KIND_ROUTES } from '$lib/kinds/view';
import { drawnPage } from '$lib/look/pages';
import { drawPlace } from '$lib/org-copy/ensure-drawn';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
  const { params, parent, route, setHeaders } = event;
  const { org, inside, sets, setsLater } = await parent();
  if (!isKindRoute(params.kind)) redirect(303, '/explore');
  if (!inside) redirect(303, `/explore?type=${KIND_ROUTES[params.kind]}`);
  const [drawn] = await Promise.all([
    drawnPage(event, () => import('$lib/look/drawn/pages/Explore.svelte')),
    drawPlace({ route, setHeaders }, org, { sets, setsLater }),
  ]);
  return { kind: params.kind, drawn };
};
