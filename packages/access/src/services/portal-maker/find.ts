/**
 * Which portals a space has, and which one an id means.
 *
 * A portal is a course with a page. Today a course can have a second page
 * (Duplicate makes one), and a page can stand with no course. Each of those is
 * a portal of its own in the maker: it goes by the PAGE's id, and becomes a
 * course with that same id when it is first saved. So no id ever changes.
 */
import { ORGANIZATION_TEAM_ROLES } from '@codex/constants';
import type { DatabaseClient } from '@codex/database';
import {
  courses,
  landingPages,
  organizationMemberships,
  portalDrafts,
} from '@codex/database/schema';
import type { PortalDoc, PortalState } from '@codex/shared-types';
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  ne,
  type SQL,
  sql,
} from 'drizzle-orm';
import type { Tx } from '../portal-path';
import { piecesOf } from './document';

const PAGE = {
  id: landingPages.id,
  slug: landingPages.slug,
  title: landingPages.title,
  status: landingPages.status,
  publishedAt: landingPages.publishedAt,
  featured: landingPages.featured,
  creatorId: landingPages.creatorId,
  createdAt: landingPages.createdAt,
  updatedAt: landingPages.updatedAt,
};

const COURSE = {
  id: courses.id,
  slug: courses.slug,
  title: courses.title,
  status: courses.status,
  publishedAt: courses.publishedAt,
  creatorId: courses.creatorId,
  lede: courses.lede,
  priceCents: courses.priceCents,
  coverImageKey: courses.coverImageKey,
  coverEngraving: courses.coverEngraving,
  introVideoMediaId: courses.introVideoMediaId,
  saleEndedAt: courses.saleEndedAt,
  offSaleAt: courses.offSaleAt,
  updatedAt: courses.updatedAt,
};

type PageRow = {
  [K in keyof typeof PAGE]: (typeof PAGE)[K]['_']['notNull'] extends true
    ? (typeof PAGE)[K]['_']['data']
    : (typeof PAGE)[K]['_']['data'] | null;
};
type CourseRow = {
  [K in keyof typeof COURSE]: (typeof COURSE)[K]['_']['notNull'] extends true
    ? (typeof COURSE)[K]['_']['data']
    : (typeof COURSE)[K]['_']['data'] | null;
};

export interface FoundPortal {
  /** Its course's id, or its page's while it has no course of its own. */
  id: string;
  page: PageRow;
  /** The course its page sells; null when it has none. */
  course: CourseRow | null;
  /** Whether that course is this portal's own, and not another page's. */
  own: boolean;
  /** When its draft was last saved, or thrown away; null when it never had one. */
  draftAt: Date | null;
}

/** Every portal of a space, the last changed first. */
export async function portalsOf(
  db: DatabaseClient | Tx,
  organizationId: string
): Promise<FoundPortal[]> {
  const found = await read(db, organizationId);
  return found.sort((a, b) => +changedAt(b) - +changedAt(a));
}

/**
 * The portal an id means, in this space, or null. The id of a portal's own page
 * finds it as well: links from before the maker name that one.
 */
export async function findPortal(
  db: DatabaseClient | Tx,
  organizationId: string,
  id: string
): Promise<FoundPortal | null> {
  const near = await read(
    db,
    organizationId,
    // The page itself, and every page of the course it may share.
    sql`(${landingPages.id} = ${id} OR ${landingPages.subjectId} = ${id} OR ${landingPages.subjectId} = (SELECT near.subject_id FROM landing_pages near WHERE near.id = ${id} AND near.organization_id = ${organizationId}))`
  );
  return (
    near.find((portal) => portal.id === id) ??
    near.find((portal) => portal.page.id === id) ??
    null
  );
}

/**
 * As {@link findPortal}, with its page held until the transaction ends. Today's
 * builder writes the same row, so what it did while this waited is read again.
 *
 * @param course - Its course is written too. Then whoever made it stays in the
 *   space until the end: leaving takes their courses off sale, and it takes the
 *   courses before their pages. Both begin with their place in the team.
 */
export async function holdPortal(
  tx: Tx,
  organizationId: string,
  id: string,
  { course = false } = {}
): Promise<FoundPortal | null> {
  let found = await findPortal(tx, organizationId, id);
  const creatorId = found && course ? creatorOf(found) : null;
  if (creatorId)
    await tx
      .select({ id: organizationMemberships.id })
      .from(organizationMemberships)
      .where(
        and(
          eq(organizationMemberships.organizationId, organizationId),
          eq(organizationMemberships.userId, creatorId)
        )
      )
      .for('share');
  while (found) {
    await tx
      .select({ id: landingPages.id })
      .from(landingPages)
      .where(eq(landingPages.id, found.page.id))
      .for('update');
    const now = await findPortal(tx, organizationId, id);
    if (now?.page.id === found.page.id) return now;
    found = now;
  }
  return null;
}

