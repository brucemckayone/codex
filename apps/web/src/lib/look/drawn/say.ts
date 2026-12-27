/**
 * What the drawn look says about a piece or a portal, in its own words. The
 * facts are the app's (`$lib/for-you/takes` decides what something takes);
 * only the wording is here, so every page says the same thing the same way.
 */
import {
  portalTakesOf,
  type Takes,
  type TakesItem,
  takesOf,
} from '$lib/for-you/takes';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import type { JourneyCardView } from '$lib/page-builder';
import {
  continueProgress,
  formatDurationHuman,
  formatPriceSaid,
} from '$lib/utils/format';
import * as m from '$paraglide/messages';

export type Kind = 'video' | 'audio' | 'written' | 'article';

export function kindName(kind: Kind): string {
  if (kind === 'video') return m.drawn_kind_film();
  if (kind === 'audio') return m.drawn_kind_recording();
  return m.drawn_kind_read();
}

/** "Film, 20 min". With no length known, only the kind: never a guess. */
export function whatIs(kind: Kind, seconds: number | null | undefined): string {
  const time = formatDurationHuman(seconds);
  return time
    ? m.drawn_kind_long({ kind: kindName(kind), time })
    : kindName(kind);
}

/** "Portal, 4 practices". */
export function whatPortal(practices: number): string {
  if (practices === 0) return m.drawn_kind_portal();
  return practices === 1
    ? m.drawn_portal_practices_one()
    : m.drawn_portal_practices({ count: String(practices) });
}

/** How far in: a percent under way, and what is left of it, in words. */
export interface Far {
  /** 0 to 1. */
  at: number;
  /** "12 min left", or how far through when it has no length. */
  left: string;
}

export function farOf(
  progress: { positionSeconds: number; durationSeconds: number },
  length: number | null
): Far {
  const p = continueProgress(
    progress.positionSeconds,
    progress.durationSeconds,
    length
  );
  const at = Math.min(0.995, Math.max(0.001, (p.percent ?? 0) / 100));
  // Under a minute is still "1 min left": it has not ended.
  const time = p.length > 0 ? formatDurationHuman(Math.max(60, p.left)) : '';
  if (time) return { at, left: m.library_time_remaining({ time }) };
  return { at, left: p.percent === null ? m.drawn_far_begun() : roughly(at) };
}

function roughly(at: number): string {
  if (at < 0.3) return m.drawn_far_begun();
  if (at < 0.56) return m.drawn_far_half();
  if (at < 0.8) return m.drawn_far_past();
  return m.drawn_far_nearly();
}

/**
 * What it is and how far they are in it, for the line under a title:
 * "Recording, 29 min left", "Read. Past half way".
 */
export const whatIsLeft = (kind: Kind, left: string): string =>
  /^\d/.test(left)
    ? m.drawn_kind_long({ kind: kindName(kind), time: left })
    : m.drawn_kind_far({ kind: kindName(kind), far: left });

/**
 * What something takes, in words; null when it is open or bought. "With
 * membership" is said only to somebody who has none here: to a member, a plan
 * that would open it is another one, and theirs plainly does not.
 */
function howWords(
  takes: Takes,
  onPlan: boolean,
  { tierId }: ForYouAccess
): string | null {
  const member = tierId !== null;
  switch (takes.kind) {
    case 'open':
    case 'bought':
    case 'unsaid':
      return null;
    case 'followers':
      return m.drawn_how_join();
    case 'members':
      return member ? m.drawn_how_other_plan() : m.drawn_how_member();
    case 'price': {
      const price = formatPriceSaid(takes.cents);
      return onPlan && !member
        ? m.drawn_how_either({ price })
        : m.drawn_how_keep({ price });
    }
  }
}

/**
 * How a piece is had, for its card: "£12.99 to keep", "With membership", or
 * both ways. Nothing when it is open to them. Nothing either when what they
 * hold could not be read: a wrong "with membership" is worse than silence,
 * and the piece's own page always says.
 */
export function howPiece(
  item: TakesItem,
  access: ForYouRead<ForYouAccess>
): string | null {
  if (!access.ok) return null;
  return howWords(
    takesOf(item, access.value),
    item.isTierGated === true && (item.includedInTierIds ?? []).length > 0,
    access.value
  );
}

/** The same for a portal, and whether it is open to them already. */
export function howPortal(
  portal: Pick<
    JourneyCardView,
    'pageId' | 'courseId' | 'priceCents' | 'includedInTierIds'
  >,
  access: ForYouRead<ForYouAccess>,
  yours: ReadonlySet<string>
): { open: boolean; words: string | null } {
  if (!access.ok) return { open: false, words: null };
  const takes = portalTakesOf(portal, access.value, yours);
  const open = takes.kind === 'open' || takes.kind === 'bought';
  return {
    open,
    words: open
      ? null
      : howWords(
          takes,
          (portal.includedInTierIds ?? []).length > 0,
          access.value
        ),
  };
}

export const countPieces = (n: number): string =>
  n === 1 ? m.drawn_pieces_one() : m.drawn_pieces({ count: String(n) });

/** A number inside a sentence: up to ten in words, then in figures. */
export const numberWord = (n: number): string =>
  m.drawn_numbers().split(' ')[n - 1] ?? String(n);

/** What is counted: a piece by its kind, a portal, or things of any kind. */
export type Counted = 'video' | 'audio' | 'written' | 'portal' | 'thing';

const COUNTED: Record<
  Counted,
  {
    one: (n: { count: string }) => string;
    some: (n: { count: string }) => string;
  }
> = {
  video: { one: m.drawn_count_film_one, some: m.drawn_count_film },
  audio: { one: m.drawn_count_recording_one, some: m.drawn_count_recording },
  written: { one: m.drawn_count_read_one, some: m.drawn_count_read },
  portal: { one: m.drawn_count_portal_one, some: m.drawn_count_portal },
  thing: { one: m.drawn_count_thing_one, some: m.drawn_count_thing },
};

/** "two films", "one recording". `figures` for a button or a line of them: "2 films". */
export function countOf(
  what: Counted,
  n: number,
  { figures = false } = {}
): string {
  const { one, some } = COUNTED[what];
  return (n === 1 ? one : some)({
    count: figures || n === 0 ? String(n) : numberWord(n),
  });
}

/** The first letter of a sentence. */
export const capital = (words: string): string =>
  words.charAt(0).toLocaleUpperCase('en-GB') + words.slice(1);

export const countPractices = (n: number): string =>
  n === 1
    ? m.card_meta_practices_one({ count: numberWord(n) })
    : m.card_meta_practices({ count: numberWord(n) });

export const countStages = (n: number): string =>
  n === 1
    ? m.card_meta_stages_one({ count: numberWord(n) })
    : m.card_meta_stages({ count: numberWord(n) });

/** What a portal holds: "Four practices, in three stages." */
export const holdsWords = (practices: number, stages: number): string =>
  capital(
    m.drawn_gate_holds({
      practices: countPractices(practices),
      stages: countStages(stages),
    })
  );
