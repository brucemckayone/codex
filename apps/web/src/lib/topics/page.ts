/**
 * A topic's own page (Org Home epic 6, Codex-4mxee.6.2; prototype H,
 * kit/topic.js, rounds T1 and T2, decided 2026-11-29): its words over its
 * cover, its portals, the org's picks in it, what is new in it, who makes
 * it, then everything in it with Browse's filters, then the other topics.
 *
 * Nothing twice: each part leaves out what a part above it shows, except
 * Everything, which is the whole index. Pure functions of what the load read,
 * so the parts, their order and every count are tested without a page.
 */
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import {
  type FilterContext,
  type Filters,
  type Piece,
  type PieceType,
  refine,
  whoOf,
} from '$lib/kinds/filters';
import type { EnrolledJourneyCard, JourneyCardView } from '$lib/page-builder';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';

/** One of the org's people, as a maker's face draws them. */
export interface TopicPerson {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
}

/** What a topic's page draws (from the org's sets since part 10.10, `$lib/org-copy/views/topic`). */
export interface TopicPageData {
  topic: TopicItem;
  /** Every topic of the org's, in the curator's order (Other topics). */
  topics: TopicItem[];
  /** Its pieces; a failed read is never an empty topic. */
  read:
    | { ok: true; pieces: Piece[]; total: number; capped: boolean }
    | { ok: false };
  /**
   * The org's first 24 portals (Go deeper picks this topic's): held, or on
   * their way. A first page streams them (the owner, 2026-12-17: a topic's
   * frame data stays at 24 kB); on a move the copy holds them. On their way,
   * `undefined` is "never came" (a late failure): Go deeper keeps its box.
   */
  portals: readonly TopicPortal[] | Promise<readonly TopicPortal[] | undefined>;
  /** How many of those are filed under it: Go deeper's box and the facts' count before they land. */
  portalCount: number;
  people: TopicPerson[];
  access: ForYouRead<ForYouAccess>;
  /**
   * This person's pieces under way in this topic: the top's Carry on. Held,
   * or on their way: a first page streams this person's own rows (the
   * owner, 2026-12-17: "Stream it too"). `undefined` is "never came".
   */
  underWay:
    | ForYouRead<ContinueWatchingItem[]>
    | Promise<ForYouRead<ContinueWatchingItem[]> | undefined>;
  /** While they are on their way, the ids of what is under way here: Carry on's box now. */
  underWayIds: readonly string[];
  /** The portals this person is in: Go deeper's "You are in it". Held, or on their way with the portals. */
  yours:
    | ForYouRead<EnrolledJourneyCard[]>
    | Promise<ForYouRead<EnrolledJourneyCard[]> | undefined>;
}

/** A topic of more than eight has a New part; in a small one Everything is that. */
export const SMALL_TOPIC = 8;
/** New in it: four. */
export const NEW_IN = 4;
/** Everything: twenty-four at a time. */
export const EVERYTHING_PAGE = 24;
/** Who makes it: eight tiles, then "All N makers". */
export const MAKER_CAP = 8;
/** A blurb past this many letters folds on a phone (More opens it in place). */
export const LONG_BLURB = 140;

export const PIECE_TYPES: readonly PieceType[] = ['video', 'audio', 'written'];

/** How many of each kind: the masthead's facts and Everything's kind chips. */
export function mixOf(pieces: readonly Piece[]): Record<PieceType, number> {
  const mix: Record<PieceType, number> = { video: 0, audio: 0, written: 0 };
  for (const piece of pieces) mix[piece.contentType] += 1;
  return mix;
}

/**
 * The masthead's ONE next thing (T1): carry on what is under way here
 * (prototype H's top band), else start here, else what opens it.
 */
export type NextThing =
  | {
      how: 'carry';
      item: ContinueWatchingItem;
      /** The next piece under way here: "Also under way". */
      also: ContinueWatchingItem | null;
    }
  /**
   * Carry on while its rows are on their way: its box, from the ids of what
   * is under way here, each as the topic lists it (null for one it does
   * not), so the top keeps its shape as they land. One, or two ("Also").
   */
  | { how: 'waiting'; pieces: readonly (Piece | null)[] }
  | { how: 'start'; piece: Piece }
  | { how: 'member'; count: number; all: boolean }
  | { how: 'buy'; piece: Piece };

/**
 * Start with its shortest piece open to you; else, if a membership opens
 * some, say so; else its cheapest piece to buy. With the access unread,
 * nothing: the masthead never guesses.
 */
