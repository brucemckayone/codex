/**
 * New since you were last here (Codex-4mxee.10.5; prototype H `view=new`):
 * the page the bar's "N new" and For you's "See all N" open, for someone
 * inside. H gives a visitor no such page (its `view=new` is for who=member),
 * so a visitor is sent to the org's own address. The reads are this person's
 * (their last visit, what opens the cards), so the page is never
 * shared-cached.
 */
import { redirect } from '@sveltejs/kit';
import { createServerApi } from '$lib/server/api';
import { CACHE_HEADERS } from '$lib/server/cache';
import { loadNewSincePage } from '$lib/server/new-since-page';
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
  return loadNewSincePage(
    createServerApi(platform, cookies),
    org.id,
    new Date()
  );
};
