/**
 * Whether a draft can be put live, asked inside the transaction that does it.
 *
 * A save keeps what it is sent: a draft is nobody's but its makers'. So
 * everything it names is asked again here, of this space's own rows, and those
 * rows are held first, so that what is found stays so until the end.
 */
import { shutSpace } from '@codex/database';
import {
  courseStages,
  courses,
  landingPages,
  mediaItems,
  subscriptionTiers,
} from '@codex/database/schema';
import { ownerOfStill, pageIdOfPageImageKey } from '@codex/image-processing';
import {
  BusinessLogicError,
  ConflictError,
  PreconditionFailedError,
  SpaceClosingError,
  ValidationError,
} from '@codex/service-errors';
import type { PortalDoc, PortalNeed } from '@codex/shared-types';
import { and, asc, eq, inArray, ne, or, type SQL } from 'drizzle-orm';
import {
  creatorCanBePaid,
  spaceIsReady,
  spacePayeeOf,
} from '../course-payouts';
import { holdPieces, piecesHeldBy } from '../portal-gates';
import type { Tx } from '../portal-path';
import { filmsOf, piecesOf } from './document';
import { changedSince, holdDraft, lockDraft, stagesAreItsOwn } from './drafts';
import {
  creatorOf,
  type FoundPortal,
  notToTakeIn,
  onTheTeam,
  otherPageOf,
} from './find';
import { needsOf } from './needs';
import { picturesOf } from './pictures';
import { leftBehind, nameFilms, namePieces } from './pieces';
import {
  atCheckoutWithTheOld,
  holdPlan,
  type PlanStanding,
} from './plan-standing';
import type { PlanPrice } from './plans';
import { type Standing, standingOf } from './standing';
import { membershipsOf } from './stored';

export interface Asked {
  rev: number;
  liveRev: string;
}

export interface Ready {
  doc: PortalDoc;
  standing: Standing;
  /** What people pay by the month and the year until now. */
  plan: PlanPrice;
  /** Those it names that this space has. */
  memberships: string[];
}

/** Null when this very draft is live already: the same press, a second time. */
export async function readyToPublish(
  tx: Tx,
  organizationId: string,
  portal: FoundPortal,
  { rev, liveRev }: Asked,
  plansReady: boolean
): Promise<Ready | null> {
  await lockDraft(tx, portal.id);
  const draft = await holdDraft(tx, portal.id);
  if (draft && draft.publishedRev === rev && draft.rev > rev) return null;
  if (draft ? draft.rev !== rev : rev !== 0)
    throw await changedSince(tx, draft);
  const doc = draft?.doc;
  if (!doc)
    throw new ConflictError(
      'There is nothing to publish: no change waits here'
    );
  const shut = await shutSpace(tx, organizationId);
  if (shut) throw new SpaceClosingError(shut, 'published');
  if (portal.course?.offSaleAt)
    throw new ConflictError(
      'Whoever made this portal has left this space, and what people pay for it by the month is ending. So it can’t be put on sale again from here.'
    );
  const other = await otherPageOf(tx, portal, 'public');
  if (other)
    throw new ConflictError(
      `“${other.title}” is public as well, and sells the same portal. Delete it, or unpublish it in the page builder, and then publish this one.`
    );
  await holdNamed(tx, organizationId, portal.id, doc);

  const standing = await standingOf(tx, portal, doc);
  if (standing.liveRev !== liveRev)
    throw new PreconditionFailedError(
      'What visitors see of this portal was changed since you opened it',
      { liveRev: standing.liveRev }
    );
  const plan = await holdPlan(tx, portal.id);
  await isAllOurs(tx, organizationId, portal.id, doc);
  const { needs, memberships } = await whatItNeeds(tx, organizationId, portal, {
    doc,
    standing,
    plan: { ...plan, ready: plansReady },
  });
  // Said alone, once all that its creator can put right is: it passes by itself.
  if (
    needs.length === 0 &&
    (await atCheckoutWithTheOld(tx, portal.id, plan, doc.price))
  )
    needs.push('plan_checkout');
  if (needs.length > 0) throw needsFirst(needs);
  return { doc, standing, plan: plan.now, memberships };
}

