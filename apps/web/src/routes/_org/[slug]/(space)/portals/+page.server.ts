/**
 * Portals (Codex-4mxee.10.4; prototype H `view=portal`): the place the
 * sidebar's Portals, the dock's and the bar's lead to, for someone inside.
 * H gives a visitor no Portals page (its `view=portal` draws the Front), so a
 * visitor is sent to the org's own address. The reads are this person's
 * (their portals, what opens the cards), so the page is never shared-cached.
 */
import { redirect } from '@sveltejs/kit';
import { createServerApi } from '$lib/server/api';
import { CACHE_HEADERS } from '$lib/server/cache';
import { loadPortalsPage } from '$lib/server/portals-page';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({
  parent,
  platform,
  cookies,
  setHeaders,
}) => {
  const { org, inside } = await parent();
  if (!inside) redirect(303, '/');
  setHeaders(CACHE_HEADERS.PRIVATE);
  return loadPortalsPage(createServerApi(platform, cookies), org.id);
};
