/**
 * A topic's own page (Codex-4mxee.6.2), for someone inside. A visitor is
 * sent to Explore filtered to the topic; an unknown topic is a 404 through
 * the app's error page (`$lib/server/topic-page`). The reads are this
 * person's (what opens the cards), so the page is never shared-cached.
 */

import { CACHE_HEADERS } from '$lib/server/cache';
import { readPlace } from '$lib/server/org-place';
import { loadTopicPage } from '$lib/server/topic-page';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({
  params,
  parent,
  locals,
  depends,
  platform,
  cookies,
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
  return loadTopicPage({
    api: api,
    org: { id: org.id, slug: org.slug },
    slug: params.topicSlug,
    inside,
  });
};