export function nextThing(
  pieces: readonly Piece[],
  access: ForYouRead<ForYouAccess>
): NextThing | null {
  if (!access.ok || pieces.length === 0) return null;
  const who = (piece: Piece) => whoOf(piece, access.value);
  const length = (piece: Piece) =>
    piece.durationSeconds ?? Number.POSITIVE_INFINITY;
  const open = pieces.filter((piece) => who(piece) === 'open');
  if (open.length > 0) {
    const shortest = open.reduce((best, piece) =>
      length(piece) < length(best) ? piece : best
    );
    return { how: 'start', piece: shortest };
  }
  const members = pieces.filter((piece) => who(piece) === 'member');
  if (members.length > 0) {
    return {
      how: 'member',
      count: members.length,
      all: members.length === pieces.length,
    };
  }
  const forSale = pieces.filter((piece) => who(piece) === 'buy');
  if (forSale.length === 0) return null;
  const cheapest = forSale.reduce((best, piece) =>
    (piece.priceCents ?? 0) < (best.priceCents ?? 0) ? piece : best
  );
  return { how: 'buy', piece: cheapest };
}

/** A portal as the topic's page reads it: the wire carries its topics (3.4). */
export type TopicPortal = JourneyCardView & {
  categorySlugs?: readonly string[];
};

/**
 * Its portals: those filed under it, the org's featured one big (the
 * platform pairs no portal with a topic, so the featured one leads), the
 * others as small rows under it.
 */
export function portalsIn(
  portals: readonly TopicPortal[],
  slug: string,
  /** The pages of the portals you are in: one of them leads (H's Go deeper). */
  yours: ReadonlySet<string> = new Set()
): { lead: TopicPortal | null; rest: TopicPortal[] } {
  const inIt = portals.filter((portal) => portal.categorySlugs?.includes(slug));
  const lead =
    inIt.find((portal) => yours.has(portal.pageId)) ??
    inIt.find((portal) => portal.featured) ??
    inIt[0] ??
    null;
  return { lead, rest: inIt.filter((portal) => portal !== lead) };
}

export interface Maker {
  id: string;
  name: string;
  /** Pieces of theirs in the topic. */
  count: number;
  avatarUrl: string | null;
  username: string | null;
}

