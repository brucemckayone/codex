/**
 * Unit tests for the pure continue-watching selector.
 *
 * These run without a database or browser — the selection rule is a pure
 * function over raw library items. The DB-backed remote (`getContinueWatching`
 * in `library.remote.ts`) delegates to this function, so exercising it here is
 * the authoritative coverage of the filter/sort/cap/map behaviour.
 */

import type { UserLibraryResponse } from '@codex/access';
import { describe, expect, it } from 'vitest';
import {
  CONTINUE_WATCHING_LIMIT,
  isInProgress,
  selectContinueWatching,
  withoutDismissed,
  withoutDonePractices,
} from './continue-watching';

type LibraryItem = UserLibraryResponse['items'][number];
type LibraryProgress = NonNullable<LibraryItem['progress']>;

interface ItemOverrides {
  id?: string;
  title?: string;
  slug?: string;
  contentType?: string;
  organizationSlug?: string | null;
  thumbnailUrl?: string | null;
  durationSeconds?: number;
  progress?: LibraryProgress | null;
  accessType?: LibraryItem['accessType'];
  purchase?: LibraryItem['purchase'];
}

/** Build a fully-shaped library item; `progress` is explicit (default: null). */
function makeItem(overrides: ItemOverrides = {}): LibraryItem {
  const {
    id = 'c1',
    title = 'Title',
    slug = 'title',
    contentType = 'video',
    organizationSlug = 'studio-alpha',
    thumbnailUrl = 'https://cdn/thumb.webp',
    durationSeconds = 600,
    progress = null,
    accessType = 'purchased',
    purchase = null,
  } = overrides;

  return {
    content: {
      id,
      slug,
      title,
      description: 'desc',
      thumbnailUrl,
      contentType,
      durationSeconds,
      organizationId: 'org-1',
      organizationSlug,
    },
    accessType,
    purchase,
    progress,
    // Stands alone (in no portal) — the default these tests care about, since
    // continue-watching is about resumable MEDIA, not portal membership.
    journeys: [],
  };
}

/** Build a progress record with sensible completed/percent defaults. */
function makeProgress(
  overrides: Partial<LibraryProgress> = {}
): LibraryProgress {
  const positionSeconds = overrides.positionSeconds ?? 120;
  const durationSeconds = overrides.durationSeconds ?? 600;
  return {
    positionSeconds,
    durationSeconds,
    completed: overrides.completed ?? false,
    percentComplete:
      overrides.percentComplete ??
      Math.round((positionSeconds / durationSeconds) * 100),
    updatedAt: overrides.updatedAt ?? '2026-07-16T10:00:00.000Z',
    practiceCompletedAt: overrides.practiceCompletedAt ?? null,
    dismissedAt: overrides.dismissedAt ?? null,
  };
}

