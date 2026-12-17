/**
 * The selling page as a visitor sees it, for the brand studio's preview
 * (Org Home epic 12, Codex-4mxee.12.3): "Your selling page" turns the
 * preview here. Whoever opens the studio is inside, and someone inside gets
 * For you at the org's own address, never the Front; this draws the Front
 * for them.
 *
 * The same reads as the Front at `/` (`loadFront`: no session, the same for
 * everyone), with both lead lists awaited, so an unsaved lead draws at once.
 * Nothing here is anyone's own, so it needs no gate; it is not a public
 * destination (the page says noindex), and it is never kept at the edge.
 */
import { CACHE_HEADERS } from '$lib/server/cache';
import { loadFront } from '$lib/server/front';
import { readPlaceOrg } from '$lib/server/org-place';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({
  params,
  setHeaders,
  parent,
  platform,
  cookies,
  locals,
  depends,
}) => {
  // The org only: whether the viewer is inside does not change this page.
  const { org } = await readPlaceOrg({
    params,
    locals,
    platform,
    cookies,
    depends,
    parent,
  });
  setHeaders(CACHE_HEADERS.PRIVATE);
  return loadFront({ platform, org, everyLead: true });
};
