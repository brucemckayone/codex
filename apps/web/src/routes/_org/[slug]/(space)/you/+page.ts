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
import { CACHE_PRESETS } from '@codex/constants';
import { redirect } from '@sveltejs/kit';
import { ensureDrawn } from '$lib/org-copy/ensure-drawn';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ parent, route, setHeaders }) => {
  const { org, inside, user, sets, setsLater } = await parent();
  if (!inside || !user) redirect(303, '/');
  // Only has an effect while the server draws the first page.
  setHeaders({ 'Cache-Control': CACHE_PRESETS.private });
  await ensureDrawn(org, route.id, { sets, setsLater });
  return { user };
};
