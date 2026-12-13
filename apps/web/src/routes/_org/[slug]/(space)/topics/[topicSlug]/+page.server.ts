/**
 * A topic's own page (Codex-4mxee.6.2), for someone inside. A visitor is
 * sent to Explore filtered to the topic; an unknown topic is a 404 through
 * the app's error page (`$lib/server/topic-page`). The reads are this
 * person's (what opens the cards), so the page is never shared-cached.
 */
import { createServerApi } from '$lib/server/api';
import { CACHE_HEADERS } from '$lib/server/cache';
import { loadTopicPage } from '$lib/server/topic-page';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({
  params,
  parent,
  platform,
  cookies,
  setHeaders,
}) => {
  const { org, inside } = await parent();
  setHeaders(CACHE_HEADERS.PRIVATE);
  return loadTopicPage({
    api: createServerApi(platform, cookies),
    org: { id: org.id, slug: org.slug },
    slug: params.topicSlug,
    inside,
  });
};
