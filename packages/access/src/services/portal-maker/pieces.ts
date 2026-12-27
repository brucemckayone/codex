/**
 * The pieces and the films of a space, as the portal maker names them: those a
 * document holds, and those its creator can choose from.
 */
import {
  CONTENT_STATUS,
  closesWhenInPortal,
  leavesLibraryOnSave,
  ORGANIZATION_TEAM_ROLES,
} from '@codex/constants';
import { articleReadingSeconds } from '@codex/content';
import { type DatabaseClient, practiceOnOffer } from '@codex/database';
import {
  content,
  courseStages,
  courses,
  mediaItems,
  organizationMemberships,
  stagePractices,
} from '@codex/database/schema';
import type {
  PortalFilmNamed,
  PortalPiece,
  PortalPieceNamed,
  PracticeContentType,
} from '@codex/shared-types';
import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  type SQL,
  sql,
} from 'drizzle-orm';
import type { Tx } from '../portal-path';
import { resolvePracticeThumbnail } from '../practice-thumbnail';

const PIECE = {
  id: content.id,
  title: content.title,
  contentType: content.contentType,
  status: content.status,
  deletedAt: content.deletedAt,
  courseOnly: content.courseOnly,
  isPurchasable: content.isPurchasable,
  isTierGated: content.isTierGated,
  isFollowerGated: content.isFollowerGated,
  isTeamOnly: content.isTeamOnly,
  thumbnailUrl: content.thumbnailUrl,
  contentBody: content.contentBody,
  contentBodyJson: content.contentBodyJson,
  mediaThumbnailKey: mediaItems.thumbnailKey,
  mediaSeconds: mediaItems.durationSeconds,
};

type Row = {
  id: string;
  title: string;
  contentType: string;
  status: string;
  deletedAt: Date | null;
  courseOnly: boolean;
  isPurchasable: boolean;
  isTierGated: boolean;
  isFollowerGated: boolean;
  isTeamOnly: boolean;
  thumbnailUrl: string | null;
  contentBody: string | null;
  contentBodyJson: Record<string, unknown> | null;
  mediaThumbnailKey: string | null;
  mediaSeconds: number | null;
};

/** A deleted media item lends no length and no picture, and drops no piece. */
const itsMedia = () =>
  and(eq(mediaItems.id, content.mediaItemId), isNull(mediaItems.deletedAt));

const kindOf = (type: string): PracticeContentType =>
  type === 'audio' || type === 'written' ? type : 'video';

const secondsOf = (row: Row): number | null =>
  row.contentType === 'written'
    ? articleReadingSeconds({
        contentBody: row.contentBody,
        contentBodyJson: row.contentBodyJson,
      })
    : row.mediaSeconds;

/** A length in minutes, never none for something that is there. */
export const minutesOf = (seconds: number | null): number | null =>
  seconds === null ? null : Math.max(1, Math.round(seconds / 60));

const isPublished = (row: Row) => row.status === CONTENT_STATUS.PUBLISHED;

/** Opened by portals alone: closed to the rest, with no gate beside that. */
const isPortalsOnly = (row: Row) =>
  isPublished(row) &&
  row.courseOnly &&
  closesWhenInPortal({ ...row, courseOnly: false });

/** A piece with its length in seconds, for sums that are said in minutes. */
export interface NamedPiece extends Omit<PortalPieceNamed, 'left'> {
  seconds: number | null;
}

/**
 * The pieces with these ids, by id. One that was deleted keeps its title and is
 * said to be gone; one that isn't in this space is gone and has none.
 */
export async function namePieces(
  db: DatabaseClient | Tx,
  organizationId: string,
  ids: readonly string[],
  pictureBase: string | undefined
): Promise<Map<string, NamedPiece>> {
  const wanted = [...new Set(ids)];
  const named = new Map<string, NamedPiece>();
  if (wanted.length === 0) return named;
  const rows: Row[] = await db
    .select(PIECE)
    .from(content)
    .leftJoin(mediaItems, itsMedia())
    .where(
      and(
        inArray(content.id, wanted),
        eq(content.organizationId, organizationId)
      )
    );
  for (const row of rows) {
    const seconds = secondsOf(row);
    named.set(row.id, {
      title: row.title,
      kind: kindOf(row.contentType),
      seconds,
      minutes: minutesOf(seconds),
      picture: resolvePracticeThumbnail(
        row.thumbnailUrl,
        row.mediaThumbnailKey,
        pictureBase
      ),
      published: isPublished(row),
      leavesLibrary: leavesLibraryOnSave(row),
      portalsOnly: isPortalsOnly(row),
      gone: row.deletedAt !== null,
    });
  }
  for (const id of wanted) {
    if (named.has(id)) continue;
    named.set(id, {
      title: '',
      kind: 'video',
      seconds: null,
      minutes: null,
      picture: null,
      published: false,
      leavesLibrary: false,
      portalsOnly: false,
      gone: true,
    });
  }
  return named;
}

/**
 * The films with these ids: of somebody who works in this space, as every film
 * a portal is given has to be. One of anybody else is not found, so a document
 * can't be used to learn what it is called.
 */
