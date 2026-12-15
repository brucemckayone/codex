/**
 * The org's piece page, server side (Codex-4mxee.9.2; prototype H,
 * kit/piece.js `who`): who made it. The content row carries only their id and
 * name; their face, their line about themselves and how many pieces they have
 * here come from the org's public makers, the read its makers' page uses (no
 * new read). Never rejects: a failed read draws the name the row has.
 *
 * And its topic, for the meta line ("Video, 22 min, in Ritual").
 */
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type { ForYouRead } from '$lib/for-you/types';
import type { createServerApi } from './api';
import { logReadFailure } from './read-failure';

/** The topic a piece's meta line names, and the slug of its page. */
export interface PieceTopic {
  name: string;
  slug: string;
}

/**
 * The piece's topic, as part 6's topic page selects by it: a piece is in a
 * topic when it carries the topic's category slug (`categorySlugs`, the
 * public list row's). The first of the org's topics, in the curator's order,
 * that the piece carries. Null when it carries none, or the topics could not
 * be read: the meta line then names no topic, never a guess.
 */
export function pieceTopic(
  topics: ForYouRead<TopicItem[]>,
  slugs: readonly string[] | null | undefined
): PieceTopic | null {
  if (!topics.ok || !slugs?.length) return null;
  const found = topics.value.find((topic) => slugs.includes(topic.slug));
  return found ? { name: found.name, slug: found.slug } : null;
}

type Api = ReturnType<typeof createServerApi>;

export interface PieceMakerInfo {
  name: string;
  username: string | null;
  avatarUrl: string | null;
  bio: string | null;
  contentCount: number;
}

/** The public list's largest page; an org with more makers than this is not one we have. */
const MAKERS_PAGE = '100';

export async function loadPieceMaker(
  api: Pick<Api, 'org'>,
  orgSlug: string,
  creatorId: string | null
): Promise<PieceMakerInfo | null> {
  if (!creatorId) return null;
  try {
    const list = await api.org.getPublicCreators(
      orgSlug,
      new URLSearchParams({ limit: MAKERS_PAGE })
    );
    const found = list.items.find((c) => c.id === creatorId);
    return found
      ? {
          name: found.name,
          username: found.username,
          avatarUrl: found.avatarUrl,
          bio: found.bio,
          contentCount: found.contentCount,
        }
      : null;
  } catch (error) {
    logReadFailure('Piece maker not loaded', { orgSlug, creatorId }, error);
    return null;
  }
}
