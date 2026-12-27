import { describe, expect, it } from 'vitest';
import type { PlaybackProgress } from '$lib/collections';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import { saidOf, whereOf } from './been';

const at = (hour: number) =>
  new Date(Date.UTC(2026, 11, 25, hour)).toISOString();
const row = (
  contentId: string,
  hour: number,
  over: Partial<PlaybackProgress> = {}
) =>
  ({
    contentId,
    positionSeconds: 300,
    durationSeconds: 600,
    completed: false,
    percentComplete: 50,
    updatedAt: at(hour),
    syncedAt: null,
    ...over,
  }) as PlaybackProgress;
const served = (id: string, hour: number) =>
  ({
    id,
    title: id,
    duration: 600,
    progress: {
      positionSeconds: 60,
      durationSeconds: 600,
      completed: false,
      percentComplete: 10,
      updatedAt: at(hour),
    },
  }) as ContinueWatchingItem;

describe('where somebody is', () => {
  it('puts the last one played first, from either place that knows', () => {
    const where = whereOf([served('a', 8), served('b', 6)], [row('c', 7)]);
    expect([...where.begun.keys()]).toEqual(['a', 'c', 'b']);
    expect(where.left.get('a')).toContain('9');
  });

  it("takes this browser's row when it is the later one, and not when it is older", () => {
    expect(whereOf([served('a', 6)], [row('a', 7)]).begun.get('a')).toBeCloseTo(
      0.5
    );
    expect(whereOf([served('a', 8)], [row('a', 7)]).begun.get('a')).toBeCloseTo(
      0.1
    );
  });

  it('knows what they finished here, the last one first', () => {
    const where = whereOf(
      [],
      [
        row('a', 5, { completed: true }),
        row('b', 6, { practiceCompletedAt: at(9) }),
      ]
    );
    expect([...where.finished]).toEqual(['b', 'a']);
    expect(where.begun.size).toBe(0);
  });

  it('leaves out what was taken off Carry on, and what never began', () => {
    const where = whereOf(
      [served('a', 6)],
      [row('a', 6, { dismissedAt: at(7) }), row('b', 7, { positionSeconds: 0 })]
    );
    expect(where.begun.size + where.finished.size).toBe(0);
  });

  it('keeps a place for what is under way before its rows are in', () => {
    const where = whereOf(
      [],
      [row('a', 7), row('c', 7, { completed: true })],
      ['b', 'c', 'd']
    );
    expect([...where.begun.keys()]).toEqual(['a', 'b', 'd']);
    expect(where.left.get('b')).toBe('');
  });
});

describe('what is said of it under its title', () => {
  const film = { id: 'a', kind: 'video' as const, what: 'Film, 10 min' };
  const said = (over: Partial<PlaybackProgress> | null, kind = film.kind) =>
    saidOf(whereOf([], over ? [row('a', 7, over)] : []), { ...film, kind });

  it('is what it is, until they have begun it', () => {
    expect(said(null)).toEqual({
      what: 'Film, 10 min',
      at: null,
      finished: false,
    });
  });

  it('is what is left of it, with its kind first', () => {
    expect(said({}).what).toBe('Film, 5 min left');
    // With no length known there are no minutes to say.
    expect(said({ durationSeconds: 0 }, 'written' as 'video').what).toBe(
      'Read. Just begun'
    );
  });

  it('is what it is, with a tick, once it is finished', () => {
    expect(said({ completed: true })).toEqual({
      what: 'Film, 10 min',
      at: null,
      finished: true,
    });
  });

  it('is what it is while how far is still on its way', () => {
    const where = whereOf([], [], ['a']);
    expect(saidOf(where, film).what).toBe('Film, 10 min');
  });
});
