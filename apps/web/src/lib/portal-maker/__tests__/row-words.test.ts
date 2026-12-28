import type { PortalRow } from '@codex/shared-types';
import { describe, expect, it } from 'vitest';
import {
  inOrder,
  longestOf,
  quietOf,
  scaleOf,
  sizeLine,
  sumLine,
  wantOf,
  whenOf,
} from '../row-words';

const row = (over: Partial<PortalRow> = {}): PortalRow => ({
  id: 'p1',
  slug: 'quiet-water',
  title: 'Quiet water',
  line: '',
  cover: null,
  state: 'draft',
  pageUp: false,
  onFront: false,
  minutes: [],
  practices: 0,
  inside: 0,
  changes: 0,
  needs: [],
  changedAt: '2026-12-26T12:00:00Z',
  ...over,
});

describe('a portal that is a name and nothing else', () => {
  const just = row({ needs: ['practice', 'way_in'] });
  it('says so, and leads to its first stage', () => {
    expect(sizeLine(just)).toBe('No stages yet');
    expect(wantOf(just)).toEqual({
      text: 'Needs its first stage and a way in',
      act: 'Add a stage',
      step: 'path',
    });
  });
});

describe('what a draft needs', () => {
  it.each([
    [{ minutes: [0, 0] }, 'Needs its first practice', 'Add a practice'],
    [
      { minutes: [9], practices: 2 },
      'Needs a practice people can open',
      'Add a practice',
    ],
  ])('says it by what is there already: %o', (over, text, act) => {
    expect(wantOf(row({ needs: ['practice'], ...over }))).toMatchObject({
      text,
      act,
    });
  });

  it('leads to the first thing, and names them all', () => {
    expect(wantOf(row({ needs: ['name', 'way_in', 'payouts'] }))).toEqual({
      text: 'Needs a name, a way in and payouts set up',
      act: 'Name it',
      step: 'about',
    });
  });

  it('says two fields of its page once', () => {
    expect(
      wantOf(row({ needs: ['page:line', 'page:guide.name'] }))
    ).toMatchObject({
      text: 'Needs something its page asks for',
      step: 'page',
    });
  });

  it('says once that payouts are missing, and leads to the price', () => {
    expect(wantOf(row({ needs: ['payouts', 'payouts_space'] }))).toMatchObject({
      text: 'Needs payouts set up',
      step: 'price',
    });
    expect(wantOf(row({ needs: ['plan'] }))).toMatchObject({
      text: 'Needs its price put right',
      step: 'price',
    });
  });

  it('says that a practice has to come out, and leads to the path', () => {
    expect(wantOf(row({ needs: ['left:a', 'left:b', 'way_in'] }))).toEqual({
      text: 'Needs a practice taken out and a way in',
      act: 'See what',
      step: 'path',
    });
    // People inside a live one still have it.
    expect(wantOf(row({ state: 'live', needs: ['left:a'] }))).toBeNull();
  });

  it('says nothing else once its maker isn’t on the team any more', () => {
    expect(wantOf(row({ needs: ['maker_left', 'name', 'practice'] }))).toEqual({
      text: 'Whoever made it isn’t on the team any more, so it can’t go on sale',
      act: 'See what',
      step: 'publish',
    });
  });

  it('is ready when it needs nothing', () => {
    expect(wantOf(row())).toMatchObject({
      text: 'Ready to publish',
      step: 'publish',
    });
  });
});

describe('a live portal', () => {
  it('asks for its waiting changes, and for nothing without any', () => {
    expect(wantOf(row({ state: 'live', changes: 1 }))?.text).toBe(
      '1 change not published'
    );
    expect(wantOf(row({ state: 'live', changes: 3 }))?.text).toBe(
      '3 changes not published'
    );
    expect(wantOf(row({ state: 'live' }))).toBeNull();
  });

  it('never reads as broken for what only its next publish needs', () => {
    expect(wantOf(row({ state: 'live', needs: ['payouts'] }))).toBeNull();
  });

  it('says first that something in it was deleted', () => {
    expect(
      wantOf(row({ state: 'live', changes: 2, needs: ['gone:c1'] }))
    ).toMatchObject({ text: 'Something in it was deleted', step: 'publish' });
  });
});

describe('off sale', () => {
  it('asks for nothing, and says who still has it', () => {
    const off = row({
      state: 'off',
      needs: ['maker_left', 'way_in'],
      inside: 4,
    });
    expect(wantOf(off)).toBeNull();
    expect(quietOf(off)).toBe('People inside still have it');
    expect(quietOf({ ...off, inside: 0 })).toBe('Nobody can buy it');
  });
});

describe('sizes', () => {
  it.each([
    [[5], 1, '1 stage, 1 practice'],
    [[5, 9], 3, '2 stages, 3 practices'],
    [[0, 0], 0, '2 stages, no practices yet'],
  ])('%o with %i: %s', (minutes, practices, words) => {
    expect(sizeLine({ minutes, practices })).toBe(words);
  });

  it('draws the longest whole, and an unknown length as a small part', () => {
    const long = row({ minutes: [60, 60] });
    const short = row({ minutes: [30, null, 0] });
    expect(longestOf([long, short])).toBe(120);
    expect(scaleOf(long, 120)).toEqual({ share: 1, parts: [60, 60] });
    expect(scaleOf(short, 120)).toEqual({ share: 0.25, parts: [30, 3, 3] });
  });

  it('never divides by nothing', () => {
    const empty = row({ minutes: [null] });
    expect(scaleOf(empty, longestOf([empty])).share).toBe(1);
    expect(longestOf([])).toBe(0);
  });
});

describe('the line under the title', () => {
  const quiet = row({ state: 'live' });
  it.each([
    [[quiet], '£12', '£12 in the last 30 days.'],
    [[quiet], null, 'Nothing sold in the last 30 days.'],
    [
      [quiet, row()],
      '£12',
      '£12 in the last 30 days, and one portal wants something from you.',
    ],
    [
      [row(), row()],
      null,
      'Nothing sold in the last 30 days, and 2 portals want something from you.',
    ],
    [[quiet], undefined, ''],
    [[row()], undefined, 'One portal wants something from you.'],
    [[row(), row()], undefined, '2 portals want something from you.'],
  ])('%#', (rows, earned, words) => {
    expect(sumLine(rows, earned)).toBe(words);
  });
});

it('puts live ones first, then drafts, then those off sale, the newest first', () => {
  const at = (id: string, state: PortalRow['state'], day: string) =>
    row({ id, state, changedAt: `2026-12-${day}T00:00:00Z` });
  const rows = [
    at('off', 'off', '26'),
    at('old', 'live', '01'),
    at('draft', 'draft', '25'),
    at('new', 'live', '20'),
  ];
  expect(inOrder(rows).map((r) => r.id)).toEqual([
    'new',
    'old',
    'draft',
    'off',
  ]);
  expect(rows[0].id).toBe('off');
});

it('when somebody else changed it: the time, and the day when it isn’t today', () => {
  const now = new Date(2026, 11, 27, 15, 0);
  const at = (...when: [number, number, number, number, number]) =>
    whenOf(new Date(...when).toISOString(), now);
  expect(at(2026, 11, 27, 9, 5)).toBe('at 09:05');
  expect(at(2026, 11, 26, 23, 50)).toBe('on 26 December at 23:50');
  expect(whenOf('')).toBe('');
});
