/** How much of each stage is said at once, and how the questions stand. */
import { describe, expect, it } from 'vitest';
import {
  columnsOf,
  growsBy,
  longOf,
  riftOf,
  type Screen,
  tellStages,
  USUAL,
} from './words';

const stagesOf = (n: number, practices = 3, about: string | null = 'It is.') =>
  Array.from({ length: n }, (_, i) => ({
    dawn: i === n - 1 ? 1 : 0,
    about,
    practices: Array.from({ length: practices }, (_, k) => ({
      title: `Practice ${k}`,
      kind: 'Film',
      min: 5,
    })),
  }));
const none = new Set<number>();
const PHONE: Screen = { W: 390, H: 844, phone: true };

describe('how much of a stage is said', () => {
  it('says all of it where there are few stages, and few practices', () => {
    for (const one of tellStages(stagesOf(4), none))
      expect(one).toEqual({ brief: false, shown: 3, more: null });
  });

  it('keeps the rest of a long list behind a button, and shows it when asked', () => {
    const long = stagesOf(3, 9);
    expect(tellStages(long, none)[0]).toEqual({
      brief: false,
      shown: 3,
      more: 'Six\u00a0more practices',
    });
    expect(tellStages(long, new Set([0]))[0]).toEqual({
      brief: false,
      shown: 9,
      more: 'Show less',
    });
  });

  it('says each of many stages in short, but not the lowest and not the last', () => {
    const told = tellStages(stagesOf(9), none);
    expect(told.map(({ brief }) => brief)).toEqual([
      ...Array(7).fill(true),
      false,
      false,
    ]);
    expect(told[0].more).toBe('More about this stage');
    expect(tellStages(stagesOf(9, 2, null), none)[0].more).toBeNull();
  });

  it('has nothing to say of a portal with nothing in it', () => {
    expect(tellStages([], none)).toEqual([]);
    expect(tellStages(stagesOf(1, 0), none)[0]).toEqual({
      brief: false,
      shown: 0,
      more: null,
    });
  });
});

describe('the questions', () => {
  const ask = (n: number, long = 1) =>
    Array.from({ length: n }, () => ({
      q: 'What if I am having a hard time right now?',
      a: 'If you are in crisis, please start with someone who can sit with you in person. '.repeat(
        long
      ),
    }));

  it('stand in one column while any one of them fits when it is open', () => {
    expect(columnsOf(ask(3), USUAL)).toEqual([[0, 1, 2]]);
    expect(columnsOf([], USUAL)).toEqual([]);
  });

  it('stand in more columns when they are many, and none is left out', () => {
    for (const screen of [USUAL, PHONE]) {
      const columns = columnsOf(ask(14, 2), screen);
      expect(columns.length).toBeGreaterThan(1);
      expect(columns.flat()).toEqual(Array.from({ length: 14 }, (_, i) => i));
      expect(columns.every((column) => column.length > 0)).toBe(true);
    }
  });

  it('gives a very long answer a column of its own, and no empty one before it', () => {
    expect(columnsOf(ask(1, 30), PHONE)).toEqual([[0]]);
  });

  it('stand in more columns in a lower window, where fewer of them fit', () => {
    const low = { ...USUAL, W: 1366, H: 600 };
    expect(columnsOf(ask(3), low).length).toBeGreaterThan(1);
  });

  it('know how much taller they get when the longest answer is the open one', () => {
    const faq = [...ask(1), ...ask(1, 6)];
    expect(growsBy(faq, [0, 1], 0, USUAL)).toBeGreaterThan(100);
    expect(growsBy(faq, [0, 1], 1, USUAL)).toBe(0);
    expect(growsBy(faq, [0, 1], undefined, USUAL)).toBeGreaterThan(
      growsBy(faq, [0, 1], 0, USUAL)
    );
  });

  it('opens between two edges of its own that meet at the right', () => {
    const points = riftOf(1).match(/[\d.]+% calc\([^)]*\)/g) ?? [];
    expect(points).toHaveLength(114);
    expect(points[56]).toBe('100.0% calc(60.0% + 0.0px)');
    expect(points[57]).toBe('100.0% calc(60.0% - 0.0px)');
    expect(riftOf(2)).not.toBe(riftOf(1));
  });
});

it('sets long words smaller, and very long ones smaller still', () => {
  expect([20, 131, 201].map((n) => longOf('a'.repeat(n), 130, 200))).toEqual([
    0, 1, 2,
  ]);
});
