/**
 * Shared formatting utilities.
 * Single source of truth for locale (en-GB) and currency (GBP).
 */

import {
  READING_MIN_SECONDS,
  READING_WORDS_PER_MINUTE,
} from '@codex/constants';
import * as m from '$paraglide/messages';

const LOCALE = 'en-GB';

const gbpFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 2,
});

const shortDateFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** Format seconds as `m:ss` (e.g. `3:07`). Returns empty string for falsy input. */
export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return '';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * An article's reading time, in seconds, from its plain text; 0 for none.
 * The rule is `@codex/constants`' (READING_WORDS_PER_MINUTE, at least
 * READING_MIN_SECONDS once anything is written), the one the public list
 * counts each card's "N min read" by (`@codex/content` articleReadingSeconds).
 * The public page's reader and the studio editor read it here.
 */
export function readingSeconds(plainText: string): number {
  const words = plainText.split(/\s+/).filter(Boolean).length;
  return words === 0
    ? 0
    : Math.max(
        READING_MIN_SECONDS,
        Math.round((words / READING_WORDS_PER_MINUTE) * 60)
      );
}

/** Format bytes as `123 KB` or `4.5 MB`. Returns empty string for falsy input. */
export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  // GB past 1024 MB (Codex-a6ofh.1.6): a library total, or one long film,
  // read "6553.6 MB" where the creator thinks in gigabytes.
  if (bytes < 1024 ** 3) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

/**
 * Format seconds as a length in prototype H's words: `3s`, `5 min`, `1h 5m`.
 * The cards' one formatter, so a length reads "22 min" and a piece under way
 * "10 min left" (the owner's pick over "12m left", Codex-4mxee.5). To the
 * nearest minute, the rule a portal's own page counts by: cut off instead, one
 * recording of 3:48 was "3 min" here and "4 min" there. Returns an empty string
 * for falsy input.
 */
export function formatDurationHuman(
  seconds: number | null | undefined
): string {
  if (!seconds) return '';
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** Format an ISO date string as `1 Jan 2026`. */
export function formatDate(dateStr: string | Date): string {
  return shortDateFormatter.format(new Date(dateStr));
}

/**
 * London, not the runtime's zone: a sentence date renders on the server (UTC)
 * and again in the browser, and two zones a day apart near midnight would
 * print two different days for one page.
 */
const SENTENCE_DATE_TIME_ZONE = 'Europe/London';

const dayMonthFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'long',
  timeZone: SENTENCE_DATE_TIME_ZONE,
});

const dayMonthYearFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: SENTENCE_DATE_TIME_ZONE,
});

const yearFormatter = new Intl.DateTimeFormat(LOCALE, {
  year: 'numeric',
  timeZone: SENTENCE_DATE_TIME_ZONE,
});

const weekdayFormatter = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  timeZone: SENTENCE_DATE_TIME_ZONE,
});

const isoDayFormatter = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: SENTENCE_DATE_TIME_ZONE,
});

/**
 * The calendar day an instant falls on in London, as `2026-12-13`: one day for
 * one page wherever it renders (For you's "same as yesterday" picks).
 */
export function formatLondonDay(date: string | Date): string {
  return isoDayFormatter.format(new Date(date));
}

/**
 * A date's weekday, to sit inside a sentence: `Monday` ("New since Monday").
 * London's, as the sentence dates are.
 */
export function formatSentenceWeekday(date: string | Date): string {
  return weekdayFormatter.format(new Date(date));
}

/**
 * Format a date to sit inside a sentence: `12 November`, with the year only
 * when it is not this year's (`12 November 2027`).
 */
export function formatSentenceDate(
  dateStr: string | Date,
  now: Date = new Date()
): string {
  const date = new Date(dateStr);
  return yearFormatter.format(date) === yearFormatter.format(now)
    ? dayMonthFormatter.format(date)
    : dayMonthYearFormatter.format(date);
}

/**
 * Format an instant as a 24-hour clock time in the RUNTIME's zone: `16:00`.
 *
 * For copy built in the browser about a moment the reader acts on ("try again
 * after 16:00"), so it reads in their local time. Unlike the sentence dates
 * above it is not pinned to London, so never render it on the server. The
 * formatter is made per call, so it reads the zone at call time.
 */
export function formatLocalClockTime(date: Date): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

/**
 * Format a date as a relative time string (e.g. "2 days ago", "yesterday").
 * Falls back to absolute date for dates older than 30 days.
 */
