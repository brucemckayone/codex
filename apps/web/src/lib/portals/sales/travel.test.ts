/**
 * The world's travel between a portal page's chapters (Codex-4mxee.10.2;
 * prototype H round P5b): a critically damped spring, slower than the page.
 */
import { describe, expect, it } from 'vitest';
import { restAt, travelAt, travelTo } from './travel';

const A = { travel: 0, depth: 0.1, dawn: 0, phase: 0.5 };
const B = { travel: 3, depth: 0.6, dawn: 0, phase: 0.5 };

describe('the travel', () => {
  it('rests where it was put', () => {
    expect(travelAt(restAt(A, 0), 5000)).toEqual({
      arc: A,
      speed: { travel: 0, depth: 0, dawn: 0, phase: 0 },
      resting: true,
    });
  });

  it('sets off gently, never overshoots, and arrives within about two seconds', () => {
    const t = travelTo(restAt(A, 0), B, 0);
    const early = travelAt(t, 50).arc.travel;
    const mid = travelAt(t, 400).arc.travel;
    expect(early).toBeGreaterThan(0);
    // Under a twentieth of the way in its first 50 ms (critically damped: it starts at rest).
    expect(early).toBeLessThan(3 / 20);
    expect(mid).toBeGreaterThan(early);
    for (let ms = 0; ms <= 3000; ms += 50)
      expect(travelAt(t, ms).arc.travel).toBeLessThanOrEqual(3);
    expect(travelAt(t, 2200).resting).toBe(true);
    expect(travelAt(t, 2200).arc).toEqual(B);
  });

  it('keeps its speed when the next chapter is named mid-way', () => {
    const t = travelTo(restAt(A, 0), B, 0);
    const moving = travelAt(t, 300);
    const again = travelTo(t, { ...B, travel: 4 }, 300);
    expect(again.v0.travel).toBeCloseTo(moving.speed.travel, 6);
    expect(travelAt(again, 300).arc.travel).toBeCloseTo(moving.arc.travel, 6);
  });
});
