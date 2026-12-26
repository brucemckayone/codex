/** Where the threads of "The gathering" go, for stages of every length. */
import { describe, expect, it } from 'vitest';
import { acrossAt, heightAt } from './lines';
import { falling, fallOf, type Sheet, scaled } from './place';

describe('the edge where the day ends', () => {
  const windows = [760, 1024, 1280, 1440, 1920].map(
    (W): Sheet => ({ W, H: 900, phone: false, u: W / 1440 })
  );
  // As tall as practices are: a name and what it is; with a name of two lines; and many or none.
  const lists = [
    [],
    [58],
    [58, 58],
    [58, 58, 58],
    [86, 58, 58],
    [120, 130, 90],
    // As many as ever stand on the threads (MOST).
    [58, 58, 58, 58],
  ];

  it.each(
    windows
  )('runs clear of the words beside it, and leaves room for the practices, %o', (sheet) => {
    const { X, U } = scaled(sheet);
    for (const from of [X(204), X(300)])
      for (let words = 240; words <= 760; words += 20)
        for (const heights of lists) {
          const of = {
            from,
            left: X(590),
            words: U(words),
            heights: heights.map(U),
          };
          const { c1, c2, dip, h, knot, tops } = fallOf(sheet, of);
          const edge = falling([from, 0], [knot, h], c1, c2, h, 1, dip);
          // A little over two windows at the most: it bends before it grows.
          expect(h).toBeLessThan(U(2100));
          const told = JSON.stringify({ from, words, heights, h });
          // Half of its own width, and what it stirs, is less than this.
          expect(acrossAt(edge, of.words), told).toBeLessThan(of.left - U(40));
          if (tops.length)
            expect(
              tops[0] - (heightAt(edge, X(446)) ?? 0),
              told
            ).toBeGreaterThan(U(20));
        }
  });
});
