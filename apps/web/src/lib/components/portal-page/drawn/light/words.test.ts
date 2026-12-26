/**
 * Where each stage stands on the way through the dark, and what is said at the
 * turn. The server decides both, so a wrong answer is in the first paint.
 */
import { describe, expect, it } from 'vitest';
import { stageArc } from '$lib/components/ui/PortalWorld/world-model';
import {
  deepestOf,
  linesOf,
  rowOf,
  tellStages,
  titleOf,
  turnOf,
} from './words';

const stages = (n: number) =>
  Array.from({ length: n }, (_, i) => stageArc(i, n));
const kinds = (n: number) => tellStages(stages(n)).map((one) => one.kind);

describe('the way down and up', () => {
  it('starts in the day, has one lowest point, and ends where it gets light', () => {
    expect(kinds(1)).toEqual(['low']);
    expect(kinds(2)).toEqual(['low', 'dawn']);
    expect(kinds(3)).toEqual(['first', 'low', 'dawn']);
    expect(kinds(5)).toEqual(['first', 'mid', 'mid', 'low', 'dawn']);
    for (let n = 1; n <= 14; n++) {
      const all = kinds(n);
      expect(all.filter((kind) => kind === 'low')).toHaveLength(1);
      expect(all.indexOf('dawn')).toBe(n > 1 ? n - 1 : -1);
    }
  });

  it('keeps the day longer when there are many, and goes down evenly', () => {
    expect(kinds(12).filter((kind) => kind === 'first')).toHaveLength(3);
    const down = tellStages(stages(12))
      .filter((one) => one.kind === 'mid')
      .map((one) => one.t);
    expect(down[0]).toBe(0);
    expect(down.at(-1)).toBe(1);
    expect(down).toEqual([...down].sort((a, b) => a - b));
  });

  it('is never lowest where it gets light, whatever the creator chose', () => {
    expect(
      deepestOf([
        { depth: 0.2, dawn: 1 },
        { depth: 1, dawn: 1 },
      ])
    ).toBe(0);
  });

  it('steps to the right on the way down, and never off the page', () => {
    for (const n of [1, 2, 4, 12]) {
      const deepest = deepestOf(stages(n));
      const across = Array.from(
        { length: n },
        (_, i) => rowOf('Go down slowly.', i, deepest, n).x
      );
      expect(across).toEqual([...across].sort((a, b) => a - b));
      expect(Math.min(...across)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...across)).toBeLessThanOrEqual(1);
    }
  });
});

describe('what is said at the turn', () => {
  it.each<[string | null, (string | null)[]]>([
    [
      'You do not climb out. It gets light. Then you rest.',
      ['You do not climb out.', 'It gets light.', 'Then you rest.'],
    ],
    ['It gets light.', [null, 'It gets light.', null]],
    [null, [null, null, null]],
  ])('%s', (about, [dark, sky, rest]) => {
    expect(turnOf(about)).toEqual({ dark, sky, rest });
  });

  it('is nothing when the first sentence is long: every word stays below', () => {
    const about = `${'A long way of saying it, '.repeat(4)}and on. Short.`;
    expect(turnOf(about)).toEqual({ dark: null, sky: null, rest: about });
  });
});

it.each([
  // Each word on its own line: the widest is a third narrower than "The Decent".
  ['The Decent Into Madness', 4],
  // One line more would be no larger: its longest word stands alone already.
  ['Return to the Shoreline', 3],
  ['Ancestral Threads', 2],
  ['Home', 1],
])('gives the title one more line only where its letters grow: %s', (title, n) => {
  const { tall } = titleOf(title, -0.035);
  expect(tall.ends).toHaveLength(n);
  expect(tall.em).toBeLessThanOrEqual(linesOf(title, -0.035).tall.em);
});

it('sets a text in more lines on a phone, and loses no word', () => {
  const text = 'I do not take you anywhere I have not been myself.';
  const { words, wide, tall } = linesOf(text, -0.035);
  expect(words.join(' ')).toBe(text);
  expect(tall.ends.length).toBeGreaterThan(wide.ends.length);
  for (const { ends } of [wide, tall]) expect(ends.at(-1)).toBe(words.length);
});
