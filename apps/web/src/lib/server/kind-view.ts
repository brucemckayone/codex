/**
 * The kind views' reads (Org Home epic 6, Codex-4mxee.6.1): every piece of a
 * kind, the org's topics, and what opens the cards. Since part 10.9
 * (Codex-4mxee.10.9) Watch, Listen and Read have no server load: the frame
 * reads these once, as the org's sets (`./org-sets`), and the browser keeps
 * them (`$lib/org-copy`). A topic's page, New since, You and search read
 * them here still.
 *
 * ONE KIND, ONE LIST. The shelves, the topics' counts and the filters' counts
 * all come from the kind's own list, so they follow the filters with no read
 * of their own: never a read per topic or per shelf. The public list gives
 * at most 50 a page (`PUBLIC_LIST_MAX_LIMIT`) and has no length filter, no
 * "who can play it" and no grouping by topic, so no single request can give
 * the whole kind. The cheapest correct read is the public list's own pages:
 * the first awaited (it says how many), the rest in parallel, each the
 * KV-cached public slot every visitor reads. A kind of 50 or fewer is one
 * read; past `KIND_READ_CAP` the view says it shows the newest.
 *
 * Beside it: the org's topics (one KV-cached read: names, covers, the
 * curator's order) and what opens the cards (`readCardAccess`). A failed
 * catalogue read is never "nothing here": the page keeps its box and says so.
 */
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import { type Piece, pieceOf } from '$lib/kinds/filters';
import { logger } from '$lib/observability';
import type { createServerApi } from './api';
import { readCardAccess } from './for-you';

type Api = ReturnType<typeof createServerApi>;

/** The public list's largest page. */
export const KIND_READ_PAGE = 50;
/** The most a kind view reads: six pages. */
export const KIND_READ_CAP = 300;

const start = <T>(send: () => Promise<T>) => Promise.resolve().then(send);

function warn(part: string, orgId: string, error: unknown) {
  logger.warn('Browse: a part was not read', {
    part,
    orgId,
    error: error instanceof Error ? error.message : String(error),
  });
}

/**
 * Every published piece the public list holds for `params`, up to `cap`, in
 * its order (newest first): page one, then the rest at once. `described`,
 * when given, is filled with each piece's description, which a piece does
 * not keep (For you's Start here draws one, part 10.10).
 */
export async function readEveryPiece(
  api: Pick<Api, 'content'>,
  params: Record<string, string>,
  cap = KIND_READ_CAP,
  described?: Map<string, string | null>
): Promise<{ pieces: Piece[]; total: number; capped: boolean }> {
  const pageOf = (page: number) =>
    start(() =>
      api.content.getPublicContent(
        new URLSearchParams({
          ...params,
          sort: 'newest',
          limit: String(KIND_READ_PAGE),
          page: String(page),
        })
      )
    );
  const first = await pageOf(1);
  const total = first?.pagination?.total ?? first?.items?.length ?? 0;
  const pages = Math.min(
    Math.ceil(total / KIND_READ_PAGE),
    Math.ceil(cap / KIND_READ_PAGE)
  );
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, i) => pageOf(i + 2))
  );
  const seen = new Set<string>();
  const pieces: Piece[] = [];
  for (const list of [first, ...rest]) {
    for (const row of list?.items ?? []) {
      // A piece published between two pages' reads shifts the list by one.
      if (seen.has(row.id) || pieces.length >= cap) continue;
      seen.add(row.id);
      pieces.push(pieceOf(row));
      described?.set(row.id, row.description ?? null);
    }
  }
  return { pieces, total, capped: total > pieces.length };
}

/** The org's topics, in the curator's order; none on a failure. */
export async function readTopics(
  api: Pick<Api, 'content'>,
  orgId: string
): Promise<ForYouRead<TopicItem[]>> {
  try {
    const rows = await api.content.getPublicCategories(orgId);
    return {
      ok: true,
      value: (rows ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        description: row.description,
        coverImageUrl: row.coverImageUrl,
        contentCount: row.contentCount,
      })),
    };
  } catch (error) {
    warn('topics', orgId, error);
    return { ok: false };
  }
}

/** What opens the cards; `{ ok: false }` on a failure (no card guesses). */
export async function readAccess(
  api: Api,
  orgId: string
): Promise<ForYouRead<ForYouAccess>> {
  try {
    return { ok: true, value: await readCardAccess(api, orgId) };
  } catch (error) {
    warn('access', orgId, error);
    return { ok: false };
  }
}
