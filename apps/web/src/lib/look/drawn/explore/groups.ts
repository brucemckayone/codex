/**
 * What can be chosen on Explore and in a topic, for the shared filter
 * (`../filter`): each group with what every choice would leave, what is on in
 * words, and the name of what is shown. Pure.
 */
import {
  LEN,
  LENGTH_SPLIT,
  type Len,
  lenOf,
  type Piece,
  type PieceType,
} from '$lib/kinds/filters';
import { LOOSE } from '$lib/kinds/view';
import type { Maker } from '$lib/topics/page';
import * as m from '$paraglide/messages';
import type { Choice, ChoiceGroup, Taken } from '../filter/filter.svelte';
import { capital, countOf, numberWord } from '../say';
import {
  addressOf,
  type Chosen,
  type Ground,
  isLoose,
  type Narrow,
  narrowedBy,
  ORDERS,
  type Order,
  stays,
  WAYS,
  type Way,
  waysOf,
} from './choose';

export const KINDS: readonly PieceType[] = ['video', 'audio', 'written'];

export const kindWords = (kind: PieceType): string =>
  ({
    video: m.drawn_filter_films,
    audio: m.drawn_filter_recordings,
    written: m.drawn_filter_reads,
  })[kind]();

export const wayWords = (way: Way, visitor = false): string =>
  ({
    open: visitor ? m.drawn_explore_free : m.drawn_explore_open,
    member: m.drawn_how_member,
    buy: m.drawn_explore_keep,
  })[way]();

export const orderWords = (ord: Order): string =>
  ({
    new: m.kind_ord_new,
    old: m.kind_ord_old,
    short: m.kind_ord_short,
    az: m.drawn_explore_az,
  })[ord]();

function lengthWords(len: Len, kind: PieceType | null): string {
  const [short, long] = LENGTH_SPLIT[kind ?? 'all'];
  if (len === 'short') return m.kind_len_short({ min: String(short) });
  if (len === 'long') return m.kind_len_long({ min: String(long) });
  return m.kind_len_mid({ from: String(short), to: String(long) });
}

/** What the choices are made from. */
export interface Choosing {
  chosen: Chosen;
  /** All that could be shown here, before any choice. */
  pieces: readonly Piece[];
  /**
   * The same before any words were typed: a choice stays where it was while
   * they type, and says that it leaves nothing.
   */
  all?: readonly Piece[];
  ground: Ground;
  /** Those that hold something, in the curator's order. None in a topic's own page. */
  topics: readonly { slug: string; name: string }[];
  makers: readonly Pick<Maker, 'id' | 'name'>[];
  /** The space's name, for its picks. */
  org: string;
  /** The topic whose page this is: the kind is then a choice, and the topic is not. */
  inTopic?: string;
  /** Somebody who has not joined: what is open to them once they do is "free". */
  visitor?: boolean;
  /** Where a set of choices is, when it is not where those inside have it. */
  address?: (chosen: Chosen) => string;
}

/** The address of a set of choices, on this page. */
export const addressIn = (of: Choosing, chosen: Chosen): string =>
  of.address?.(chosen) ?? addressOf(chosen, of.inTopic);

const OFF = { topic: null, who: null, len: null, by: null, pick: false };

/** The same with one choice changed. A list of every topic is left behind. */
const withOne = (
  of: Choosing,
  name: Narrow | 'ord' | 'kind',
  value: unknown
): string =>
  addressIn(
    of,
    Object.assign({ ...of.chosen, topics: false }, { [name]: value })
  );

/** How many each value of one choice would leave, with the others as they are. */
function counter(
  { chosen, pieces, ground }: Choosing,
  but: Narrow | 'kind'
): (is: (piece: Piece) => boolean) => number {
  const left = pieces.filter(stays(chosen, ground, but));
  return (is) => left.filter(is).length;
}

