/**
 * The search screen's reads (Org Home epic 7, Codex-4mxee.7.1), composed on
 * the server so the screen pays one round trip for each:
 *
 * - BEFORE YOU TYPE (`readSearchStart`): the topics and makers of where you
 *   are, each with how many pieces it holds there; a little of what is
 *   popular there (`sort=popular`, WP 3.5); what opens the cards; and the one
 *   quiet ask. Each part is read on its own and a failed part says so
 *   (`{ ok: false }`), so the screen keeps its box.
 * - AS YOU TYPE (`readSearch`): the public list's free-text search and the
 *   portals' `q` (WP 3.5), behind the query gate and floor. A failure throws:
 *   the screen says the search failed, never "no results".
 *
 * The reads are this person's (what opens the cards, the portals they are
 * in), so nothing here is shared-cached; the public list's own KV and CDN
 * windows still serve the catalogue reads underneath.
 */
import { gateSearchQuery } from '@codex/validation';
import { HOLDS_NOTHING, portalTakesOf, takesOf } from '$lib/for-you/takes';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import {
  type Piece,
  type PieceType,
  pieceOf,
  type Who,
} from '$lib/kinds/filters';
import { logger } from '$lib/observability';
import type { JourneyCardView } from '$lib/page-builder';
import {
  pieceHit,
  portalHit,
  whoChoicesOf,
  whoOfHit,
} from '$lib/search/screen';
import type { createServerApi } from './api';
import { readAccess, readEveryPiece, readTopics } from './kind-view';

type Api = ReturnType<typeof createServerApi>;

/** How many popular pieces show before you type (H: three). */
export const SEARCH_POPULAR_SHOWN = 3;
/** The most pieces one search reads: the public list's largest page. */
export const SEARCH_READ_LIMIT = 50;
/** The most portals one search reads. */
export const SEARCH_PORTALS_LIMIT = 20;

export interface SearchTopicCount {
  slug: string;
  name: string;
  coverImageUrl: string | null;
  count: number;
}

export interface SearchMakerCount {
  id: string;
  name: string;
  count: number;
}

/** The one ask, fitting where this person stands (H: "nothing obnoxious"). */
export type SearchAsk =
  | { kind: 'included'; title: string; slug: string }
  | { kind: 'members'; count: number }
  | null;

export interface SearchStart {
  /** Every topic's name, for the chips and the field. */
  names: { slug: string; name: string }[];
  /** How many of each kind are here, for the Filters before you type. */
  kinds: ForYouRead<Record<PieceType | 'portal', number>>;
  topics: ForYouRead<SearchTopicCount[]>;
  makers: ForYouRead<SearchMakerCount[]>;
  popular: ForYouRead<Piece[]>;
  access: ForYouRead<ForYouAccess>;
  /** The portals you are in, by their page id. */
  yours: string[];
  /**
   * Who can play it, as the Filters offer it: read over everything here, so
   * the group holds still while you type. Null while a part is unread.
   */
  who: Who[] | null;
  ask: SearchAsk;
}

export interface SearchStartInput {
  orgId: string;
  kind?: PieceType | null;
  topic?: string | null;
  /**
   * Asked for somebody who has not joined, signed in or not. They hold
   * nothing here, so nobody is asked what they do: a stranger's two reads
   * would only be refused, and said to have failed.
   */
  visitor?: boolean;
}

function warn(part: string, orgId: string, error: unknown) {
  logger.warn('Search: a part was not read', {
    part,
    orgId,
    error: error instanceof Error ? error.message : String(error),
  });
}

const settled = async <T>(
  part: string,
  orgId: string,
  read: () => Promise<T>
): Promise<ForYouRead<T>> => {
  try {
    return { ok: true, value: await read() };
  } catch (error) {
    warn(part, orgId, error);
    return { ok: false };
  }
};