export const needsFirst = (needs: PortalNeed[]) =>
  new BusinessLogicError('This portal still needs something first', { needs });

/** In the order in which everybody holds them: memberships, pieces, films. */
async function holdNamed(
  tx: Tx,
  organizationId: string,
  portalId: string,
  doc: PortalDoc
): Promise<void> {
  const { memberships } = doc.price;
  if (memberships.length > 0)
    await tx
      .select({ id: subscriptionTiers.id })
      .from(subscriptionTiers)
      .where(
        and(
          inArray(subscriptionTiers.id, memberships),
          eq(subscriptionTiers.organizationId, organizationId)
        )
      )
      .orderBy(asc(subscriptionTiers.id))
      .for('share');
  // Those it lets go of as well: they are opened again.
  await holdPieces(tx, organizationId, [
    ...piecesOf(doc),
    ...(await piecesHeldBy(tx, portalId)),
  ]);
  const films = filmsOf(doc);
  if (films.length > 0)
    await tx
      .select({ id: mediaItems.id })
      .from(mediaItems)
      .where(inArray(mediaItems.id, films))
      .orderBy(asc(mediaItems.id))
      .for('key share');
}

/** By this side's own rows: what stands in the way, and which it can be sold by. */
export async function whatItNeeds(
  tx: Tx,
  organizationId: string,
  portal: FoundPortal,
  of: {
    doc: PortalDoc;
    standing: Standing;
    plan: PlanStanding & { ready: boolean };
  }
): Promise<{ needs: PortalNeed[]; memberships: string[] }> {
  const { doc } = of;
  const creatorId = creatorOf(portal);
  const pieces = await namePieces(tx, organizationId, piecesOf(doc), undefined);
  const films = await nameFilms(tx, organizationId, filmsOf(doc));
  const known = await membershipsOf(tx, organizationId);
  const needs = needsOf(doc, {
    pieces,
    films,
    left: notToTakeIn(
      portal,
      await leftBehind(tx, organizationId, piecesOf(doc)),
      of.standing.live ?? of.standing.oldPage
    ),
    memberships: known,
    // Whoever leaves waits: their place is held (`holdPortal`).
    makerIsHere:
      !!creatorId &&
      (await onTheTeam(tx, organizationId, [creatorId])).has(creatorId),
    payoutsReady: creatorId ? await creatorCanBePaid(tx, creatorId) : false,
    spacePayoutsReady: spaceIsReady(
      await spacePayeeOf(tx, organizationId),
      creatorId
    ),
    plan: of.plan,
  });
  // A film that only its page asks for. An answer that happens to look like an
  // id names nothing, so it is one only where there is such a film at all.
  const missing = filmsOf(doc).filter(
    (id) => id !== doc.film && films.get(id)?.gone !== false
  );
  const others = missing.length
    ? await tx
        .select({ id: mediaItems.id })
        .from(mediaItems)
        .where(inArray(mediaItems.id, missing))
    : [];
  const ours = new Set(known.map(({ id }) => id));
  return {
    needs: [...others.map(({ id }): PortalNeed => `gone:${id}`), ...needs],
    memberships: doc.price.memberships.filter((id) => ours.has(id)),
  };
}

// ── Whose they are ──────────────────────────────────────────────────────────

/**
 * Its stages and its pictures. The maker can't name another's, so this is said
 * as a failure and not as something its creator could put right. Those of a
 * portal of this space that was deleted are its own still: a copy goes on
 * naming the first one's.
 */
