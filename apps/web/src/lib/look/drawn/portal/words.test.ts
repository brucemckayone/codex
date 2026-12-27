import { describe, expect, it } from 'vitest';
import { insidePathOf } from '$lib/portals/inside/model';
import { dashboardWith } from './__fixtures__/dashboard';
import { doneIn, finishedBy, kindWords, onwardFrom, ringsOf } from './words';

const pathWith = (...done: string[]) =>
  insidePathOf(dashboardWith(), new Set(done));

describe('a portal’s path, drawn', () => {
  it('is a ring for each stage, with exactly the practices that are done', () => {
    const rings = ringsOf(pathWith('film', 'last'));
    expect(rings.map((r) => r.practices.map((p) => p.done))).toEqual([
      [false, true],
      [false],
      [true],
    ]);
    expect(doneIn(rings)).toBe(2);
  });

  it('goes on to what is not done yet, from here first and then from the start', () => {
    expect(onwardFrom(pathWith('read'), 1)?.contentId).toBe('sound');
    expect(onwardFrom(pathWith('sound', 'last'), 2)?.contentId).toBe('read');
    expect(onwardFrom(pathWith('read', 'film', 'sound', 'last'), 3)).toBeNull();
    // Never to the one they are on.
    expect(onwardFrom(pathWith('read', 'film', 'sound'), 3)).toBeNull();
  });
});

describe('what one more practice has finished', () => {
  it('is its stage, the whole portal, or nothing', () => {
    expect(finishedBy(pathWith('read'), pathWith('read', 'film'), 1)).toBe(
      'stage'
    );
    expect(finishedBy(pathWith(), pathWith('film'), 1)).toBeNull();
    const all = ['read', 'film', 'sound', 'last'];
    expect(finishedBy(pathWith(...all.slice(1)), pathWith(...all), 0)).toBe(
      'whole'
    );
  });
});

describe('what a practice is', () => {
  const [read, film] = pathWith().list;

  it('says what is left of the one they are part way through, and of no other', () => {
    if (!read || !film) throw new Error('no practices');
    expect(kindWords(film, null)).toBe('Film, 20 min');
    expect(kindWords(film, { n: 1, pct: 50 })).toBe(
      'Film, 20 min. 10 min left'
    );
    expect(kindWords(read, { n: 1, pct: 50 })).toBe('Read, 5 min');
    // Under a minute has still not ended.
    expect(kindWords(film, { n: 1, pct: 99 })).toBe('Film, 20 min. 1 min left');
  });
});
