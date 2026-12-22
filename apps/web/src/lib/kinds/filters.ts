/**
 * Browse's filters (Org Home epic 6, Codex-4mxee.6.1; prototype H,
 * kit/topics.js round 5c, and kit/topic.js's Everything): who can play it,
 * how long it is, and the order. The kind views (Watch, Listen, Read) and a
 * topic's Everything share them.
 *
 * Every count a filter shows is read from the same list the shelves draw, so
 * the counts follow the filters with no read of their own: a choice's count
 * is what it would leave with the other filters as they are.
 *
 * Who can play it comes from what each card takes (`takesOf`, 5.4): with the
 * access unread a card never guesses, so the group is not offered and the
 * filter is not applied.
 */
import { takesOf } from '$lib/for-you/takes';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import { getDisplayThumbnail } from '$lib/utils/thumbnail';

/** The content types the public list reads (Explore's `type` values). */
export type PieceType = 'video' | 'audio' | 'written';

/**
 * One published piece, as the kind views and a topic's page keep it: what a
 * card, the filters and a topic's grouping read, and nothing else (the public
 * list's row carries the description, the org and more, for every one of up
 * to 300 pieces in the page's data).
 */
export interface Piece {
  id: string;
  slug: string | null;
  title: string;
  contentType: PieceType;
  thumbnail: string | null;
  durationSeconds: number | null;
  /** ISO; null for a row with none (it sorts last). */
  publishedAt: string | null;
  featured: boolean;
  categorySlugs: string[];
  /**
   * The org it is published in. ABSENT in an org's own catalogue (the frame's
   * sets, part 10.10): every piece there is the org's, and every reader
   * falls back to the page's org (`?? orgSlug`).
   */
  organizationSlug?: string | null;
  creator: { id: string; name: string | null };
  isFree?: boolean | null;
  isPurchasable?: boolean | null;
  priceCents?: number | null;
  isTierGated?: boolean | null;
  isFollowerGated?: boolean | null;
  isTeamOnly?: boolean | null;
  includedInTierIds?: readonly string[] | null;
}

/** Who can play it: open to me, for members, to buy. */
export type Who = 'open' | 'member' | 'buy';
/** How long: under, between, over the kind's two lengths. */
export type Len = 'short' | 'mid' | 'long';
/** The order: newest, oldest, shortest. */
export type Ord = 'new' | 'old' | 'short';

export interface Filters {
  who: Who | null;
  len: Len | null;
  ord: Ord;
}

export const NO_FILTERS: Filters = { who: null, len: null, ord: 'new' };

export const WHO: readonly Who[] = ['open', 'member', 'buy'];
export const LEN: readonly Len[] = ['short', 'mid', 'long'];
export const ORD: readonly Ord[] = ['new', 'old', 'short'];

/**
 * The two lengths, in minutes, that split a kind into short, mid and long.
 * They differ by kind: an essay of twenty minutes is long, a film of twenty
 * is not (round 5c). `all` is a topic's mixed list.
 */
export const LENGTH_SPLIT: Record<
  PieceType | 'all',
  readonly [number, number]
> = {
  video: [10, 30],
  audio: [10, 30],
  written: [6, 12],
  all: [10, 30],
};

/** What the filters read beside the pieces. */
export interface FilterContext {
  access: ForYouRead<ForYouAccess>;
  /** Whose lengths split the list: a kind's, or `all` on a topic's page. */
  split: PieceType | 'all';
}

/** Who can play this piece, for this person (from what its card says). */
export function whoOf(piece: Piece, access: ForYouAccess): Who {
  const takes = takesOf(piece, access);
  if (takes.kind === 'open' || takes.kind === 'bought') return 'open';
  if (takes.kind === 'price') return 'buy';
  return 'member';
}

/** How long it is, or null when its length is not known. */
export function lenOf(piece: Piece, split: FilterContext['split']): Len | null {
  if (piece.durationSeconds == null) return null;
  const minutes = piece.durationSeconds / 60;
  const [short, long] = LENGTH_SPLIT[split];
  if (minutes < short) return 'short';
  if (minutes <= long) return 'mid';
  return 'long';
}

