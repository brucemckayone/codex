/**
 * What is chosen on Explore, on one of its kinds, or in a topic, and its
 * address. A choice is an ordinary link and everything chosen is in the
 * address, so Back takes the last one off and a list can be sent to somebody.
 *
 * The kind is a place of its own (`/watch`), everything else a question after
 * it. The words in it are the app's (`$lib/kinds/filters`: who, len, ord), so
 * a link kept from the other look shows the same pieces. Pure.
 */
import { takesOf } from '$lib/for-you/takes';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import {
  LEN,
  type Len,
  lenOf,
  NO_FILTERS,
  type Piece,
  type PieceType,
  refine,
} from '$lib/kinds/filters';
import { KIND_ROUTE_LIST, KIND_ROUTES, LOOSE } from '$lib/kinds/view';

/** The ways a piece is had: open to them, with a membership, to keep. */
export const WAYS = ['open', 'member', 'buy'] as const;
export type Way = (typeof WAYS)[number];
export const ORDERS = ['new', 'old', 'short', 'az'] as const;
export type Order = (typeof ORDERS)[number];

export interface Chosen {
  kind: PieceType | null;
  /** A topic's slug; `LOOSE` for what no topic holds. */
  topic: string | null;
  who: Way | null;
  len: Len | null;
  /** A maker's id. */
  by: string | null;
  /** Only what the space picked. */
  pick: boolean;
  ord: Order;
  /** Every topic, as a list. */
  topics: boolean;
}

export const NOTHING: Chosen = {
  kind: null,
  topic: null,
  who: null,
  len: null,
  by: null,
  pick: false,
  ord: 'new',
  topics: false,
};

/** What narrows a list. The kind is a place, and the order leaves nothing out. */
const NARROWS = ['pick', 'topic', 'who', 'len', 'by'] as const;
export type Narrow = (typeof NARROWS)[number];

const one = <T extends string>(options: readonly T[], raw: string | null) =>
  options.find((option) => option === raw) ?? null;

const KINDS = Object.values(KIND_ROUTES);

/** From the address; anything it does not know reads as not chosen. */
export function readChosen(
  params: URLSearchParams,
  /** The kind whose place this is. A topic's own page has it in the question. */
  place?: PieceType | null
): Chosen {
  return {
    kind: place === undefined ? one(KINDS, params.get('kind')) : place,
    topic: params.get('topic') || null,
    who: one(WAYS, params.get('who')),
    len: one(LEN, params.get('len')),
    by: params.get('by') || null,
    pick: params.get('pick') === '1',
    ord: one(ORDERS, params.get('ord')) ?? 'new',
    topics: params.get('topics') === '1',
  };
}

const placeOf = (kind: PieceType | null): string =>
  `/${KIND_ROUTE_LIST.find((route) => KIND_ROUTES[route] === kind) ?? 'explore'}`;

/** The address of a set of choices: Explore's, or in a topic's own page. */
export function addressOf(chosen: Chosen, inTopic?: string): string {
  const query = new URLSearchParams();
  if (inTopic !== undefined && chosen.kind) query.set('kind', chosen.kind);
  if (inTopic === undefined && chosen.topic) query.set('topic', chosen.topic);
  if (chosen.who) query.set('who', chosen.who);
  if (chosen.len) query.set('len', chosen.len);
  if (chosen.by) query.set('by', chosen.by);
  if (chosen.pick) query.set('pick', '1');
  if (chosen.ord !== 'new') query.set('ord', chosen.ord);
  if (chosen.topics) query.set('topics', '1');
  const path =
    inTopic === undefined
      ? placeOf(chosen.kind)
      : `/topics/${encodeURIComponent(inTopic)}`;
  return query.size > 0 ? `${path}?${query}` : path;
}

/** The same with everything that narrows it taken off. */
export const widened = (chosen: Chosen): Chosen => ({
  ...NOTHING,
  kind: chosen.kind,
  ord: chosen.ord,
});

/** What narrows the list now, in the order it is said. */
export const narrowedBy = (chosen: Chosen): Narrow[] =>
  NARROWS.filter((name) => !!chosen[name]);