async function read(
  db: DatabaseClient | Tx,
  organizationId: string,
  only?: SQL
): Promise<FoundPortal[]> {
  const rows = await db
    .select({ page: PAGE, course: COURSE, draftAt: portalDrafts.savedAt })
    .from(landingPages)
    .leftJoin(
      courses,
      and(
        eq(landingPages.subjectType, 'course'),
        eq(courses.id, landingPages.subjectId),
        eq(courses.organizationId, organizationId),
        isNull(courses.deletedAt)
      )
    )
    .leftJoin(portalDrafts, eq(portalDrafts.courseId, courses.id))
    .where(
      and(
        eq(landingPages.organizationId, organizationId),
        isNull(landingPages.deletedAt),
        ...(only ? [only] : [])
      )
    )
    // Of two pages of one course the portal is the one that is public, else the
    // one that was, else the oldest: a duplicate is made of it. Not the one
    // placed first, for that is changed by moving a card.
    .orderBy(
      desc(sql`${landingPages.status} = 'published'`),
      desc(sql`${landingPages.publishedAt} IS NOT NULL`),
      asc(landingPages.createdAt),
      asc(landingPages.id)
    );

  const taken = new Set<string>();
  return rows.map(({ page, course, draftAt }) => {
    const own = course !== null && !taken.has(course.id);
    if (course) taken.add(course.id);
    return {
      id: own && course ? course.id : page.id,
      page,
      course,
      own,
      draftAt: own ? draftAt : null,
    };
  });
}

/** Another page of the same course, while a course can have two. */
export async function otherPageOf(
  tx: Tx,
  { page, course }: FoundPortal,
  only?: 'public'
): Promise<{ title: string } | null> {
  if (!course) return null;
  const [other] = await tx
    .select({ title: landingPages.title })
    .from(landingPages)
    .where(
      and(
        eq(landingPages.subjectType, 'course'),
        eq(landingPages.subjectId, course.id),
        ne(landingPages.id, page.id),
        isNull(landingPages.deletedAt),
        ...(only ? [eq(landingPages.status, 'published')] : [])
      )
    )
    .limit(1);
  return other ?? null;
}

/** When it was last written: its page, its course, or the draft of it. */
export const changedAt = ({ page, course, own, draftAt }: FoundPortal): Date =>
  [own && course ? course.updatedAt : null, draftAt].reduce<Date>(
    (last, at) => (at && at > last ? at : last),
    page.updatedAt
  );

/**
 * On sale, never yet, or not any more. By its page: a course is on sale as long
 * as ANY page of it is public, and a copy beside a public one is not.
 */
export function stateOf({ page }: Pick<FoundPortal, 'page'>): PortalState {
  if (page.status === 'published') return 'live';
  return page.publishedAt ? 'off' : 'draft';
}

/**
 * Whether there is something people had to go back to. A second page that was
 * public once and became a portal of its own since has nothing: its stages and
 * its prices are the first one's.
 */
export const wasOnSale = ({ page, course, own }: FoundPortal): boolean =>
  page.publishedAt !== null &&
  !(own && course?.id === page.id && course.publishedAt === null);

/**
 * Those of these pieces that it can't take in: whose creator has left, but what
 * it has on offer already, of the path that is stored. One that was never on
 * sale has nothing on offer, whatever it holds.
 */
export const notToTakeIn = (
  portal: FoundPortal,
  behind: ReadonlySet<string>,
  stored: Pick<PortalDoc, 'stages'> | null
): ReadonlySet<string> => {
  const had = new Set(stored && wasOnSale(portal) ? piecesOf(stored) : []);
  return new Set([...behind].filter((id) => !had.has(id)));
};

/**
 * Its address answers a visitor: on sale, or taken off sale by the maker with
 * its page left up. The same question as the page's own read asks
 * (`CourseJourneyService.getCoursePage`), for a portal that is found already.
 */
export function isPageUp({ page, course }: FoundPortal): boolean {
  if (!course) return false;
  if (page.status === 'published') return course.status === 'published';
  return (
    course.saleEndedAt !== null &&
    page.publishedAt !== null &&
    course.slug === page.slug
  );
}

/**
 * Those of these people who are on the space's team now: the rule by which a
 * single piece goes live as well (`assertCanFileInOrg` in @codex/content).
 * Somebody who has left and comes back to pay for a membership isn't.
 */
export async function onTheTeam(
  db: DatabaseClient | Tx,
  organizationId: string,
  userIds: readonly string[]
): Promise<ReadonlySet<string>> {
  if (userIds.length === 0) return new Set();
  const rows = await db
    .select({ userId: organizationMemberships.userId })
    .from(organizationMemberships)
    .where(
      and(
        eq(organizationMemberships.organizationId, organizationId),
        inArray(organizationMemberships.userId, [...userIds]),
        eq(organizationMemberships.status, 'active'),
        inArray(organizationMemberships.role, ORGANIZATION_TEAM_ROLES)
      )
    );
  return new Set(rows.map(({ userId }) => userId));
}

/**
 * Who is paid for it, and whose own fee applies to its sales. A second page
 * sells the first one's course while it is public. Until then it is its own
 * maker's, for its first save makes it a portal of theirs (`ownCourse`).
 */
export const creatorOf = ({ page, course, own }: FoundPortal): string | null =>
  own || page.status === 'published'
    ? (course?.creatorId ?? page.creatorId)
    : page.creatorId;
