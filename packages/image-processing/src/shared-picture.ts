/**
 * Which picture a link to a thing shows, for anybody: the folder its files are
 * in. Each kind goes by the rule of its own public page, so a link never shows
 * a picture its page would not:
 *
 * - a piece: published, not deleted. Also one that is only in a portal, as its
 *   page is there to say so. Its own picture, else the frame of its film.
 * - a portal: its course and a page of it published, neither deleted. Its cover.
 * - a topic: one the public list has, so with a published piece a visitor can
 *   find in it. Its cover.
 *
 * And in every case the space, where there is one, is not deleted.
 */

import { CONTENT_STATUS } from '@codex/constants';
import {
  and,
  type DatabaseClient,
  eq,
  isNull,
  notClosedToNewViewers,
  schema,
  whereNotDeleted,
} from '@codex/database';
import type { SharedKind } from '@codex/validation';
import { stillFolderOf } from './utils/upload-pipeline';

/** The folder of the picture a link to it shows; null: none, or not public. */
export async function sharedPictureFolder(
  db: DatabaseClient,
  kind: SharedKind,
  id: string,
  publicBase: string
): Promise<string | null> {
  switch (kind) {
    case 'piece':
      return pieceFolder(db, id, publicBase);
    case 'portal':
      return portalFolder(db, id);
    case 'topic':
      return topicFolder(db, id);
  }
}

async function pieceFolder(
  db: DatabaseClient,
  id: string,
  publicBase: string
): Promise<string | null> {
  const { content, mediaItems, organizations } = schema;
  const [row] = await db
    .select({ own: content.thumbnailUrl, frame: mediaItems.thumbnailKey })
    .from(content)
    .leftJoin(
      mediaItems,
      and(eq(mediaItems.id, content.mediaItemId), whereNotDeleted(mediaItems))
    )
    .leftJoin(organizations, eq(organizations.id, content.organizationId))
    .where(
      and(
        eq(content.id, id),
        eq(content.status, CONTENT_STATUS.PUBLISHED),
        whereNotDeleted(content),
        isNull(organizations.deletedAt)
      )
    )
    .limit(1);
  return row ? piecePictureFolder(row.own, row.frame, publicBase) : null;
}

/**
 * The folder of a piece's picture, as its page chooses it: its own, else the
 * frame of its film. Null for one that is not in our bucket.
 */
export function piecePictureFolder(
  own: string | null,
  frame: string | null,
  publicBase: string
): string | null {
  return own ? stillFolderOf(own, publicBase) : stillFolderOf(frame);
}

async function portalFolder(
  db: DatabaseClient,
  id: string
): Promise<string | null> {
  const { courses, landingPages, organizations } = schema;
  const [row] = await db
    .select({ folder: courses.coverImageKey })
    .from(courses)
    .innerJoin(
      landingPages,
      and(
        eq(landingPages.subjectType, 'course'),
        eq(landingPages.subjectId, courses.id),
        eq(landingPages.organizationId, courses.organizationId),
        eq(landingPages.status, CONTENT_STATUS.PUBLISHED),
        whereNotDeleted(landingPages)
      )
    )
    .innerJoin(organizations, eq(organizations.id, courses.organizationId))
    .where(
      and(
        eq(courses.id, id),
        eq(courses.status, CONTENT_STATUS.PUBLISHED),
        whereNotDeleted(courses),
        whereNotDeleted(organizations)
      )
    )
    .limit(1);
  return row?.folder ?? null;
}

async function topicFolder(
  db: DatabaseClient,
  id: string
): Promise<string | null> {
  const { categories, content, contentCategories, organizations } = schema;
  const [row] = await db
    .select({ folder: categories.coverImageKey })
    .from(categories)
    .innerJoin(organizations, eq(organizations.id, categories.organizationId))
    .innerJoin(
      contentCategories,
      eq(contentCategories.categoryId, categories.id)
    )
    .innerJoin(content, eq(content.id, contentCategories.contentId))
    .where(
      and(
        eq(categories.id, id),
        whereNotDeleted(categories),
        whereNotDeleted(organizations),
        eq(content.organizationId, categories.organizationId),
        eq(content.status, CONTENT_STATUS.PUBLISHED),
        whereNotDeleted(content),
        eq(content.courseOnly, false),
        notClosedToNewViewers()
      )
    )
    .limit(1);
  return row?.folder ?? null;
}

/** Where a space's logo is, for anybody: null with none, or no such space. */
export async function savedLogoKey(
  db: DatabaseClient,
  organizationId: string
): Promise<string | null> {
  const { brandingSettings, organizations } = schema;
  const [row] = await db
    .select({ key: brandingSettings.logoR2Path })
    .from(brandingSettings)
    .innerJoin(
      organizations,
      eq(organizations.id, brandingSettings.organizationId)
    )
    .where(
      and(eq(organizations.id, organizationId), whereNotDeleted(organizations))
    )
    .limit(1);
  return row?.key ?? null;
}
