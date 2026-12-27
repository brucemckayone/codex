/** One portal opened in the maker, with all that its steps need at once. */
import type { DatabaseClient } from '@codex/database';
import { users } from '@codex/database/schema';
import type { PortalFee, StoredPortal } from '@codex/shared-types';
import { eq } from 'drizzle-orm';
import {
  creatorCanBePaid,
  spaceIsReady,
  spacePayeeOf,
} from '../course-payouts';
import { filmsOf, piecesOf } from './document';
import { draftsOf } from './drafts';
import {
  creatorOf,
  type FoundPortal,
  isPageUp,
  notToTakeIn,
  onTheTeam,
  stateOf,
} from './find';
import { countInside, NOBODY } from './inside';
import { addressesOf } from './pictures';
import { leftBehind, type NamedPiece, nameFilms, namePieces } from './pieces';
import { NEVER_SOLD_SO, plansOf } from './plan-standing';
import { namedBy, standingOf } from './standing';
import { membershipsOf } from './stored';

export interface OpenDeps {
  /** Who opens it. */
  readerId: string;
  pictureBase: string | undefined;
  /** What the platform keeps of a sale by this creator, or null. */
  feeFor(creatorId: string): Promise<PortalFee | null>;
  plansReady: boolean;
}

export async function openPortal(
  db: DatabaseClient,
  organizationId: string,
  portal: FoundPortal,
  { readerId, pictureBase, feeFor, plansReady }: OpenDeps
): Promise<StoredPortal> {
  const creatorId = creatorOf(portal);
  const drafts = await draftsOf(db, [portal.id]);
  const draft = drafts.get(portal.id);
  const [
    standing,
    inside,
    plans,
    memberships,
    team,
    payoutsReady,
    payoutsOf,
    space,
    fee,
  ] = await Promise.all([
    standingOf(db, portal, draft?.doc ?? null),
    portal.own ? countInside(db, [portal.id]) : new Map<string, never>(),
    plansOf(db, portal.own ? [portal.id] : []),
    membershipsOf(db, organizationId),
    onTheTeam(db, organizationId, creatorId ? [creatorId] : []),
    creatorId ? creatorCanBePaid(db, creatorId) : false,
    whosePayouts(db, creatorId, readerId),
    spacePayeeOf(db, organizationId),
    creatorId ? feeFor(creatorId) : null,
  ]);
  const { oldPage, live, liveRev } = standing;
  const { last, payers } = plans.get(portal.id) ?? NEVER_SOLD_SO;
  const documents = [
    draft?.doc ?? null,
    live,
    oldPage && namedBy(oldPage),
  ].filter((doc) => doc !== null);
  const [pieces, behind, films, spacePayoutsOf] = await Promise.all([
    namePieces(db, organizationId, documents.flatMap(piecesOf), pictureBase),
    leftBehind(db, organizationId, documents.flatMap(piecesOf)),
    nameFilms(db, organizationId, [
      ...documents.flatMap(filmsOf),
      ...[oldPage?.clip, oldPage?.reel].filter(
        (id): id is string => typeof id === 'string'
      ),
    ]),
    whosePayouts(db, space.userId ?? null, readerId),
  ]);
  const left = notToTakeIn(portal, behind, live ?? oldPage);
  return {
    id: portal.id,
    state: stateOf(portal),
    slug: portal.page.slug,
    pageUp: isPageUp(portal),
    onFront: portal.page.featured,
    rev: draft?.rev ?? 0,
    liveRev,
    draft: draft?.doc ?? null,
    live,
    pictures: addressesOf(documents, pictureBase),
    pieces: Object.fromEntries(
      [...pieces].map(([id, piece]) => [
        id,
        { ...withoutSeconds(piece), left: left.has(id) },
      ])
    ),
    films: {
      // The film it opens with is said to be gone when it can't be found.
      ...Object.fromEntries(
        documents.flatMap(({ film }) =>
          film ? [[film, { title: '', minutes: null, gone: true }]] : []
        )
      ),
      ...Object.fromEntries(films),
    },
    inside: inside.get(portal.id) ?? NOBODY,
    payers,
    memberships,
    makerIsHere: team.has(creatorId ?? ''),
    payoutsReady,
    payoutsOf,
    plansReady,
    lastPlan: last,
    spacePayoutsReady: spaceIsReady(space, creatorId),
    spacePayoutsOf,
    fee,
    from: oldPage ? 'oldPage' : 'maker',
    oldPage,
  };
}

const withoutSeconds = ({ seconds: _, ...piece }: NamedPiece) => piece;

async function whosePayouts(
  db: DatabaseClient,
  userId: string | null,
  readerId: string
): Promise<StoredPortal['payoutsOf']> {
  if (userId === readerId) return { you: true };
  if (!userId) return { you: false, name: null };
  const [person] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return { you: false, name: person?.name ?? null };
}
