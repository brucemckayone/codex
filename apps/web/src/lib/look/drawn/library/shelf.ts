/**
 * The drawn Library's own choices, over the rules every look has
 * (`$lib/library/parts`): what is in each part, what the whole of it is when
 * it is looked through, and what is said of a thing. Pure.
 */
import type { SavedItem } from '@codex/access';
import type { LibraryItem } from '$lib/collections';
import {
  LIB_KINDS,
  type LibEntry,
  type LibFilters,
  type LibKind,
  type LibPart,
  type LibParts,
  type LibSource,
  libraryParts,
  orderOf,
  passes,
} from '$lib/library/parts';
import { formatRelativeTime } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import { found } from '../filter/find';
import { type Far, farOf, type Kind, kindName, whatIs } from '../say';

/** How many of each part the whole library shows. */
export const SHOWN: Record<LibPart, number> = {
  progress: 6,
  portals: 4,
  saved: 4,
  bought: 4,
  finished: 6,
  history: 4,
};

/** A practice this browser knows was ticked (its progress rows). */
export interface Tick {
  contentId: string;
  practiceCompletedAt?: string | null;
}

/**
 * A row as this look reads it:
 *  - ticked and never played, it is finished all the same. The row says so
 *    itself once the server does; until then this browser's own rows do;
 *  - taken off For you's list, it is still under way here. That list says
 *    "It is still in your library".
 */
function asHeld(item: LibraryItem, tickedAt: string | undefined): LibraryItem {
  const { progress } = item;
  if (progress) {
    return {
      ...item,
      progress: {
        ...progress,
        practiceCompletedAt: progress.practiceCompletedAt ?? tickedAt ?? null,
        dismissedAt: null,
      },
    };
  }
  if (!tickedAt) return item;
  return {
    ...item,
    progress: {
      positionSeconds: 0,
      durationSeconds: 0,
      completed: false,
      percentComplete: 0,
      updatedAt: tickedAt,
      practiceCompletedAt: tickedAt,
      dismissedAt: null,
    },
  };
}

/**
 * What is in each part. Clearing History empties History: what they finished
 * stays in Finished, and the tree keeps its rings.
 */
export function drawnParts(
  source: LibSource,
  ticks: readonly Tick[]
): LibParts {
  const at = new Map(
    ticks.flatMap(({ contentId, practiceCompletedAt }) =>
      practiceCompletedAt ? [[contentId, practiceCompletedAt] as const] : []
    )
  );
  const items = source.items.map((item) =>
    asHeld(item, at.get(item.content.id))
  );
  const { finished } = libraryParts({
    ...source,
    saved: [],
    portals: [],
    items: items.map((item) => ({ ...item, historyClearedAt: null })),
  });
  return { ...libraryParts({ ...source, items }), finished };
}

/** A thing, and the part it stands in. */
export interface Held {
  entry: LibEntry;
  as: LibPart;
}

export const heldAs = (parts: LibParts, as: LibPart): Held[] =>
  parts[as].map((entry) => ({ entry, as }));

/** What they did with it last comes first: begun or finished, then in a portal, saved, bought. */
const ONCE: readonly LibPart[] = [
  'progress',
  'finished',
  'portals',
  'saved',
  'bought',
];

/** The whole library as one list, everything in it once, the most recent first. */
export function onceOf(parts: LibParts): Held[] {
  const seen = new Map<string, Held>();
  for (const as of ONCE) {
    for (const held of heldAs(parts, as)) {
      if (!seen.has(held.entry.key)) seen.set(held.entry.key, held);
    }
  }
  const when = ({ entry }: Held) => Date.parse(entry.when ?? '') || 0;
  return [...seen.values()].sort((a, b) => when(b) - when(a));
}

/** What the words and the filters leave, in the order that was chosen. */
export function sift(
  list: readonly Held[],
  typed: readonly string[],
  filters: LibFilters,
  topicName: (slug: string) => string | null
): Held[] {
  const left = list.filter(
    ({ entry }) =>
      passes(entry, filters) &&
      found(typed, [entry.title, ...entry.topics.map(topicName)])
  );
  const by = new Map(left.map((held) => [held.entry, held]));
  return orderOf(
    filters.ord,
    left.map((held) => held.entry)
  ).flatMap((entry) => by.get(entry) ?? []);
}