/** Topics with pieces here, in the curator's order, and makers by how much they made. */
export function countsOf(
  pieces: readonly Piece[],
  topics: readonly {
    slug: string;
    name: string;
    coverImageUrl: string | null;
  }[]
): { topics: SearchTopicCount[]; makers: SearchMakerCount[] } {
  const bySlug = new Map<string, number>();
  const byMaker = new Map<string, SearchMakerCount>();
  for (const piece of pieces) {
    for (const slug of piece.categorySlugs)
      bySlug.set(slug, (bySlug.get(slug) ?? 0) + 1);
    const { id, name } = piece.creator;
    if (!id || !name) continue;
    const maker = byMaker.get(id) ?? { id, name, count: 0 };
    maker.count += 1;
    byMaker.set(id, maker);
  }
  return {
    topics: topics
      .map((topic) => ({ ...topic, count: bySlug.get(topic.slug) ?? 0 }))
      .filter((topic) => topic.count > 0),
    makers: [...byMaker.values()].sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name)
    ),
  };
}

/**
 * The ask (H's `ask`): a member is asked nothing for money, but shown a
 * portal their plan opens that they are not in yet; anyone else, how many
 * more pieces a membership plays. Nothing to say: no ask.
 */
export function askOf(
  pieces: readonly Piece[],
  portals: readonly JourneyCardView[],
  access: ForYouAccess,
  yours: ReadonlySet<string>
): SearchAsk {
  if (access.team) return null;
  if (access.tierId !== null) {
    const portal = portals.find(
      (p) =>
        !yours.has(p.pageId) &&
        !access.bought.includes(p.courseId) &&
        portalTakesOf(p, access, yours).kind === 'open'
    );
    return portal
      ? { kind: 'included', title: portal.title, slug: portal.slug }
      : null;
  }
  const count = pieces.filter(
    (piece) => takesOf(piece, access).kind === 'members'
  ).length;
  return count > 0 ? { kind: 'members', count } : null;
}

/** Before you type: where you are, in a few parts. */
export async function readSearchStart(
  api: Api,
  input: SearchStartInput
): Promise<SearchStart> {
  const { orgId, visitor = false } = input;
  const scope: Record<string, string> = { orgId };
  if (input.kind) scope.contentType = input.kind;
  if (input.topic) scope.category = input.topic;

  const [topicsRead, catalogue, popular, held, portals, enrolled] =
    await Promise.all([
      readTopics(api, orgId),
      settled('catalogue', orgId, () => readEveryPiece(api, scope)),
      settled('popular', orgId, async () => {
        const list = await api.content.getPublicContent(
          new URLSearchParams({
            ...scope,
            sort: 'popular',
            limit: String(SEARCH_POPULAR_SHOWN),
          })
        );
        return (list?.items ?? []).map(pieceOf);
      }),
      visitor
        ? { ok: true as const, value: HOLDS_NOTHING }
        : readAccess(api, orgId),
      settled('portals', orgId, () =>
        api.access.listPublishedJourneys(orgId, { limit: 50 })
      ),
      visitor
        ? { ok: true as const, value: [] }
        : settled('enrolled', orgId, () =>
            api.access.listEnrolledCourses(orgId)
          ),
    ]);

  // All or nothing, as `readCardAccess`: a portal of theirs that was not read
  // is not one they do not have, and nothing may give it a price.
  const access: ForYouRead<ForYouAccess> =
    visitor || (enrolled.ok && portals.ok) ? held : { ok: false };
  const enrolledIds = new Set(
    enrolled.ok ? enrolled.value.map((e) => e.course.id) : []
  );
  const yours = portals.ok
    ? portals.value
        .filter((p) => enrolledIds.has(p.courseId))
        .map((p) => p.pageId)
    : [];
  const names = topicsRead.ok
    ? topicsRead.value.map(({ slug, name }) => ({ slug, name }))
    : [];
  const counts =
    catalogue.ok && topicsRead.ok
      ? countsOf(
          catalogue.value.pieces,
          topicsRead.value.map(({ slug, name, coverImageUrl }) => ({
            slug,
            name,
            coverImageUrl,
          }))
        )
      : null;

  const kinds: SearchStart['kinds'] =
    catalogue.ok && portals.ok
      ? {
          ok: true,
          value: {
            video: catalogue.value.pieces.filter(
              (p) => p.contentType === 'video'
            ).length,
            audio: catalogue.value.pieces.filter(
              (p) => p.contentType === 'audio'
            ).length,
            written: catalogue.value.pieces.filter(
              (p) => p.contentType === 'written'
            ).length,
            // A portal carries no kind or topic of a piece: only everywhere.
            portal: input.kind || input.topic ? 0 : portals.value.length,
          },
        }
      : { ok: false };

  return {
    names,
    kinds,
    topics: counts ? { ok: true, value: counts.topics } : { ok: false },
    makers: counts ? { ok: true, value: counts.makers } : { ok: false },
    popular,
    access,
    yours,
    who:
      access.ok && catalogue.ok && portals.ok
        ? whoChoicesOf(
            [
              ...catalogue.value.pieces.map((piece) => pieceHit(piece, null)),
              ...(input.kind || input.topic
                ? []
                : portals.value.map(portalHit)),
            ].map((hit) =>
              whoOfHit(hit, {
                // What is free to a visitor is what opens once they join.
                access: visitor
                  ? { ok: true, value: { ...HOLDS_NOTHING, following: true } }
                  : access,
                library: new Set(),
                yours: new Set(yours),
              })
            )
          )
        : null,
    ask:
      access.ok && catalogue.ok && portals.ok
        ? askOf(
            catalogue.value.pieces,
            portals.value,
            access.value,
            new Set(yours)
          )
        : null,
  };
}

