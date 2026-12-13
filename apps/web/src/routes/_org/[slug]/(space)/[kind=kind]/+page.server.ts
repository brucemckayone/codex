/**
 * Watch, Listen and Read (Codex-4mxee.6.1): one kind as shelves by topic,
 * for someone inside. A visitor is sent to Explore filtered to the kind
 * (`$lib/server/kind-view`). The reads are this person's (what opens the
 * cards), so the page is never shared-cached.
 */
import { createServerApi } from '$lib/server/api';
import { CACHE_HEADERS } from '$lib/server/cache';
import { loadKindView } from '$lib/server/kind-view';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({
  params,
  parent,
  platform,
  cookies,
  url,
  setHeaders,
}) => {
  const { org, inside } = await parent();
  setHeaders(CACHE_HEADERS.PRIVATE);
  return loadKindView({
    api: createServerApi(platform, cookies),
    org: { id: org.id },
    kind: params.kind,
    inside,
    cookies,
    url,
  });
};