/** One group: pressed it is on, pressed again it is off. */
function group<K extends Narrow>(
  of: Choosing,
  key: K,
  title: string,
  options: readonly {
    value: NonNullable<Chosen[K]>;
    label: string;
    is: (piece: Piece) => boolean;
  }[],
  more: Partial<ChoiceGroup> = {}
): ChoiceGroup | null {
  const count = counter(of, key);
  const { kind } = of.chosen;
  const here = of.all ?? of.pieces;
  const all = kind ? here.filter((piece) => piece.contentType === kind) : here;
  // What nothing here is, whatever else is chosen, is no choice; and one that
  // everything is leaves nothing out.
  const real = options.filter(
    ({ is, value }) => of.chosen[key] === value || all.some(is)
  );
  if (
    real.every(({ is, value }) => of.chosen[key] !== value && all.every(is))
  ) {
    return null;
  }
  const choices = real.map(({ value, label, is }): Choice => {
    const on = of.chosen[key] === value;
    return {
      key: String(value),
      label,
      on,
      count: count(is),
      href: withOne(of, key, on ? OFF[key] : value),
    };
  });
  return { key, title, choices, ...more };
}

/** How many are open to them, with the other choices as they are; null when that is not known. */
export const openCount = (of: Choosing): number | null => {
  const { access } = of.ground;
  if (!access.ok) return null;
  return counter(
    of,
    'who'
  )((piece) => waysOf(piece, access.value).includes('open'));
};

/** How many pass everything but a length, because they give none. */
export const unsaid = (of: Choosing): number =>
  counter(of, 'len')((piece) => piece.durationSeconds === null);

/** "Three give no length.", for what the list of lengths cannot place. */
function noLength(of: Choosing): string | null {
  const n = unsaid(of);
  if (n === 0) return null;
  return n === 1
    ? m.drawn_explore_unknown_one()
    : m.drawn_explore_unknown({ count: capital(numberWord(n)) });
}

/** The kinds there are, each with what it would leave: for a page that has them nowhere else. */
export function kindsOf(of: Choosing): Choice[] {
  const count = counter(of, 'kind');
  return KINDS.filter((kind) =>
    (of.all ?? of.pieces).some((piece) => piece.contentType === kind)
  ).map((kind) => {
    const on = of.chosen.kind === kind;
    return {
      key: kind,
      label: kindWords(kind),
      on,
      count: count((piece) => piece.contentType === kind),
      href: withOne(of, 'kind', on ? null : kind),
    };
  });
}

export function groupsOf(of: Choosing): ChoiceGroup[] {
  const { chosen, ground, topics, makers, org } = of;
  const { access } = ground;
  return [
    group(of, 'pick', m.drawn_explore_pick(), [
      {
        value: true,
        label: m.drawn_picked({ org }),
        is: (piece) => piece.featured,
      },
    ]),
    group(
      of,
      'topic',
      m.drawn_filter_topic(),
      [
        ...topics.map(({ slug, name }) => ({
          value: slug,
          label: name,
          is: (piece: Piece) => piece.categorySlugs.includes(slug),
        })),
        ...(topics.length > 0
          ? [
              {
                value: LOOSE,
                label: m.drawn_explore_loose(),
                is: (piece: Piece) => isLoose(piece, ground.topics),
              },
            ]
          : []),
      ],
      { stacked: true, most: 8 }
    ),
    // What they hold not read: nobody is told what is open to them.
    access.ok
      ? group(
          of,
          'who',
          m.drawn_explore_who(),
          WAYS.map((way) => ({
            value: way,
            label: wayWords(way, of.visitor),
            is: (piece: Piece) => waysOf(piece, access.value).includes(way),
          }))
        )
      : null,
    group(
      of,
      'len',
      m.kind_len(),
      LEN.map((len) => ({
        value: len,
        label: lengthWords(len, chosen.kind),
        is: (piece: Piece) => lenOf(piece, chosen.kind ?? 'all') === len,
      })),
      { note: noLength(of) }
    ),
    makers.length > 1
      ? group(
          of,
          'by',
          m.topic_makers(),
          makers.map(({ id, name }) => ({
            value: id,
            label: name,
            is: (piece: Piece) => piece.creator.id === id,
          })),
          { stacked: true, most: 8 }
        )
      : null,
    {
      key: 'ord',
      title: m.drawn_filter_order(),
      choices: ORDERS.map((ord) => ({
        key: ord,
        label: orderWords(ord),
        on: chosen.ord === ord,
        count: null,
        href: withOne(of, 'ord', ord),
      })),
    },
  ].filter((one) => one !== null);
}

