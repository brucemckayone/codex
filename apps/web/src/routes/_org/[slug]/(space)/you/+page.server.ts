/**
 * You (Codex-4mxee.10.5; prototype H `view=you`): your place at the org and
 * your settings, for someone inside; the sidebar's foot and the phone's top
 * avatar open it. Someone inside is always signed in. A visitor is sent to
 * the org's own address (H draws the Front for who=new): their account and
 * settings stay where they were. The reads are this person's, so the page is
 * never shared-cached.
 */
import { redirect } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { CACHE_HEADERS } from '$lib/server/cache';
import { readOrgAppIcon } from '$lib/server/org-app-icon';
import { readPlace } from '$lib/server/org-place';
import { loadYouPage } from '$lib/server/you-page';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({
  params,
  parent,
  locals,
  depends,
  platform,
  cookies,
  fetch,
  setHeaders,
}) => {
  // From this request, not parent(), so a move does not re-run the org
  // layout (Codex-4mxee.10.8): see $lib/server/org-place.
  const { api, org, inside, user } = await readPlace({
    params,
    locals,
    platform,
    cookies,
    depends,
    parent,
  });
  if (!inside || !user) redirect(303, '/');
  setHeaders(CACHE_HEADERS.PRIVATE);
  // The install row names the icon only when the org's logo serves as one
  // (read as the org's manifest reads it; a failed read is no icon).
  const [page, icon] = await Promise.all([
    loadYouPage(api, org.id),
    readOrgAppIcon(org.logoUrl, { platform, fetch, local: dev }),
  ]);
  return { ...page, ownIcon: icon !== null, user };
};
