/**
 * What a plan gives, for the plans page: how much, in words, and a piece for
 * the first night, the first week and the first month. By `planHolds`, the one
 * rule You, Membership and a piece's page say it by: over the frame's sets for
 * somebody inside, over the public list for a visitor.
 *
 * And which portals may be sold to whoever is looking. Pure, but for
 * `insideOf`, which waits for the frame's sets.
 */
import { portalTakesOf } from '$lib/for-you/takes';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import type { Piece, PieceType } from '$lib/kinds/filters';
import type { PlaceSets } from '$lib/org-copy/place-sets';
import type { OrgCatalogue } from '$lib/org-copy/sets';
import { accessOf } from '$lib/org-copy/views/common';
import type { JourneyCardView } from '$lib/page-builder';
import type { TopicPortal } from '$lib/topics/page';
import { HOLDS_NOTHING } from '../piece';
import { countedWords, planHolds } from '../plan-holds';
import { isQuiet } from '../quiet';
import { portalsSold } from './words';

export interface PlanGives {
  /** "six pieces and two portals"; empty where the list was cut short, or it holds nothing. */
  counted: string;
  /** The newest recording it opens. */
  night: Piece | null;
  /** The newest film. */
  week: Piece | null;
  month: TopicPortal | null;
}
/** By plan. One that is not in it was not read. */
export type Gives = Readonly<Record<string, PlanGives>>;

/** What they hold here, and the portals that are theirs, closed to them or not. */
export interface Theirs {
  access: ForYouRead<ForYouAccess>;
  yours: ForYouRead<readonly { pageId: string }[]>;
}

const time = ({ publishedAt }: Piece) =>
  publishedAt ? Date.parse(publishedAt) || 0 : 0;

/** Each stands large and alone there, so a quiet picture is never one of them. */
function newest(pieces: readonly Piece[], kind: PieceType): Piece | null {
  let first: Piece | null = null;
  for (const piece of pieces) {
    if (piece.contentType !== kind || isQuiet(piece)) continue;
    if (!first || time(piece) > time(first)) first = piece;
  }
  return first;
}

export function givesOf(
  catalogue: OrgCatalogue | undefined,
  tiers: readonly { id: string }[]
): Gives {
  const gives: Record<string, PlanGives> = {};
  for (const { id } of tiers) {
    const holds = planHolds(catalogue, id);
    if (!holds) continue;
    gives[id] = {
      counted: holds.whole
        ? countedWords(holds.pieces.length, holds.portals.length)
        : '',
      night: newest(holds.pieces, 'audio'),
      week: newest(holds.pieces, 'video'),
      month: holds.portals.find((portal) => !isQuiet(portal)) ?? null,
    };
  }
  return gives;
}

/**
 * The portals this person may be sold, the least first; null where it is not
 * known what is theirs: then no price is said at all. One of theirs is never
 * among them, whether it is open, closed, or held while a payment for it is
 * looked into; nor is one that is open to them another way.
 */
export function portalsForSale(
  portals: readonly JourneyCardView[],
  { access, yours }: Theirs
): ReturnType<typeof portalsSold> | null {
  if (!access.ok || !yours.ok) return null;
  const theirs = new Set(yours.value.map(({ pageId }) => pageId));
  return portalsSold(portals).filter(
    (portal) => portalTakesOf(portal, access.value, theirs).kind === 'price'
  );
}

export const NOT_READ: Theirs = { access: { ok: false }, yours: { ok: false } };

/**
 * A visitor is somebody who follows nothing here, bought nothing and is on no
 * plan, each answered and none guessed (`$lib/server/viewer-inside`): they
 * hold nothing, and nothing has to be read to say so.
 */
export const VISITOR: Theirs = {
  access: { ok: true, value: HOLDS_NOTHING },
  yours: { ok: true, value: [] },
};

/** The same for somebody inside, from the sets the frame brings: nothing is asked for here. */
export function insideOf(
  sets: PlaceSets,
  tiers: readonly { id: string }[]
): { gives: Promise<Gives>; theirs: Promise<Theirs> } {
  return {
    gives: sets
      .later('catalogue')
      .then((catalogue) => givesOf(catalogue, tiers))
      .catch(() => ({})),
    theirs: Promise.all([sets.later('standing'), sets.later('activity')])
      .then(
        ([standing, activity]): Theirs => ({
          access: accessOf(standing),
          yours: activity?.yours ?? { ok: false },
        })
      )
      .catch(() => NOT_READ),
  };
}
