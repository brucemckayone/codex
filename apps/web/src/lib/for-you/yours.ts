/**
 * For you, the person's own half (Org Home epic 5, Codex-4mxee.5.2): the rules
 * its parts draw by, kept pure so the server load, the components and the
 * tests read the same ones.
 *
 * - The welcome: the year's saving on a membership, from its annual price.
 * - Continue: what this device's stores have already dropped, and the count.
 * - Start here: shown only when nothing is started, and never on a failure.
 * - New since: from the last visit, or this week; gone when nothing came in.
 */
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import {
  formatPrice,
  formatSentenceDate,
  formatSentenceWeekday,
} from '$lib/utils/format';
import * as m from '$paraglide/messages';
import type {
  ForYouContinue,
  ForYouNewSince,
  ForYouPiece,
  ForYouRead,
  YearSaving,
} from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** With no earlier visit, New since counts this week (prototype H, round 6). */
export const NEW_SINCE_FIRST_DAYS = 7;

/** Start here's film should be worth starting: five minutes or more. */
const START_MIN_SECONDS = 5 * 60;

// ── The welcome ──────────────────────────────────────────────────────────

/**
 * What a year at once saves on twelve months (prices in pence, GBP). Null when
 * it saves nothing or a price is missing: the welcome then offers no saving.
 */
export function yearSaving(
  monthlyCents: number | null | undefined,
  annualCents: number | null | undefined
): YearSaving | null {
  if (!monthlyCents || monthlyCents <= 0) return null;
  if (!annualCents || annualCents <= 0) return null;
  const twelveMonthsCents = monthlyCents * 12;
  if (annualCents >= twelveMonthsCents) return null;
  return {
    percent: Math.round((1 - annualCents / twelveMonthsCents) * 100),
    yearCents: annualCents,
    twelveMonthsCents,
  };
}

/** "Save 20% with a year: £96.00 instead of £120.00." */
export function savingLine(saving: YearSaving): string {
  return m.for_you_saving_line({
    percent: String(saving.percent),
    year: formatPrice(saving.yearCents),
    months: formatPrice(saving.twelveMonthsCents),
  });
}

// ── Continue ─────────────────────────────────────────────────────────────

/** This device's progress rows, as far as Continue reads them. */
export interface LocalContinueRow {
  contentId: string;
  updatedAt?: string;
  completed?: boolean;
  practiceCompletedAt?: string | null;
  dismissedAt?: string | null;
}

/**
 * The served rail less what this device has already dropped, before the
 * server's record lands: removed from Continue since its last play, marked as
 * finished since, or a practice marked done. A later play brings a piece back
 * (its served `updatedAt` is then the later one).
 */
export function continueShown(
  served: readonly ContinueWatchingItem[],
  local: readonly LocalContinueRow[]
): ContinueWatchingItem[] {
  const rows = new Map(local.map((row) => [row.contentId, row]));
  return served.filter((item) => {
    const row = rows.get(item.id);
    if (!row) return true;
    if (row.practiceCompletedAt) return false;
    const played = Date.parse(item.progress.updatedAt);
    if (row.dismissedAt && Date.parse(row.dismissedAt) >= played) return false;
    if (row.completed && row.updatedAt && Date.parse(row.updatedAt) >= played) {
      return false;
    }
    return true;
  });
}

/**
 * The heading's "N in progress": everything in progress here, less what this
 * device has dropped from the rail. Never under what the rail shows.
 */
export function continueCount(
  total: number,
  servedCount: number,
  shownCount: number
): number {
  return Math.max(shownCount, total - (servedCount - shownCount));
}

/**
 * Start here only for someone who has started NOTHING here (prototype H,
 * kit/cont.js): nothing in Continue, and no portal (a portal is its own way
 * in). A failed read is not an answer: it never shows Start here.
 */
export function startHereShows(
  cont: ForYouRead<ForYouContinue>,
  portals: ForYouRead<readonly unknown[]>,
  shownCount: number
): boolean {
  if (!cont.ok || !portals.ok) return false;
  return shownCount === 0 && portals.value.length === 0;
}

