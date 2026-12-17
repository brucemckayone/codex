/** A topic's page (Codex-4mxee.6.2), from the org's sets: see `./common`. */
import type { TopicPageData } from '$lib/topics/page';
import type { PlaceSets } from '../place-sets';
import { accessOf, FAILED, piecesOf, TOPIC_PORTALS, time } from './common';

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
  const topics = catalogue?.topics?.ok ? catalogue.topics.value : [];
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
      : { ok: false },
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
