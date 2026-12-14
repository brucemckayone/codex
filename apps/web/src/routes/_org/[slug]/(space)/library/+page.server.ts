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
import { createServerApi } from '$lib/server/api';
import { CACHE_HEADERS } from '$lib/server/cache';
import { readTopics } from '$lib/server/kind-view';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({
  parent,
  platform,
  cookies,
  url,
  setHeaders,
}) => {
  const { org, user } = await parent();
  setHeaders(CACHE_HEADERS.PRIVATE);
  if (!user) {
    redirect(
      303,
      `/login?redirect=${encodeURIComponent(`${url.pathname}${url.search}`)}`
    );
  }

  const api = createServerApi(platform, cookies);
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