/** Free to everyone inside: no price, plan, follow or team gate. */
function isOpenToAll(piece: ForYouPiece): boolean {
  return (
    !!piece.isFree &&
    !piece.isPurchasable &&
    !piece.isTierGated &&
    !piece.isFollowerGated &&
    !piece.isTeamOnly
  );
}

/**
 * The one piece Start here offers, from the newest first: a free film of five
 * minutes or more, else any free piece, else none. Free, because it is open
 * to everyone inside, whatever they follow or hold.
 */
export function startPickOf(
  newest: readonly ForYouPiece[]
): ForYouPiece | null {
  const open = newest.filter(isOpenToAll);
  return (
    open.find(
      (piece) =>
        piece.contentType === 'video' &&
        (piece.mediaItem?.durationSeconds ?? 0) >= START_MIN_SECONDS
    ) ??
    open[0] ??
    null
  );
}

// ── New since you were last here ────────────────────────────────────────

/**
 * Where New since starts: the visit row's `sinceAt` (3.1: it moves on after
 * six hours away), or this week when there is no earlier visit to go by.
 */
export function newSinceFrom(
  sinceAt: string | null,
  now: Date
): { from: string; first: boolean } {
  if (sinceAt) return { from: sinceAt, first: false };
  return {
    from: new Date(now.getTime() - NEW_SINCE_FIRST_DAYS * DAY_MS).toISOString(),
    first: true,
  };
}

/**
 * What New since shows: what came in that is not already shown above it
 * (Continue, Start here). Nothing on a failed read, and nothing at zero: the
 * part is then gone.
 */
export function newSinceShown(
  read: ForYouRead<ForYouNewSince>,
  shownAbove: ReadonlySet<string>
): ForYouPiece[] {
  if (!read.ok || read.value.total === 0) return [];
  return read.value.items.filter((piece) => !shownAbove.has(piece.id));
}

/**
 * "since" in the words a person uses (prototype H, kit/newsince.js): earlier
 * today, yesterday, a weekday this week, last Friday a week ago, a date
 * further back. London's calendar, as the sentence dates are.
 */
export function sinceWords(from: string, now: Date): string {
  const at = new Date(from);
  const days = (now.getTime() - at.getTime()) / DAY_MS;
  if (days < 1) return m.for_you_since_today();
  if (days < 2) return m.for_you_since_yesterday();
  if (days < 7) return formatSentenceWeekday(at);
  if (days < 8) return m.for_you_since_last({ day: formatSentenceWeekday(at) });
  return formatSentenceDate(at, now);
}

// ── Your portals ─────────────────────────────────────────────────────────

/** What Your portals reads off one portal card. */
interface PortalLike {
  status: 'not-started' | 'in-progress' | 'completed';
  lastActivityAt: string | null;
}

const PORTAL_RANK: Record<PortalLike['status'], number> = {
  'in-progress': 0,
  'not-started': 1,
  completed: 2,
};

/**
 * The portals you are in, in the order Your portals shows them (prototype H,
 * round 8c): the ones you are walking first, most recent first, then the ones
 * not begun, then the finished.
 */
export function portalsInOrder<T extends PortalLike>(cards: readonly T[]): T[] {
  const when = (card: T) =>
    card.lastActivityAt ? Date.parse(card.lastActivityAt) : 0;
  return [...cards].sort(
    (a, b) => PORTAL_RANK[a.status] - PORTAL_RANK[b.status] || when(b) - when(a)
  );
}

/** How many are walked, not begun and finished, for the heading. */
export function portalsTally(cards: readonly PortalLike[]): {
  walking: number;
  notStarted: number;
  finished: number;
} {
  const by = (status: PortalLike['status']) =>
    cards.filter((card) => card.status === status).length;
  return {
    walking: by('in-progress'),
    notStarted: by('not-started'),
    finished: by('completed'),
  };
}

/** The portals that are yours, by page: none until your portals are read. */
export function yoursIds(
  yours: ForYouRead<readonly { pageId: string }[]>
): Set<string> {
  return new Set(yours.ok ? yours.value.map((card) => card.pageId) : []);
}