type Facet = 'who' | 'len';

/** Whether a piece passes the filters, leaving one facet out (for its counts). */
export function passes(
  piece: Piece,
  filters: Filters,
  ctx: FilterContext,
  skip?: Facet
): boolean {
  if (skip !== 'who' && filters.who && ctx.access.ok) {
    if (whoOf(piece, ctx.access.value) !== filters.who) return false;
  }
  if (skip !== 'len' && filters.len) {
    if (lenOf(piece, ctx.split) !== filters.len) return false;
  }
  return true;
}

const time = (iso: string | null): number => {
  const t = iso ? Date.parse(iso) : Number.NaN;
  return Number.isFinite(t) ? t : Number.NEGATIVE_INFINITY;
};

/**
 * A tie on the date breaks by id, as the public list's does (publishedAt,
 * then id, Codex-4mxee.10.10): a uuid's lowercase text sorts as Postgres
 * sorts it. The org's sets' views break theirs the same way
 * (`$lib/org-copy/views/common`).
 */
const byId = (a: Piece, b: Piece): number =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

const ORDERS: Record<Ord, (a: Piece, b: Piece) => number> = {
  // Two pieces with no date: -Infinity less -Infinity is NaN, so the id.
  new: (a, b) => time(b.publishedAt) - time(a.publishedAt) || byId(a, b),
  old: (a, b) => {
    // A piece with no date sorts last both ways.
    const ta = time(a.publishedAt);
    const tb = time(b.publishedAt);
    if (ta === tb) return byId(a, b);
    if (ta === Number.NEGATIVE_INFINITY) return 1;
    if (tb === Number.NEGATIVE_INFINITY) return -1;
    return ta - tb;
  },
  short: (a, b) =>
    (a.durationSeconds ?? Number.POSITIVE_INFINITY) -
    (b.durationSeconds ?? Number.POSITIVE_INFINITY),
};

/** The pieces that pass the filters, in the chosen order (a copy). */
export function refine(
  pieces: readonly Piece[],
  filters: Filters,
  ctx: FilterContext
): Piece[] {
  return pieces
    .filter((piece) => passes(piece, filters, ctx))
    .sort(ORDERS[filters.ord]);
}

/** How many filters are on (an order other than Newest counts as one). */
export function filtersOn(filters: Filters): number {
  return (
    (filters.who ? 1 : 0) +
    (filters.len ? 1 : 0) +
    (filters.ord !== 'new' ? 1 : 0)
  );
}

export interface Choice<T> {
  value: T;
  /** What choosing it would leave, with the other filters as they are. */
  count: number;
}

/**
 * Who can play it: only where there is a choice (someone with everything
 * open gets no group), and never with the access unread.
 */
export function whoChoices(
  pieces: readonly Piece[],
  filters: Filters,
  ctx: FilterContext
): Choice<Who>[] {
  if (!ctx.access.ok) return [];
  const access = ctx.access.value;
  const present = WHO.filter((who) =>
    pieces.some((piece) => whoOf(piece, access) === who)
  );
  if (present.length < 2) return [];
  return present.map((who) => ({
    value: who,
    count: pieces.filter(
      (piece) =>
        whoOf(piece, access) === who && passes(piece, filters, ctx, 'who')
    ).length,
  }));
}

/** Length: only where a length is known (an article carries none). */
export function lenChoices(
  pieces: readonly Piece[],
  filters: Filters,
  ctx: FilterContext
): Choice<Len>[] {
  if (!pieces.some((piece) => piece.durationSeconds != null)) return [];
  return LEN.map((len) => ({
    value: len,
    count: pieces.filter(
      (piece) =>
        lenOf(piece, ctx.split) === len && passes(piece, filters, ctx, 'len')
    ).length,
  }));
}

