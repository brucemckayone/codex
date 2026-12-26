/**
 * What is on a portal's path, for somebody in it: each live piece, published
 * now or once, in a live stage of a live portal. One rule for the path the
 * inside draws, the counts and the next practice on their card, and the day
 * they finished, so that none of them can say a practice is left that another
 * doesn't show. (The public card and the sales page count what is published
 * today: `loadContentPlaces`, `loadPublicStages`.)
 */

import { type DatabaseClient, practiceOnOffer } from '@codex/database';
import {
  content,
  courseStages,
  courses,
  stagePractices,
} from '@codex/database/schema';
import { and, eq, isNull, type SQL, sql } from 'drizzle-orm';
import { onOfferOrKeptBy } from './kept-practices';

/** A transaction, derived from the client's own `transaction` callback. */
export type Tx = Parameters<Parameters<DatabaseClient['transaction']>[0]>[0];

/**
 * The portal's own page answers a visitor: it is on sale, or its creator took
 * it off sale and it says so there (`courses.sale_ended_at`). Only the page's
 * own reads ask this. Every list, search and checkout asks for `published`, so
 * a portal off sale is in none of them.
 */
export function pageAnswers(): SQL {
  return sql`(${courses.status} = 'published' OR ${courses.saleEndedAt} IS NOT NULL)`;
}

/**
 * The piece's half of the rule, for a query that has joined `content`:
 * `isContentReleased` (`@codex/constants`), and not deleted.
 */
export function onThePath(): SQL {
  return sql`(${content.deletedAt} is null and (${content.status} = 'published' or ${content.publishedAt} is not null))`;
}

/**
 * The live portals that hold a piece for this person, one they keep it in
 * among them (`kept-practices.ts`); a subquery, or awaited.
 */
export function portalsHolding(
  db: DatabaseClient | Tx,
  userId: string,
  contentId: string
) {
  return portalsWith(db, contentId, onOfferOrKeptBy(userId));
}

/**
 * The live portals a piece is on the path of. Finishing asks this one: a
 * practice taken out is no part of the path, so taking its tick back undoes
 * nothing.
 */
export function portalsOffering(db: DatabaseClient | Tx, contentId: string) {
  return portalsWith(db, contentId, practiceOnOffer());
}

function portalsWith(db: DatabaseClient | Tx, contentId: string, counted: SQL) {
  return db
    .selectDistinct({ courseId: courseStages.courseId })
    .from(stagePractices)
    .innerJoin(
      courseStages,
      and(
        eq(courseStages.id, stagePractices.stageId),
        isNull(courseStages.deletedAt)
      )
    )
    .innerJoin(
      courses,
      and(eq(courses.id, courseStages.courseId), isNull(courses.deletedAt))
    )
    .where(and(eq(stagePractices.contentId, contentId), counted));
}