async function isAllOurs(
  tx: Tx,
  organizationId: string,
  portalId: string,
  doc: PortalDoc
): Promise<void> {
  const stages = doc.stages.map(({ id }) => id);
  if (new Set(stages).size !== stages.length)
    throw new ValidationError('Two stages here are one and the same');
  await stagesAreItsOwn(tx, portalId, stages);
  const portals = new Set<string>();
  const pages = new Set<string>();
  const ofStages: { key: string; stage: string }[] = [];
  const elsewhere = new Set<string>();
  for (const { key } of picturesOf(doc)) {
    const still = ownerOfStill(key);
    const page = pageIdOfPageImageKey(key);
    if (still?.entityType === 'course') portals.add(still.entityId);
    else if (still) ofStages.push({ key, stage: still.entityId });
    else if (page) pages.add(page);
    else elsewhere.add(key);
  }

  const ofPortals = portals.size
    ? await tx
        .select({ id: courses.id })
        .from(courses)
        .where(
          and(
            inArray(courses.id, [...portals]),
            eq(courses.organizationId, organizationId)
          )
        )
    : [];
  const ofPages = pages.size
    ? await tx
        .select({ id: landingPages.id })
        .from(landingPages)
        .where(
          and(
            inArray(landingPages.id, [...pages]),
            eq(landingPages.organizationId, organizationId)
          )
        )
    : [];
  if (ofPortals.length !== portals.size) throw notOurs('portal');
  if (ofPages.length !== pages.size) throw notOurs('page');
  // A portal's row stays when it is deleted. A stage's may be gone, or not there
  // yet, and anybody can make one by any id. So what is shown comes first.
  const shown = await shownIn(tx, eq(courses.organizationId, organizationId), [
    ...elsewhere,
    ...ofStages.map(({ key }) => key),
  ]);
  for (const key of elsewhere) if (!shown.has(key)) throw notOurs(key);
  const others = ofStages.filter(({ key }) => !shown.has(key));
  if (await isAnothers(tx, organizationId, others)) throw notOurs('stage');
}

/**
 * Of these pictures, those that a portal of such a space shows, or did when it
 * was deleted. What this space shows already it may go on showing, and so may a
 * copy: also one that stands where no upload to a portal puts any, a piece's own
 * for example.
 */
async function shownIn(
  tx: Tx,
  space: SQL,
  keys: readonly string[]
): Promise<ReadonlySet<string | null>> {
  if (keys.length === 0) return new Set();
  const stills = [
    courses.coverImageKey,
    courses.heroImageKey,
    courses.guidePictureKey,
  ] as const;
  const [cover, first, guide] = stills;
  const ofPortals = await tx
    .select({ cover, first, guide })
    .from(courses)
    .where(and(space, or(...stills.map((still) => inArray(still, [...keys])))));
  const ofStages = await tx
    .select({ picture: courseStages.pictureKey })
    .from(courseStages)
    .innerJoin(courses, eq(courses.id, courseStages.courseId))
    .where(and(space, inArray(courseStages.pictureKey, [...keys])));
  return new Set([
    ...ofPortals.flatMap((portal) => Object.values(portal)),
    ...ofStages.map(({ picture }) => picture),
  ]);
}

/**
 * Whether another space shows one of these pictures, or has the stage it is
 * named after. The one question here that looks past this space, and only yes or
 * no comes of it. One that nobody shows and nobody has the stage of is let
 * through: it is new, or a copy's, whose first one has let go of it since.
 */
async function isAnothers(
  tx: Tx,
  organizationId: string,
  pictures: readonly { key: string; stage: string }[]
): Promise<boolean> {
  if (pictures.length === 0) return false;
  const theirs = ne(courses.organizationId, organizationId);
  const keys = pictures.map(({ key }) => key);
  const shown = await shownIn(tx, theirs, keys);
  if (keys.some((key) => shown.has(key))) return true;
  const [stage] = await tx
    .select({ id: courseStages.id })
    .from(courseStages)
    .innerJoin(courses, eq(courses.id, courseStages.courseId))
    .where(
      and(
        theirs,
        inArray(
          courseStages.id,
          pictures.map(({ stage }) => stage)
        )
      )
    )
    .limit(1);
  return stage !== undefined;
}

const notOurs = (what: string) =>
  new ValidationError('A picture here doesn’t belong to this space', { what });