/** Whether Explore shows a list, and not its rows. */
export const isList = (chosen: Chosen): boolean =>
  !!chosen.kind || narrowedBy(chosen).length > 0 || chosen.ord !== 'new';

/** What the choices are made against. */
export interface Ground {
  access: ForYouRead<ForYouAccess>;
  /** The space's own topics: what none of them holds is loose. */
  topics: readonly { slug: string }[];
}

const onAPlan = (piece: Piece) =>
  piece.isTierGated === true && (piece.includedInTierIds ?? []).length > 0;

/**
 * How this person can have it. A piece that is in a membership and also sold
 * is had both ways, and is found under both.
 */
export function waysOf(piece: Piece, access: ForYouAccess): Way[] {
  const { kind } = takesOf(piece, access);
  if (kind === 'open' || kind === 'bought') return ['open'];
  if (kind !== 'price') return ['member'];
  return onAPlan(piece) ? ['member', 'buy'] : ['buy'];
}

export const isLoose = (piece: Piece, topics: Ground['topics']): boolean =>
  !topics.some((topic) => piece.categorySlugs.includes(topic.slug));

/**
 * Whether a piece stays, with one of the choices left out for its counts.
 * What they hold not read: nobody is told what is open to them, so that
 * choice changes nothing.
 */
export function stays(
  chosen: Chosen,
  { access, topics }: Ground,
  but?: Narrow | 'kind'
): (piece: Piece) => boolean {
  const { kind, topic, who, len, by, pick } = chosen;
  const asks = (name: Narrow | 'kind') => name !== but;
  const tests: ((piece: Piece) => boolean)[] = [];
  if (kind && asks('kind')) tests.push((x) => x.contentType === kind);
  if (topic && asks('topic')) {
    tests.push((x) =>
      topic === LOOSE ? isLoose(x, topics) : x.categorySlugs.includes(topic)
    );
  }
  if (who && asks('who') && access.ok) {
    tests.push((x) => waysOf(x, access.value).includes(who));
  }
  if (len && asks('len')) {
    tests.push((x) => lenOf(x, kind ?? 'all') === len);
  }
  if (by && asks('by')) tests.push((x) => x.creator.id === by);
  if (pick && asks('pick')) tests.push((x) => x.featured);
  return (piece) => tests.every((test) => test(piece));
}

const names = new Intl.Collator('en-GB', {
  sensitivity: 'base',
  numeric: true,
});

/** A copy, in the order chosen. A tie is broken as the app breaks it. */
export function inOrderOf(pieces: readonly Piece[], ord: Order): Piece[] {
  // Nothing narrows it here, so what they hold is not asked.
  const sorted = refine(
    pieces,
    { ...NO_FILTERS, ord: ord === 'az' ? 'new' : ord },
    { access: { ok: false }, split: 'all' }
  );
  return ord === 'az'
    ? sorted.sort((a, b) => names.compare(a.title, b.title))
    : sorted;
}

const OLD_ORDER: Readonly<Record<string, Order>> = {
  oldest: 'old',
  title: 'az',
};

/**
 * Today's Explore asks its questions in other words (`?type=`, `?category=`,
 * `?creator=`, `?sort=`, `?featured=`), and links to it are everywhere. The
 * address here that shows the same, or null when there is none of it to turn.
 */
export function fromToday(
  params: URLSearchParams,
  /** The makers, to know one by the name in its address. */
  people: readonly { id: string; username: string | null }[] = []
): string | null {
  const OLD = ['type', 'category', 'creator', 'sort', 'featured', 'page', 'q'];
  if (!OLD.some((name) => params.has(name))) return null;
  const creator = params.get('creator');
  const kept = readChosen(params, one(KINDS, params.get('type')));
  return addressOf({
    ...kept,
    topic: kept.topic ?? (params.get('category') || null),
    by:
      kept.by ??
      people.find((person) => creator && person.username === creator)?.id ??
      null,
    pick: kept.pick || params.get('featured') === 'true',
    ord: OLD_ORDER[params.get('sort') ?? ''] ?? kept.ord,
  });
}
