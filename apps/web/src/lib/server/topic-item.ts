/**
 * A public topic as a page draws it (`TopicItem`): one place, so a field the
 * endpoint gains reaches every page that lists topics. `icon` is left behind
 * on purpose (see `topic-card.types.ts`), and `sortOrder` is already the
 * order the rows come in. `share` is left behind too: a list of topics is in
 * the frame's data of every page of a space, and only the topic's own page
 * reads it (`linkedTopic`).
 */
import type {
  LinkedTopic,
  TopicItem,
} from '$lib/components/topic/topic-card.types';
import type { createServerApi } from '$lib/server/api';

type PublicTopic = Awaited<
  ReturnType<
    ReturnType<typeof createServerApi>['content']['getPublicCategories']
  >
>[number];

export function toTopicItem(row: PublicTopic): TopicItem {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    leadIn: row.leadIn,
    coverImageUrl: row.coverImageUrl,
    contentCount: row.contentCount,
  };
}

/** The topic with this slug, for its own page; null where there is none. */
export function linkedTopic(
  rows: readonly PublicTopic[] | null,
  slug: string | null | undefined
): LinkedTopic | null {
  const row = slug ? rows?.find((topic) => topic.slug === slug) : undefined;
  if (!row) return null;
  const { name, description, coverImageUrl, share } = row;
  return { name, slug: row.slug, description, coverImageUrl, share };
}
