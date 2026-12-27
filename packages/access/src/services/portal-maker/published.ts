/**
 * A portal that was published from the maker, read back as the document it was
 * published from. `publish.ts` writes it; what one writes the other reads.
 */
import type { DatabaseClient } from '@codex/database';
import { courses } from '@codex/database/schema';
import type { PortalDoc, VisitorPortal } from '@codex/shared-types';
import { eq } from 'drizzle-orm';
import type { Tx } from '../portal-path';
import { emptyDocument, pictureOf } from './document';
import { addressesOf } from './pictures';
import { storedCourses } from './stored';

const PUBLISHED = {
  title: courses.title,
  words: courses.words,
  page: courses.page,
  pageChoices: courses.pageChoices,
  searchWords: courses.searchWords,
  oldPageWords: courses.oldPageWords,
  coverImageKey: courses.coverImageKey,
  coverEngraving: courses.coverEngraving,
  heroImageKey: courses.heroImageKey,
  guidePictureKey: courses.guidePictureKey,
  introVideoMediaId: courses.introVideoMediaId,
};

/** Its document without the path and the price; null when it never was. */
async function wordsOf(
  db: DatabaseClient | Tx,
  courseId: string
): Promise<PortalDoc | null> {
  const [row] = await db
    .select(PUBLISHED)
    .from(courses)
    .where(eq(courses.id, courseId))
    .limit(1);
  if (!row?.words) return null;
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
    oldWords: row.oldPageWords ?? [],
  };
}

export async function publishedOf(
  db: DatabaseClient | Tx,
  courseId: string
): Promise<PortalDoc | null> {
  const doc = await wordsOf(db, courseId);
  if (!doc) return null;
  const has = (await storedCourses(db, [courseId])).get(courseId);
  return { ...doc, ...has };
}

/** For its visitors: null while their page is still today's. */
export async function visitorPortalOf(
  db: DatabaseClient,
  courseId: string,
  pictureBase: string | undefined
): Promise<VisitorPortal | null> {
  const doc = await wordsOf(db, courseId);
  if (!doc) return null;
  // The page is given its path, its price and its films by other reads, which
  // say what a visitor may know of them.
  const { oldWords: _, stages: _s, price: _p, film: _f, ...rest } = doc;
  return { doc: rest, pictures: addressesOf([doc], pictureBase) };
}
