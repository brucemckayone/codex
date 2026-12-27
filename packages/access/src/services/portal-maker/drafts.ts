/**
 * The draft of a portal: one row, whole, saved a second after somebody stops
 * typing. Every save names the number the last answer gave. When another tab,
 * or somebody else, has saved since, it is refused and told who and when.
 */
import {
  type DatabaseClient,
  isTheMakers,
  isTheMakersNow,
  portalLock,
} from '@codex/database';
import {
  courseStages,
  courses,
  landingPages,
  portalDrafts,
  users,
} from '@codex/database/schema';
import type { DraftPicture } from '@codex/image-processing';
import {
  ConflictError,
  PortalInMakerError,
  PreconditionFailedError,
  ValidationError,
} from '@codex/service-errors';
import type {
  PortalChangedElsewhere,
  PortalDoc,
  PortalDraftSaved,
} from '@codex/shared-types';
import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  sql,
} from 'drizzle-orm';
import type { Tx } from '../portal-path';
import { type FoundPortal, findPortal, wasOnSale } from './find';
import { letGo } from './pictures';

export interface DraftRow {
  doc: PortalDoc | null;
  rev: number;
  changes: number;
  savedAt: Date;
}

const DRAFT = {
  courseId: portalDrafts.courseId,
  doc: portalDrafts.doc,
  rev: portalDrafts.rev,
  changes: portalDrafts.changes,
  savedAt: portalDrafts.savedAt,
};

/** The drafts of these portals, by portal. One without a row has none. */
export async function draftsOf(
  db: DatabaseClient | Tx,
  ids: readonly string[]
): Promise<Map<string, DraftRow>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select(DRAFT)
    .from(portalDrafts)
    .where(inArray(portalDrafts.courseId, [...ids]));
  return new Map(rows.map(({ courseId, ...row }) => [courseId, row]));
}

/**
 * Hold the row until the transaction ends, and refuse unless `rev` is the
 * newest. 0 is right only while there is no row.
 */
async function newest(
  tx: Tx,
  id: string,
  rev: number
): Promise<{ doc: PortalDoc | null } | null> {
  const row = await holdDraft(tx, id);
  if (row ? row.rev === rev : rev === 0) return row;
  throw await changedSince(tx, row);
}

type HeldDraft = Pick<
  typeof portalDrafts.$inferSelect,
  'doc' | 'rev' | 'savedAt' | 'savedBy' | 'publishedRev'
>;

/** Its row, held until the transaction ends. */
export async function holdDraft(tx: Tx, id: string): Promise<HeldDraft | null> {
  const [row] = await tx
    .select({
      doc: portalDrafts.doc,
      rev: portalDrafts.rev,
      savedAt: portalDrafts.savedAt,
      savedBy: portalDrafts.savedBy,
      publishedRev: portalDrafts.publishedRev,
    })
    .from(portalDrafts)
    .where(eq(portalDrafts.courseId, id))
    .for('update');
  return row ?? null;
}

/** The refusal of a number that is not the newest: who, what and when. */
export async function changedSince(
  tx: Tx,
  row: HeldDraft | null
): Promise<PreconditionFailedError> {
  if (!row)
    return changedElsewhere({ rev: 0, did: 'discarded', by: null, at: '' });
  const [by] = row.savedBy
    ? await tx
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, row.savedBy))
    : [];
  return changedElsewhere({
    rev: row.rev,
    did: didOf(row),
    by: by?.name ?? null,
    at: row.savedAt.toISOString(),
  });
}

/** What the last one did. A publish and a discard both leave no document. */
function didOf(row: {
  doc: PortalDoc | null;
  rev: number;
  publishedRev: number | null;
}): PortalChangedElsewhere['did'] {
  if (row.doc) return 'saved';
  return row.publishedRev === row.rev - 1 ? 'published' : 'discarded';
}

const changedElsewhere = (newer: PortalChangedElsewhere) =>
  new PreconditionFailedError('This portal was changed somewhere else', {
    ...newer,
  });

export interface DraftSave {
  rev: number;
  doc: PortalDoc;
  changes: number;
}

export async function saveDraft(
  tx: Tx,
  organizationId: string,
  portal: FoundPortal,
  userId: string,
  save: DraftSave
): Promise<{ saved: PortalDraftSaved; dropped: DraftPicture[] }> {
  await ownCourse(tx, organizationId, portal, userId);
  const before = await newest(tx, portal.id, save.rev);
  if (portal.own && !before?.doc)
    await stillItsPage(tx, organizationId, portal);
  await stagesAreItsOwn(
    tx,
    portal.id,
    save.doc.stages.map(({ id }) => id)
  );
  const now = new Date();
  const values = {
    doc: save.doc,
    rev: save.rev + 1,
    changes: save.changes,
    savedBy: userId,
    savedAt: now,
  };
  if (before) {
    await tx
      .update(portalDrafts)
      .set(values)
      .where(eq(portalDrafts.courseId, portal.id));
  } else {
    // Nobody else is making it: every save holds the portal's page first.
    await tx
      .insert(portalDrafts)
      .values({ courseId: portal.id, organizationId, ...values });
  }
  return {
    saved: { rev: values.rev, savedAt: now.toISOString() },
    dropped: letGo(before?.doc ?? null, save.doc),
  };
}

/**
 * Throw the draft away and go back to what is live. The row stays and goes on
 * counting: a number used twice would let a stale tab save over a newer draft.
 */
