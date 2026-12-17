/**
 * Each local-first place's data, drawn from the org's sets (Org Home part
 * 10.10, Codex-4mxee.10.10): the same shape each place's server load handed
 * its page, so the page draws exactly as before. Watch, Listen and Read's is
 * `kindViewOf` (`./sets`, part 10.9).
 *
 * A set the place's first page drew from is read `now`; one it streamed is
 * read `later` (`./place-sets`), so the first page streams it as before and
 * a move draws it at once. A part that is missing is a failed read, never an
 * empty one: its box stays and says so.
 */
import type {
  ForYouAccess,
  ForYouPortal,
  ForYouRead,
} from '$lib/for-you/types';
import type { EnrolledCourseSummary } from '$lib/journeys/types';
import type { Piece } from '$lib/kinds/filters';
import {
  NEW_SINCE_PAGE_CAP,
  type NewSinceList,
  type NewSincePageData,
} from '$lib/new-since/page';
import type { PortalsPageData } from '$lib/portals/page';
import type { TopicPageData } from '$lib/topics/page';
import { placeOf, type YouPageData } from '$lib/you/place';
import type { PlaceSets } from './place-sets';
import {
  type OrgCatalogue,
  type OrgStanding,
  PORTALS_PAGE_LIMIT,
} from './sets';

const FAILED: ForYouRead<never> = { ok: false };

/** Your standing as the cards read it; a follow pressed since it was read words them at once. */
export function accessOf(
  standing: ForYouRead<OrgStanding> | undefined,
  following?: boolean
): ForYouRead<ForYouAccess> {
  if (!standing?.ok) return FAILED;
  return following === undefined
    ? standing
    : { ok: true, value: { ...standing.value, following } };
}

/** Portals (Codex-4mxee.10.4): the org's portals now; yours and what opens the cards later. */
export function portalsPageOf(
  sets: PlaceSets,
  following?: boolean
): PortalsPageData {
  const portals = sets.now('catalogue')?.portals ?? FAILED;
  return {
    portals,
    atCap: portals.ok && portals.value.length >= PORTALS_PAGE_LIMIT,
    yours: sets
      .later('activity')
      .then(
        (activity): ForYouRead<ForYouPortal[]> => activity?.yours ?? FAILED
      ),
    access: sets
      .later('standing')
      .then((standing) => accessOf(standing, following)),
  };
}

/** Every published piece of the org's, from each kind's list; null when a kind was not read. */
export function piecesOf(catalogue: OrgCatalogue | undefined): Piece[] | null {
  if (!catalogue) return null;
  const pieces: Piece[] = [];
  for (const read of Object.values(catalogue.kinds)) {
    if (!read.ok) return null;
    pieces.push(...read.pieces);
  }
  return pieces;
}

/**
 * You (Codex-4mxee.10.5): your place here, from your standing counted
 * against the catalogue. It stands or falls whole, as it always did: a rung
 * must never say the wrong thing (a member offered a membership, a buyer
 * asked to buy), so a missing standing, kind or portals list fails the
 * place. The plans only price the offer: without them it has none.
 */
export function youPageOf(
  sets: PlaceSets,
  following?: boolean
): YouPageData & { ownIcon: boolean } {
  const catalogue = sets.now('catalogue');
  const standing = sets.now('standing');
  const pieces = piecesOf(catalogue);
  const portals = catalogue?.portals;
  const ownIcon = catalogue?.appIcon === true;
  if (!standing?.ok || !pieces || !portals?.ok) {
    return { place: FAILED, ownIcon };
  }
  const { membership, team, bought } = standing.value;
  return {
    place: {
      ok: true,
      value: placeOf({
        following: following ?? standing.value.following,
        member: !!membership,
        membership: membership
          ? {
              status: membership.status,
              cancelAtPeriodEnd: membership.cancelAtPeriodEnd,
              currentPeriodEnd: membership.currentPeriodEnd,
            }
          : null,
        team,
        tiers: catalogue?.plans?.ok ? catalogue.plans.value : [],
        bought,
        pieces,
        portals: portals.value,
      }),
    },
    ownIcon,
  };
}

