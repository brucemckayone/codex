import { describe, expect, it } from 'vitest';
import type { Bundle } from '../draw/bundle';
import { type Box, type DownInput, downStream, topStreams } from './draw';

const box = (l: number, t: number, w = 100, h = 60): Box => ({
  l,
  t,
  r: l + w,
  b: t + h,
});
/** Every point of a drawing. */
const points = (drawn: Bundle): [number, number][] =>
  [
    ...`${drawn.pale}${drawn.lit}${drawn.ink}`.matchAll(
      /(-?[\d.]+) (-?[\d.]+)/g
    ),
  ].map(([, x, y]) => [Number(x), Number(y)]);
const lines = (d: string) => d.split('M').length - 1;
const near = (drawn: Bundle, y: number) =>
  points(drawn)
    .filter((q) => Math.abs(q[1] - y) < 12)
    .map(([x]) => x);

describe('Explore’s streams', () => {
  const top = {
    width: 1200,
    height: 420,
    say: box(60, 120, 400, 30),
    words: [box(60, 300), box(400, 300), box(800, 300)],
    narrow: false,
    source: null,
    share: [0, 0.25, 1],
  };

  it('come down beside each topic’s words, and never over them', () => {
    const drawn = topStreams(top);
    expect(drawn).toHaveLength(3);
    drawn.forEach((one, i) => {
      const left = top.words[i]?.l ?? 0;
      const across = near(one, 330);
      expect(across.length).toBeGreaterThan(0);
      expect(Math.max(...across)).toBeLessThan(left);
      expect(Math.min(...across)).toBeGreaterThan(left - 50);
    });
  });

  it('are inked by how much of the topic they have been through', () => {
    const inked = topStreams(top).map((one) => lines(one.ink));
    expect(inked[0]).toBeLessThan(inked[1] ?? 0);
    expect(inked[1]).toBeLessThan(inked[2] ?? 0);
  });

  it('come out of the mark on a phone, and leave above each topic', () => {
    const words = [box(80, 260), box(80, 320)];
    const drawn = topStreams({
      ...top,
      width: 390,
      height: 400,
      words,
      say: box(80, 150, 280, 60),
      narrow: true,
      source: { x: 38, w: 36 },
    });
    drawn.forEach((one, i) => {
      const [first] = points(one).sort((a, b) => a[1] - b[1]);
      expect(Math.abs((first?.[0] ?? 0) - 38)).toBeLessThan(8);
      const top = words[i]?.t ?? 0;
      // Clear of the words where they begin; it sinks a little past them.
      const over = points(one).filter(([x]) => x > 85 && x < 180);
      expect(over.length).toBeGreaterThan(0);
      expect(Math.max(...over.map(([, y]) => y))).toBeLessThan(top + 8);
    });
  });

  it('draw the same lines every time', () => {
    expect(topStreams(top)).toEqual(topStreams(top));
  });
});

describe('a topic’s stream', () => {
  const down: DownInput = {
    width: 1200,
    height: 2000,
    within: box(100, 0, 1000, 1500),
    items: [
      { box: box(700, 200, 300, 200), side: 'r', state: 'here', now: true },
      { box: box(300, 500, 200, 130), side: 'l', state: 'later', now: false },
    ],
    narrow: false,
    source: null,
    end: { y: 1600, ground: true },
  };

  it('reaches the picture of each thing that hangs from it', () => {
    const { hooks, beads } = downStream(down);
    expect(hooks).toHaveLength(2);
    const ends = hooks.map((one) => points(one).map(([x]) => x));
    expect(Math.max(...(ends[0] ?? []))).toBeGreaterThan(695);
    expect(Math.min(...(ends[1] ?? []))).toBeLessThan(505);
    expect(beads.map((one) => one.state)).toEqual(['here', 'later']);
  });

  it('is red as far as where they are, and no further', () => {
    const { come } = downStream(down);
    expect(come).not.toBeNull();
    const deepest = Math.max(...points(come as Bundle).map(([, y]) => y));
    expect(deepest).toBeGreaterThan(240);
    expect(deepest).toBeLessThan(275);
  });

  it('is red to its end when all of it is behind them', () => {
    const done = down.items.map((one) => ({
      ...one,
      state: 'done' as const,
      now: false,
    }));
    const { come } = downStream({ ...down, items: done });
    const deepest = Math.max(...points(come as Bundle).map(([, y]) => y));
    expect(deepest).toBeGreaterThan(1590);
  });

  it('goes on under the ground only where a portal goes deeper', () => {
    expect(downStream(down).under?.from).toBe(1600);
    expect(
      downStream({ ...down, end: { y: 1600, ground: false } }).under
    ).toBeNull();
  });

  it('is drawn with nothing hanging from it', () => {
    const { hooks, come, whole } = downStream({ ...down, items: [] });
    expect(hooks).toEqual([]);
    expect(come).toBeNull();
    expect(whole.ink).toMatch(/^M/);
    expect(whole.ink).not.toMatch(/NaN|Infinity/);
  });
});