export function formatRelativeTime(dateStr: string | Date): string {
  const diffMs = new Date(dateStr).getTime() - Date.now();
  const diffDay = Math.round(diffMs / 86_400_000);
  if (Math.abs(diffDay) >= 30) return formatDate(dateStr);
  if (Math.abs(diffDay) >= 1) return rtf.format(diffDay, 'day');
  const diffHr = Math.round(diffMs / 3_600_000);
  if (Math.abs(diffHr) >= 1) return rtf.format(diffHr, 'hour');
  return rtf.format(Math.round(diffMs / 60_000), 'minute');
}

/** Format pence/cents as `£12.34`. Accepts integer minor units. */
export function formatPrice(cents: number | null | undefined): string {
  if (cents == null) return '';
  return gbpFormatter.format(cents / 100);
}

const gbpCompactFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** Format pence/cents as `£1,234` (no decimals). For dashboard stats and revenue summaries. */
export function formatPriceCompact(cents: number | null | undefined): string {
  if (cents == null) return '£0';
  return gbpCompactFormatter.format(cents / 100);
}

/**
 * A price as it is said: `£9`, and `£12.99` where there are pence. For a
 * sentence or a button. In a column of figures `formatPrice` keeps them level.
 */
export function formatPriceSaid(cents: number | null | undefined): string {
  if (cents == null) return '';
  return cents % 100 === 0 ? formatPriceCompact(cents) : formatPrice(cents);
}

const countFormatter = new Intl.NumberFormat(LOCALE);

/** A whole count, grouped as the UK writes it: `1,204` views. */
export function formatCount(count: number): string {
  return countFormatter.format(count);
}

/** A name's first letter, upper-cased: a topic's or a piece's initial tile (empty for no name). */
export function firstLetter(name: string): string {
  return (Array.from(name.trim())[0] ?? '').toUpperCase();
}

/**
 * Extract avatar initials from a display name with an optional fallback.
 *
 * Resolution order:
 * 1. If `name` is non-empty: take the first letter of up to the first two
 *    whitespace-separated tokens, uppercased (max 2 chars).
 * 2. Else if `fallback` looks like an email (`includes('@')`): take the
 *    first 1–2 letters of the local part, uppercased.
 * 3. Else if `fallback` is non-empty: take the first 2 letters, uppercased.
 * 4. Else: return `'??'`.
 *
 * The `fallback` parameter is general — emails fit naturally via the `@`
 * heuristic, but any string is accepted.
 */
export function getInitials(
  name?: string | null,
  fallback?: string | null
): string {
  const trimmedName = name?.trim();
  if (trimmedName) {
    const initials = trimmedName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase();
    if (initials) return initials;
  }

  const trimmedFallback = fallback?.trim();
  if (trimmedFallback) {
    if (trimmedFallback.includes('@')) {
      const local = trimmedFallback.split('@')[0] ?? '';
      const initials = local.slice(0, 2).toUpperCase();
      if (initials) return initials;
    } else {
      const initials = trimmedFallback.slice(0, 2).toUpperCase();
      if (initials) return initials;
    }
  }

  return '??';
}

// The clock, the kind's word and a piece's progress, which every place
// shows: here beside the other formatters, not in modules of their own, as
// each module is one more file every place loads (check:weight counts them).

/** Seconds as `m:ss`, or `h:mm:ss` from the hour; `0:00` until there is a figure. */
export function clock(seconds: number): string {
  const whole =
    Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = String(whole % 60).padStart(2, '0');
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}`
    : `${minutes}:${secs}`;
}

/**
 * A piece's kind in one word, the app's own: "Video", "Recording", "Article"
 * (the `content_type_*` messages). The one table for it: a page that names a
 * kind with other words ("Reading", a plural) says so in its own. A written
 * piece is `written` in the data and `article` on a card: one word.
 */
const WORD = {
  video: m.content_type_video,
  audio: m.content_type_audio,
  written: m.content_type_article,
  article: m.content_type_article,
} as const;

export function kindWord(kind: keyof typeof WORD): string {
  return WORD[kind]();
}

/**
 * Where a piece under way is: its length (the progress's own figure, else the
 * piece's), the seconds left (never below 0), and how far through it is (a
 * percent, unrounded; null with no length). Topic pages and Your library each
 * word it and round it their own way.
 */
export function continueProgress(
  positionSeconds: number,
  ...lengths: (number | null | undefined)[]
): { length: number; left: number; percent: number | null } {
  const length = lengths.find((seconds) => !!seconds) ?? 0;
  return {
    length,
    left: Math.max(0, length - positionSeconds),
    percent: length > 0 ? (positionSeconds / length) * 100 : null,
  };
}
