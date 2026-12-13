/**
 * Watch, Listen and Read (Org Home epic 6, Codex-4mxee.6.1; prototype H,
 * kit/topics.js `paneBody`, round 5c): one kind as a shelf per topic, in the
 * curator's order, each shelf twelve at most; See all opens the topic as a
 * grid, twenty-four at a time. Under six pieces the kind is one grid and there
 * is nothing to filter.
 *
 * A pure function of the kind's pieces, the org's topics, the filters and the
 * topic picked, so every count on the page (the shelves', the topic list's,
 * the filters') comes from the one list the load read.
 */
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import {
  type FilterContext,
  type Filters,
  NO_FILTERS,
  type Piece,
  refine,
} from './filters';

/** The kinds' own addresses, and the content type each shows. */
export const KIND_ROUTES = {
  watch: 'video',
  listen: 'audio',
  read: 'written',
} as const;
export type KindRoute = keyof typeof KIND_ROUTES;
export const KIND_ROUTE_LIST = Object.keys(KIND_ROUTES) as KindRoute[];

export function isKindRoute(
  value: string | null | undefined
): value is KindRoute {
  return (KIND_ROUTE_LIST as readonly string[]).includes(value ?? '');
}

/** A shelf holds twelve at most. */
export const SHELF_CAP = 12;
/** A topic's grid shows twenty-four at a time. */
export const GRID_PAGE = 24;
/** Under six pieces there is nothing to sort: one grid. */
export const FEW = 6;
/**
 * The address's `?topic=` for what no topic holds (its See all). Not a slug:
 * a topic's slug is letters, numbers and hyphens (`topicSlugSchema`).
 */
export const LOOSE = '_';
/** Past twelve topics the panel's list goes two columns (round 5c). */
export const LONG_TOPIC_LIST = 12;

export interface TopicCount {
  topic: TopicItem;
  /** In it, with the filters on. */
  n: number;
  /** In it, of this kind, with no filter. */
  of: number;
}

export interface Shelf extends TopicCount {
  /** Its pieces with the filters on, in the chosen order (the whole list). */
  pieces: Piece[];
}

export type KindLayout =
  /** The kind has nothing published. */
  | { mode: 'empty' }
  /** Under six pieces: one grid, no filters. */
  | { mode: 'few'; pieces: Piece[] }
  /**
   * One topic's every piece (See all, or a kind in one topic), or every
   * piece when the org files none under a topic: a grid, a page at a time.
   */
  | {
      mode: 'grid';
      topic: TopicItem | null;
      /** A topic was picked from several: the way back to every shelf. */
      back: boolean;
      /** With the filters on, the whole list. */
      pieces: Piece[];
      /** Without them. */
      of: number;
      shown: Piece[];
      left: number;
    }
  /** A shelf per topic, then what no topic holds. */
  | { mode: 'shelves'; shelves: Shelf[]; loose: Piece[] };

/** Whether a piece is filed under a topic. */
const inTopic = (piece: Piece, slug: string) =>
  piece.categorySlugs.includes(slug);

/**
 * The kind's topics, in the curator's order: each with what the filters leave
 * in it and what it holds. A topic of the org's with nothing of this kind is
 * not listed (round 5c: the panel listed three with 0 films).
 */
export function topicCounts(
  pieces: readonly Piece[],
  topics: readonly TopicItem[],
  filters: Filters,
  ctx: FilterContext
): TopicCount[] {
  const refined = refine(pieces, filters, ctx);
  return topics
    .map((topic) => ({
      topic,
      n: refined.filter((piece) => inTopic(piece, topic.slug)).length,
      of: pieces.filter((piece) => inTopic(piece, topic.slug)).length,
    }))
    .filter((count) => count.of > 0);
}

export interface LayoutInput {
  pieces: readonly Piece[];
  topics: readonly TopicItem[];
  filters: Filters;
  ctx: FilterContext;
  /** The topic picked (See all, or a chip), by slug. */
  active: string | null;
  /** How many of a grid are shown (a page, then a page more). */
  show: number;
}

/** What the kind view draws. */
export function layoutOf(input: LayoutInput): KindLayout {
  const { pieces, topics, filters, ctx } = input;
  if (pieces.length === 0) return { mode: 'empty' };
  if (pieces.length < FEW)
    return { mode: 'few', pieces: refine(pieces, NO_FILTERS, ctx) };

  const counts = topicCounts(pieces, topics, filters, ctx);
  const refined = refine(pieces, filters, ctx);
  const slugs = new Set(counts.map((count) => count.topic.slug));
  const isLoose = (piece: Piece) =>
    !piece.categorySlugs.some((slug) => slugs.has(slug));
  const picked =
    counts.find((count) => count.topic.slug === input.active) ?? null;
  // A kind wholly in one topic is that topic (nothing to choose between).
  const only = counts.length === 1 && !pieces.some(isLoose) ? counts[0] : null;
  const active = picked ?? only ?? null;

  const grid = (
    topic: TopicItem | null,
    all: Piece[],
    of: number,
    back: boolean
  ) => {
    const shown = all.slice(0, Math.max(GRID_PAGE, input.show));
    return {
      mode: 'grid' as const,
      topic,
      back,
      pieces: all,
      of,
      shown,
      left: all.length - shown.length,
    };
  };

  if (input.active === LOOSE && counts.length > 0) {
    return grid(
      null,
      refined.filter(isLoose),
      pieces.filter(isLoose).length,
      true
    );
  }

  if (active) {
    return grid(
      active.topic,
      refined.filter((piece) => inTopic(piece, active.topic.slug)),
      active.of,
      active !== only
    );
  }
  // No topic holds any of it: every piece, one grid.
  if (counts.length === 0) return grid(null, refined, pieces.length, false);

  const shelves = counts
    .map((count) => ({
      ...count,
      pieces: refined.filter((piece) => inTopic(piece, count.topic.slug)),
    }))
    .filter((shelf) => shelf.pieces.length > 0);
  const loose = refined.filter(isLoose);
  return { mode: 'shelves', shelves, loose };
}

/** A shelf's cards: twelve at most. */
export const shelfCards = (pieces: readonly Piece[]): Piece[] =>
  pieces.slice(0, SHELF_CAP);

/** The next page of a grid: twenty-four more, or what is left. */
export const nextPage = (left: number): number => Math.min(GRID_PAGE, left);
