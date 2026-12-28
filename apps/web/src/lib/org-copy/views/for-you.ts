/**
 * For you (Codex-4mxee.5), from the org's sets since part 10.10: see
 * `./common`. Its server load reads nothing for it.
 */
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import { pickId } from '$lib/for-you/org';
import { picksKey, picksMemory, picksOf } from '$lib/for-you/picks';
import type {
  ForYouData,
  ForYouPiece,
  ForYouPortal,
  ForYouRead,
  ForYouStanding,
} from '$lib/for-you/types';
import { yearSaving } from '$lib/for-you/yours';
import type { Piece } from '$lib/kinds/filters';
import type { SubscriptionTier } from '$lib/types';
import { formatLondonDay } from '$lib/utils/format';
import type { PlaceSets } from '../place-sets';
import type { OrgCatalogue, OrgStanding } from '../sets';
import {
  accessOf,
  FAILED,
  newestFirst,
  piecesOf,
  TOPIC_PORTALS,
} from './common';
import { newSinceOf } from './since';

/** For you's own counts, as its old load read them. */
const FOR_YOU_NEWEST = 50;
const FOR_YOU_NEW_SINCE = 12;
const FOR_YOU_CONTINUE = 20;

/** Every kind's pieces, newest first, the first `limit`; null when a kind was not read. */
export function newestOf(
  catalogue: OrgCatalogue | undefined,
  limit: number
): Piece[] | null {
  const pieces = piecesOf(catalogue);
  if (!pieces) return null;
  return pieces.sort(newestFirst).slice(0, limit);
}

/** A piece as For you draws it, from the catalogue's (each field under its row's name). */
export function forYouPieceOf(
  piece: Piece,
  description: string | null = null
): ForYouPiece {
  // A piece keeps one length: a film's or a track's from its media, a text's
  // reading time (`pieceLength`), so For you's reads give back the same.
  const written = piece.contentType === 'written';
  return {
    id: piece.id,
    slug: piece.slug,
    title: piece.title,
    description,
    contentType: piece.contentType,
    thumbnailUrl: piece.thumbnail,
    mediaItem: written
      ? null
      : { durationSeconds: piece.durationSeconds, thumbnailUrl: null },
    readingSeconds: written ? piece.durationSeconds : null,
    publishedAt: piece.publishedAt,
    featured: piece.featured,
    organization: piece.organizationSlug
      ? { slug: piece.organizationSlug }
      : null,
    creator: piece.creator,
    isFree: piece.isFree ?? null,
    isPurchasable: piece.isPurchasable ?? null,
    priceCents: piece.priceCents ?? null,
    isTierGated: piece.isTierGated ?? null,
    isFollowerGated: piece.isFollowerGated ?? null,
    isTeamOnly: piece.isTeamOnly ?? null,
    includedInTierIds: piece.includedInTierIds ?? null,
  };
}

/** The catalogue's newest, as For you draws them, Start here's with its description. */
export function forYouNewestOf(catalogue: OrgCatalogue): ForYouPiece[] {
  const start = catalogue.startHere;
  return (newestOf(catalogue, FOR_YOU_NEWEST) ?? []).map((piece) =>
    forYouPieceOf(piece, start?.id === piece.id ? start.description : null)
  );
}

/** Your standing as For you's welcome words it: a member, the team, or neither (with the cheapest plan). */
export function forYouStandingOf(
  standing: OrgStanding,
  plans: readonly SubscriptionTier[],
  following?: boolean
): ForYouStanding {
  const { membership } = standing;
  if (membership) {
    const yearly = membership.billingInterval === 'year';
    // "Renews on" would not be so, and no year is offered: Your membership,
    // where the welcome leads, says what waits.
    const unsettled = membership.unsettled && !membership.cancelAtPeriodEnd;
    return {
      kind: 'member',
      tierName: membership.tierName,
      periodEnd: unsettled ? null : membership.currentPeriodEnd,
      ending: membership.cancelAtPeriodEnd,
      due: membership.status === 'past_due',
      yearly,
      saving:
        yearly || unsettled
          ? null
          : yearSaving(membership.priceMonthly, membership.priceAnnual),
    };
  }
  if (standing.team) return { kind: 'team' };
  const cheapest = [...plans].sort(
    (a, b) => a.priceMonthly - b.priceMonthly
  )[0];
  return {
    kind: 'other',
    following: following ?? standing.following,
    offer: cheapest
      ? {
          tierName: cheapest.name,
          monthlyCents: cheapest.priceMonthly,
          saving: yearSaving(cheapest.priceMonthly, cheapest.priceAnnual),
        }
      : null,
  };
}

