/**
 * Organization explore page - server load
 *
 * Extracts URL filter/search/pagination params and fetches content.
 * Auth-aware: authenticated users get additional sort options (viewCount, purchaseCount)
 * via the authenticated content endpoint; unauthenticated users use the public endpoint.
 */
import type { KVNamespace } from '@cloudflare/workers-types';
import { CacheType, logCacheStats, VersionedCache } from '@codex/cache';
import {
  boundSearchParam,
  clampPageParam,
  topicSlugSchema,
} from '@codex/validation';
import type { LinkedTopic } from '$lib/components/topic/topic-card.types';
import { lookOf, mayChooseLook } from '$lib/look/look';
import { logger } from '$lib/observability';
import { PORTALS_PAGE_LIMIT } from '$lib/org-copy/sets';
import type { FirstReads } from '$lib/org-copy/views/explore';
import type { JourneyCardView } from '$lib/page-builder';
import { type BrowseContentItem, createServerApi } from '$lib/server/api';
import { CACHE_HEADERS } from '$lib/server/cache';
import { type Place, readPlaceOrg } from '$lib/server/org-place';
import { logReadFailure } from '$lib/server/read-failure';
import { linkedTopic } from '$lib/server/topic-item';
import type { PageServerLoad } from './$types';
import { readForInside } from './inside.server';
import { readForVisitor, type VisitorExplore } from './visitor.server';

const VALID_TYPES = ['video', 'audio', 'written'] as const;
const VALID_SORTS = [
  'newest',
  'oldest',
  'title',
  'popular',
  'top-selling',
] as const;
const AUTH_ONLY_SORTS = new Set(['popular', 'top-selling']);
const AUTH_SORT_MAP: Record<string, { sortBy: string; sortOrder: string }> = {
  popular: { sortBy: 'viewCount', sortOrder: 'desc' },
  'top-selling': { sortBy: 'purchaseCount', sortOrder: 'desc' },
};
const PAGE_LIMIT = 12;

async function fetchAuthContent(
  api: ReturnType<typeof createServerApi>,
  orgId: string,
  sort: string,
  q: string | undefined,
  contentType: string | undefined,
  category: string | undefined,
  page: number,
  creatorId: string | undefined
) {
  const params = new URLSearchParams();
  params.set('organizationId', orgId);
  params.set('status', 'published');
  if (q) params.set('search', q);
  if (contentType) params.set('contentType', contentType);
  // `category` is part of contentQuerySchema, so the browse endpoint honours
  // it. Omitting it here meant a signed-in user on an auth-only sort got a
  // URL and a chip claiming a category filter over a completely unfiltered
  // result set. `featured` is NOT in that schema — see the sort downgrade in
  // `load` for how that combination is kept honest instead.
  if (category) params.set('category', category);
  if (creatorId) params.set('creatorId', creatorId);
  params.set('sortBy', AUTH_SORT_MAP[sort].sortBy);
  params.set('sortOrder', AUTH_SORT_MAP[sort].sortOrder);
  params.set('page', String(page));
  params.set('limit', String(PAGE_LIMIT));
  // Browse-mode endpoint: org-scoped, NOT creator-scoped. The studio
  // `api.content.list` returns only the signed-in user's content, which
  // is the wrong shape for /explore (the catalogue spans creators).
  return api.content.browse(params);
}

/**
 * The public list's question. It goes by the same api as the drawn page's own
 * reads (`visitor.server`, `inside.server`), so each worker read of this load
 * is asked for in one way, whoever the page is for.
 */
function publicList(asked: {
  orgId: string;
  page: number;
  contentType?: string;
  category?: string;
  search?: string;
  sort: string;
  creatorId?: string;
  featured?: boolean;
}): URLSearchParams {
  const params = new URLSearchParams({
    orgId: asked.orgId,
    page: String(asked.page),
    limit: String(PAGE_LIMIT),
  });
  const { contentType, category, search, sort, creatorId, featured } = asked;
  if (contentType) params.set('contentType', contentType);
  if (category) params.set('category', category);
  if (search) params.set('search', search);
  params.set('sort', sort);
  if (creatorId) params.set('creatorId', creatorId);
  if (featured !== undefined) params.set('featured', String(featured));
  return params;
}

/**
 * What a drawn page is given beside today's fields. Its type is written out:
 * this app has no null checks, so a bare `null` in what a load returns is
 * `any`, and one of these made the page's whole data `any` with it.
 */
