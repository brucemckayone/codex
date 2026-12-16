/**
 * A topic's own page, read for someone inside (Org Home epic 6,
 * Codex-4mxee.6.2). A visitor keeps Explore (decision 4): they are sent to
 * `/explore?category=…`, so every link to a topic works for everyone.
 *
 * An unknown topic is a 404 through the app's error page, never an empty
 * page; a topics read that FAILED is a 503 (it is not "no such topic").
 *
 * Reads, all at once after the topic is known:
 * - its pieces: the public list filtered to it, in its own pages
 *   (`readEveryPiece`): every part of the page, and every count, from one
 *   list, never a read per kind or per maker;
 * - the org's published portals (one read; the wire says each one's topics);
 * - the org's people, for the makers' faces (KV-cached; none on a failure);
 * - what opens the cards (`readAccess`).
 */
import { topicSlugSchema } from '@codex/validation';
import { error, redirect } from '@sveltejs/kit';
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import { logger } from '$lib/observability';
import type { PiecesRead } from '$lib/org-copy/sets';
import type { EnrolledJourneyCard } from '$lib/page-builder';
import type { TopicPortal } from '$lib/topics/page';
import {
  type ContinueWatchingItem,
  selectContinueWatching,
} from '$lib/utils/continue-watching';
import type { createServerApi } from './api';
import { readAccess, readEveryPiece, readTopics } from './kind-view';

type Api = ReturnType<typeof createServerApi>;

/** The portals read: the org's published portals, as For you reads them. */
const PORTALS_LIMIT = 24;
/** The people read: the org's creators (its public list's largest page). */
const PEOPLE_LIMIT = 100;

export interface TopicPerson {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
}

export interface TopicPageData {
  topic: TopicItem;
  /** Every topic of the org's, in the curator's order (Other topics). */
  topics: TopicItem[];
  read: PiecesRead;
  portals: TopicPortal[];
  people: TopicPerson[];
  access: ForYouRead<ForYouAccess>;
  /** This person's pieces under way in this topic: the top's Carry on. */
  underWay: ForYouRead<ContinueWatchingItem[]>;
  /** The portals this person is in: Go deeper's "You are in it". */
  yours: ForYouRead<EnrolledJourneyCard[]>;
}

/** The library's under-way pool: its largest page, as For you's Continue. */
const UNDER_WAY_POOL = 100;

/** Settle a read where it is made: `{ ok }`, never a rejection. */
function settled<T>(
  part: string,
  orgId: string,
  read: () => Promise<T>
): Promise<ForYouRead<T>> {
  return Promise.resolve()
    .then(read)
    .then(
      (value) => ({ ok: true as const, value }),
      (err: unknown) => {
        warn(part, orgId, err);
        return { ok: false as const };
      }
    );
}

/**
 * What is under way in this topic: ONE read of the library's under-way list
 * in this org, filtered to the topic (its rows carry their topics), newest
 * played first.
 */
async function readUnderWay(
  api: Api,
  orgId: string,
  slug: string
): Promise<ContinueWatchingItem[]> {
  const library = await api.access.getUserLibrary(
    new URLSearchParams({
      filter: 'in_progress',
      limit: String(UNDER_WAY_POOL),
      organizationId: orgId,
    })
  );
  const here = (library?.items ?? []).filter((row) =>
    row.content.categorySlugs?.includes(slug)
  );
  return selectContinueWatching(here, { limit: 2 });
}

function warn(part: string, orgId: string, err: unknown) {
  logger.warn('Topic page: a part was not read', {
    part,
    orgId,
    error: err instanceof Error ? err.message : String(err),
  });
}

export async function loadTopicPage({
  api,
  org,
  slug,
  inside,
}: {
  api: Api;
  org: { id: string; slug: string };
  slug: string;
  inside: boolean;
}): Promise<TopicPageData> {
  if (!topicSlugSchema.safeParse(slug).success) error(404, 'Topic not found');
  if (!inside) redirect(303, `/explore?category=${encodeURIComponent(slug)}`);

  const topics = await readTopics(api, org.id);
  if (!topics.ok) error(503, 'Topics are not available');
  const topic = topics.value.find((t) => t.slug === slug);
  if (!topic) error(404, 'Topic not found');

  const [read, portals, people, access, underWay, yours] = await Promise.all([
    readEveryPiece(api, { orgId: org.id, category: slug }).then(
      (value): PiecesRead => ({ ok: true, ...value }),
      (err: unknown): PiecesRead => {
        warn('pieces', org.id, err);
        return { ok: false };
      }
    ),
    Promise.resolve()
      .then(() =>
        api.access.listPublishedJourneys(org.id, { limit: PORTALS_LIMIT })
      )
      .then((rows) => (rows ?? []) as TopicPortal[])
      .catch((err: unknown) => {
        warn('portals', org.id, err);
        return [] as TopicPortal[];
      }),
    Promise.resolve()
      .then(() =>
        api.org.getPublicCreators(
          org.slug,
          new URLSearchParams({ limit: String(PEOPLE_LIMIT) })
        )
      )
      .then((list) =>
        (list?.items ?? []).map((person) => ({
          id: person.id,
          name: person.name,
          username: person.username,
          avatarUrl: person.avatarUrl,
        }))
      )
      .catch((err: unknown) => {
        warn('people', org.id, err);
        return [] as TopicPerson[];
      }),
    readAccess(api, org.id),
    settled('under-way', org.id, () => readUnderWay(api, org.id, slug)),
    settled(
      'yours',
      org.id,
      async () => (await api.access.listEnrolledJourneys(org.id)) ?? []
    ),
  ]);

  return {
    topic,
    topics: topics.value,
    read,
    portals,
    people,
    access,
    underWay,
    yours,
  };
}
