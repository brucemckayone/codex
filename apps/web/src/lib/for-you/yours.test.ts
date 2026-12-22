/**
 * For you, the person's own half (Codex-4mxee.5.2): the rules its parts draw
 * by, as pure functions.
 */
import { describe, expect, it } from 'vitest';
import type { EnrolledJourneyCard } from '$lib/page-builder';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import { formatPrice } from '$lib/utils/format';
import type { ForYouPiece, ForYouRead } from './types';
import {
  continueCount,
  continueShown,
  newSinceFrom,
  newSinceShown,
  portalsInOrder,
  portalsTally,
  savingLine,
  sinceWords,
  startHereShows,
  startPickOf,
  yearSaving,
} from './yours';

const PLAYED = '2026-12-10T09:00:00.000Z';
const LATER = '2026-12-10T10:00:00.000Z';
const EARLIER = '2026-12-10T08:00:00.000Z';

function item(id: string, updatedAt = PLAYED): ContinueWatchingItem {
  return {
    id,
    title: `Piece ${id}`,
    slug: id,
    organizationSlug: 'org',
    thumbnail: null,
    contentType: 'video',
    duration: 600,
    progress: {
      positionSeconds: 120,
      durationSeconds: 600,
      completed: false,
      percentComplete: 20,
      updatedAt,
      practiceCompletedAt: null,
      dismissedAt: null,
    },
    accessType: 'purchased',
    purchaseDisputedAt: null,
  } as ContinueWatchingItem;
}

function piece(id: string, over: Partial<ForYouPiece> = {}): ForYouPiece {
  return {
    id,
    title: id,
    contentType: 'video',
    isFree: true,
    isPurchasable: false,
    isTierGated: false,
    isFollowerGated: false,
    isTeamOnly: false,
    priceCents: null,
    mediaItem: { durationSeconds: 600 },
    ...over,
  } as unknown as ForYouPiece;
}

const ok = <T>(value: T): ForYouRead<T> => ({ ok: true, value });
const failed = { ok: false } as const;

describe('yearSaving: the year’s saving, from the annual price', () => {
  it('is what a year at once saves on twelve months', () => {
    expect(yearSaving(1000, 9600)).toEqual({
      percent: 20,
      yearCents: 9600,
      twelveMonthsCents: 12000,
    });
  });

  it('rounds to a whole percent', () => {
    expect(yearSaving(999, 9990)?.percent).toBe(17);
  });

  it('is nothing when the year saves nothing, or a price is missing', () => {
    expect(yearSaving(1000, 12000)).toBeNull();
    expect(yearSaving(1000, 13000)).toBeNull();
    expect(yearSaving(1000, null)).toBeNull();
    expect(yearSaving(0, 9600)).toBeNull();
  });

  it('says it in GBP, with the app’s own currency formatter', () => {
    const saving = yearSaving(1000, 9600);
    if (!saving) throw new Error('expected a saving');
    const line = savingLine(saving);

    expect(line).toContain('20%');
    expect(line).toContain(formatPrice(9600));
    expect(line).toContain(formatPrice(12000));
    expect(formatPrice(9600)).toBe('£96.00');
  });
});

describe('continueShown: Continue after this device’s own stores', () => {
  it('keeps what is under way', () => {
    expect(continueShown([item('a'), item('b')], []).map((x) => x.id)).toEqual([
      'a',
      'b',
    ]);
  });

  it('drops a piece removed here after its last play, at once', () => {
    const shown = continueShown(
      [item('a'), item('b')],
      [{ contentId: 'a', dismissedAt: LATER }]
    );
    expect(shown.map((x) => x.id)).toEqual(['b']);
  });

  it('keeps a piece played again after it was removed', () => {
    const shown = continueShown(
      [item('a', LATER)],
      [{ contentId: 'a', dismissedAt: EARLIER }]
    );
    expect(shown.map((x) => x.id)).toEqual(['a']);
  });

  it('drops a piece marked as finished here, until it is played again', () => {
    const finished = { contentId: 'a', completed: true, updatedAt: LATER };
    expect(continueShown([item('a')], [finished])).toEqual([]);
    expect(
      continueShown([item('a', LATER)], [{ ...finished, updatedAt: EARLIER }])
    ).toHaveLength(1);
  });

  it('drops a practice marked done here', () => {
    expect(
      continueShown(
        [item('a')],
        [{ contentId: 'a', practiceCompletedAt: LATER }]
      )
    ).toEqual([]);
  });
});

describe('continueCount: the heading’s count', () => {
  it('is everything in progress, less what this device has dropped', () => {
    // 100 in progress, 12 served, 2 of them dropped here.
    expect(continueCount(100, 12, 10)).toBe(98);
  });

  it('is never under what is shown', () => {
    expect(continueCount(0, 3, 3)).toBe(3);
  });
});

