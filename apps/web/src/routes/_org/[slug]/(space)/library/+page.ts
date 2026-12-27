/**
 * Your library (Codex-4mxee.7.2), drawn from the browser since part 10.10
 * (Codex-4mxee.10.10): THIS PLACE HAS NO SERVER LOAD, so a move here asks
 * the server nothing. What you started, bought, finished and saved are the
 * browser's own stores; your portals here and the topics' names are the
 * org's sets, which the frame awaits for its first page, as the old load
 * awaited its two reads.
 *
 * A visitor is sent to log in first (the page is yours or nothing). Anyone
 * signed in may open it, inside or not (`$lib/org-copy/places`). It is never
 * shared-cached.
 */
import { CACHE_PRESETS } from '@codex/constants';
import { redirect } from '@sveltejs/kit';
import { drawnPage } from '$lib/look/pages';
import { ensureDrawn } from '$lib/org-copy/ensure-drawn';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
  const { parent, route, url, setHeaders } = event;
  const { org, user, sets, setsLater } = await parent();
  // Only has an effect while the server draws the first page.
  setHeaders({ 'Cache-Control': CACHE_PRESETS.private });
  if (!user) {
    redirect(
      303,
      `/login?redirect=${encodeURIComponent(`${url.pathname}${url.search}`)}`
    );
  }
  // The page as the org's look draws it, when it has one, asked for beside
  // the parts it draws and not after them.
  const [drawn] = await Promise.all([
    drawnPage(event, () => import('$lib/look/drawn/pages/Library.svelte')),
    ensureDrawn(org, route.id, { sets, setsLater }),
  ]);
  return { drawn };
};
