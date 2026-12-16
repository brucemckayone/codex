/**
 * Watch, Listen and Read (Codex-4mxee.6.1): one kind as shelves by topic,
 * for someone inside. A visitor is sent to Explore filtered to the kind
 * (`$lib/server/kind-view`). The reads are this person's (what opens the
 * cards), so the page is never shared-cached.
 */

import { CACHE_HEADERS } from '$lib/server/cache';
import { loadKindView } from '$lib/server/kind-view';
import { readPlace } from '$lib/server/org-place';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({
  params,
  parent,
  locals,
  depends,
  platform,
  cookies,
  url,
  setHeaders,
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
  setHeaders(CACHE_HEADERS.PRIVATE);
  return loadKindView({
    api: api,
    org: { id: org.id },
    kind: params.kind,
    inside,
    cookies,
    url,
  });
};
