/**
 * A portal is written in one of two places: today's builder, or the portal maker
 * once it was published from there. Here is how each knows, and how the two take
 * turns. Below every service package, because the builder's prices are written in
 * `@codex/subscription` and all the rest in `@codex/access`.
 */
import { and, eq, isNotNull, type SQL, sql } from 'drizzle-orm';
import { courses } from '../schema/journeys';

/**
 * Hold a portal's writing until the transaction ends. A lock with a name, for
 * there may be no draft to hold yet, and holding the course would meet a creator
 * who leaves: that takes the courses first, and then their pages.
 */
export const portalLock = (courseId: string): SQL =>
  sql`SELECT pg_advisory_xact_lock(hashtext(${`portal-draft:${courseId}`}))`;

/** It was published from the maker, which alone writes it from then on. */
export const isTheMakers = (courseId: string) =>
  and(eq(courses.id, courseId), isNotNull(courses.words)) as SQL;

/** What today's builder answers then, wherever it was asked. */
export const IN_THE_MAKER =
  'This portal is edited in the portal maker now. Open it there to change it.';