const time = (iso: string | null) => (iso ? Date.parse(iso) : Number.NaN);

/**
 * What came in since `from`, newest first: every kind's pieces published
 * strictly after it, as the public list's `publishedAfter` read gave them,
 * up to the page's cap (it then shows the newest and says so).
 */
export function newSinceOf(
  pieces: readonly Piece[],
  since: { from: string; first: boolean }
): NewSinceList {
  const from = time(since.from);
  const after = pieces
    .filter((piece) => time(piece.publishedAt) > from)
    .sort((a, b) => time(b.publishedAt) - time(a.publishedAt));
  return {
    ...since,
    pieces: after.slice(0, NEW_SINCE_PAGE_CAP),
    total: after.length,
    capped: after.length > NEW_SINCE_PAGE_CAP,
  };
}

/**
 * New since (Codex-4mxee.10.5): what came in since your last visit, from the
 * catalogue and the visit your activity holds (recorded once per arrival),
 * and what opens the cards. A missing visit or kind is a failed read, never
 * "nothing new".
 */
export function newSincePageOf(
  sets: PlaceSets,
  now: Date,
  following?: boolean
): NewSincePageData {
  const since = sets.now('activity')?.since;
  const pieces = piecesOf(sets.now('catalogue'));
  return {
    newSince:
      since?.ok && pieces
        ? { ok: true, value: newSinceOf(pieces, since.value) }
        : FAILED,
    access: accessOf(sets.now('standing'), following),
    now: now.toISOString(),
  };
}

/** For you's and a topic's page read the org's first 24 portals, as their reads did. */
export const TOPIC_PORTALS = 24;

/**
 * A topic's page (Codex-4mxee.6.2): its pieces (every kind's, filtered to
 * it, newest first), its portals, the org's people, what opens the cards,
 * what you have under way in it and the portals you are in. Null when the
 * org has no such topic (the load answers 404 before the page draws). A
 * missing kind is a failed read of its pieces, never an empty topic; the
 * portals and people stay what their reads always fell back to: none.
 */
export function topicPageOf(
  sets: PlaceSets,
  slug: string,
  following?: boolean
): TopicPageData | null {
  const catalogue = sets.now('catalogue');
  const topics = catalogue?.topics.ok ? catalogue.topics.value : [];
  const topic = topics.find((t) => t.slug === slug);
  if (!topic) return null;
  const pieces = piecesOf(catalogue);
  const here = pieces
    ?.filter((piece) => piece.categorySlugs.includes(slug))
    .sort((a, b) => time(b.publishedAt) - time(a.publishedAt));
  const activity = sets.now('activity');
  const underWay = activity?.underWay;
  return {
    topic,
    topics,
    read: here
      ? { ok: true, pieces: here, total: here.length, capped: false }
      : FAILED,
    portals: catalogue?.portals?.ok
      ? catalogue.portals.value.slice(0, TOPIC_PORTALS)
      : [],
    people: catalogue?.people?.ok ? catalogue.people.value : [],
    access: accessOf(sets.now('standing'), following),
    underWay: underWay?.ok
      ? {
          ok: true,
          value: underWay.value.items
            .filter((item) => item.topics.includes(slug))
            .slice(0, 2)
            .map(({ topics: _, ...item }) => item),
        }
      : FAILED,
    yours: activity?.yours ?? FAILED,
  };
}

/**
 * Your library (Codex-4mxee.7.2): what its old server load supplied, your
 * portals here (with their progress) and the topics' names for its filter.
 * The rest it draws from the browser's own stores. A failed portals read is
 * `{ ok: false }`, so the part says it did not load, never "No portals yet";
 * without the topics the filter shows slugs it cannot name, as before.
 */
export function libraryPageOf(sets: PlaceSets): {
  portals: ForYouRead<EnrolledCourseSummary[]>;
  topics: { slug: string; name: string }[];
} {
  const topics = sets.now('catalogue')?.topics;
  return {
    portals: sets.now('activity')?.courses ?? FAILED,
    topics: topics?.ok
      ? topics.value.map(({ slug, name }) => ({ slug, name }))
      : [],
  };
}
