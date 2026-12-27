/** The list of a space's portals: a row for each, with what it wants next. */
import type { DatabaseClient } from '@codex/database';
import type { PortalDoc, PortalRow } from '@codex/shared-types';
import {
  creatorCanBePaid,
  spaceIsReady,
  spacePayeeOf,
} from '../course-payouts';
import { emptyDocument, filmsOf, piecesOf } from './document';
import { draftsOf } from './drafts';
import {
  changedAt,
  creatorOf,
  type FoundPortal,
  isPageUp,
  notToTakeIn,
  onTheTeam,
  stateOf,
} from './find';
import { countInside, everybodyIn, NOBODY } from './inside';
import { needsOf } from './needs';
import { addressOf } from './pictures';
import {
  leftBehind,
  minutesOf,
  type NamedPiece,
  nameFilms,
  namePieces,
} from './pieces';
import { NEVER_SOLD_SO, plansOf } from './plan-standing';
import { membershipsOf, type StoredCourse, storedCourses } from './stored';

export async function rowsOf(
  db: DatabaseClient,
  organizationId: string,
  portals: readonly FoundPortal[],
  {
    pictureBase,
    plansReady,
  }: { pictureBase: string | undefined; plansReady: boolean }
): Promise<PortalRow[]> {
  const own = portals.filter(({ own }) => own).map(({ id }) => id);
  const [stored, drafts, inside, plans, memberships, space] = await Promise.all(
    [
      storedCourses(
        db,
        portals.flatMap(({ course }) => (course ? [course.id] : []))
      ),
      draftsOf(
        db,
        portals.map(({ id }) => id)
      ),
      countInside(db, own),
      plansOf(db, own),
      membershipsOf(db, organizationId),
      spacePayeeOf(db, organizationId),
    ]
  );
  const written = portals.map((portal) => {
    const standing = asItStands(portal, stored);
    const draft = drafts.get(portal.id);
    return { portal, standing, draft, next: draft?.doc ?? standing };
  });
  const documents = written.flatMap(({ standing, next }) => [standing, next]);
  const creators = [
    ...new Set(portals.map(creatorOf).filter((id): id is string => !!id)),
  ];
  const [pieces, films, behind, team, paid] = await Promise.all([
    namePieces(db, organizationId, documents.flatMap(piecesOf), pictureBase),
    nameFilms(db, organizationId, documents.flatMap(filmsOf)),
    leftBehind(
      db,
      organizationId,
      written.flatMap(({ next }) => piecesOf(next))
    ),
    onTheTeam(db, organizationId, creators),
    Promise.all(
      creators.map(async (id) => [id, await creatorCanBePaid(db, id)] as const)
    ).then((ready) => new Map(ready)),
  ]);

  return written.map(({ portal, standing, draft, next }) => {
    const state = stateOf(portal);
    // One nobody has seen yet is what is being written. Of any other the list
    // says what people have, and how many changes wait.
    const shown = state === 'draft' ? next : standing;
    return {
      id: portal.id,
      slug: portal.page.slug,
      title: shown.title.trim() ? shown.title : portal.page.title,
      line: shown.line,
      cover: shown.cover
        ? addressOf('cover', shown.cover.key, pictureBase)
        : null,
      state,
      pageUp: isPageUp(portal),
      onFront: portal.page.featured,
      minutes: shown.stages.map((stage) => lengthOf(stage, pieces)),
      practices: piecesOf(shown).length,
      inside: everybodyIn((portal.own && inside.get(portal.id)) || NOBODY),
      changes: draft?.doc ? draft.changes : 0,
      needs: needsOf(next, {
        pieces,
        films,
        left: notToTakeIn(portal, behind, standing),
        memberships,
        makerIsHere: team.has(creatorOf(portal) ?? ''),
        payoutsReady: paid.get(creatorOf(portal) ?? '') ?? false,
        spacePayoutsReady: spaceIsReady(space, creatorOf(portal)),
        plan: {
          ...(plans.get(portal.id) ?? NEVER_SOLD_SO),
          now: standing.price,
          ready: plansReady,
        },
      }),
      changedAt: changedAt(portal).toISOString(),
    };
  });
}

/** What the list says of a portal as it is stored now, in a document's shape. */
function asItStands(
  { page, course, own }: FoundPortal,
  stored: ReadonlyMap<string, StoredCourse>
): PortalDoc {
  const has = course ? stored.get(course.id) : undefined;
  return {
    ...emptyDocument(page.title),
    line: course?.lede ?? '',
    cover: course?.coverImageKey
      ? { key: course.coverImageKey, w: null, h: null, drawn: null }
      : null,
    film: course?.introVideoMediaId ?? null,
    stages: has?.stages ?? [],
    // A second page sells nothing of its own until it is a portal of its own.
    price:
      has && (own || page.status === 'published')
        ? has.price
        : emptyDocument('').price,
  };
}

/** A stage's whole length, when every practice in it has one. */
function lengthOf(
  { practices }: PortalDoc['stages'][number],
  pieces: ReadonlyMap<string, NamedPiece>
): number | null {
  let seconds = 0;
  for (const { content } of practices) {
    const own = pieces.get(content)?.seconds;
    if (own == null) return null;
    seconds += own;
  }
  return practices.length > 0 ? minutesOf(seconds) : null;
}
