/** A topic's page (Codex-4mxee.6.2), from the org's sets: see `./common`. */
import type { ForYouRead } from '$lib/for-you/types';
import type { TopicPageData, TopicPortal } from '$lib/topics/page';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import type { PlaceSets } from '../place-sets';
import type { OrgActivity } from '../sets';
import {
  accessOf,
  FAILED,
  newestFirst,
  piecesOf,
  TOPIC_PORTALS,
  TOPIC_UNDER_WAY,
} from './common';

/** The org's first portals, as a topic's page reads them; none when their read failed. */
const firstPortals = (read: ForYouRead<TopicPortal[]> | undefined) =>
  read?.ok ? read.value.slice(0, TOPIC_PORTALS) : [];

/** What is under way in this topic, newest played first, as its Carry on takes it. */
const underWayIn = (
  read: NonNullable<OrgActivity['underWay']>,
  slug: string
): ForYouRead<ContinueWatchingItem[]> =>
  read.ok
    ? {
        ok: true,
        value: read.value.items
          .filter((item) => item.topics.includes(slug))
          .slice(0, TOPIC_UNDER_WAY)
          .map(({ topics: _, ...item }) => item),
      }
    : FAILED;

/**
 * A topic's page (Codex-4mxee.6.2): its pieces (every kind's, filtered to
 * it, newest first), its portals, the org's people, what opens the cards,
 * what you have under way in it and the portals you are in. Null when the
 * org has no such topic (the load answers 404 before the page draws). A
 * missing kind is a failed read of its pieces, never an empty topic; the
 * portals and people stay what their reads always fell back to: none.
 *
 * Held (a move), or on their way (a first page streams them, see
 * `$lib/org-copy/places`): the portals, with their count now, and this
 * person's own rows, with the ids of what is under way here now. A part
 * that never comes (a late failure) is `undefined`: its box stays.
 */
export function topicPageOf(
  sets: PlaceSets,
  slug: string,
  following?: boolean
): TopicPageData | null {
  const catalogue = sets.now('catalogue');
  const held = catalogue?.portals;
  const counts = catalogue?.portalCounts;
  const topics = catalogue?.topics?.ok ? catalogue.topics.value : [];
  const topic = topics.find((t) => t.slug === slug);
  if (!topic) return null;
  const pieces = piecesOf(catalogue);
  const here = pieces
    ?.filter((piece) => piece.categorySlugs.includes(slug))
    .sort(newestFirst);
  const activity = sets.now('activity');
  const underWay = activity?.underWay;
  const ids = activity?.underWayIds;
  // The rest of your activity, asked once: both your own rows stream in it.
  let rest: Promise<OrgActivity | undefined> | null = null;
  const restOfActivity = () => {
    if (!rest) rest = sets.later('activity');
    return rest;
  };
  return {
    topic,
    topics,
    read: here
      ? { ok: true, pieces: here, total: here.length, capped: false }
      : { ok: false },
    portals:
      held === undefined
        ? sets
            .later('catalogue')
            .then((later) =>
              later?.portals ? firstPortals(later.portals) : undefined
            )
        : firstPortals(held),
    portalCount:
      held === undefined
        ? counts?.ok
          ? (counts.value[slug] ?? 0)
          : 0
        : firstPortals(held).filter((p) => p.categorySlugs?.includes(slug))
            .length,
    people: catalogue?.people?.ok ? catalogue.people.value : [],
    access: accessOf(sets.now('standing'), following),
    underWay:
      underWay === undefined
        ? restOfActivity().then((read) =>
            read?.underWay ? underWayIn(read.underWay, slug) : undefined
          )
        : underWayIn(underWay, slug),
    underWayIds:
      underWay === undefined && ids?.ok ? (ids.value[slug] ?? []) : [],
    yours:
      activity?.yours === undefined
        ? restOfActivity().then((read) => read?.yours)
        : activity.yours,
  };
}