export interface Counted<T> {
  value: T;
  /** What it would leave, with the other choice as it is. */
  count: number;
  on: boolean;
}

/**
 * The kinds and the topics to choose from in a list: those it holds, and one
 * that is on whatever it holds, so it can always be taken off where it was
 * put on. One alone is no choice.
 */
export function choicesIn(
  list: readonly Held[],
  filters: LibFilters,
  topicOrder: readonly string[]
): { kinds: Counted<LibKind>[]; topics: Counted<string>[] } {
  const held = new Set(list.flatMap(({ entry }) => entry.topics));
  const topics = new Set([
    ...topicOrder.filter((slug) => held.has(slug)),
    ...held,
    ...(filters.topic ? [filters.topic] : []),
  ]);
  const counted = <T extends LibKind | string>(
    values: readonly T[],
    facet: 'kind' | 'topic'
  ): Counted<T>[] =>
    values.length > 1 || filters[facet]
      ? values.map((value) => ({
          value,
          count: list.filter(({ entry }) =>
            passes(entry, { ...filters, [facet]: value })
          ).length,
          on: filters[facet] === value,
        }))
      : [];
  return {
    kinds: counted(
      LIB_KINDS.filter(
        (kind) =>
          kind === filters.kind || list.some(({ entry }) => entry.kind === kind)
      ),
      'kind'
    ),
    topics: counted([...topics], 'topic'),
  };
}

export type Content = LibraryItem['content'];

/** The row behind a piece: what it is, and their own row where they have one. */
export interface Behind {
  content: Content;
  item: LibraryItem | null;
}

export function behindOf(
  items: readonly LibraryItem[],
  saved: readonly SavedItem[]
): Map<string, Behind> {
  const out = new Map<string, Behind>();
  for (const { content } of saved) out.set(content.id, { content, item: null });
  for (const item of items)
    out.set(item.content.id, { content: item.content, item });
  return out;
}

export const kindOf = (content: Content): Exclude<Kind, 'article'> =>
  content.contentType === 'audio'
    ? 'audio'
    : content.contentType === 'video'
      ? 'video'
      : 'written';

export const secondsOf = (content: Content): number | null =>
  (kindOf(content) === 'written' ? content.readingSeconds : null) ||
  content.durationSeconds ||
  null;

/** What is said of a piece under its title, how far they are in it, and whether they have finished it. */
export interface Said {
  say: string;
  at: number | null;
  done: boolean;
}

const sentences = (...words: (string | null)[]) =>
  words.filter(Boolean).join('. ');

/** "Film, 12 min left", and "Film. Just begun" where it has no length. */
const kindAnd = (kind: Kind, { left }: Far) =>
  /^\d/.test(left)
    ? m.drawn_kind_long({ kind: kindName(kind), time: left })
    : sentences(kindName(kind), left);

/**
 * @param begun - Under way, wherever it stands.
 * @param finished - When they finished it, if they did.
 * @param mixed - In a list of every part: it says which one it is of.
 */
export function saidOf(
  { entry, as }: Held,
  { content, item }: Behind,
  {
    begun,
    finished,
    mixed = false,
  }: { begun: boolean; finished: string | null; mixed?: boolean }
): Said {
  const kind = kindOf(content);
  const seconds = secondsOf(content);
  const far = begun && item?.progress ? farOf(item.progress, seconds) : null;
  const at = far?.at ?? null;
  if (entry.paused) {
    return { say: sentences(kindName(kind), m.drawn_held()), at, done: false };
  }
  if (far) return { say: kindAnd(kind, far), at, done: false };
  const what = whatIs(kind, seconds);
  const done = finished !== null;
  if (done && (as === 'finished' || as === 'history')) {
    const when = m.frame_history_finished_when({
      when: formatRelativeTime(finished),
    });
    return { say: sentences(what, when), at, done };
  }
  const why =
    mixed && as === 'bought'
      ? m.drawn_library_keep()
      : mixed && as === 'saved'
        ? m.yl_part_saved()
        : null;
  return { say: sentences(what, why), at, done };
}