export async function discardDraft(
  tx: Tx,
  portal: FoundPortal,
  userId: string,
  rev: number
): Promise<DraftPicture[]> {
  if (!wasOnSale(portal))
    throw new ConflictError(
      'This portal was never on sale, so there is nothing to go back to'
    );
  const before = await newest(tx, portal.id, rev);
  if (before)
    await tx
      .update(portalDrafts)
      .set({
        doc: null,
        rev: rev + 1,
        changes: 0,
        savedBy: userId,
        savedAt: new Date(),
      })
      .where(eq(portalDrafts.courseId, portal.id));
  return letGo(before?.doc ?? null, null);
}

/**
 * While nothing is written here, today's builder may make another page of this
 * course its portal, and it holds that page and not this one. So both take the
 * draft's own lock: whichever comes second waits, and then sees what the first
 * did.
 */
async function stillItsPage(
  tx: Tx,
  organizationId: string,
  { id, page }: FoundPortal
): Promise<void> {
  await lockDraft(tx, id);
  const now = await findPortal(tx, organizationId, id);
  if (now?.page.id !== page.id)
    throw new ConflictError(
      'Another page of this portal took its place just now. Open it again to go on.'
    );
}

export const lockDraft = (tx: Tx, courseId: string) =>
  tx.execute(portalLock(courseId));

/**
 * For today's builder, before it writes anything of a portal, in the write's own
 * transaction. One that was published from the maker is written there alone: the
 * builder knows nothing of what the maker keeps, and would put back what is old.
 *
 * @param courseId - Null for a page that sells no portal: nothing to ask.
 * @throws {PortalInMakerError}
 */
export async function builderWrites(
  tx: Tx,
  organizationId: string,
  courseId: string | null
): Promise<void> {
  if (courseId && (await isTheMakersNow(tx, organizationId, courseId)))
    throw new PortalInMakerError(courseId);
}

/** The same, before an upload is stored: a refused one leaves no file behind. */
export async function builderUploads(
  db: DatabaseClient,
  organizationId: string,
  courseId: string
): Promise<void> {
  if (await isTheMakers(db, organizationId, courseId))
    throw new PortalInMakerError(courseId);
}

/**
 * For today's builder, round a write that can make another page the portal of
 * this course: a duplicate that is published, or the first page taken down or
 * deleted. The draft is the course's, so it would become the other page's.
 */
export async function draftStaysWithItsPage<T>(
  tx: Tx,
  organizationId: string,
  courseId: string,
  write: () => Promise<T>
): Promise<T> {
  await lockDraft(tx, courseId);
  const [draft] = await tx
    .select({ courseId: portalDrafts.courseId })
    .from(portalDrafts)
    .where(
      and(eq(portalDrafts.courseId, courseId), isNotNull(portalDrafts.doc))
    )
    .limit(1);
  if (!draft) return write();
  const before = await findPortal(tx, organizationId, courseId);
  const written = await write();
  const after = await findPortal(tx, organizationId, courseId);
  if (before && after && before.page.id !== after.page.id)
    throw new ConflictError(
      `“${before.page.title}” is being written in the portal maker, and shares its portal with another page. This would give the other page what is written there.`
    );
  return written;
}

/**
 * A stage's id is made in the browser. One that is a stage of another portal
 * would, at a publish, take that portal's stage with everybody's places in it.
 */
export async function stagesAreItsOwn(
  db: DatabaseClient | Tx,
  portalId: string,
  stageIds: readonly string[]
): Promise<void> {
  if (stageIds.length === 0) return;
  const [other] = await db
    .select({ id: courseStages.id })
    .from(courseStages)
    .where(
      and(
        inArray(courseStages.id, [...stageIds]),
        ne(courseStages.courseId, portalId)
      )
    )
    .limit(1);
  if (other)
    throw new ValidationError('A stage here belongs to another portal', {
      stageId: other.id,
    });
}

/**
 * Before a page that shares another's course is written by itself. Not while it
 * is public: the two sell one course then, and somebody who bought it would be
 * offered the second as something new.
 *
 * The page is held (`holdPortal`), so it is as it is read here.
 */
export async function apartFromFirst(
  tx: Tx,
  { page, course }: FoundPortal
): Promise<void> {
  if (course && page.status === 'published')
    throw new ConflictError(
      `This page sells the same portal as “${course.title}”, and both are public. Take one of them down before you change this one here.`
    );
  // From before a copy named nothing: the course may stand at this page's
  // address, and its own page's is where it belongs.
  if (course && course.slug === page.slug)
    await backToItsPage(tx, course.id, page.id);
}

/**
 * Give a page that shares another's course, or has none, a course of its own,
 * with the page's id. An empty one: what it showed was the first one's, and is in
 * the document that is saved with this.
 */
export async function ownCourse(
  tx: Tx,
  organizationId: string,
  portal: FoundPortal,
  userId: string
): Promise<void> {
  if (portal.own) return;
  await apartFromFirst(tx, portal);
  const { page } = portal;
  await tx.insert(courses).values({
    id: page.id,
    organizationId,
    creatorId: page.creatorId ?? userId,
    slug: page.slug,
    title: page.title,
    status: 'draft',
  });
  await tx
    .update(landingPages)
    .set({ pageType: 'course', subjectType: 'course', subjectId: page.id })
    .where(
      and(
        eq(landingPages.id, page.id),
        eq(landingPages.organizationId, organizationId)
      )
    );
}

async function backToItsPage(tx: Tx, courseId: string, not: string) {
  const [its] = await tx
    .select({ slug: landingPages.slug, title: landingPages.title })
    .from(landingPages)
    .where(
      and(
        eq(landingPages.subjectType, 'course'),
        eq(landingPages.subjectId, courseId),
        ne(landingPages.id, not),
        isNull(landingPages.deletedAt)
      )
    )
    .orderBy(desc(sql`${landingPages.publishedAt} IS NOT NULL`))
    .limit(1);
  if (its) await tx.update(courses).set(its).where(eq(courses.id, courseId));
}