describe('selectContinueWatching', () => {
  it('returns an empty array for empty input', () => {
    expect(selectContinueWatching([])).toEqual([]);
  });

  it('keeps started-but-not-completed items', () => {
    const items = [makeItem({ id: 'in-progress', progress: makeProgress() })];
    const result = selectContinueWatching(items);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('in-progress');
  });

  it('filters out completed items', () => {
    const items = [
      makeItem({
        id: 'done',
        progress: makeProgress({ completed: true, percentComplete: 100 }),
      }),
    ];
    expect(selectContinueWatching(items)).toEqual([]);
  });

  it('filters out zero-progress items', () => {
    const items = [
      makeItem({
        id: 'untouched',
        progress: makeProgress({ positionSeconds: 0, percentComplete: 0 }),
      }),
    ];
    expect(selectContinueWatching(items)).toEqual([]);
  });

  it('filters out items with no progress record', () => {
    const items = [makeItem({ id: 'no-progress', progress: null })];
    expect(selectContinueWatching(items)).toEqual([]);
  });

  it('sorts by most-recent progress (updatedAt DESC)', () => {
    const items = [
      makeItem({
        id: 'oldest',
        progress: makeProgress({ updatedAt: '2026-07-14T00:00:00.000Z' }),
      }),
      makeItem({
        id: 'newest',
        progress: makeProgress({ updatedAt: '2026-07-16T00:00:00.000Z' }),
      }),
      makeItem({
        id: 'middle',
        progress: makeProgress({ updatedAt: '2026-07-15T00:00:00.000Z' }),
      }),
    ];
    const result = selectContinueWatching(items);
    expect(result.map((i) => i.id)).toEqual(['newest', 'middle', 'oldest']);
  });

  it('caps the result to the provided limit', () => {
    const items = Array.from({ length: 20 }, (_, index) =>
      makeItem({
        id: `c${index}`,
        progress: makeProgress({
          updatedAt: `2026-07-16T00:00:${String(index).padStart(2, '0')}.000Z`,
        }),
      })
    );
    expect(selectContinueWatching(items, { limit: 5 })).toHaveLength(5);
  });

  it('defaults to CONTINUE_WATCHING_LIMIT when no limit is given', () => {
    const items = Array.from(
      { length: CONTINUE_WATCHING_LIMIT + 8 },
      (_, index) =>
        makeItem({
          id: `c${index}`,
          progress: makeProgress({
            updatedAt: `2026-07-16T00:00:${String(index).padStart(2, '0')}.000Z`,
          }),
        })
    );
    expect(selectContinueWatching(items)).toHaveLength(CONTINUE_WATCHING_LIMIT);
  });

  it('returns an empty array for a non-positive limit', () => {
    const items = [makeItem({ progress: makeProgress() })];
    expect(selectContinueWatching(items, { limit: 0 })).toEqual([]);
    expect(selectContinueWatching(items, { limit: -3 })).toEqual([]);
  });

  it('maps every field onto the compact resume shape', () => {
    const progress = makeProgress({
      positionSeconds: 300,
      durationSeconds: 600,
      percentComplete: 50,
      updatedAt: '2026-07-16T09:30:00.000Z',
    });
    const items = [
      makeItem({
        id: 'content-42',
        title: 'Deep Focus',
        slug: 'deep-focus',
        contentType: 'audio',
        organizationSlug: 'studio-beta',
        thumbnailUrl: 'https://cdn/deep-focus.webp',
        durationSeconds: 600,
        progress,
      }),
    ];

    const [item] = selectContinueWatching(items);
    expect(item).toEqual({
      id: 'content-42',
      title: 'Deep Focus',
      slug: 'deep-focus',
      organizationSlug: 'studio-beta',
      thumbnail: 'https://cdn/deep-focus.webp',
      contentType: 'audio',
      duration: 600,
      progress,
      accessType: 'purchased',
      purchaseDisputedAt: null,
    });
  });

  // The org landing's "Jump back in" rail reads these to dim a purchase that a
  // payment dispute pauses (Codex-2hxff.60).
  it('carries the access type and an open dispute on the purchase', () => {
    const items = [
      makeItem({
        id: 'disputed',
        purchase: {
          purchasedAt: '2026-10-02T10:00:00.000Z',
          priceCents: 1200,
          disputedAt: '2026-10-20T09:00:00.000Z',
        },
        progress: makeProgress({ updatedAt: '2026-07-16T10:00:00.000Z' }),
      }),
      makeItem({
        id: 'subscribed',
        accessType: 'subscription',
        progress: makeProgress({ updatedAt: '2026-07-15T10:00:00.000Z' }),
      }),
    ];
    const [disputed, subscribed] = selectContinueWatching(items);
    expect(disputed).toMatchObject({
      accessType: 'purchased',
      purchaseDisputedAt: '2026-10-20T09:00:00.000Z',
    });
    expect(subscribed).toMatchObject({
      accessType: 'subscription',
      purchaseDisputedAt: null,
    });
  });

  it('maps the "written" content type to "article"', () => {
    const items = [
      makeItem({
        id: 'essay',
        contentType: 'written',
        progress: makeProgress(),
      }),
    ];
    expect(selectContinueWatching(items)[0].contentType).toBe('article');
  });

  it('preserves null thumbnail and null organizationSlug', () => {
    const items = [
      makeItem({
        id: 'orphan',
        thumbnailUrl: null,
        organizationSlug: null,
        progress: makeProgress(),
      }),
    ];
    const [item] = selectContinueWatching(items);
    expect(item.thumbnail).toBeNull();
    expect(item.organizationSlug).toBeNull();
  });

  it('does not mutate the input array', () => {
    const items = [
      makeItem({
        id: 'a',
        progress: makeProgress({ updatedAt: '2026-07-14T00:00:00.000Z' }),
      }),
      makeItem({
        id: 'b',
        progress: makeProgress({ updatedAt: '2026-07-16T00:00:00.000Z' }),
      }),
    ];
    const originalOrder = items.map((i) => i.content.id);
    selectContinueWatching(items);
    expect(items.map((i) => i.content.id)).toEqual(originalOrder);
  });
});

