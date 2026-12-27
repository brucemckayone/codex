/**
 * You (Codex-4mxee.10.5; prototype H `view=you`): your place at the org and
 * your settings, for someone inside; the sidebar's foot and the phone's top
 * avatar open it. Drawn from the browser's copy of the org's sets since part
 * 10.10 (Codex-4mxee.10.10): THIS PLACE HAS NO SERVER LOAD, so a move here
 * asks the server nothing. Its first page is drawn by the server from the
 * catalogue and your standing, which the frame awaits for it, as the old
 * load awaited its reads.
 *
 * Someone inside is always signed in. A visitor is sent to the org's own
 * address (H draws the Front for who=new): their account and settings stay
 * where they were. The page is this person's, so it is never shared-cached.
 */
import { redirect } from '@sveltejs/kit';
import { drawnPage } from '$lib/look/pages';
import { drawPlace } from '$lib/org-copy/ensure-drawn';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
  const { org, inside, user, sets, setsLater } = await event.parent();
  if (!inside || !user) redirect(303, '/');
  const [drawn] = await Promise.all([
    // The page as the org's look draws it, when it has one.
    drawnPage(event, () => import('$lib/look/drawn/pages/You.svelte')),
    drawPlace(event, org, { sets, setsLater }),
  ]);
  return { user, drawn };
};