/** The orders on offer: Shortest only where a length is known. */
export function ordChoices(pieces: readonly Piece[]): Ord[] {
  return pieces.some((piece) => piece.durationSeconds != null)
    ? [...ORD]
    : ORD.filter((ord) => ord !== 'short');
}

/** Open to me, the pinned row's toggle: offered where something is not open. */
export function openToggle(
  pieces: readonly Piece[],
  filters: Filters,
  ctx: FilterContext
): Choice<'open'> | null {
  if (!ctx.access.ok) return null;
  const access = ctx.access.value;
  if (pieces.every((piece) => whoOf(piece, access) === 'open')) return null;
  return {
    value: 'open',
    count: pieces.filter(
      (piece) =>
        whoOf(piece, access) === 'open' && passes(piece, filters, ctx, 'who')
    ).length,
  };
}

const pick = <T extends string>(
  options: readonly T[],
  raw: string | null
): T | null => options.find((option) => option === raw) ?? null;

/** The filters from the address (anything else reads as off). */
export function readFilters(params: URLSearchParams): Filters {
  return {
    who: pick(WHO, params.get('who')),
    len: pick(LEN, params.get('len')),
    ord: pick(ORD, params.get('ord')) ?? 'new',
  };
}

/** The address's patch for `filters` (`applyFilterPatch`; Newest is the default). */
export function filtersPatch(filters: Filters): Record<string, string | null> {
  return { who: filters.who, len: filters.len, ord: filters.ord };
}

/** The defaults the address leaves out. */
export const FILTER_DEFAULTS: Record<string, string> = { ord: 'new' };

/**
 * How long a piece is, in seconds: its media's length, else an article's
 * reading time (which the list read carries, Codex-4mxee.5); null unknown.
 */
export function pieceLength(row: {
  mediaItem?: { durationSeconds: number | null } | null;
  readingSeconds?: number | null;
}): number | null {
  return row.mediaItem?.durationSeconds ?? row.readingSeconds ?? null;
}

/** A piece as the page keeps it, from the public list's row. */
export function pieceOf(row: {
  id: string;
  slug?: string | null;
  title: string;
  contentType: PieceType;
  thumbnailUrl?: string | null;
  mediaItem?: {
    durationSeconds: number | null;
    thumbnailUrl: string | null;
  } | null;
  publishedAt?: Date | string | null;
  featured?: boolean | null;
  categorySlugs?: readonly string[] | null;
  organization?: { slug: string } | null;
  creator?: { id: string; name: string | null } | null;
  creatorId?: string | null;
  isFree?: boolean | null;
  isPurchasable?: boolean | null;
  priceCents?: number | null;
  isTierGated?: boolean | null;
  isFollowerGated?: boolean | null;
  isTeamOnly?: boolean | null;
  includedInTierIds?: readonly string[] | null;
  readingSeconds?: number | null;
}): Piece {
  const at = row.publishedAt ? Date.parse(String(row.publishedAt)) : Number.NaN;
  return {
    id: row.id,
    slug: row.slug ?? null,
    title: row.title,
    contentType: row.contentType,
    thumbnail: getDisplayThumbnail(row),
    durationSeconds: pieceLength(row),
    publishedAt: Number.isFinite(at) ? new Date(at).toISOString() : null,
    featured: row.featured === true,
    categorySlugs: [...(row.categorySlugs ?? [])],
    organizationSlug: row.organization?.slug ?? null,
    creator: {
      id: row.creator?.id ?? row.creatorId ?? '',
      name: row.creator?.name ?? null,
    },
    isFree: row.isFree ?? null,
    isPurchasable: row.isPurchasable ?? null,
    priceCents: row.priceCents ?? null,
    isTierGated: row.isTierGated ?? null,
    isFollowerGated: row.isFollowerGated ?? null,
    isTeamOnly: row.isTeamOnly ?? null,
    includedInTierIds: row.includedInTierIds ? [...row.includedInTierIds] : [],
  };
}
