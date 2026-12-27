/**
 * How the big words are broken, and which stage is said alone. The server
 * decides both, so a wrong answer is in the first paint and stays there.
 */
import { describe, expect, it } from 'vitest';
import { lowestOf } from '../arc';
import { letterWidth } from '../letters';
import { type Big, bigOf, everyStage } from './words';

const TRACK = -0.035;
/** The lines as they are set. */
const lines = ({ words }: Big, { ends }: Big['wide']): string[] =>
  ends.map((end, i) => words.slice(ends[i - 1] ?? 0, end).join(' '));

describe('the big words', () => {
  it.each([
    'Stillness',
    'Return to the Shoreline',
    'The Decent Into Madness',
    'A Very Long Title That Somebody Wrote Without Thinking Of Any Phone At All',
    'Donaudampfschifffahrtsgesellschaft',
    '  Two   spaces ',
  ])('keeps every word, in order, and knows its widest line: %s', (text) => {
    for (const title of [true, false]) {
      const big = bigOf(text, TRACK, title);
      for (const set of [big.wide, big.tall]) {
        const all = lines(big, set);
        expect(all.join(' ')).toBe(text.trim().split(/\s+/).join(' '));
        expect(all.every(Boolean)).toBe(true);
        expect(set.em).toBeCloseTo(
          Math.max(...all.map((line) => letterWidth(line, TRACK))),
          6
        );
      }
    }
  });

  it('breaks a title for a phone where a wide window needs fewer lines', () => {
    const big = bigOf('Return to the Shoreline', TRACK, true);
    expect(big.tall.ends.length).toBeGreaterThan(big.wide.ends.length);
    expect(bigOf('Stillness', TRACK, true).tall.ends).toEqual([1]);
  });

  it('says which names are long: they have more of the height', () => {
    expect(bigOf('The descent', TRACK).long).toBe(false);
    expect(bigOf('What the body keeps, and what it lets go', TRACK).long).toBe(
      true
    );
  });
});

describe('the stage said alone', () => {
  const at = (...depths: number[]) =>
    depths.map((depth, i) => ({
      depth,
      dawn: i === depths.length - 1 && i ? 1 : 0,
    }));

  it('is the deepest one before the light comes back', () => {
    expect(lowestOf(at(0, 0.5, 1, 0))).toBe(2);
    expect(lowestOf(at(0, 1, 0.5, 0))).toBe(1);
    expect(lowestOf([])).toBe(-1);
  });
  it('is never the return itself', () => {
    expect(lowestOf(at(0.2, 1))).toBe(0);
  });
});

it('counts the stages in words', () => {
  expect([1, 2, 4].map(everyStage)).toEqual([
    'The whole portal',
    'Both stages',
    'All four\u00a0stages',
  ]);
});
