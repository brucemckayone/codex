/**
 * Saved, with the account (Codex-4mxee.3.2, D1 decision 3): the pieces a person
 * kept to come back to, on every device.
 *
 * WHAT A PERSON MAY SAVE, AND WHAT THE LIST RETURNS. One rule for both: a piece
 * whose own page loads for anyone, i.e. published, not deleted, and in no
 * deleted org (orgless pieces have no org to be deleted). Not an access rule:
 * a paid piece not yet bought may be saved, as a promise to come back.
 * - Saving a piece outside that rule (a draft, a deleted piece, one in a
 *   deleted org, or no such id) is the same 404, so a save reveals nothing.
 * - A saved piece that later leaves the rule (unpublished, deleted, its org
 *   deleted) is left out of the list and its count, and its row is kept: if it
 *   comes back, so does the save.
 *
 * Every query is scoped by the person's user id.
 */

import { CONTENT_STATUS } from '@codex/constants';
import { type DatabaseClient, toIso, withPagination } from '@codex/database';
import {
  content,
  mediaItems,
  organizations,
  savedItems,
} from '@codex/database/schema';
import { NotFoundError } from '@codex/service-errors';
import type { ListSavedItemsInput } from '@codex/validation';
import { and, count, desc, eq, isNotNull, isNull, type SQL } from 'drizzle-orm';
import { resolvePracticeThumbnail } from '../practice-thumbnail';
import { libraryReadingSeconds, type UserLibraryItem } from './library';

/** One saved piece: when it was saved, and the library's card fields. */
export type SavedItem = {
  savedAt: string;
  content: UserLibraryItem['content'];
};

export interface SavedItemsPage {
  items: SavedItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/**
 * The page-loads rule above. Needs `organizations` LEFT JOINed on
 * `content.organization_id`: an orgless piece joins no row, so its
 * `deleted_at` reads null and it passes.
 */
function visibleContent(): SQL[] {
  return [
    eq(content.status, CONTENT_STATUS.PUBLISHED),
    isNull(content.deletedAt),
    isNull(organizations.deletedAt),
  ];
}

/**
 * Save a piece for the person. A piece already saved is left as it was (its
 * place in the list holds); one removed before is saved again, as new.
 *
 * @returns Whether anything changed (the route bumps the library only then).
 * @throws {NotFoundError} The piece is not one the person may save.
 */
export async function saveItem(
  deps: { db: DatabaseClient },
  userId: string,
  contentId: string
): Promise<boolean> {
  const { db } = deps;
  const [visible] = await db
    .select({ id: content.id })
    .from(content)
    .leftJoin(organizations, eq(organizations.id, content.organizationId))
    .where(and(eq(content.id, contentId), ...visibleContent()))
    .limit(1);
  if (!visible) {
    throw new NotFoundError('Content not found', { contentId });
  }

  const now = new Date();
  const changed = await db
    .insert(savedItems)
    .values({ userId, contentId, savedAt: now })
    .onConflictDoUpdate({
      target: [savedItems.userId, savedItems.contentId],
      set: { deletedAt: null, savedAt: now },
      // Only a removed row is brought back; a live one is left alone, and
      // then nothing is returned.
      setWhere: isNotNull(savedItems.deletedAt),
    })
    // Bare `.returning()`: the `DatabaseClient` union does not expose the
    // projected overload; the row count is what is needed.
    .returning();
  return changed.length > 0;
}

/**
 * Remove a piece from the person's Saved (soft delete). Removing one that is
 * not saved does nothing.
 *
 * @returns Whether anything changed.
 */
export async function unsaveItem(
  deps: { db: DatabaseClient },
  userId: string,
  contentId: string
): Promise<boolean> {
  const changed = await deps.db
    .update(savedItems)
    .set({ deletedAt: new Date() })
    .where(
      and(
        eq(savedItems.userId, userId),
        eq(savedItems.contentId, contentId),
        isNull(savedItems.deletedAt)
      )
    )
    .returning();
  return changed.length > 0;
}

/**
 * The person's Saved, newest saved first, only what they may still see (see
 * the module note), optionally one org's pieces only.
 */
export async function listSavedItems(
  deps: { db: DatabaseClient; r2PublicUrlBase?: string },
  userId: string,
  input: ListSavedItemsInput
): Promise<SavedItemsPage> {
  const { db, r2PublicUrlBase } = deps;
  const { limit, offset } = withPagination({
    page: input.page,
    limit: input.limit,
  });

  const where = and(
    eq(savedItems.userId, userId),
    isNull(savedItems.deletedAt),
    ...visibleContent(),
    ...(input.organizationId
      ? [eq(content.organizationId, input.organizationId)]
      : [])
  );

  const [countRows, rows] = await Promise.all([
    db
      .select({ total: count() })
      .from(savedItems)
      .innerJoin(content, eq(content.id, savedItems.contentId))
      .leftJoin(organizations, eq(organizations.id, content.organizationId))
      .where(where),
    db
      .select({
        savedAt: savedItems.savedAt,
        contentId: content.id,
        slug: content.slug,
        title: content.title,
        description: content.description,
        contentType: content.contentType,
        contentThumbnailUrl: content.thumbnailUrl,
        mediaThumbnailKey: mediaItems.thumbnailKey,
        mediaDurationSeconds: mediaItems.durationSeconds,
        orgId: content.organizationId,
        orgSlug: organizations.slug,
        publishedAt: content.publishedAt,
        contentBody: content.contentBody,
        contentBodyJson: content.contentBodyJson,
      })
      .from(savedItems)
      .innerJoin(content, eq(content.id, savedItems.contentId))
      .leftJoin(organizations, eq(organizations.id, content.organizationId))
      .leftJoin(mediaItems, eq(mediaItems.id, content.mediaItemId))
      .where(where)
      .orderBy(desc(savedItems.savedAt), desc(savedItems.id))
      .limit(limit)
      .offset(offset),
  ]);

  const total = countRows[0]?.total ?? 0;
  return {
    items: rows.map((row) => ({
      savedAt: row.savedAt.toISOString(),
      content: {
        id: row.contentId,
        slug: row.slug,
        title: row.title,
        description: row.description ?? '',
        thumbnailUrl: resolvePracticeThumbnail(
          row.contentThumbnailUrl,
          row.mediaThumbnailKey,
          r2PublicUrlBase
        ),
        contentType: row.contentType ?? 'video',
        durationSeconds: row.mediaDurationSeconds ?? 0,
        organizationId: row.orgId,
        organizationSlug: row.orgSlug ?? null,
        publishedAt: toIso(row.publishedAt),
        readingSeconds: libraryReadingSeconds(row),
      },
    })),
    pagination: {
      page: input.page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
