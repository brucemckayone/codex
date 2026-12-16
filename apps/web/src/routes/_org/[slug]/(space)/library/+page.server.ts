/**
 * Your library — server load (Codex-4mxee.7.2).
 *
 * The page is one page of parts (prototype H, kit/library.js). What you
 * started, bought and finished, and what you saved, come from the browser's
 * own stores (`libraryCollection`, `savedCollection`), which the page
 * refreshes on mount. This load supplies what the client cannot derive:
 *
 *   - your portals here: the caller's enrolled courses in THIS org, each with
 *     its progress rollup. AWAITED: the part is above the fold. A failed read
 *     is `{ ok: false }`, so the part says it did not load, never "No
 *     portals yet". The worker enforces `auth: 'required'`, so the session is
 *     the only scope, never a client-supplied user id.
 *   - the org's topics, by name and in the curator's order, for the Topic
 *     filter. A failure leaves the filter showing slugs it cannot name.
 *
 * A visitor is sent to log in first (the page is yours or nothing).
 */
import { redirect } from '@sveltejs/kit';
import type { ForYouRead } from '$lib/for-you/types';
import type { EnrolledCourseSummary } from '$lib/journeys/types';
import { logger } from '$lib/observability';
import { CACHE_HEADERS } from '$lib/server/cache';
import { readTopics } from '$lib/server/kind-view';
import { readPlaceOrg } from '$lib/server/org-place';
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
  const { api, org, user } = await readPlaceOrg({
    params,
    locals,
    platform,
    cookies,
    depends,
    parent,
  });
  setHeaders(CACHE_HEADERS.PRIVATE);
  if (!user) {
    redirect(
      303,
      `/login?redirect=${encodeURIComponent(`${url.pathname}${url.search}`)}`
    );
  }

  const [portals, topics] = await Promise.all([
    api.access.listEnrolledCourses(org.id).then(
      (value): ForYouRead<EnrolledCourseSummary[]> => ({ ok: true, value }),
      (error: unknown): ForYouRead<EnrolledCourseSummary[]> => {
        logger.warn('Your library: portals were not read', {
          orgId: org.id,
          error: error instanceof Error ? error.message : String(error),
        });
        return { ok: false };
      }
    ),
    readTopics(api, org.id),
  ]);

  return {
    portals,
    topics: topics.ok
      ? topics.value.map(({ slug, name }) => ({ slug, name }))
      : [],
  };
};