/** Who makes it: the people behind its pieces, most first. */
export function makersOf(
  pieces: readonly Piece[],
  people: readonly {
    id: string;
    name: string;
    username: string | null;
    avatarUrl: string | null;
  }[]
): Maker[] {
  const byId = new Map<string, Maker>();
  for (const piece of pieces) {
    if (!piece.creator.id) continue;
    const known = byId.get(piece.creator.id);
    if (known) {
      known.count += 1;
      continue;
    }
    const person = people.find((p) => p.id === piece.creator.id);
    byId.set(piece.creator.id, {
      id: piece.creator.id,
      name: person?.name ?? piece.creator.name ?? '',
      count: 1,
      avatarUrl: person?.avatarUrl ?? null,
      username: person?.username ?? null,
    });
  }
  return [...byId.values()]
    .filter((maker) => maker.name.trim() !== '')
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Everything's own facets, beside Browse's filters. */
export interface EverythingFacets {
  kind: PieceType | null;
  /** A maker's id: only their work. */
  by: string | null;
}

export interface Everything {
  /** With every facet and filter on, in the chosen order. */
  pieces: Piece[];
  shown: Piece[];
  left: number;
  /** Each kind's count with the other facets on (the kind chips). */
  kinds: { kind: PieceType | null; count: number }[];
  /** The list Browse's filters choose among: the kind and maker applied. */
  scope: Piece[];
  /** The filters' context: a chosen kind's lengths, else a mixed list's. */
  ctx: FilterContext;
}

export function everything(
  pieces: readonly Piece[],
  facets: EverythingFacets,
  filters: Filters,
  access: ForYouRead<ForYouAccess>,
  show: number
): Everything {
  const ctx: FilterContext = { access, split: facets.kind ?? 'all' };
  const byMaker = facets.by
    ? pieces.filter((piece) => piece.creator.id === facets.by)
    : [...pieces];
  const scope = facets.kind
    ? byMaker.filter((piece) => piece.contentType === facets.kind)
    : byMaker;
  const refined = refine(scope, filters, ctx);
  const shown = refined.slice(0, Math.max(EVERYTHING_PAGE, show));
  const present = PIECE_TYPES.filter((kind) =>
    pieces.some((piece) => piece.contentType === kind)
  );
  const kinds =
    present.length > 1
      ? [
          {
            kind: null,
            count: refine(byMaker, filters, { ...ctx, split: 'all' }).length,
          },
          ...present.map((kind) => ({
            kind,
            count: refine(
              byMaker.filter((piece) => piece.contentType === kind),
              filters,
              { ...ctx, split: kind }
            ).length,
          })),
        ]
      : [];
  return {
    pieces: refined,
    shown,
    left: refined.length - shown.length,
    kinds,
    scope,
    ctx,
  };
}

/** The page's parts, in their order: what the jump bar names and the page draws. */
export type TopicPart =
  | 'top'
  | 'portals'
  | 'picked'
  | 'new'
  | 'makers'
  | 'all'
  | 'others';

export interface TopicParts {
  order: TopicPart[];
  next: NextThing | null;
  portals: { lead: TopicPortal | null; rest: TopicPortal[] };
  /** The leading portal as you are in it ("You are in it: 2 of 4"), or null. */
  yourLead: EnrolledJourneyCard | null;
  picked: Piece[];
  fresh: Piece[];
  makers: Maker[];
  others: TopicItem[];
}

/** Every part of the page, each leaving out what a part above it shows. */
export function partsOf(input: {
  topic: TopicItem;
  pieces: readonly Piece[];
  portals: readonly TopicPortal[];
  people: Parameters<typeof makersOf>[1];
  topics: readonly TopicItem[];
  access: ForYouRead<ForYouAccess>;
  /** This person's pieces under way in this topic, newest played first. */
  underWay?: ForYouRead<readonly ContinueWatchingItem[]>;
  /** Until those land, the ids of what is under way here: Carry on's box. */
  underWayIds?: readonly string[];
  /** The portals this person is in. */
  yours?: ForYouRead<readonly EnrolledJourneyCard[]>;
}): TopicParts {
  const { pieces } = input;
  const shown = new Set<string>();
  const fresh = (list: readonly Piece[], cap = list.length) => {
    const out = list.filter((piece) => !shown.has(piece.id)).slice(0, cap);
    for (const piece of out) shown.add(piece.id);
    return out;
  };
  const under = input.underWay?.ok ? input.underWay.value : [];
  const waiting = input.underWay?.ok ? [] : (input.underWayIds ?? []);
  const next: NextThing | null =
    under.length > 0
      ? { how: 'carry', item: under[0], also: under[1] ?? null }
      : waiting.length > 0
        ? {
            how: 'waiting',
            pieces: waiting.map(
              (id) => pieces.find((piece) => piece.id === id) ?? null
            ),
          }
        : nextThing(pieces, input.access);
  if (next?.how === 'carry') {
    shown.add(next.item.id);
    if (next.also) shown.add(next.also.id);
  } else if (next?.how === 'waiting') {
    for (const id of waiting) shown.add(id);
  } else if (next && next.how !== 'member') {
    shown.add(next.piece.id);
  }
  const yours = input.yours?.ok ? input.yours.value : [];
  const portals = portalsIn(
    input.portals,
    input.topic.slug,
    new Set(yours.map((card) => card.pageId))
  );
  const yourLead =
    yours.find((card) => card.pageId === portals.lead?.pageId) ?? null;
  const picked = fresh(pieces.filter((piece) => piece.featured));
  // Newest first: the list is read newest first.
  const fresher = pieces.length > SMALL_TOPIC ? fresh(pieces, NEW_IN) : [];
  const makers = makersOf(pieces, input.people);
  const others = input.topics.filter(
    (topic) => topic.slug !== input.topic.slug && topic.contentCount !== 0
  );
  const order: TopicPart[] = ['top'];
  if (portals.lead) order.push('portals');
  if (picked.length > 0) order.push('picked');
  if (fresher.length > 0) order.push('new');
  if (makers.length > 0) order.push('makers');
  order.push('all');
  if (others.length > 0) order.push('others');
  return {
    order,
    next,
    portals,
    yourLead,
    picked,
    fresh: fresher,
    makers,
    others,
  };
}

/** Everything's facets from the address (anything else reads as off). */
export function readFacets(params: URLSearchParams): EverythingFacets {
  const kind = params.get('kind');
  return {
    kind: PIECE_TYPES.find((type) => type === kind) ?? null,
    by: params.get('by') || null,
  };
}
