/** The order New is drawn in, and what it says: which day, which are large, what came before. */
import { describe, expect, it } from 'vitest';
import type { Piece } from '$lib/kinds/filters';
import { aPiece } from '../explore/__fixtures__/pieces';
import { arrivalsOf, BEFORE, dayOf, mixSaid } from './arrivals';

// A Friday. London is on UTC in December.
const NOW = new Date('2026-12-25T10:00:00.000Z');
const at = (
  id: string,
  publishedAt: string | null,
  over: Partial<Piece> = {}
) => aPiece(id, { publishedAt, ...over });
const SINCE = {
  from: '2026-12-20T09:00:00.000Z',
  first: false,
  total: 0,
  capped: false,
};
const since = (pieces: Piece[], over: Partial<typeof SINCE> = {}) => ({
  ...SINCE,
  pieces,
  total: pieces.length,
  ...over,
});
const ids = (pieces: readonly Piece[]) => pieces.map(({ id }) => id);

describe('the day it came', () => {
  it.each([
    ['2026-12-25T00:30:00.000Z', 'Today'],
    ['2026-12-24T23:30:00.000Z', 'Yesterday'],
    // More than a day ago by the clock, and yesterday by the calendar.
    ['2026-12-24T01:00:00.000Z', 'Yesterday'],
    ['2026-12-23T22:00:00.000Z', 'Wednesday'],
    ['2026-12-19T12:00:00.000Z', 'Saturday'],
    // A week ago has the same name as today: its date is said.
    ['2026-12-18T12:00:00.000Z', '18 December'],
    ['2025-11-02T12:00:00.000Z', '2 November 2025'],
  ])('%s is %s', (published, day) => {
    expect(dayOf(published, NOW)).toBe(day);
  });

  it('is by London, in summer too', () => {
    const now = new Date('2026-07-10T09:00:00.000Z');
    // Half past midnight in London, and still the day before in UTC.
    expect(dayOf('2026-07-09T23:30:00.000Z', now)).toBe('Today');
  });

  it('a clock that is behind says today, and no date says nothing', () => {
    expect(dayOf('2026-12-26T09:00:00.000Z', NOW)).toBe('Today');
    expect(dayOf(null, NOW)).toBeNull();
  });
});

describe('what came in', () => {
  const FILM = at('film', '2026-12-24T09:00:00.000Z');
  const SOUND = at('sound', '2026-12-23T09:00:00.000Z', {
    contentType: 'audio',
  });
  const OLD = Array.from({ length: 9 }, (_, i) =>
    at(`old ${i}`, new Date(Date.UTC(2026, 11, 10 - i)).toISOString())
  );

  it('is newest first, and the first two are large', () => {
    const third = at('third', '2026-12-22T09:00:00.000Z');
    const page = arrivalsOf(since([third, FILM, SOUND]), [], NOW);
    expect(ids(page.came)).toEqual(['film', 'sound', 'third']);
    expect([...page.large]).toEqual(['film', 'sound']);
    expect(page.title).toBe('New since Sunday');
    expect(page.say).toBe('Two films and one recording. Newest first.');
  });

  it('is said in one breath', () => {
    const read = at('read', null, { contentType: 'written' });
    expect(mixSaid([FILM])).toBe('One film. Newest first.');
    expect(mixSaid([read, SOUND, FILM])).toBe(
      'One film, one recording and one read. Newest first.'
    );
  });

  it('what they had seen stands after it, and is never said twice', () => {
    const page = arrivalsOf(since([FILM]), [...OLD, FILM], NOW);
    expect(page.mark).toBe('You were last here.');
    expect(page.before).toHaveLength(BEFORE);
    expect(ids(page.before)).not.toContain('film');
    expect(page.before[0]?.id).toBe('old 0');
  });

  it('a picture that is never first is last in its day, and never large', () => {
    const quiet = at('q', '2026-12-24T12:00:00.000Z', { slug: 'held' });
    const page = arrivalsOf(since([quiet, FILM, SOUND]), [], NOW);
    expect(ids(page.came)).toEqual(['film', 'q', 'sound']);
    expect([...page.large]).toEqual(['film']);
  });

  it('nor is it first of what came before', () => {
    const quiet = at('q', '2026-12-12T12:00:00.000Z', { slug: 'held' });
    const page = arrivalsOf(since([]), [quiet, ...OLD], NOW);
    expect(ids(page.before).slice(0, 3)).toEqual(['old 0', 'q', 'old 1']);
  });

  it('nothing new says since when, and what came before is there', () => {
    const page = arrivalsOf(since([]), OLD, NOW);
    expect(page.title).toBe('Nothing new since Sunday');
    expect(page.say).toBe('This is what came before.');
    expect(page.came).toEqual([]);
    expect(page.before).toHaveLength(BEFORE);
  });

  it('a first visit has this week, and then the older', () => {
    const page = arrivalsOf(since([FILM], { first: true }), OLD, NOW);
    expect(page.title).toBe('New this week');
    expect(page.mark).toBe('Before that');
    expect(page.before).toHaveLength(BEFORE);
  });

  it('a first visit in a week with nothing new has the newest there is', () => {
    const page = arrivalsOf(since([], { first: true }), OLD, NOW);
    expect(page.title).toBe('The newest work');
    expect(ids(page.came)).toEqual(ids(OLD.slice(0, 7)));
    expect(page.before).toEqual([]);
    expect(page.say).toBe('Seven films. Newest first.');
  });

  it('a space with nothing in it says that', () => {
    const page = arrivalsOf(since([], { first: true }), [], NOW);
    expect(page.came).toEqual([]);
    expect(page.before).toEqual([]);
    expect(page.say).toBe(
      'Nothing here yet. The first piece will show on this page.'
    );
  });

  it('where more came in than it lists, it does not say where they were', () => {
    const page = arrivalsOf(since([FILM], { capped: true }), OLD, NOW);
    expect(page.capped).toBe(true);
    expect(page.before).toEqual([]);
  });
});
