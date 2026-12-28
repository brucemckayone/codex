/**
 * The search screen (Org Home epic 7, Codex-4mxee.7.1; prototype H,
 * kit/search.js, rounds S1 to S3), as pure rules so they are tested without a
 * browser: where a search starts (the place you were and its filters, carried
 * in as chips), what its field says, how its words are matched and marked,
 * how its results are arranged (a best match, then the kinds, then what lies
 * outside your filters), the filters' counts, and the recent searches this
 * browser keeps.
 *
 * The results themselves come from the server's free-text search (the public
 * list's `search`, the portals' `q`), behind the query gate and floor
 * (`gateSearchQuery`). What it returns is narrowed here, so every count
 * follows the filters with no read of its own.
 */
import { gateSearchQuery } from '@codex/validation/pure';
import { portalTakesOf, takesLabel, takesOf } from '$lib/for-you/takes';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import {
  LEN,
  LENGTH_SPLIT,
  type Len,
  type Piece,
  type PieceType,
  readFilters,
  WHO,
  type Who,
} from '$lib/kinds/filters';
import { KIND_ROUTES, type KindRoute } from '$lib/kinds/view';
import type { JourneyCardView } from '$lib/page-builder';
import { formatDurationHuman } from '$lib/utils/format';
import * as m from '$paraglide/messages';

/** What a result is: a piece of one kind, or a portal. */
export type SearchKind = PieceType | 'portal';

/** The kinds, in the order their groups fall back to (H's KINDS). */
export const SEARCH_KINDS: readonly SearchKind[] = [
  'video',
  'audio',
  'written',
  'portal',
];

/**
 * Where a search looks: everything, or narrowed. Each narrowing shows as a
 * chip you can take off (`scopeChips`).
 */
export interface SearchScope {
  kind: SearchKind | null;
  /** A topic's slug. */
  topic: string | null;
  /** A maker's id. */
  maker: string | null;
  who: Who | null;
  len: Len | null;
  /** Only what is in your library. */
  lib: boolean;
}

export const NO_SCOPE: SearchScope = {
  kind: null,
  topic: null,
  maker: null,
  who: null,
  len: null,
  lib: false,
};

/** The facets of a scope, in the order its chips and filter groups take. */
export type ScopeFacet = keyof SearchScope;
export const SCOPE_FACETS: readonly ScopeFacet[] = [
  'lib',
  'kind',
  'topic',
  'maker',
  'who',
  'len',
];

/** How many narrowings are on. */
export function scopeCount(scope: SearchScope): number {
  return SCOPE_FACETS.filter((facet) =>
    facet === 'lib' ? scope.lib : scope[facet] !== null
  ).length;
}

export const scopeOn = (scope: SearchScope): boolean => scopeCount(scope) > 0;

/** The library's own kind filter's values (Your library, 7.2), as search reads them. */
const LIBRARY_KINDS: Record<string, SearchKind> = {
  video: 'video',
  audio: 'audio',
  written: 'written',
  portal: 'portal',
};

const TOPIC_PAGE = /^\/topics\/([^/]+)\/?$/;

const pickOf = <T extends string>(
  list: readonly T[],
  value: string | null
): T | null =>
  value !== null && (list as readonly string[]).includes(value)
    ? (value as T)
    : null;

/**
 * Where you were, as the scope a search starts on (H's `carried`): a kind
 * view's kind, its topic and its filters; a topic's page's topic; Your
 * library, and what you filtered it by. Anywhere else, everything.
 */
export function carriedScope(
  url: Pick<URL, 'pathname' | 'searchParams'>
): SearchScope {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const params = url.searchParams;
  const segment = path.slice(1);

  if (segment in KIND_ROUTES) {
    const filters = readFilters(params);
    return {
      ...NO_SCOPE,
      kind: KIND_ROUTES[segment as KindRoute],
      topic: params.get('topic') || null,
      who: filters.who,
      len: filters.len,
    };
  }

  const topicPage = TOPIC_PAGE.exec(path);
  if (topicPage?.[1]) {
    let slug: string | null = null;
    try {
      slug = decodeURIComponent(topicPage[1]);
    } catch {
      slug = null;
    }
    return { ...NO_SCOPE, topic: slug };
  }

  if (path === '/library') {
    return {
      ...NO_SCOPE,
      lib: true,
      kind: LIBRARY_KINDS[params.get('kind') ?? ''] ?? null,
      topic: params.get('topic') || null,
    };
  }

  return { ...NO_SCOPE };
}