interface Beside {
  /** Each part of a first page for somebody inside, on its way. */
  first: FirstReads | null;
  /** Today's lists, for the brand page (`todayBeside`). */
  today: Promise<Today | null> | null;
  visitor: VisitorExplore | null;
}
const NOTHING_BESIDE: Beside = { first: null, today: null, visitor: null };

/**
 * What today's fields hold where the look draws the page and nothing was read
 * for them. It says so (`notRead`): a page that finds it must draw today's
 * Explore after all opens the address afresh (`+page.ts`), and never shows it
 * empty. A whole document never says it, so that can only happen once.
 */
const NOT_ASKED = {
  ...NOTHING_BESIDE,
  content: { items: [] as BrowseContentItem[], total: 0 },
  journeys: [] as JourneyCardView[],
  categoryOptions: [] as Array<{ name: string; slug: string }>,
  topic: null as LinkedTopic | null,
  creator: null,
  filters: {
    q: '',
    type: '' as const,
    sort: 'newest' as const,
    category: '',
    creator: '',
    featured: false,
    page: 1,
  },
  limit: PAGE_LIMIT,
};

/**
 * Whether this page may stand in the studio's brand page, which opens the
 * real address in a frame and may try today's look on it: only for that are
 * today's lists read at all (`todayBeside`). A browser that does not say how
 * it opens a page may be doing that: an older one, and every one of them on an
 * address that is not https.
 */
const mayBeFramed = ({ headers }: Request) =>
  headers.get('sec-fetch-dest') !== 'document';

/**
 * The space, and whether they are inside it, where its look draws this page;
 * null for every other space.
 *
 * Nobody is asked here who they are. On a whole document the frame asks it for
 * the same request, and this waits for its answer. On a move only the browser
 * knows it, so `inside` is null for somebody signed in (`+page.ts` settles it):
 * the frame's four questions, asked again at every move, held up an answer
 * that has nothing in it.
 */
async function whereDrawn(event: Parameters<PageServerLoad>[0]) {
  if (!mayChooseLook(event.params.slug)) return null;
  const place = await readPlaceOrg(event);
  if (lookOf(place.org) !== 'drawn') return null;
  if (!place.user) return { ...place, inside: false };
  const inside = event.isDataRequest ? null : (await event.parent()).inside;
  return { ...place, inside };
}

/**
 * The topic a visitor's page was opened at, for what its head says. The rows
 * are the ones the visitor's own read has: a request asks for them once, and
 * that read has said so if they could not be had. The address is read
 * untracked, so a choice made on the page still never comes back here.
 */
async function openedAt(
  { url, untrack }: Parameters<PageServerLoad>[0],
  { api, org }: Place
): Promise<LinkedTopic | null> {
  const slug = untrack(() => url.searchParams.get('category'));
  if (!slug) return null;
  const rows = await api.content.getPublicCategories(org.id).catch(() => null);
  return linkedTopic(rows, slug);
}

export const load: PageServerLoad = async (event) => {
  const place = await whereDrawn(event);
  // Somebody signed in, on a move: inside, their page is made from the space's
  // own sets, which the browser holds; not inside, it asks for a visitor's.
  if (place && place.inside === null) {
    event.setHeaders(CACHE_HEADERS.PRIVATE);
    return { ...NOT_ASKED, notRead: true };
  }
  // On a whole document nothing is held yet: each part is on its way by
  // itself, and the page is sent without waiting for any.
  if (place?.inside) {
    event.setHeaders(CACHE_HEADERS.PRIVATE);
    return {
      ...NOT_ASKED,
      notRead: false,
      first: readForInside(place),
      today: mayBeFramed(event.request) ? todayBeside(event, place.org) : null,
    };
  }
  // Somebody who has not joined: all there is, once. A choice made on the page
  // never comes back here. Only a whole document has a head that is read, so
  // only there is the topic of its address looked up.
  if (place?.inside === false) {
    event.setHeaders(CACHE_HEADERS.PRIVATE);
    const visitor = await readForVisitor(place);
    const { topics } = visitor.shelves;
    return {
      ...NOT_ASKED,
      categoryOptions: topics.ok
        ? topics.value.map(({ name, slug }) => ({ name, slug }))
        : [],
      topic: event.isDataRequest ? null : await openedAt(event, place),
      notRead: event.isDataRequest,
      visitor,
    };
  }
  const { org } = await event.parent();
  return {
    ...NOTHING_BESIDE,
    notRead: false,
    ...(await readToday(event, org)),
  };
};

