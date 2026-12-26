/**
 * A public topic as a page draws it (`TopicItem`): one place, so a field the
 * endpoint gains reaches every page that lists topics. `icon` is left behind
 * on purpose (see `topic-card.types.ts`), and `sortOrder` is already the
 * order the rows come in.
 */
import type { TopicItem } from '$lib/components/topic/topic-card.types';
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
    share: row.share,
    contentCount: row.contentCount,
  };
}