/** One choice that is on, in words. */
function says(of: Choosing, name: Narrow): string {
  const { chosen, topics, makers, org } = of;
  switch (name) {
    case 'pick':
      return m.drawn_picked({ org });
    case 'topic':
      return chosen.topic === LOOSE
        ? m.drawn_explore_loose()
        : (topics.find(({ slug }) => slug === chosen.topic)?.name ??
            chosen.topic ??
            '');
    case 'who':
      return wayWords(chosen.who ?? 'open', of.visitor);
    case 'len':
      return lengthWords(chosen.len ?? 'short', chosen.kind);
    case 'by':
      return m.topic_by({
        name: makers.find(({ id }) => id === chosen.by)?.name ?? '',
      });
  }
}

/** What is on, each to press off. The order is among them: it changes what is seen first. */
export function takenOf(of: Choosing): Taken[] {
  const taken: Taken[] = narrowedBy(of.chosen).map((name) => ({
    key: name,
    label: says(of, name),
    href: withOne(of, name, OFF[name]),
  }));
  if (of.chosen.ord !== 'new') {
    taken.push({
      key: 'ord',
      label: orderWords(of.chosen.ord),
      href: withOne(of, 'ord', 'new'),
    });
  }
  return taken;
}

/** The name of what is shown: "Films in Healing, open to you". */
export function nameOf(of: Choosing): string {
  const { chosen } = of;
  const kind = chosen.kind && kindWords(chosen.kind);
  const topic = chosen.topic && says(of, 'topic');
  const what =
    kind && topic
      ? m.drawn_explore_kind_in({ kind, topic })
      : kind ||
        topic ||
        (chosen.by && says(of, 'by')) ||
        (chosen.pick && says(of, 'pick'));
  if (what) {
    if (chosen.who !== 'open') return what;
    return of.visitor
      ? m.drawn_explore_what_free({ what })
      : m.drawn_explore_what_open({ what });
  }
  if (chosen.who) return says(of, 'who');
  if (chosen.len) return says(of, 'len');
  return m.drawn_explore_everything();
}

/**
 * "Twelve things here, four open to you." With what they hold not read, only
 * how many. To a visitor they are "free", and that none is goes unsaid.
 */
/** The portals found with them, said after: "And three portals." */
export function portalsHere(count: number, pieces: number): string | null {
  if (count === 0) return null;
  if (count === 1) {
    return pieces > 0
      ? m.drawn_explore_and_portal()
      : m.drawn_explore_portal_here();
  }
  return pieces > 0
    ? m.drawn_explore_and_portals({ count: numberWord(count) })
    : m.drawn_explore_portals_here({ count: capital(numberWord(count)) });
}

export function hereWords(
  count: number,
  open: number | null,
  visitor = false
): string {
  const things = capital(countOf('thing', count));
  if (open === null || (visitor && open === 0)) {
    return m.drawn_explore_here({ things });
  }
  if (visitor) {
    if (open < count) {
      return m.drawn_explore_here_free({ things, open: numberWord(open) });
    }
    return count === 1
      ? m.drawn_explore_here_free_one()
      : m.drawn_explore_here_free_all({ things });
  }
  if (open === count) {
    return count === 1
      ? m.drawn_explore_here_one()
      : m.drawn_explore_here_all({ things });
  }
  return open === 0
    ? m.drawn_explore_here_none({ things })
    : m.drawn_explore_here_some({ things, open: numberWord(open) });
}
