/**
 * Watch, Listen and Read, read for someone inside (Org Home epic 6,
 * Codex-4mxee.6.1), and Browse, which opens the last of them.
 *
 * VISITORS keep Explore (decision 4): a kind view sends them to
 * `/explore?type=…`, Browse to `/explore`, so every link works for everyone.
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
import { type Cookies, redirect } from '@sveltejs/kit';
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import { type Piece, type PieceType, pieceOf } from '$lib/kinds/filters';
import { isKindRoute, KIND_ROUTES, type KindRoute } from '$lib/kinds/view';
import { logger } from '$lib/observability';
import type { createServerApi } from './api';
import { readCardAccess } from './for-you';

type Api = ReturnType<typeof createServerApi>;

/** The public list's largest page. */
export const KIND_READ_PAGE = 50;
/** The most a kind view reads: six pages. */
export const KIND_READ_CAP = 300;
/** The kind you were last in, so Browse opens it again. Host-only, per org. */
export const LAST_KIND_COOKIE = 'codex-kind';
const LAST_KIND_MAX_AGE = 60 * 60 * 24 * 365;

/** What a list of pieces read gives the page. */
export type PiecesRead =
  | { ok: true; pieces: Piece[]; total: number; capped: boolean }
  | { ok: false };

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
 * its order (newest first): page one, then the rest at once.
 */
export async function readEveryPiece(
  api: Pick<Api, 'content'>,
  params: Record<string, string>,
  cap = KIND_READ_CAP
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

export interface KindViewData {
  kind: KindRoute;
  type: PieceType;
  read: PiecesRead;
  topics: TopicItem[];
  access: ForYouRead<ForYouAccess>;
}

export interface KindViewInput {
  api: Api;
  org: { id: string };
  kind: string;
  inside: boolean;
  cookies: Cookies;
  url: URL;
}

/** One kind view: a visitor goes to Explore filtered to it. */
export async function loadKindView({
  api,
  org,
  kind,
  inside,
  cookies,
  url,
}: KindViewInput): Promise<KindViewData> {
  if (!isKindRoute(kind)) redirect(303, '/explore');
  const type = KIND_ROUTES[kind];
  if (!inside) redirect(303, `/explore?type=${type}`);

  cookies.set(LAST_KIND_COOKIE, kind, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: url.protocol === 'https:',
    maxAge: LAST_KIND_MAX_AGE,
  });

  const [read, topics, access] = await Promise.all([
    readEveryPiece(api, { orgId: org.id, contentType: type }).then(
      (value): PiecesRead => ({ ok: true, ...value }),
      (error: unknown): PiecesRead => {
        warn(`kind:${kind}`, org.id, error);
        return { ok: false };
      }
    ),
    readTopics(api, org.id),
    readAccess(api, org.id),
  ]);
  // Without the topics the kind is still drawn, as one grid.
  return { kind, type, read, topics: topics.ok ? topics.value : [], access };
}

/**
 * Where Browse opens: the kind you were last in while it has pieces, else the
 * first kind that has any (as kit/app.js), else Watch. One read: the org's
 * public stats, which count each kind. A visitor gets Explore.
 */
export async function browseTarget({
  api,
  org,
  inside,
  lastKind,
}: {
  api: Pick<Api, 'org'>;
  org: { id: string; slug: string };
  inside: boolean;
  lastKind: string | undefined;
}): Promise<string> {
  if (!inside) return '/explore';
  let counts: Record<PieceType, number> | null = null;
  try {
    counts = (await api.org.getPublicStats(org.slug))?.content ?? null;
  } catch (error) {
    warn('browse', org.id, error);
  }
  const has = (route: KindRoute) =>
    counts ? counts[KIND_ROUTES[route]] > 0 : true;
  if (isKindRoute(lastKind) && has(lastKind)) return `/${lastKind}`;
  const first = (Object.keys(KIND_ROUTES) as KindRoute[]).find(has);
  return `/${first ?? 'watch'}`;
}