export async function nameFilms(
  db: DatabaseClient | Tx,
  organizationId: string,
  ids: readonly string[]
): Promise<Map<string, PortalFilmNamed>> {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return new Map();
  const rows = await db
    .select({
      id: mediaItems.id,
      title: mediaItems.title,
      seconds: mediaItems.durationSeconds,
      deletedAt: mediaItems.deletedAt,
    })
    .from(mediaItems)
    .innerJoin(
      organizationMemberships,
      and(
        eq(organizationMemberships.userId, mediaItems.creatorId),
        eq(organizationMemberships.organizationId, organizationId),
        eq(organizationMemberships.status, 'active'),
        // Whoever pays for a membership is a member of the space as well.
        inArray(organizationMemberships.role, [...ORGANIZATION_TEAM_ROLES])
      )
    )
    .where(inArray(mediaItems.id, wanted));
  return new Map(
    rows.map((row) => [
      row.id,
      {
        title: row.title,
        minutes: minutesOf(row.seconds),
        gone: row.deletedAt !== null,
      },
    ])
  );
}

export interface PieceSearch {
  q?: string;
  kind?: PracticeContentType;
  /** Only those in no portal. */
  unused: boolean;
  page: number;
  limit: number;
}

/** Its creator is on the space's team now, by the rule of {@link onTheTeam}. */
const itsCreatorIsHere = (): SQL => sql`EXISTS (
  SELECT 1 FROM ${organizationMemberships}
  WHERE ${organizationMemberships.organizationId} = ${content.organizationId}
    AND ${organizationMemberships.userId} = ${content.creatorId}
    AND ${organizationMemberships.status} = 'active'
    AND ${inArray(organizationMemberships.role, ORGANIZATION_TEAM_ROLES)})`;

/**
 * The pieces with these ids whose own creator has left the space's team. They
 * went off sale that day. A portal that had one on offer keeps it; no other
 * takes it in, for whoever buys it there would pay somebody else.
 */
export async function leftBehind(
  db: DatabaseClient | Tx,
  organizationId: string,
  ids: readonly string[]
): Promise<ReadonlySet<string>> {
  if (ids.length === 0) return new Set();
  const rows = await db
    .select({ id: content.id })
    .from(content)
    .where(
      and(
        inArray(content.id, [...new Set(ids)]),
        eq(content.organizationId, organizationId),
        sql`NOT ${itsCreatorIsHere()}`
      )
    );
  return new Set(rows.map(({ id }) => id));
}

/** The chooser: every piece of the space, whoever made it, the newest first. */
export async function findPieces(
  db: DatabaseClient,
  organizationId: string,
  search: PieceSearch,
  pictureBase: string | undefined
): Promise<{ items: PortalPiece[]; total: number }> {
  const where = and(
    eq(content.organizationId, organizationId),
    isNull(content.deletedAt),
    itsCreatorIsHere(),
    ...(search.q ? [ilike(content.title, `%${likeText(search.q)}%`)] : []),
    ...(search.kind ? [eq(content.contentType, search.kind)] : []),
    ...(search.unused ? [sql`NOT ${isInAPortal()}`] : [])
  );
  const [rows, [counted]] = await Promise.all([
    db
      .select(PIECE)
      .from(content)
      .leftJoin(mediaItems, itsMedia())
      .where(where)
      .orderBy(desc(content.createdAt), desc(content.id))
      .limit(search.limit)
      .offset((search.page - 1) * search.limit) as Promise<Row[]>,
    db.select({ n: sql<number>`count(*)::int` }).from(content).where(where),
  ]);
  const holding = await portalsHoldingEach(
    db,
    organizationId,
    rows.map(({ id }) => id)
  );
  return {
    total: counted?.n ?? 0,
    items: rows.map((row) => ({
      id: row.id,
      title: row.title,
      kind: kindOf(row.contentType),
      minutes: minutesOf(secondsOf(row)),
      picture: resolvePracticeThumbnail(
        row.thumbnailUrl,
        row.mediaThumbnailKey,
        pictureBase
      ),
      published: isPublished(row),
      free: closesWhenInPortal(row),
      portalsOnly: isPortalsOnly(row),
      inPortals: holding.get(row.id) ?? [],
    })),
  };
}

const likeText = (q: string) => q.replace(/[\\%_]/g, (char) => `\\${char}`);

const isInAPortal = (): SQL => sql`EXISTS (
  SELECT 1 FROM ${stagePractices}
  INNER JOIN ${courseStages} ON ${courseStages.id} = ${stagePractices.stageId}
    AND ${courseStages.deletedAt} IS NULL
  INNER JOIN ${courses} ON ${courses.id} = ${courseStages.courseId}
    AND ${courses.deletedAt} IS NULL
  WHERE ${stagePractices.contentId} = ${content.id} AND ${practiceOnOffer()})`;

async function portalsHoldingEach(
  db: DatabaseClient,
  organizationId: string,
  ids: readonly string[]
): Promise<Map<string, { id: string; title: string }[]>> {
  const holding = new Map<string, { id: string; title: string }[]>();
  if (ids.length === 0) return holding;
  const rows = await db
    .selectDistinct({
      contentId: stagePractices.contentId,
      id: courses.id,
      title: courses.title,
    })
    .from(stagePractices)
    .innerJoin(
      courseStages,
      and(
        eq(courseStages.id, stagePractices.stageId),
        isNull(courseStages.deletedAt),
        practiceOnOffer()
      )
    )
    .innerJoin(
      courses,
      and(
        eq(courses.id, courseStages.courseId),
        eq(courses.organizationId, organizationId),
        isNull(courses.deletedAt)
      )
    )
    .where(inArray(stagePractices.contentId, [...ids]))
    .orderBy(courses.title);
  for (const { contentId, id, title } of rows) {
    const list = holding.get(contentId);
    if (list) list.push({ id, title });
    else holding.set(contentId, [{ id, title }]);
  }
  return holding;
}
