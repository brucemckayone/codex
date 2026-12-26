import { describe, expect, it } from 'vitest';
import { drawnTo, goneWith, isBack, RUN, restAt, spring } from './draw-in';

describe('drawing in with the page', () => {
  it('goes as far as the page goes', () => {
    expect(drawnTo({ p: 0, y: 400, dy: RUN / 2 })).toBeCloseTo(0.5);
    expect(drawnTo({ p: 0.5, y: 400, dy: RUN })).toBe(1);
    expect(drawnTo({ p: 1, y: 400, dy: -RUN / 4 })).toBeCloseTo(0.75);
  });

  it('is open at the top of the page, however they came there', () => {
    expect(drawnTo({ p: 1, y: 0, dy: -5 })).toBe(0);
    expect(drawnTo({ p: 0.9, y: RUN / 2, dy: 0 })).toBeCloseTo(0.5);
  });

  it('rests at the nearer end, leaning the way they were going', () => {
    expect(restAt(0.3, 1, 500)).toBe(1);
    expect(restAt(0.3, -1, 500)).toBe(0);
    expect(restAt(0.7, -1, 500)).toBe(0);
    expect(restAt(0.9, 1, 20)).toBe(0);
  });

  it('comes to rest, and stays between its ends', () => {
    let state = { x: 0.6, v: 0, done: false };
    let steps = 0;
    while (!state.done && steps < 400) {
      state = spring(state.x, state.v, 1, 1 / 60);
      expect(state.x).toBeGreaterThanOrEqual(0);
      expect(state.x).toBeLessThanOrEqual(1);
      steps += 1;
    }
    expect(state.x).toBe(1);
    expect(steps).toBeLessThan(60);
  });

  it('with less movement, changes at once and only past the top', () => {
    expect(drawnTo({ p: 0, y: 200, dy: 3, still: true })).toBe(1);
    expect(drawnTo({ p: 0, y: 20, dy: 3, still: true })).toBe(0);
    expect(drawnTo({ p: 1, y: 200, dy: -3, still: true })).toBe(0);
    expect(drawnTo({ p: 1, y: 200, dy: 0, still: true })).toBe(1);
  });
});

describe('a bar that is part of the page', () => {
  /** Scrolled so, a step at a time, from the top. */
  function scrolled(...steps: number[]) {
    let [p, y] = [0, 0];
    for (const dy of steps) {
      y += dy;
      p = drawnTo({ p, y, dy });
    }
    return { p, y, back: isBack(p, y) };
  }

  it('goes with the page, and has not come back however far they go', () => {
    expect(scrolled(10).back).toBe(false);
    expect(scrolled(10, 20, 30).p).toBeCloseTo(goneWith(60));
    expect(scrolled(10, 20, 30).back).toBe(false);
    expect(scrolled(300, 900).back).toBe(false);
  });

  it('comes back over the page as they go up, as far as they go', () => {
    const { p, back } = scrolled(300, 900, -RUN / 2);
    expect(p).toBeCloseTo(0.5);
    expect(back).toBe(true);
  });

  it('is part of the page again once out of sight, and at the very top', () => {
    expect(scrolled(900, -200, 300).back).toBe(false);
    expect(scrolled(900, -900).back).toBe(false);
    // Turned round before it had gone: it never left the page.
    expect(scrolled(60, -20).back).toBe(false);
  });
});
