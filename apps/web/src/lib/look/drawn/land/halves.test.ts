import { describe, expect, it } from 'vitest';
import { fromTheTop } from './field-of';
import { halvesOf } from './halves';

/** Read back as the graphics card reads one. */
function read(half: number): number {
  const sign = half & 0x8000 ? -1 : 1;
  const power = (half >> 10) & 31;
  const rest = half & 1023;
  if (power === 31) return sign * Number.POSITIVE_INFINITY;
  return power === 0
    ? sign * 2 ** -14 * (rest / 1024)
    : sign * 2 ** (power - 15) * (1 + rest / 1024);
}
const through = (...numbers: number[]) =>
  [...halvesOf(Float32Array.from(numbers))].map(read);

describe('numbers in half the room', () => {
  it('are what they were, where they can be', () => {
    const exact = [
      0,
      1,
      -1,
      0.5,
      2,
      64,
      -60,
      0.25,
      1024,
      65504,
      2 ** -14,
      2 ** -24,
    ];
    expect(through(...exact)).toEqual(exact);
  });

  it('are the nearest there is, everywhere a map uses', () => {
    for (let i = 1; i < 4000; i++) {
      const x = Math.sin(i * 1.7) * 1.4 ** (i % 40) * 0.002;
      const [y] = through(x);
      const step = 2 ** Math.max(-24, Math.floor(Math.log2(Math.abs(x))) - 10);
      expect(Math.abs((y ?? 0) - Math.fround(x))).toBeLessThanOrEqual(step / 2);
    }
  });

  it('carry over when they round up to the next power', () => {
    expect(through(1.99999, 1023.9)).toEqual([2, 1024]);
    expect(through(1e9, 1e-12)).toEqual([Number.POSITIVE_INFINITY, 0]);
  });
});

it('a field from the top down has its last row first', () => {
  const out = Float32Array.from({ length: 2 * 2 * 4 }, (_, i) => i);
  const turned = fromTheTop({ out, n: 2, eye: [0, 0] }).out;
  expect([...turned]).toEqual([
    8, 9, 10, 11, 12, 13, 14, 15, 0, 1, 2, 3, 4, 5, 6, 7,
  ]);
});
