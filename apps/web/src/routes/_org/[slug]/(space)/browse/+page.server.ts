/**
 * Browse (Codex-4mxee.6.1): the sidebar's and the dock's place opens the
 * kind view you were last in, or the first kind that has pieces. A visitor
 * gets Explore. Only ever a redirect.
 */
import { redirect } from '@sveltejs/kit';
import { browseTarget, LAST_KIND_COOKIE } from '$lib/server/kind-view';
import { readPlace } from '$lib/server/org-place';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({
  params,
  parent,
  platform,
  cookies,
  locals,
  depends,
}) => {
  // From this request, not parent(), so a move does not re-run the org
  // layout (Codex-4mxee.10.8): see $lib/server/org-place.
  const { api, org, inside } = await readPlace({
    params,
    locals,
    platform,
    cookies,
    depends,
    parent,
  });
  redirect(
    303,
    await browseTarget({
      api: api,
      org: { id: org.id, slug: org.slug },
      inside,
      lastKind: cookies.get(LAST_KIND_COOKIE),
    })
  );
};
