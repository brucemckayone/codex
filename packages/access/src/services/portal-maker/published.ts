/**
 * A portal that was published from the maker, read back as the document it was
 * published from. `publish.ts` writes it; what one writes the other reads.
 */
import type { DatabaseClient } from '@codex/database';
import { courses } from '@codex/database/schema';
import type { PortalDoc } from '@codex/shared-types';
import { eq } from 'drizzle-orm';
import type { Tx } from '../portal-path';
import { emptyDocument, pictureOf } from './document';
import { storedCourses } from './stored';

/** What a course's own row says of it, for a read that has that row anyway. */
export const PUBLISHED = {
  title: courses.title,
  words: courses.words,
  page: courses.page,
  pageChoices: courses.pageChoices,
  searchWords: courses.searchWords,
  coverImageKey: courses.coverImageKey,
  coverEngraving: courses.coverEngraving,
  heroImageKey: courses.heroImageKey,
  guidePictureKey: courses.guidePictureKey,
  introVideoMediaId: courses.introVideoMediaId,
};

export type PublishedRow = Pick<
  typeof courses.$inferSelect,
  keyof typeof PUBLISHED
>;

/** Without its path, its price and its old words. Null when it never was. */
export function documentOfRow(row: PublishedRow): PortalDoc | null {
  if (!row.words) return null;
  const { guide, ...words } = row.words;
  const cover = pictureOf(row.coverImageKey);
  return {
    ...emptyDocument(row.title),
    ...words,
    guide: { ...guide, picture: pictureOf(row.guidePictureKey) },
    page: row.page,
    choices: row.pageChoices ?? {},
    cover: cover && { ...cover, drawn: row.coverEngraving },
    firstPicture: pictureOf(row.heroImageKey),
    film: row.introVideoMediaId,
    searchWords: row.searchWords ?? { title: '', line: '' },
  };
}

/** Null when it never was. */
export async function publishedOf(
  db: DatabaseClient | Tx,
  courseId: string
): Promise<PortalDoc | null> {
  const [row] = await db
    .select({ ...PUBLISHED, oldPageWords: courses.oldPageWords })
    .from(courses)
    .where(eq(courses.id, courseId))
    .limit(1);
  const doc = row && documentOfRow(row);
  if (!doc) return null;
  return {
    ...doc,
    oldWords: row.oldPageWords ?? [],
    ...(await storedCourses(db, [courseId])).get(courseId),
  };
}
