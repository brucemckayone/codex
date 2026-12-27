import { describe, expect, it } from 'vitest';
import {
  fitOf,
  lengthOf,
  nameRows,
  opennessOf,
  sentenceRows,
  wallsOf,
} from './words';

const joined = (rows: string[][]) => rows.flat().join(' ');
const lines = (rows: string[][]) => rows.map((row) => row.join(' '));

describe('how words break into rows', () => {
  it('breaks a sentence after its comma', () => {
    expect(lines(sentenceRows('Go down slowly, with the breath.'))).toEqual([
      'Go down slowly,',
      'with the breath.',
    ]);
  });

  it('gives a short name one row when it stands alone, two when it does not', () => {
    expect(nameRows('Bone Deep', true)).toHaveLength(1);
    expect(nameRows('Bone Deep', false)).toHaveLength(2);
    expect(nameRows('Stillness', false)).toEqual([['Stillness']]);
  });

  it.each([
    'One',
    'Yes, yes, no, and then again, yes',
    'Supercalifragilisticexpialidocious',
    '  Spaces   everywhere  in   this one ',
    'A sentence that goes on for a good deal longer than anyone sensible would write, because someone will, and the page has to hold it.',
    Array.from({ length: 90 }, (_, i) => `word${i}`).join(' '),
  ])('loses no word and leaves no empty row: %s', (text) => {
    for (const rows of [
      sentenceRows(text),
      nameRows(text, true),
      nameRows(text, false),
    ]) {
      expect(joined(rows)).toBe(text.trim().replace(/\s+/g, ' '));
      expect(rows.length).toBeLessThanOrEqual(4);
      expect(rows.every((row) => row.length > 0)).toBe(true);
    }
  });

  it('sets a longer sentence smaller', () => {
    expect([48, 49, 80, 81].map((n) => lengthOf('x'.repeat(n)))).toEqual([
      '',
      'l2',
      'l2',
      'l3',
    ]);
  });

  it('knows the widest row for a wide screen and the widest word for a phone', () => {
    const fit = fitOf([['a', 'bb'], ['cccc']], (text) => text.length);
    expect(fit.wide).toBeCloseTo(4.03);
    expect(fit.phone).toBeCloseTo(4.03);
    expect(fitOf([['aa', 'bb']], (text) => text.length).wide).toBeCloseTo(5.03);
  });
});

describe('what the wall does at each stage', () => {
  const at = (depth: number, dawn = 0) => ({ depth, dawn });

  it('is beside you, over you, all round you at the deepest, and lifts at the last', () => {
    expect(wallsOf([at(0.2), at(0.6), at(1), at(0.3, 1)])).toEqual([
      'beside',
      'over',
      'shut',
      'lifting',
    ]);
  });

  it('closes round the only stage there is', () => {
    expect(wallsOf([at(0.5)])).toEqual(['shut']);
    expect(wallsOf([])).toEqual([]);
  });

  it('closes once and lifts once, however many stages', () => {
    for (let n = 2; n < 14; n++) {
      const walls = wallsOf(
        Array.from({ length: n }, (_, i) =>
          at((i + 1) / n, i === n - 1 ? 1 : 0)
        )
      );
      expect(walls.filter((wall) => wall === 'shut')).toHaveLength(1);
      expect(walls.indexOf('lifting')).toBe(n - 1);
    }
  });

  it('lets no light in where it is shut, all of it where it lifts', () => {
    expect(opennessOf(at(1), 'shut')).toBe(0);
    expect(opennessOf(at(1), 'lifting')).toBe(1);
    expect(opennessOf(at(0.2), 'over')).toBeGreaterThan(
      opennessOf(at(0.8), 'over')
    );
    expect(opennessOf(at(1), 'over')).toBeGreaterThan(0);
  });
});
