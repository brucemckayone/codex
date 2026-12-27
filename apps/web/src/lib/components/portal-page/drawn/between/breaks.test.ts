// @vitest-environment node

import { expect, it } from 'vitest';
import { across, inLines, type Wide } from './breaks';

const ew: Wide = (text) => text.length * 0.5;
const ROOM = { wide: 900, tall: 500, lead: 0.97 };

/** Every way to put words on so many lines. */
function* ways(words: string[], rows: number): Generator<string[]> {
  if (rows === 1) yield [words.join(' ')];
  else
    for (let i = 1; i <= words.length - rows + 1; i++)
      for (const rest of ways(words.slice(i), rows - 1))
        yield [words.slice(0, i).join(' '), ...rest];
}

it.each([
  'Home',
  'Bone Deep',
  'Return to the Shoreline',
  'When the Body Speaks and Nobody Listens',
])('sets a title as large as any way of breaking it could: %s', (title) => {
  const words = title.split(' ');
  const best = Math.max(
    ...words.flatMap((_, i) =>
      [...ways(words, i + 1)].map((lines) =>
        Math.min(
          ROOM.wide / Math.max(...lines.map(ew)),
          ROOM.tall / (lines.length * ROOM.lead)
        )
      )
    )
  );
  const { f, lines } = inLines(title, ew, ROOM);
  expect(f).toBeGreaterThan(best * 0.998);
  expect(f * Math.max(...lines.map(ew))).toBeLessThan(ROOM.wide + 0.01);
  expect(lines.join(' ')).toBe(title);
});

it('keeps a small word with what it belongs to, where there is room', () => {
  expect(
    inLines('Inside the letters', ew, { ...ROOM, wide: 1200, tall: 300 }).lines
  ).toEqual(['Inside', 'the letters']);
});

it('does not try every way: thirty words are as soon done as three', () => {
  const words = Array.from({ length: 30 }, (_, i) => `word${i}`);
  const title = words.join(' ');
  let asked = 0;
  const counted: Wide = (text) => {
    asked++;
    return ew(text);
  };
  const set = inLines(title, counted, ROOM);
  const over = across(title, counted, { room: 1200, tall: 500 });
  expect(asked).toBeLessThan(5000);
  expect(set.lines.join(' ')).toBe(title);
  expect(
    [0, 1]
      .flatMap((k) => over.rows.map((row) => row[k]).filter(Boolean))
      .join(' ')
  ).toBe(title);
});