/** The kind a place is (Watch is video): what wins a tie in the results. */
export function placeOf(pathname: string): SearchKind | null {
  const segment = pathname.replace(/\/+$/, '').slice(1);
  return segment in KIND_ROUTES ? KIND_ROUTES[segment as KindRoute] : null;
}

// ── Words ────────────────────────────────────────────────────────────────

/** Lower case, accents folded ("Morán" is "moran"). */
export function normalise(text: string | null | undefined): string {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

/** The words of a text, folded. */
export function wordsOf(text: string | null | undefined): string[] {
  return normalise(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Whether any word of the text starts with the token. */
const startsAWord = (text: string | null | undefined, token: string): boolean =>
  wordsOf(text).some((word) => word.startsWith(token));

/** Whether a word you typed starts a word of the title: a best match's test. */
export function titleFound(title: string, tokens: readonly string[]): boolean {
  return tokens.some((token) => startsAWord(title, token));
}

/** Whether every word you typed starts a word of the name (a topic, a maker). */
export function nameFound(name: string, tokens: readonly string[]): boolean {
  return tokens.length > 0 && tokens.every((token) => startsAWord(name, token));
}

export interface MarkedPart {
  text: string;
  mark: boolean;
}

/**
 * A text in parts, the matched start of each word marked (H's `mark`). It
 * walks the original letters, so an accent keeps its place: "mor" marks
 * "Mor" of "Morán".
 */
export function markParts(
  text: string,
  tokens: readonly string[]
): MarkedPart[] {
  if (!text) return [];
  if (tokens.length === 0) return [{ text, mark: false }];
  const parts: MarkedPart[] = [];
  const push = (part: string, mark: boolean) => {
    if (!part) return;
    const last = parts.at(-1);
    if (last && last.mark === mark) last.text += part;
    else parts.push({ text: part, mark });
  };
  for (const segment of text.match(
    /[\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]+/gu
  ) ?? []) {
    if (!/[\p{L}\p{N}]/u.test(segment)) {
      push(segment, false);
      continue;
    }
    const folded = normalise(segment);
    const token = tokens
      .filter((candidate) => folded.startsWith(candidate))
      .sort((a, b) => b.length - a.length)[0];
    if (!token) {
      push(segment, false);
      continue;
    }
    let cut = 0;
    let got = 0;
    for (const char of segment) {
      if (got >= token.length) break;
      got += normalise(char).length;
      cut += char.length;
    }
    push(segment.slice(0, cut), true);
    push(segment.slice(cut), false);
  }
  return parts;
}

// ── Results ──────────────────────────────────────────────────────────────

/** One thing search found: a piece, or a portal. */
export interface SearchHit {
  /** `piece:<id>` or `portal:<pageId>`. */
  key: string;
  kind: SearchKind;
  title: string;
  description: string | null;
  thumbnail: string | null;
  /** Seconds; null for a portal or a piece with none. */
  durationSeconds: number | null;
  maker: { id: string; name: string } | null;
  /** Topic slugs. */
  topics: string[];
  piece: Piece | null;
  portal: JourneyCardView | null;
}

/** A piece the public list returned, as a hit. */
export function pieceHit(piece: Piece, description: string | null): SearchHit {
  return {
    key: `piece:${piece.id}`,
    kind: piece.contentType,
    title: piece.title,
    description,
    thumbnail: piece.thumbnail,
    durationSeconds: piece.durationSeconds,
    maker:
      piece.creator.id && piece.creator.name
        ? { id: piece.creator.id, name: piece.creator.name }
        : null,
    topics: [...piece.categorySlugs],
    piece,
    portal: null,
  };
}

/** A portal the portals' read returned, as a hit. */
export function portalHit(portal: JourneyCardView): SearchHit {
  return {
    key: `portal:${portal.pageId}`,
    kind: 'portal',
    title: portal.title,
    description: portal.tagline,
    thumbnail: portal.coverImageUrl,
    durationSeconds: null,
    maker: null,
    topics: [],
    piece: null,
    portal,
  };
}

/**
 * How well a hit holds the words (H's `scoreOf`): every word you type must
 * start a word somewhere, the title counting most, then a topic or the maker,
 * then the description; the whole phrase at the title's start counts again;
 * a shorter title wins a hair. A portal the server found by a stage's or a
 * practice's name keeps a place at the foot (those names are not on its card).
 * 0: it does not hold the words.
 */
export function scoreOf(
  hit: SearchHit,
  tokens: readonly string[],
  topicName: (slug: string) => string | null
): number {
  const title = normalise(hit.title);
  const topics = hit.topics.map((slug) => topicName(slug) ?? '').join(' ');
  let total = 0;
  for (const token of tokens) {
    const best = startsAWord(hit.title, token)
      ? 6
      : startsAWord(topics, token) || startsAWord(hit.maker?.name, token)
        ? 3
        : startsAWord(hit.description, token)
          ? 1
          : 0;
    if (!best) return hit.kind === 'portal' ? 0.5 : 0;
    total += best;
  }
  const phrase = tokens.join(' ');
  if (phrase && title.startsWith(phrase)) total += 4;
  else if (phrase && title.includes(phrase)) total += 2;
  return total + 1 / (1 + title.length / 40);
}

/**
 * The hits the words found, best first (H's `rank`): what you came from wins
 * a tie (a boost smaller than any word in a title), then the newest.
 */
export function rankHits(
  hits: readonly SearchHit[],
  tokens: readonly string[],
  options: {
    place: SearchKind | null;
    topicName: (slug: string) => string | null;
  }
): SearchHit[] {
  const when = (hit: SearchHit) => {
    const at = hit.piece?.publishedAt
      ? Date.parse(hit.piece.publishedAt)
      : Number.NaN;
    return Number.isFinite(at) ? at : Number.NEGATIVE_INFINITY;
  };
  return hits
    .map((hit) => ({ hit, score: scoreOf(hit, tokens, options.topicName) }))
    .filter(({ score }) => score > 0)
    .map(({ hit, score }) => ({
      hit,
      score: score + (options.place && hit.kind === options.place ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score || when(b.hit) - when(a.hit))
    .map(({ hit }) => hit);
}

/** What the narrowing reads beside the hits. */
export interface ScopeContext {
  access: ForYouRead<ForYouAccess>;
  /** Content ids in your library (and your Saved). */
  library: ReadonlySet<string>;
  /** The portals you are in, by their page id. */
  yours: ReadonlySet<string>;
}

/** Who can play a hit, or null with the access unread. */
export function whoOfHit(hit: SearchHit, ctx: ScopeContext): Who | null {
  if (!ctx.access.ok) return null;
  const takes = hit.piece
    ? takesOf(hit.piece, ctx.access.value)
    : hit.portal
      ? portalTakesOf(hit.portal, ctx.access.value, ctx.yours)
      : null;
  if (!takes || takes.kind === 'unsaid') return null;
  if (takes.kind === 'open' || takes.kind === 'bought') return 'open';
  if (takes.kind === 'price') return 'buy';
  return 'member';
}

/** How long a hit is, split by its kind's two lengths (an article's are shorter). */
export function lenOfHit(hit: SearchHit, kind: SearchKind | null): Len | null {
  if (hit.durationSeconds == null || hit.kind === 'portal') return null;
  const split = LENGTH_SPLIT[kind && kind !== 'portal' ? kind : 'all'];
  const minutes = hit.durationSeconds / 60;
  if (minutes < split[0]) return 'short';
  if (minutes <= split[1]) return 'mid';
  return 'long';
}

const inLibrary = (hit: SearchHit, ctx: ScopeContext): boolean =>
  hit.piece
    ? ctx.library.has(hit.piece.id)
    : hit.portal
      ? ctx.yours.has(hit.portal.pageId)
      : false;

/** Whether a hit is within the scope, leaving one facet out (for its counts). */
export function passesScope(
  hit: SearchHit,
  scope: SearchScope,
  ctx: ScopeContext,
  skip?: ScopeFacet
): boolean {
  if (skip !== 'kind' && scope.kind && hit.kind !== scope.kind) return false;
  if (skip !== 'topic' && scope.topic && !hit.topics.includes(scope.topic))
    return false;
  if (skip !== 'maker' && scope.maker && hit.maker?.id !== scope.maker)
    return false;
  if (
    skip !== 'who' &&
    scope.who &&
    ctx.access.ok &&
    whoOfHit(hit, ctx) !== scope.who
  ) {
    return false;
  }
  if (skip !== 'len' && scope.len && lenOfHit(hit, scope.kind) !== scope.len)
    return false;
  if (skip !== 'lib' && scope.lib && !inLibrary(hit, ctx)) return false;
  return true;
}

export interface ResultGroup {
  kind: SearchKind;
  /** Everything of this kind within the scope (the best match too). */
  total: number;
  shown: SearchHit[];
  /** There are more than are shown: See all narrows to the kind. */
  more: boolean;
}

export interface ArrangedResults {
  /** Within the scope. */
  count: number;
  best: SearchHit | null;
  /** With no kind narrowed: the kinds, a few each. */
  groups: ResultGroup[];
  /** With a kind narrowed: the list itself, a page at a time. */
  list: { shown: SearchHit[]; total: number } | null;
  /** What the words found outside the scope. */
  outside: SearchHit[];
}

/** How many of each kind a group shows (H: three on a phone, four wider). */
export const GROUP_CAP = { narrow: 3, wide: 4 } as const;
/** A kind's list, a page at a time. */
export const LIST_PAGE = 24;

/**
 * The results, arranged (H's `resultsHtml`): the hits come in the server's
 * order of relevance. A best match when the first hit's title holds a word
 * you typed; then each kind, the place you came from first, then the kind
 * whose best hit ranks highest; or, with a kind narrowed, one list. What the
 * words found outside your filters is kept apart, to be counted, never hidden.
 */
export function arrangeResults(
  hits: readonly SearchHit[],
  scope: SearchScope,
  ctx: ScopeContext,
  options: {
    tokens: readonly string[];
    place: SearchKind | null;
    cap: number;
    listShown?: number;
  }
): ArrangedResults {
  const within = hits.filter((hit) => passesScope(hit, scope, ctx));
  const outside = scopeOn(scope)
    ? hits.filter((hit) => !passesScope(hit, scope, ctx))
    : [];
  const first = within[0];
  const best =
    first &&
    options.tokens.length > 0 &&
    titleFound(first.title, options.tokens)
      ? first
      : null;
  const rest = within.filter((hit) => hit !== best);

  if (scope.kind) {
    return {
      count: within.length,
      best,
      groups: [],
      list: {
        shown: rest.slice(0, options.listShown ?? LIST_PAGE),
        total: rest.length,
      },
      outside,
    };
  }

  const rankOf = (kind: SearchKind) => {
    const at = within.findIndex((hit) => hit.kind === kind);
    return at < 0 ? Number.POSITIVE_INFINITY : at;
  };
  const groups = SEARCH_KINDS.map((kind) => ({
    kind,
    list: rest.filter((hit) => hit.kind === kind),
  }))
    .filter(({ list }) => list.length > 0)
    .sort(
      (a, b) =>
        Number(b.kind === options.place) - Number(a.kind === options.place) ||
        rankOf(a.kind) - rankOf(b.kind) ||
        SEARCH_KINDS.indexOf(a.kind) - SEARCH_KINDS.indexOf(b.kind)
    )
    .map(({ kind, list }) => ({
      kind,
      total: within.filter((hit) => hit.kind === kind).length,
      shown: list.slice(0, options.cap),
      more: list.length > options.cap,
    }));

  return { count: within.length, best, groups, list: null, outside };
}

// ── A row's words ────────────────────────────────────────────────────────

/** What opens a result, said plainly (H's `tagOf`). */
export interface RowTag {
  text: string;
  /** Members or a price: it leads the line, behind a lock. Else quiet (Bought). */
  locked: boolean;
}

/** Open things say nothing, so the locked ones stand out. With the access unread, nothing. */
export function tagOf(hit: SearchHit, ctx: ScopeContext): RowTag | null {
  if (!ctx.access.ok) return null;
  const takes = hit.piece
    ? takesOf(hit.piece, ctx.access.value)
    : hit.portal
      ? portalTakesOf(hit.portal, ctx.access.value, ctx.yours)
      : null;
  if (!takes || takes.kind === 'open' || takes.kind === 'unsaid') return null;
  if (takes.kind === 'bought')
    return { text: m.content_price_purchased(), locked: false };
  return { text: takesLabel(takes) ?? '', locked: true };
}

const KIND_ONE: Record<SearchKind, () => string> = {
  video: m.search_kind_one_video,
  audio: m.search_kind_one_audio,
  written: m.search_kind_one_written,
  portal: m.search_kind_one_portal,
};

/** A length in H's words: "18 min", an article's "6 min read". */
function lengthOf(hit: SearchHit): string | null {
  if (!hit.durationSeconds) return null;
  if (hit.kind === 'written') {
    return m.card_meta_read_minutes({
      minutes: Math.max(1, Math.round(hit.durationSeconds / 60)),
    });
  }
  return formatDurationHuman(hit.durationSeconds) || null;
}

/**
 * The quiet line under a title (H's `metaOf`): what it is, how long, who
 * made it, and its topic only when the words found it there. A portal says
 * how many practices it holds.
 */
export function metaOf(
  hit: SearchHit,
  tokens: readonly string[],
  topicName: (slug: string) => string | null
): string[] {
  if (hit.portal) {
    const n = hit.portal.practiceCount;
    return [
      KIND_ONE.portal(),
      n === 1
        ? m.search_practices_one()
        : m.search_practices({ count: String(n) }),
    ];
  }
  const found = hit.topics
    .map((slug) => topicName(slug))
    .find(
      (name): name is string =>
        !!name && tokens.some((token) => startsAWord(name, token))
    );
  return [
    KIND_ONE[hit.kind](),
    lengthOf(hit),
    hit.maker?.name ?? null,
    found ?? null,
  ].filter((part): part is string => !!part);
}

// ── The filters ──────────────────────────────────────────────────────────

export interface FilterChoice<T> {
  value: T;
  count: number;
  pressed: boolean;
}

export interface SearchFilterGroups {
  /** "Every kind", with what it would leave. */
  everyKind: number;
  kind: FilterChoice<SearchKind>[];
  /** In your library, where you have one. */
  lib: FilterChoice<true> | null;
  topic: FilterChoice<string>[];
  who: FilterChoice<Who>[];
  len: FilterChoice<Len>[];
  maker: FilterChoice<{ id: string; name: string }>[];
}

/**
 * Who can play it, as choices (H's rule, round 5c): Open to me only when
 * something here is not open, each other state where some piece is in it, and
 * no group at all with fewer than two.
 */
export function whoChoicesOf(states: Iterable<Who | null>): Who[] {
  const has = new Set<Who>();
  for (const state of states) if (state) has.add(state);
  const choices = WHO.filter((value) =>
    value === 'open'
      ? [...has].some((state) => state !== 'open')
      : has.has(value)
  );
  return choices.length > 1 ? choices : [];
}

/**
 * The filters, each choice with the count it would leave with the others as
 * they are (round 5c's rule). A choice that leaves nothing is offered only
 * while it is on, so it can be taken off. Who can play it shows only where
 * there is a choice, and never with the access unread: its choices come from
 * `here`, everything in the place searched, so the group holds still while
 * you type (a choice the words leave empty shows its 0); without it, from the
 * hits.
 */
export function filterGroups(
  hits: readonly SearchHit[],
  scope: SearchScope,
  ctx: ScopeContext,
  topicOrder: readonly string[],
  here: readonly Who[] | null = null
): SearchFilterGroups {
  const count = (patch: Partial<SearchScope>, skip?: ScopeFacet) =>
    hits.filter((hit) => passesScope(hit, { ...scope, ...patch }, ctx, skip))
      .length;
  const keep = <T>(choice: FilterChoice<T>) =>
    choice.count > 0 || choice.pressed;

  const kind = SEARCH_KINDS.map((value) => ({
    value,
    count: count({ kind: value }),
    pressed: scope.kind === value,
  })).filter(keep);

  const lib =
    ctx.library.size > 0 || ctx.yours.size > 0
      ? {
          value: true as const,
          count: count({ lib: true }),
          pressed: scope.lib,
        }
      : null;

  const present = new Set(hits.flatMap((hit) => hit.topics));
  if (scope.topic) present.add(scope.topic);
  const topics = [
    ...topicOrder.filter((slug) => present.has(slug)),
    ...[...present].filter((slug) => !topicOrder.includes(slug)),
  ];
  const topic = topics
    .map((value) => ({
      value,
      count: count({ topic: value }),
      pressed: scope.topic === value,
    }))
    .filter(keep);

  const whoChoices = ctx.access.ok
    ? (here ?? whoChoicesOf(hits.map((hit) => whoOfHit(hit, ctx))))
    : [];
  const who = whoChoices.map((value) => ({
    value,
    count: count({ who: value }),
    pressed: scope.who === value,
  }));

  const lengths = hits.some((hit) => lenOfHit(hit, scope.kind) !== null);
  const len = lengths
    ? LEN.map((value) => ({
        value,
        count: count({ len: value }),
        pressed: scope.len === value,
      }))
    : [];

  const makers = new Map<string, { id: string; name: string }>();
  for (const hit of hits) if (hit.maker) makers.set(hit.maker.id, hit.maker);
  const maker = [...makers.values()]
    .map((value) => ({
      value,
      count: count({ maker: value.id }),
      pressed: scope.maker === value.id,
    }))
    .filter(keep);

  return {
    everyKind: count({ kind: null }, 'kind'),
    kind,
    lib,
    topic,
    who,
    len,
    maker,
  };
}

/** A facet's value set, or taken off when it was the one on. */
export function toggleScope<F extends ScopeFacet>(
  scope: SearchScope,
  facet: F,
  value: SearchScope[F]
): SearchScope {
  const next: SearchScope = { ...scope };
  if (facet === 'lib') next.lib = !scope.lib;
  else next[facet] = (scope[facet] === value ? null : value) as SearchScope[F];
  // A length is its kind's: one that no longer applies goes.
  if (facet === 'kind' && next.kind === 'portal') next.len = null;
  return next;
}

// ── Words on the screen ──────────────────────────────────────────────────

/** Names the scope's slugs and ids stand for. */
export interface ScopeNames {
  topic: (slug: string) => string | null;
  maker: (id: string) => string | null;
}

const KIND_PLURAL: Record<SearchKind, () => string> = {
  video: m.search_kind_videos,
  audio: m.search_kind_recordings,
  written: m.search_kind_articles,
  portal: m.search_kind_portals,
};

/** A kind's group heading: "Videos". */
export const kindName = (kind: SearchKind): string => KIND_PLURAL[kind]();

const WHO_WORD: Record<Who, () => string> = {
  open: m.kind_who_open,
  member: m.kind_who_member,
  buy: m.kind_who_buy,
};

/** Who can play it, in Watch's words. */
export const whoName = (who: Who): string => WHO_WORD[who]();

/** A length, in Watch's words, by the kind's two lengths. */
export function lenName(len: Len, kind: SearchKind | null): string {
  const [short, long] = LENGTH_SPLIT[kind && kind !== 'portal' ? kind : 'all'];
  if (len === 'short') return m.kind_len_short({ min: String(short) });
  if (len === 'mid')
    return m.kind_len_mid({ from: String(short), to: String(long) });
  return m.kind_len_long({ min: String(long) });
}

/** What the field says: where it looks (H's `placeholder`). */
export function placeholderOf(
  scope: SearchScope,
  names: ScopeNames,
  orgName: string
): string {
  const what = scope.kind ? kindName(scope.kind).toLowerCase() : null;
  const topic = scope.topic ? (names.topic(scope.topic) ?? null) : null;
  const maker = scope.maker ? (names.maker(scope.maker) ?? null) : null;
  if (scope.lib) {
    return what
      ? m.search_field_kind_in_library({ what })
      : m.search_field_library();
  }
  if (what && topic) return m.search_field_kind_in_topic({ what, topic });
  if (what) return m.search_field_kind({ what });
  if (topic) return m.search_field_topic({ topic });
  if (maker) return m.search_field_maker({ maker });
  return m.search_field_all({ org: orgName });
}

export interface ScopeChip {
  facet: ScopeFacet;
  label: string;
}

/** The scope as chips, each one tap from gone (H's `toks`). */
export function scopeChips(scope: SearchScope, names: ScopeNames): ScopeChip[] {
  const chips: ScopeChip[] = [];
  if (scope.lib) chips.push({ facet: 'lib', label: m.search_chip_library() });
  if (scope.kind)
    chips.push({
      facet: 'kind',
      label: m.search_chip_kind({ kind: kindName(scope.kind) }),
    });
  if (scope.topic)
    chips.push({
      facet: 'topic',
      label: names.topic(scope.topic) ?? scope.topic,
    });
  if (scope.maker) {
    chips.push({
      facet: 'maker',
      label: m.search_chip_maker({ maker: names.maker(scope.maker) ?? '' }),
    });
  }
  if (scope.who) chips.push({ facet: 'who', label: whoName(scope.who) });
  if (scope.len)
    chips.push({ facet: 'len', label: lenName(scope.len, scope.kind) });
  return chips;
}

/** The scope in a few words, for a recent search and the count: "in Videos · Ritual". */
export function scopeLabel(scope: SearchScope, names: ScopeNames): string {
  const bits = [
    scope.lib ? m.search_bit_library() : null,
    scope.kind ? kindName(scope.kind) : null,
    scope.topic ? (names.topic(scope.topic) ?? scope.topic) : null,
    scope.maker
      ? m.search_bit_maker({ maker: names.maker(scope.maker) ?? '' })
      : null,
    scope.who ? whoName(scope.who) : null,
    scope.len ? lenName(scope.len, scope.kind) : null,
  ].filter((bit): bit is string => !!bit);
  return bits.length > 0 ? m.search_in({ where: bits.join(' · ') }) : '';
}

// ── Recent searches: this browser only ───────────────────────────────────

/** localStorage key; also listed in `USER_SCOPED_LOCAL_KEYS`. */
export const RECENT_SEARCHES_KEY = 'codex-search-recent';
/** How many are kept, and how many show. */
export const RECENT_KEPT = 8;
export const RECENT_SHOWN = 6;

export interface RecentSearch {
  q: string;
  /** What it was searched in (a kind, a topic, your library). */
  scope: Pick<SearchScope, 'kind' | 'topic' | 'lib'>;
  /** "in Videos · Ritual", as it was said then. */
  label: string;
}

/**
 * The recent searches a value from storage holds: each one gated (a term the
 * floor refuses is never replayed), de-duplicated by its words, capped. A
 * value that is not a list, or an entry that is not a search, reads as none.
 */
export function readRecentSearches(raw: unknown): RecentSearch[] {
  if (!Array.isArray(raw)) return [];
  const out: RecentSearch[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const q = typeof record.q === 'string' ? gateSearchQuery(record.q) : null;
    if (!q || seen.has(normalise(q))) continue;
    const scope = (record.scope ?? {}) as Record<string, unknown>;
    seen.add(normalise(q));
    out.push({
      q,
      scope: {
        kind: pickOf(
          SEARCH_KINDS,
          typeof scope.kind === 'string' ? scope.kind : null
        ),
        topic:
          typeof scope.topic === 'string' && scope.topic ? scope.topic : null,
        lib: scope.lib === true,
      },
      label: typeof record.label === 'string' ? record.label : '',
    });
    if (out.length >= RECENT_KEPT) break;
  }
  return out;
}

/** A search remembered: first, once, the list capped. Below the floor, nothing changes. */
export function rememberSearch(
  list: readonly RecentSearch[],
  q: string,
  scope: SearchScope,
  label: string
): RecentSearch[] {
  const gated = gateSearchQuery(q);
  if (!gated) return [...list];
  const entry: RecentSearch = {
    q: gated,
    scope: { kind: scope.kind, topic: scope.topic, lib: scope.lib },
    label,
  };
  return [
    entry,
    ...list.filter((r) => normalise(r.q) !== normalise(gated)),
  ].slice(0, RECENT_KEPT);
}
