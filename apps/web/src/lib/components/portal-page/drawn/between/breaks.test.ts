// @vitest-environment node

import { expect, it } from 'vitest';
import { MARROW } from '../brand';
import { letterWidth } from '../letters';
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

it.each([
  'Tending the Grief',
  'Return to the Shoreline',
  'The Decent Into Madness',
  'What the River Knows',
  'Inside the letters',
])('reads in its own order over the gap, the left before the right: %s', (title) => {
  for (const [room, tall] of [
    [1210, 495],
    [1610, 594],
    [860, 422],
    [650, 560],
  ]) {
    const { rows } = across(title, ew, { room, tall });
    expect(rows.flat().filter(Boolean).join(' ')).toBe(title);
    // Nothing stands on the left under a line that begins on the right.
    const begun = rows.findIndex(([left]) => !left);
    if (begun >= 0)
      expect(rows.slice(begun).filter(([left]) => left)).toEqual([]);
  }
});

it.each([
  'Bone Deep',
  'Tending the Grief',
  'Ancestral Threads',
  'Return to the Shoreline',
])('stands on both slabs in its own letters, in any wide window: %s', (title) => {
  const own: Wide = (text) => letterWidth(text, MARROW.head.track);
  for (const [w, h] of [
    [1024, 768],
    [1366, 625],
    [1440, 900],
    [1920, 1080],
  ]) {
    const { rows } = across(title, own, { room: 0.84 * w, tall: 0.55 * h });
    for (const side of [0, 1])
      expect(rows.map((row) => row[side]).filter(Boolean)).not.toEqual([]);
  }
});

it('leaves no word of a long title alone that need not be', () => {
  const { lines } = inLines(
    'A Slow Winter of Tending Everything Your Grandmothers Could Not Say Aloud',
    ew,
    { wide: 350, tall: 260, lead: 0.965 }
  );
  expect(lines.length).toBeGreaterThan(4);
  expect(
    lines.filter((line) => !line.includes(' ') && line.length < 9)
  ).toEqual([]);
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