describe('startHereShows: Start here only when nothing is started', () => {
  it('shows with nothing in progress and no portal', () => {
    expect(startHereShows(ok({ items: [], total: 0 }), ok([]), 0)).toBe(true);
  });

  it('hides when something is in progress', () => {
    expect(
      startHereShows(ok({ items: [item('a')], total: 1 }), ok([]), 1)
    ).toBe(false);
  });

  it('hides when everything in progress was just dropped here, but a portal holds them', () => {
    expect(
      startHereShows(ok({ items: [], total: 0 }), ok([{ pageId: 'p' }]), 0)
    ).toBe(false);
  });

  it('hides when a read failed: a failure is not "nothing started"', () => {
    expect(startHereShows(failed, ok([]), 0)).toBe(false);
    expect(startHereShows(ok({ items: [], total: 0 }), failed, 0)).toBe(false);
  });
});

describe('startPickOf: the one way in', () => {
  it('is the newest free film of five minutes or more', () => {
    const pick = startPickOf([
      piece('short', { mediaItem: { durationSeconds: 120 } } as never),
      piece('paid', { isFree: false, isPurchasable: true, priceCents: 500 }),
      piece('long'),
    ]);
    expect(pick?.id).toBe('long');
  });

  it('falls back to the newest free piece of any kind', () => {
    const pick = startPickOf([
      piece('members', { isFree: false, isTierGated: true }),
      piece('essay', { contentType: 'written', mediaItem: null } as never),
    ]);
    expect(pick?.id).toBe('essay');
  });

  it('is nothing when nothing is free', () => {
    expect(
      startPickOf([piece('members', { isFree: false, isTierGated: true })])
    ).toBeNull();
  });
});

describe('New since: from when, and gone when nothing came in', () => {
  const NOW = new Date('2026-12-13T12:00:00.000Z');

  it('counts from the last visit', () => {
    expect(newSinceFrom('2026-12-12T08:00:00.000Z', NOW)).toEqual({
      from: '2026-12-12T08:00:00.000Z',
      first: false,
    });
  });

  it('with no visit to go by, counts this week', () => {
    expect(newSinceFrom(null, NOW)).toEqual({
      from: '2026-12-06T12:00:00.000Z',
      first: true,
    });
  });

  it('shows what came in that is not already shown above', () => {
    const read = ok({
      from: NOW.toISOString(),
      first: false,
      items: [piece('a'), piece('b')],
      total: 2,
    });
    expect(newSinceShown(read, new Set(['a'])).map((p) => p.id)).toEqual(['b']);
  });

  it('hides at zero', () => {
    const read = ok({
      from: NOW.toISOString(),
      first: false,
      items: [],
      total: 0,
    });
    expect(newSinceShown(read, new Set())).toEqual([]);
  });

  it('hides when all of it is already shown above, and on a failed read', () => {
    const read = ok({
      from: NOW.toISOString(),
      first: false,
      items: [piece('a')],
      total: 1,
    });
    expect(newSinceShown(read, new Set(['a']))).toEqual([]);
    expect(newSinceShown(failed, new Set())).toEqual([]);
  });
});

describe('Your portals: the ones you are walking first', () => {
  const card = (
    pageId: string,
    status: string,
    lastActivityAt: string | null
  ) => ({ pageId, status, lastActivityAt }) as unknown as EnrolledJourneyCard;

  it('walking (most recent first), then not started, then finished', () => {
    const order = portalsInOrder([
      card('done', 'completed', '2026-12-12T00:00:00.000Z'),
      card('new', 'not-started', null),
      card('old', 'in-progress', '2026-12-01T00:00:00.000Z'),
      card('recent', 'in-progress', '2026-12-12T00:00:00.000Z'),
    ]).map((c) => c.pageId);
    expect(order).toEqual(['recent', 'old', 'new', 'done']);
  });

  it('tallies them as the heading says them, leaving out a zero', () => {
    expect(
      portalsTally([
        card('a', 'in-progress', null),
        card('b', 'in-progress', null),
        card('c', 'not-started', null),
      ])
    ).toEqual({ walking: 2, notStarted: 1, finished: 0 });
  });
});

describe('sinceWords: since when, in the words a person uses', () => {
  // A Sunday, midday in London.
  const NOW = new Date('2026-12-13T12:00:00.000Z');

  it('yesterday, a weekday this week, last week’s day, then a date', () => {
    expect(sinceWords('2026-12-13T08:00:00.000Z', NOW)).toBe('earlier today');
    expect(sinceWords('2026-12-12T08:00:00.000Z', NOW)).toBe('yesterday');
    expect(sinceWords('2026-12-09T12:00:00.000Z', NOW)).toBe('Wednesday');
    expect(sinceWords('2026-12-06T08:00:00.000Z', NOW)).toBe('last Sunday');
    expect(sinceWords('2026-11-20T12:00:00.000Z', NOW)).toBe('20 November');
  });
});