export interface SearchPiece {
  piece: Piece;
  description: string | null;
}

export interface SearchRead {
  /** The words searched for, as the gate passed them. */
  q: string;
  pieces: SearchPiece[];
  portals: JourneyCardView[];
}

export interface SearchInput {
  orgId: string;
  /** The words, trimmed; absent when none were typed (gateSearchQuery reads both). */
  q?: string;
  /**
   * With no words, a pick (H's "picked": a maker pressed, a filter chosen)
   * lists what is in it, newest first. With words these are ignored: the
   * screen narrows what the words found itself, so every count can say what
   * lies outside.
   */
  kind?: PieceType | 'portal' | null;
  topic?: string | null;
  maker?: string | null;
}

const NOTHING: SearchRead = { q: '', pieces: [], portals: [] };

/**
 * As you type: the pieces and portals whose words hold the query. Below the
 * floor nothing is searched (`gateSearchQuery`), so a short word costs no
 * scan; with no words, a pick lists what is in it. A failure of either read
 * throws.
 */
export async function readSearch(
  api: Api,
  input: SearchInput
): Promise<SearchRead> {
  const q = gateSearchQuery(input.q);
  const picked = !q && !!(input.kind || input.topic || input.maker);
  if (!q && !picked) return NOTHING;

  const params = new URLSearchParams({
    orgId: input.orgId,
    limit: String(SEARCH_READ_LIMIT),
  });
  if (q) params.set('search', q);
  else {
    if (input.kind && input.kind !== 'portal')
      params.set('contentType', input.kind);
    if (input.topic) params.set('category', input.topic);
    if (input.maker) params.set('creatorId', input.maker);
  }
  // A pick of one kind of piece, a topic or a maker holds no portal (a
  // portal carries neither on its card); only words or Portals read them.
  const wantsPortals = !!q || input.kind === 'portal';
  const wantsPieces = !!q || input.kind !== 'portal';
  const [list, portals] = await Promise.all([
    wantsPieces ? api.content.getPublicContent(params) : Promise.resolve(null),
    wantsPortals
      ? api.access.listPublishedJourneys(input.orgId, {
          ...(q ? { q } : {}),
          limit: SEARCH_PORTALS_LIMIT,
        })
      : Promise.resolve([] as JourneyCardView[]),
  ]);
  return {
    q: q ?? '',
    pieces: (list?.items ?? []).map((row) => ({
      piece: pieceOf(row),
      description: row.description ?? null,
    })),
    portals: portals ?? [],
  };
}
