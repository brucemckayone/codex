/** A topic's page (Codex-4mxee.6.2), from the org's sets: see `./common`. */
import type { ForYouRead } from '$lib/for-you/types';
import type { TopicPageData, TopicPortal } from '$lib/topics/page';
import type { PlaceSets } from '../place-sets';
import {
  accessOf,
  FAILED,
  newestFirst,
  piecesOf,
  TOPIC_PORTALS,
} from './common';

/** The org's first portals, as a topic's page reads them; none when their read failed. */
const firstPortals = (read: ForYouRead<TopicPortal[]> | undefined) =>
  read?.ok ? read.value.slice(0, TOPIC_PORTALS) : [];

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
  return {
    topic,
    topics,
    read: here
      ? { ok: true, pieces: here, total: here.length, capped: false }
      : { ok: false },
    // Held (a move), or on their way (a first page streams them): see
    // `$lib/org-copy/places`. Their count is drawn now either way.
    portals:
      held === undefined
        ? sets.later('catalogue').then((later) => firstPortals(later?.portals))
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