describe('isInProgress', () => {
  it('is true only for started, non-completed progress', () => {
    expect(isInProgress(makeItem({ progress: makeProgress() }))).toBe(true);
  });

  it('is false for null progress', () => {
    expect(isInProgress(makeItem({ progress: null }))).toBe(false);
  });

  it('is false at zero position', () => {
    expect(
      isInProgress(makeItem({ progress: makeProgress({ positionSeconds: 0 }) }))
    ).toBe(false);
  });

  it('is false when completed', () => {
    expect(
      isInProgress(makeItem({ progress: makeProgress({ completed: true }) }))
    ).toBe(false);
  });
});

describe('a practice marked done leaves Continue (Codex-bvctn)', () => {
  const DONE_AT = '2026-12-11T09:00:00.000Z';
  /** Half played: short of the 95% `completed` flag. */
  const halfPlayed = (overrides: Partial<LibraryProgress> = {}) =>
    makeProgress({ positionSeconds: 300, durationSeconds: 600, ...overrides });

  it('is not in progress once its practice is marked done', () => {
    const item = makeItem({
      progress: halfPlayed({ practiceCompletedAt: DONE_AT }),
    });

    expect(isInProgress(item)).toBe(false);
  });

  it('leaves the server selection, after a reload', () => {
    const items = [
      makeItem({
        id: 'done-practice',
        progress: halfPlayed({
          practiceCompletedAt: DONE_AT,
          updatedAt: '2026-12-11T08:59:00.000Z',
        }),
      }),
      makeItem({ id: 'under-way', progress: halfPlayed() }),
    ];

    expect(selectContinueWatching(items).map((item) => item.id)).toEqual([
      'under-way',
    ]);
  });

  it('leaves the rail at once, from this device, before the server knows', () => {
    // Selected by the server before the completion reached it.
    const served = selectContinueWatching([
      makeItem({ id: 'practice', progress: halfPlayed() }),
      makeItem({ id: 'other', progress: halfPlayed() }),
    ]);
    // The local progress store after Mark as done (`markPracticeComplete`).
    const local = [
      { contentId: 'practice', practiceCompletedAt: DONE_AT },
      { contentId: 'other', practiceCompletedAt: null },
      { contentId: 'elsewhere' },
    ];

    expect(served.map((item) => item.id)).toEqual(['practice', 'other']);
    expect(withoutDonePractices(served, local).map((item) => item.id)).toEqual([
      'other',
    ]);
  });

  it('keeps the whole rail when nothing is marked done on this device', () => {
    const served = selectContinueWatching([
      makeItem({ id: 'a', progress: halfPlayed() }),
    ]);

    expect(withoutDonePractices(served, [])).toEqual(served);
  });
});

describe('removed from Continue stays removed (Codex-4mxee.3.3)', () => {
  const PLAYED = '2026-12-11T09:00:00.000Z';
  const REMOVED = '2026-12-11T10:00:00.000Z';
  const LATER = '2026-12-11T11:00:00.000Z';
  const underWay = (overrides: Partial<LibraryProgress> = {}) =>
    makeProgress({ updatedAt: PLAYED, ...overrides });

  it('is not in progress once removed from Continue', () => {
    const item = makeItem({ progress: underWay({ dismissedAt: REMOVED }) });

    expect(isInProgress(item)).toBe(false);
  });

  it("leaves the server's selection, on every device", () => {
    const items = [
      makeItem({ id: 'removed', progress: underWay({ dismissedAt: REMOVED }) }),
      makeItem({ id: 'under-way', progress: underWay() }),
    ];

    expect(selectContinueWatching(items).map((item) => item.id)).toEqual([
      'under-way',
    ]);
  });

  it('leaves the rail at once, from this device, before the server knows', () => {
    const served = selectContinueWatching([
      makeItem({ id: 'removed', progress: underWay() }),
      makeItem({ id: 'other', progress: underWay() }),
    ]);
    // The local progress store after `removeFromContinue`.
    const local = [
      { contentId: 'removed', dismissedAt: REMOVED },
      { contentId: 'other', dismissedAt: null },
      { contentId: 'elsewhere' },
    ];

    expect(withoutDismissed(served, local).map((item) => item.id)).toEqual([
      'other',
    ]);
  });

  it('comes back when the server saw a play after the removal (another device)', () => {
    const served = selectContinueWatching([
      makeItem({ id: 'replayed', progress: underWay({ updatedAt: LATER }) }),
    ]);

    expect(
      withoutDismissed(served, [
        { contentId: 'replayed', dismissedAt: REMOVED },
      ])
    ).toEqual(served);
  });
});