/**
 * Today's lists for a page that draws none of them, unless the brand page is
 * trying today's look on it: handed over on their way, so it neither waits for
 * them nor fails with them. Null when they could not be read, which `+page.ts`
 * says once it is known that today's page is the one to draw.
 */
function todayBeside(
  { url, locals, platform, cookies }: Asked,
  org: { id: string; slug: string }
): Promise<Today | null> {
  // The page has said how it is kept already.
  const setHeaders = () => {};
  return readToday({ url, locals, platform, cookies, setHeaders }, org).catch(
    (error: unknown) => {
      logReadFailure(
        "Explore: today's lists not read",
        { orgId: org.id },
        error
      );
      return null;
    }
  );
}

type Today = Awaited<ReturnType<typeof readToday>>;
type Asked = Pick<
  Parameters<PageServerLoad>[0],
  'url' | 'locals' | 'platform' | 'cookies'
>;

/** Today's page, as every other space draws it. The address is read before anything is waited for. */
async function readToday(
  {
    url,
    setHeaders,
    locals,
    platform,
    cookies,
  }: Asked & Pick<Parameters<PageServerLoad>[0], 'setHeaders'>,
  org: { id: string; slug: string }
) {
  const api = createServerApi(platform, cookies);

  // Extract and validate URL search params. `q` and `category` are bounded to
  // what BOTH branches' schemas accept, once, before either uses them
  // (Codex-osuqt): the signed-in sorts send them straight to the browse API,
  // whose 400 this load let through as a 500 with an error-level "contract
  // bug" log that any visitor could raise by editing a URL.
  const searchText = boundSearchParam(url.searchParams.get('q'));
  const q = searchText === '' ? undefined : searchText;
  const typeParam = url.searchParams.get('type');
  const sortParam = url.searchParams.get('sort');
  const pageParam = url.searchParams.get('page');
  // `?category=` carries a category SLUG, never a display name. A value that is
  // not a topic slug (topicSlugSchema: the slug charset, at most 120) names no
  // topic, so it is dropped rather than sent: a display name with a space or
  // `&` ("Sound & Vibration") used to 400 the page, and past browse's old cap
  // a long one was a 500. The category strip renders `categoryOptions` below,
  // which carries name+slug pairs, so the label the user reads and the value
  // the URL carries stay separate.
  const categoryParam = url.searchParams.get('category') ?? undefined;
  const category = topicSlugSchema.safeParse(categoryParam).success
    ? categoryParam
    : undefined;
  const creatorUsername = url.searchParams.get('creator') ?? undefined;
  const featuredParam = url.searchParams.get('featured');
  const featured = featuredParam === 'true' ? true : undefined;

  // Resolve creator username → userId + profile for the banner.
  // We reuse getPublicCreators (KV-cached upstream, returns up to 100 members) rather
  // than adding a username-specific endpoint. Typical orgs have <20 creators, so the
  // cost of the broader fetch is negligible and it keeps the backend surface small.
  let creator: {
    id: string;
    name: string;
    username: string | null;
    avatarUrl: string | null;
    bio: string | null;
    socialLinks: {
      website?: string;
      twitter?: string;
      youtube?: string;
      instagram?: string;
    } | null;
    role: string;
    contentCount: number;
  } | null = null;
  if (creatorUsername) {
    try {
      const creators = await api.org.getPublicCreators(
        org.slug,
        new URLSearchParams({ limit: '100' })
      );
      const match = creators?.items?.find(
        (c) => c.username === creatorUsername
      );
      if (match) {
        creator = {
          id: match.id,
          name: match.name,
          username: match.username,
          avatarUrl: match.avatarUrl,
          bio: match.bio,
          socialLinks: match.socialLinks,
          role: match.role,
          contentCount: match.contentCount,
        };
      }
    } catch (err) {
      // Degrade gracefully — unknown creator just means we don't render the banner
      // and don't filter the content (defensive: avoids an empty-grid dead-end).
      // Logged, so a broken creator filter is not mistaken for "no such creator".
      logReadFailure(
        'Explore creator filter not resolved',
        { orgId: org.id },
        err
      );
      creator = null;
    }
  }

  const contentType = VALID_TYPES.includes(
    typeParam as (typeof VALID_TYPES)[number]
  )
    ? (typeParam as (typeof VALID_TYPES)[number])
    : undefined;

  let sort = VALID_SORTS.includes(sortParam as (typeof VALID_SORTS)[number])
    ? (sortParam as (typeof VALID_SORTS)[number])
    : 'newest';

  // Downgrade auth-only sorts for unauthenticated users
  if (AUTH_ONLY_SORTS.has(sort) && !locals.user) {
    sort = 'newest';
  }

  // The authenticated browse endpoint (contentQuerySchema) has no `featured`
  // filter, so a popular/top-selling sort could not honour one — it silently
  // returned the whole catalogue while the URL and the chip both claimed
  // "Featured". Between the two intents the FILTER is the explicit ask, so the
  // sort yields: we fall through to the public branch, which does filter by
  // featured. `filters.sort` below returns the downgraded value, so the drawer
  // shows the sort that was actually applied rather than the one that wasn't.
  // Widening the browse schema + service is the real fix (cross-package).
  if (AUTH_ONLY_SORTS.has(sort) && featured) {
    sort = 'newest';
  }

  // Bounded to what the list schemas accept: a hand-edited `?page=1001` was a
  // content-api 400 that this load let through as a 500.
  const page = clampPageParam(pageParam);

  // ── Category strip options ────────────────────────────────────────
  // The org's TAXONOMY, deliberately NOT scraped from the loaded items. Three
  // defects came from deriving the strip from `item.category`:
  //   1. `content.category` is a legacy free-text DISPLAY NAME, while both
  //      filter paths match `categories.slug`. Writing the display name to
  //      `?category=` returned zero results for every single-word category and
  //      a full HTTP 400 error page for every one containing a space or `&`,
  //      since `publicContentArgsSchema.category` only accepts the slug
  //      charset `^[\p{L}\p{N}-]+$`.
  //   2. `items` is server-filtered BY category, so options derived from it
  //      collapsed to just the active one on selection — moving from Ceremony
  //      to Healing cost a round trip through "All".
  //   3. Options only reflected the 12 items on the current page, so any
  //      multi-page org under-reported its own taxonomy.
  // `getPublicCategories` is the authority: org-scoped, KV-cached under
  // CATEGORIES(orgId), ordered by the curator's `sortOrder`, restricted to
  // categories with ≥1 published item, and it carries the name+slug pair the
  // strip needs to LABEL with a name while WRITING a slug.
  //
  // Kicked off HERE, awaited at the bottom, so its round trip overlaps the
  // content fetch instead of adding a serial hop to a public page's critical
  // path. `.catch()` is attached AT CREATION, not only at the await: an awaited
  // rejection would otherwise be in flight, unhandled, for the whole duration of
  // the content fetch. A taxonomy failure degrades to no strip and can never
  // fail the page — the content read owns that.
  const topicsPromise = api.content
    .getPublicCategories(org.id)
    .then((rows) => rows ?? [])
    .catch((err) => {
      logReadFailure('Explore topics not loaded', { orgId: org.id }, err);
      return [];
    });

  // Fork API call: authenticated endpoint for popularity/sales sort, public otherwise
  // Both reads send the same catalogue item (a public-list item carries its
  // topic slugs as well), so the page's cast to its own item type is checked.
  let contentResult: {
    items?: BrowseContentItem[];
    pagination?: { total?: number };
  } | null = null;
  if (AUTH_ONLY_SORTS.has(sort) && locals.user) {
    setHeaders(CACHE_HEADERS.PRIVATE);

    // Cache sort-based browse queries (no search, no creator filter) — popularity
    // shifts slowly (3min TTL). Search + creator-filtered queries bypass cache: they
    // have too many variants, so caching would just pollute KV.
    //
    // Cache uses id=COLLECTION_ORG_CONTENT(orgId) so auth sorts share the
    // same version key as the public list. One publish-side
    // cache.invalidate(COLLECTION_ORG_CONTENT(orgId)) stales every cached
    // auth-sort combo atomically. `type` carries the per-combo differentiator.
    const shouldCache = !q && !creator && platform?.env?.CACHE_KV;
    if (shouldCache) {
      // `waitUntil` is what makes the cache-aside WRITE survive (Codex-e32xz):
      // `cache.get` does not await its data-slot put, and the Workers runtime
      // cancels un-awaited work as soon as the response is returned. Optional
      // because `platform.context` is absent under `vite dev`.
      const cache = new VersionedCache({
        kv: platform.env.CACHE_KV as KVNamespace,
        waitUntil: platform.context
          ? (promise: Promise<unknown>) => platform.context.waitUntil(promise)
          : undefined,
        obs: logger,
      });
      // Every param that varies the RESULT must vary the key, or two filter
      // combinations read each other's cached payload. `v4` is the item shape:
      // bump it whenever the browse list CHANGES SHAPE, or slots the old code
      // wrote keep serving removed fields, or lack a field a reader needs,
      // until their TTL (v2, Codex-osuqt: no
      // body, no creator email; v3, Codex-1bdx0: the public list's media item
      // and org, no longer the whole media_items and organizations rows, and no
      // purchaseCount, owner 2026-10-26; v4, Codex-2hxff.91: `isTierGated` and
      // `includedInTierIds`, which the badge and "Included" read, and closed
      // items left out). The browse select (the shared
      // PUBLIC_*_COLUMNS and CATALOGUE_CONTENT_COLUMNS in @codex/content) and
      // content-api's item builder both shape this payload.
      // The category is a `:cat:` suffix only when set, as in public-cache.ts.
      // An `all` placeholder let `?category=all` (a filter that matches
      // nothing) share the unfiltered slot, so one signed-in visitor blanked
      // that sort's grid for every viewer until the TTL.
      const categoryKey = category ? `:cat:${category}` : '';
      const dataType = `content:auth:v4:${sort}:${contentType ?? 'all'}:${page}${categoryKey}`;
      contentResult = await cache.get(
        CacheType.COLLECTION_ORG_CONTENT(org.id),
        dataType,
        () =>
          fetchAuthContent(
            api,
            org.id,
            sort,
            q,
            contentType,
            category,
            page,
            creator?.id
          ),
        { ttl: 180 }
      );
      // A constant label, never the key: the key carries a visitor-chosen
      // topic and page, and one stats series per combination is unbounded.
      logCacheStats(cache, logger, { cacheType: 'explore:auth-sort' });
    } else {
      contentResult = await fetchAuthContent(
        api,
        org.id,
        sort,
        q,
        contentType,
        category,
        page,
        creator?.id
      );
    }
  } else {
    contentResult = await api.content.getPublicContent(
      publicList({
        orgId: org.id,
        search: q,
        contentType,
        category,
        sort,
        page,
        creatorId: creator?.id,
        featured,
      })
    );
    // Auth-varying HTML (the org layout injects `user`), so this must not be
    // shared-cached: shared caches key by URL, NOT by Cookie, and would serve
    // the anonymous copy to signed-in users. The list DATA is still KV-cached
    // in content-api (and above), so PRIVATE costs an SSR render, not a query.
    // See docs/caching-strategy.md §HTTP/CDN caching.
    setHeaders(CACHE_HEADERS.PRIVATE);
  }

  // Journeys rail (SPEC §8.5) — the org's PUBLISHED courses as public discovery
  // cards. A SEPARATE public read from the content grid: it's SEO-relevant on
  // this public page so it's awaited, but resilient — a failure degrades to an
  // empty rail and NEVER interferes with the content-path cache headers above
  // (which own the poisoning guard). Runs AFTER the content fetch/setHeaders, so
  // it cannot reorder or gate them.
  // The Portals page's own list: each card says its stages and practices.
  let journeys: JourneyCardView[] = [];
  try {
    journeys =
      (await api.access.listPublishedJourneys(org.id, {
        limit: PORTALS_PAGE_LIMIT,
      })) ?? [];
  } catch (err) {
    logReadFailure('Explore journeys rail not loaded', { orgId: org.id }, err);
    journeys = [];
  }

  // Awaited (not streamed) because the strip is page structure and the active
  // chip's label resolves from it — a streamed strip would pop in after first
  // paint and briefly render the slug instead of the name. The round trip was
  // already started above, so this await costs only whatever is left of it.
  const topics = await topicsPromise;
  const categoryOptions = topics.map(({ name, slug }) => ({ name, slug }));
  // The one that is chosen, in its own words. None for a topic that is not there.
  const topic = linkedTopic(topics, category);

  return {
    content: {
      items: contentResult?.items ?? [],
      total: contentResult?.pagination?.total ?? 0,
    },
    journeys,
    categoryOptions,
    topic,
    creator,
    filters: {
      q: q ?? '',
      type: contentType ?? '',
      sort,
      category: category ?? '',
      creator: creator?.username ?? '',
      featured: featured === true,
      page,
    },
    limit: PAGE_LIMIT,
  };
}
