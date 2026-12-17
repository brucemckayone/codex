/** Your library (Codex-4mxee.7.2), from the org's sets: see `./common`. */
import type { ForYouRead } from '$lib/for-you/types';
import type { EnrolledCourseSummary } from '$lib/journeys/types';
import type { PlaceSets } from '../place-sets';
import { FAILED } from './common';

/**
 * Your library (Codex-4mxee.7.2): what its old server load supplied, your
 * portals here (with their progress) and the topics' names for its filter.
 * The rest it draws from the browser's own stores. A failed portals read is
 * `{ ok: false }`, so the part says it did not load, never "No portals yet";
 * without the topics the filter shows slugs it cannot name, as before.
 */
export function libraryPageOf(sets: PlaceSets): {
  portals: ForYouRead<EnrolledCourseSummary[]>;
  topics: { slug: string; name: string }[];
} {
  const topics = sets.now('catalogue')?.topics;
  return {
    portals: sets.now('activity')?.courses ?? FAILED,
    topics: topics?.ok
      ? topics.value.map(({ slug, name }) => ({ slug, name }))
      : [],
  };
}
