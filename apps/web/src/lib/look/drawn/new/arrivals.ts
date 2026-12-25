/**
 * New since you were last here, in the drawn look: one dated line, a day at a
 * time, the place where they were, and what came before it. Pure. What came
 * in is worked out where every look reads it (`$lib/new-since/page`); this is
 * only the order it is drawn in, and the words.
 */
import { sinceWords } from '$lib/for-you/yours';
import type { Piece } from '$lib/kinds/filters';
import { type NewSinceList, newSinceTitle } from '$lib/new-since/page';
import { newestFirst } from '$lib/org-copy/views/common';
import { mixOf, PIECE_TYPES } from '$lib/topics/page';
import {
  formatLondonDay,
  formatSentenceDate,
  formatSentenceWeekday,
} from '$lib/utils/format';
import * as m from '$paraglide/messages';
import { isQuiet, quietLast } from '../quiet';
import { capital, countOf } from '../say';

/** The first two are drawn large. */
const LARGE = 2;
/** What came before: enough to know the place again. */
export const BEFORE = 6;
/** For somebody new where nothing came in this week. */
const NEWEST = 7;

const DAY_MS = 86_400_000;

/**
 * The day it came, as a heading: "Today", "Yesterday", "Tuesday", "12
 * November". By the calendar (London's, as every date in the app), never by
 * the hours since: what came on one day stands under one heading.
 */
export function dayOf(publishedAt: string | null, now: Date): string | null {
  if (!publishedAt) return null;
  const days = Math.round(
    (Date.parse(formatLondonDay(now)) -
      Date.parse(formatLondonDay(publishedAt))) /
      DAY_MS
  );
  if (days <= 0) return m.drawn_new_today();
  if (days === 1) return m.drawn_new_yesterday();
  if (days < 7) return formatSentenceWeekday(publishedAt);
  return formatSentenceDate(publishedAt, now);
}

/** Newest first by the day, and in a day the pictures that are never first are last. */
function byDay(pieces: readonly Piece[], now: Date): Piece[] {
  const days = new Map<string | null, Piece[]>();
  for (const piece of [...pieces].sort(newestFirst)) {
    const day = dayOf(piece.publishedAt, now);
    days.set(day, [...(days.get(day) ?? []), piece]);
  }
  return [...days.values()].flatMap((day) => quietLast(day));
}

/** Newest first, but for the first: never one of the pictures that may not be. */
function wellBegun(pieces: readonly Piece[]): Piece[] {
  const first = pieces.find((piece) => !isQuiet(piece));
  return first
    ? [first, ...pieces.filter((piece) => piece !== first)]
    : [...pieces];
}

/** "Two films, one recording and one read. Newest first." */
export function mixSaid(pieces: readonly Piece[]): string {
  const mix = mixOf(pieces);
  const each = PIECE_TYPES.filter((type) => mix[type] > 0).map((type) =>
    countOf(type, mix[type])
  );
  const said = new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(
    each
  );
  return m.new_since_line({ mix: capital(said) });
}

export interface Arrivals {
  title: string;
  /** Under the title; null when there is nothing to say. */
  say: string | null;
  /** On the dated line, in the order it is drawn. */
  came: Piece[];
  /** Those of them drawn large. */
  large: ReadonlySet<string>;
  /** More came in than are here. */
  capped: boolean;
  /** What stands over `before`: where they were, or only that it is older. */
  mark: string;
  before: Piece[];
}

/**
 * The page, from what came in and everything there is.
 *
 * @param every - The space's pieces; null when they are not held, and then
 *   nothing is said of what came before.
 */
export function arrivalsOf(
  since: NewSinceList,
  every: readonly Piece[] | null,
  now: Date
): Arrivals {
  const all = [...(every ?? [])].sort(newestFirst);
  const none = since.pieces.length === 0;
  // Somebody new, in a week when nothing came: the newest there is.
  const newest = none && since.first ? all.slice(0, NEWEST) : null;
  const came = byDay(newest ?? since.pieces, now);
  const here = new Set(came.map(({ id }) => id));
  const before =
    newest || since.capped
      ? []
      : all.filter(({ id }) => !here.has(id)).slice(0, BEFORE);
  const said = {
    came,
    large: new Set(
      came
        .slice(0, LARGE)
        .filter((piece) => !isQuiet(piece))
        .map(({ id }) => id)
    ),
    capped: since.capped,
    mark: since.first ? m.drawn_new_older() : m.drawn_new_here(),
    before: wellBegun(before),
  };
  if (came.length > 0) {
    return {
      ...said,
      title: newest ? m.drawn_new_newest() : newSinceTitle(since, now),
      say: mixSaid(came),
    };
  }
  return {
    ...said,
    title: since.first
      ? m.drawn_new_newest()
      : m.drawn_new_none({ when: sinceWords(since.from, now) }),
    say: before.length > 0 ? m.drawn_new_before() : m.drawn_empty(),
  };
}
