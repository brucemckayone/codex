import { describe, expect, it } from 'vitest';
import { clearOfMorning, dark } from './way';

describe('pale words that come up from below', () => {
  const W = 390;
  const sky = { ...dark({ W, H: 844, narrow: true }, 0.9, 1), morn: 700 };
  // "Re-entry," and "gently.": the edge rises to the right, so the longer line meets it first.
  const lines = [
    { r: 366, b: 160 },
    { r: 264, b: 236 },
  ];

  it('are not there while the longest of their lines reaches into the light', () => {
    expect(clearOfMorning(sky, lines, 540, W)).toBe(0);
    // Their left ends have been in the dark for long.
    const left = lines.map(({ b }) => ({ r: 20, b }));
    expect(clearOfMorning(sky, left, 400, W)).toBe(1);
    expect(clearOfMorning(sky, lines, 400, W)).toBe(0);
  });

  it('are all there once every line is clear of it', () => {
    expect(clearOfMorning(sky, lines, 180, W)).toBe(1);
    const steps = Array.from({ length: 30 }, (_, i) =>
      clearOfMorning(sky, lines, 540 - i * 14, W)
    );
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });

  it('are there when nothing could be measured', () => {
    expect(clearOfMorning(sky, [], 540, W)).toBe(1);
  });
});
