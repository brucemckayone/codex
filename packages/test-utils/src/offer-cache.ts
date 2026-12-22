/**
 * A course offer cache for tests (Codex-4mxee.10.18 step 8): the
 * `CourseOfferCache` contract the service registry hands the services that
 * read or write an input of a course's offer, kept in memory, and every bump
 * a write asks for recorded, so a test proves a write bumps the right courses
 * and the read keeps the viewer's own part out of what it stores.
 *
 * `stored` is what the cache holds (each course's shared offer, as the real
 * one keeps it under the course id); `changed` lists the course ids each
 * `changed` call named, and `changedInOrg` the org ids, in order.
 *
 * `onBump` is called at each bump, as it happens, with what it names: a test
 * reads the database there to prove the write had committed by then.
 */
import type { CourseOfferCache, SharedCourseOffer } from '@codex/shared-types';

export interface TestOfferCache extends CourseOfferCache {
  readonly stored: Map<string, SharedCourseOffer>;
  readonly bumps: { changed: string[][]; changedInOrg: string[] };
  /** How many reads went to the database (a miss). */
  readonly fetches: () => number;
}

export function createTestOfferCache(
  options: {
    onBump?: (
      bump: { courseIds: string[] } | { organizationId: string }
    ) => void;
  } = {}
): TestOfferCache {
  const stored = new Map<string, SharedCourseOffer>();
  const bumps = { changed: [] as string[][], changedInOrg: [] as string[] };
  let fetches = 0;
  return {
    stored,
    bumps,
    fetches: () => fetches,
    async read(courseId, fetch) {
      const held = stored.get(courseId);
      // A copy, as the real cache hands back parsed JSON, never its own object.
      if (held) return structuredClone(held);
      fetches++;
      const offer = await fetch();
      stored.set(courseId, structuredClone(offer));
      return offer;
    },
    changed(courseIds) {
      const ids = [...courseIds];
      bumps.changed.push(ids);
      options.onBump?.({ courseIds: ids });
      for (const id of ids) stored.delete(id);
    },
    async changedInOrg(organizationId) {
      bumps.changedInOrg.push(organizationId);
      options.onBump?.({ organizationId });
      for (const [id, offer] of stored) {
        if (offer.organizationId === organizationId) stored.delete(id);
      }
    },
  };
}
