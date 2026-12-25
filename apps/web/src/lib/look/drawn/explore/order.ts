/**
 * In what order things stand on Explore and in a topic, from what this person
 * has done and what is open to them. Pure: no page, no store.
 *
 * What a stream of pieces says, from its start: what is behind them, what
 * they are part way through, what is open to them (something to do, then
 * something to read about it, and so on, the space's own picks before the
 * rest), and last what is not open yet. The five quiet pictures come last in
 * each (`../quiet`).
 */
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type { Piece } from '$lib/kinds/filters';
import { isQuiet, quietLast } from '../quiet';
import { inOrderOf } from './choose';

/** Where somebody is: what they have begun, and what they have finished. */
export interface Been {
  /** By piece: how far, 0 to 1. The last one played stands first. */
  begun: ReadonlyMap<string, number>;
  /** The last one finished stands first. */
  finished: ReadonlySet<string>;
}

export const BEEN_NOWHERE: Been = { begun: new Map(), finished: new Set() };

export interface InOrder {
  behind: Piece[];
  here: Piece[];
  ahead: Piece[];
  shut: Piece[];
}

export type IsOpen = (piece: Piece) => boolean;

/** Those of `pieces` named by `ids`, in the order of the ids. */
function named(ids: Iterable<string>, pieces: readonly Piece[]): Piece[] {
  const by = new Map(pieces.map((piece) => [piece.id, piece]));
  return [...ids].flatMap((id) => by.get(id) ?? []);
}

/** Something to do, then something to read about it. The picks first, then the newest. */
function weave(pieces: readonly Piece[]): Piece[] {
  const newest = inOrderOf(pieces, 'new');
  const plain = [
    ...newest.filter((piece) => piece.featured),
    ...newest.filter((piece) => !piece.featured),
  ].filter((piece) => !isQuiet(piece));
  const doing = plain.filter((piece) => piece.contentType !== 'written');
  const reading = plain.filter((piece) => piece.contentType === 'written');
  const out: Piece[] = [];
  for (let i = 0; i < Math.max(doing.length, reading.length); i++) {
    for (const piece of [doing[i], reading[i]]) if (piece) out.push(piece);
  }
  return [...out, ...newest.filter(isQuiet)];
}

export function inOrder(
  pieces: readonly Piece[],
  isOpen: IsOpen,
  been: Been
): InOrder {
  const behind = named(been.finished, pieces);
  const left = pieces.filter((piece) => !been.finished.has(piece.id));
  const open = left.filter(isOpen);
  return {
    behind,
    here: quietLast(named(been.begun.keys(), open)),
    ahead: weave(open.filter((piece) => !been.begun.has(piece.id))),
    shut: weave(left.filter((piece) => !open.includes(piece))),
  };
}

export interface Hung {
  /** What hangs from the stream, from its start. */
  pieces: Piece[];
  /** They have been through all that is open to them: nothing here is next. */
  through: boolean;
}

/**
 * A topic's stream: where they are, what is ahead, and last what is not open
 * to them. Been through it all, it is what they have been through.
 */
export function hangsIn({ behind, here, ahead, shut }: InOrder): Hung {
  const through = here.length === 0 && ahead.length === 0;
  const pieces = through ? [...behind, ...shut] : [...here, ...ahead, ...shut];
  const first = pieces.findIndex((piece) => !isQuiet(piece));
  return {
    pieces:
      first > 0
        ? [
            pieces[first] as Piece,
            ...pieces.slice(0, first),
            ...pieces.slice(first + 1),
          ]
        : pieces,
    through,
  };
}

/** How much of some pieces they have been through, 0 to 1. */
export function followed(pieces: readonly Piece[], been: Been): number {
  if (pieces.length === 0) return 0;
  const through = pieces.reduce(
    (sum, piece) =>
      sum + (been.finished.has(piece.id) ? 1 : (been.begun.get(piece.id) ?? 0)),
    0
  );
  return through / pieces.length;
}

// ── The topics ────────────────────────────────────────────────────────

/** A topic as a way in: its few words ("To mend") are the large ones where it has some. */
export interface TopicWay {
  slug: string;
  /** What is said large. */
  head: string;
  /** Its own name, where the large words are not that. */
  name: string | null;
  topic: TopicItem;
  pieces: Piece[];
  /** How many it holds. */
  count: number;
}

