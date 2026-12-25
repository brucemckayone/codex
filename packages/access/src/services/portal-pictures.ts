/**
 * The two pictures a portal keeps beside its cover and its hero: one of each
 * stage's own, and the guide's photograph. Which row holds each, its read and
 * its write. Both are held to the space and to the portal, so a stage of
 * another portal, or one that was dropped, is not found.
 */
import type { DatabaseClient } from '@codex/database';
import { courseStages, courses } from '@codex/database/schema';
import type { PortalPictureOwner } from '@codex/image-processing';
import { NotFoundError } from '@codex/service-errors';
import { and, eq, isNull } from 'drizzle-orm';
import type { Tx } from './portal-path';

/** Which picture of a portal: the guide's, or that of one of its stages. */
export type PortalPictureTarget =
  | { for: 'guide' }
  | { for: 'stage'; stageId: string };

/** Whose picture it is, as the image pipeline names it, and its key now. */
export interface StoredPortalPicture {
  owner: PortalPictureOwner;
  key: string | null;
}

/** One picture of one portal, in the space that asks. */
export interface PortalPictureScope {
  organizationId: string;
  courseId: string;
  target: PortalPictureTarget;
}

const portalOfSpace = (scope: PortalPictureScope) =>
  and(
    eq(courses.id, scope.courseId),
    eq(courses.organizationId, scope.organizationId),
    isNull(courses.deletedAt)
  );

const guideKey = (db: DatabaseClient | Tx, scope: PortalPictureScope) =>
  db
    .select({ key: courses.guidePictureKey })
    .from(courses)
    .where(portalOfSpace(scope))
    .limit(1);

const stageKey = (
  db: DatabaseClient | Tx,
  scope: PortalPictureScope,
  stageId: string
) =>
  db
    .select({ key: courseStages.pictureKey })
    .from(courseStages)
    .innerJoin(courses, eq(courses.id, courseStages.courseId))
    .where(
      and(
        eq(courseStages.id, stageId),
        isNull(courseStages.deletedAt),
        portalOfSpace(scope)
      )
    )
    .limit(1);

function ownerOf({ courseId, target }: PortalPictureScope): PortalPictureOwner {
  return target.for === 'guide'
    ? { imageType: 'course_guide', entityType: 'course', entityId: courseId }
    : {
        imageType: 'stage_picture',
        entityType: 'course_stage',
        entityId: target.stageId,
      };
}

/** @throws {NotFoundError} No such portal here, or no such stage in it. */
export async function readPortalPicture(
  db: DatabaseClient,
  scope: PortalPictureScope
): Promise<StoredPortalPicture> {
  const { target } = scope;
  const [row] =
    target.for === 'guide'
      ? await guideKey(db, scope)
      : await stageKey(db, scope, target.stageId);
  if (!row) throw notFound(target);
  return { owner: ownerOf(scope), key: row.key };
}

/**
 * Write a picture's key, or clear it, with its row held: what it answers is
 * the key this write really replaced, whatever was read before the upload.
 *
 * @throws {NotFoundError} As {@link readPortalPicture}: a stage dropped while
 *   its picture was being uploaded has nothing to hold it.
 */
export async function writePortalPicture(
  tx: Tx,
  scope: PortalPictureScope,
  key: string | null
): Promise<{ replaced: string | null }> {
  const { target } = scope;
  if (target.for === 'guide') {
    const [row] = await guideKey(tx, scope).for('no key update');
    if (!row) throw notFound(target);
    await tx
      .update(courses)
      .set({ guidePictureKey: key })
      .where(eq(courses.id, scope.courseId));
    return { replaced: row.key };
  }
  const [row] = await stageKey(tx, scope, target.stageId).for('no key update', {
    of: courseStages,
  });
  if (!row) throw notFound(target);
  await tx
    .update(courseStages)
    .set({ pictureKey: key })
    .where(eq(courseStages.id, target.stageId));
  return { replaced: row.key };
}

const notFound = (target: PortalPictureTarget) =>
  new NotFoundError(
    target.for === 'guide'
      ? 'Journey course not found'
      : 'This stage is not in this portal'
  );