/**
 * For you (Codex-4mxee.5): the org's half from the catalogue now, your own
 * half as your standing and activity land, the same shape its old load
 * handed the page. Null until its picks can be drawn (the kinds, with Start
 * here's pick, and the portals): picks drawn without the portals would be
 * remembered as today's. The topics' row and the welcome's plans are read
 * `later`, as its load streamed them. `remember` is the picks memory to
 * write, when these picks are new (the page writes the cookie).
 */
export function forYouPageOf(
  sets: PlaceSets,
  input: { now: string; picksMemory: string | null; following?: boolean }
): { data: ForYouData; remember: string | null } | null {
  const catalogue = sets.now('catalogue');
  if (
    !catalogue?.kinds ||
    catalogue.startHere === undefined ||
    catalogue.portals === undefined
  ) {
    return null;
  }
  const newest = forYouNewestOf(catalogue);
  const unread = {
    pieces: piecesOf(catalogue) === null,
    portals: !catalogue.portals.ok,
  };
  const start = catalogue.startHere;
  const listed = catalogue.portals.ok ? catalogue.portals.value : [];
  const portals = listed.slice(0, TOPIC_PORTALS);
  const picks = picksOf(portals, newest);
  const memory = picksMemory(
    input.picksMemory ?? undefined,
    picksKey(picks.map(pickId)),
    formatLondonDay(input.now)
  );
  const picked = new Set(picks.map(pickId));
  const whole = sets.later('catalogue');
  const standing = sets.later('standing');
  const activity = sets.later('activity');
  return {
    // Picks made without one of the two reads are not the org's: never kept.
    remember:
      picks.length > 0 && !unread.pieces && !unread.portals
        ? memory.remember
        : null,
    data: {
      yours: {
        standing: Promise.all([standing, whole]).then(
          ([read, org]): ForYouRead<ForYouStanding> =>
            read?.ok
              ? {
                  ok: true,
                  value: forYouStandingOf(
                    read.value,
                    org?.plans?.ok ? org.plans.value : [],
                    input.following
                  ),
                }
              : FAILED
        ),
        continue: activity.then((read) => {
          const underWay = read?.underWay;
          if (!underWay?.ok) return FAILED;
          const items = underWay.value.items
            .slice(0, FOR_YOU_CONTINUE)
            .map(({ topics: _, ...item }) => item);
          return { ok: true, value: { items, total: underWay.value.total } };
        }),
        portals: activity.then(
          (read): ForYouRead<ForYouPortal[]> => read?.yours ?? FAILED
        ),
        newSince: activity.then((read) => {
          const pieces = piecesOf(catalogue);
          if (!read?.since?.ok || !pieces) return FAILED;
          const list = newSinceOf(pieces, read.since.value);
          return {
            ok: true,
            value: {
              from: list.from,
              first: list.first,
              items: list.pieces
                .slice(0, FOR_YOU_NEW_SINCE)
                .map((piece) => forYouPieceOf(piece)),
              total: list.total,
            },
          };
        }),
        access: standing.then((read) => accessOf(read, input.following)),
      },
      // The server picked it as the kinds were read (`startHere`). Never
      // picked again here: `startPickOf` is in `$lib/for-you/yours`, which
      // other places load too, so running it here ships it to them.
      startPick: newest.find((piece) => piece.id === start?.id) ?? null,
      now: input.now,
      fromOrg: {
        picks,
        pickedAtFoot: picks.length > 0 && memory.foot,
        newest: newest.filter((piece) => !picked.has(piece.id)),
        portals,
        portalsAtCap: listed.length >= TOPIC_PORTALS,
        unread,
        topics: whole.then(
          (org): ForYouRead<TopicItem[]> => org?.topics ?? FAILED
        ),
      },
    },
  };
}