/**
 * Every topic that holds something, in the curator's order. How many it holds
 * is how many are here to list; only where some could not be read, or the
 * list was cut short (`partly`), is it the server's own count.
 */
export function waysIn(
  topics: readonly TopicItem[],
  pieces: readonly Piece[],
  partly = false
): TopicWay[] {
  return topics.flatMap((topic) => {
    const own = pieces.filter((piece) =>
      piece.categorySlugs.includes(topic.slug)
    );
    if (own.length === 0) return [];
    const lead = topic.leadIn?.trim();
    return [
      {
        slug: topic.slug,
        head: lead || topic.name,
        name: lead ? topic.name : null,
        topic,
        pieces: own,
        count: partly
          ? Math.max(topic.contentCount ?? 0, own.length)
          : own.length,
      },
    ];
  });
}

/** There is room for six streams. */
export const STREAMS = 6;

/**
 * The topics that have a stream: all of them up to six; with more, the ones
 * this person has been in most, then the ones that hold most. Always drawn in
 * the curator's order.
 */
export function leading(ways: readonly TopicWay[], been: Been): TopicWay[] {
  if (ways.length <= STREAMS) return [...ways];
  const touched = (way: TopicWay) =>
    way.pieces.filter(
      (piece) => been.finished.has(piece.id) || been.begun.has(piece.id)
    ).length;
  const most = [...ways]
    .sort((a, b) => touched(b) - touched(a) || b.count - a.count)
    .slice(0, STREAMS);
  return ways.filter((way) => most.includes(way));
}

/** The topics nearest to one: all of the others, or with many the six that share most with it. */
export function nearTo(ways: readonly TopicWay[], slug: string): TopicWay[] {
  const others = ways.filter((way) => way.slug !== slug);
  if (others.length < 9) return others;
  const own = new Set(ways.find((way) => way.slug === slug)?.pieces);
  const shared = (way: TopicWay) =>
    way.pieces.filter((piece) => own.has(piece)).length;
  return [...others].sort((a, b) => shared(b) - shared(a)).slice(0, 6);
}

// ── Explore's rows ────────────────────────────────────────────────────

/** A row holds eight, and four of them are in sight. */
export const ROW = 8;
const SEEN = 4;
/** No more than this many a row begins with are half done: a row is not Carry on. */
const HERE = 3;

export interface Rows {
  fresh: Piece[];
  topics: { way: TopicWay; pieces: Piece[] }[];
  /** What no topic holds. It would be on no row at all. */
  loose: Piece[];
}

/**
 * What is new, then a row for each topic, the ones they have followed most
 * first. Each prefers what the rows before it have not shown, so everything
 * gets its turn; what they are part way through comes first; what is not open
 * comes last.
 */
export function rowsOf(
  pieces: readonly Piece[],
  ways: readonly TopicWay[],
  isOpen: IsOpen,
  been: Been
): Rows {
  const shown = new Map<string, number>();
  const mark = (row: readonly Piece[]) => {
    for (const { id } of row.slice(0, SEEN)) {
      shown.set(id, (shown.get(id) ?? 0) + 1);
    }
  };
  /** The least seen first. (A sort here keeps equals as they were.) */
  const unseen = (row: readonly Piece[]) =>
    [...row].sort((a, b) => (shown.get(a.id) ?? 0) - (shown.get(b.id) ?? 0));

  const newest = inOrderOf(pieces, 'new');
  /** What is open to them before the rest. */
  const openFirst = (list: readonly Piece[]) =>
    quietLast([
      ...list.filter(isOpen),
      ...list.filter((piece) => !isOpen(piece)),
    ]);
  const fresh = openFirst(newest).slice(0, ROW);
  mark(fresh);

  const byHowFar = ways
    .map((way) => ({ way, far: followed(way.pieces, been) }))
    .sort((a, b) => b.far - a.far);
  const topics = byHowFar.map(({ way }) => {
    const o = inOrder(way.pieces, isOpen, been);
    const here = unseen(o.here);
    const row = quietLast([
      ...here.slice(0, HERE),
      ...unseen(o.ahead),
      ...here.slice(HERE),
      ...o.behind,
      ...unseen(o.shut),
    ]).slice(0, ROW);
    mark(row);
    return { way, pieces: row };
  });

  const filed = new Set(ways.flatMap((way) => way.pieces));
  return {
    fresh,
    topics,
    loose: openFirst(newest.filter((piece) => !filed.has(piece))),
  };
}
