// @vitest-environment node
/** The arithmetic of a move: how long, from where to where, cut to what. */
import { describe, expect, it } from 'vitest';
import {
  circle,
  flyDrawing,
  flyPicture,
  flyWords,
  PIECE,
  soak,
  TRAVEL,
  TURN,
} from './paths';

const box = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  width,
  height,
});

/** Where a point of the flying copy is at the start of its flight. */
function at(transform: unknown, x: number, y: number) {
  const [, dx = 0, dy = 0, s = 0] =
    /translate\((.+)px,(.+)px\) scale\((.+)\)/
      .exec(String(transform))
      ?.map(Number) ?? [];
  return { x: dx + x * s, y: dy + y * s, s };
}

describe('the soak', () => {
  const parts = [0, 0.3, 0.6, 1];
  const ends = (how: { back: boolean; under: boolean }) =>
    parts.flatMap((y) =>
      [true, false].map((leaves) => {
        const { delay, duration } = soak(y, { leaves, ...how });
        return delay + duration;
      })
    );

  it('takes a quarter of a second, there and back', () => {
    for (const back of [false, true]) {
      expect(Math.max(...ends({ back, under: false }))).toBe(250);
    }
  });

  it('goes down the page, and on Back up it', () => {
    const delays = (back: boolean) =>
      parts.map((y) => soak(y, { leaves: false, back, under: false }).delay);
    expect(delays(false)).toEqual([...delays(false)].sort((a, b) => a - b));
    expect(delays(true)).toEqual([...delays(true)].sort((a, b) => b - a));
    expect(delays(true)[0]).toBeGreaterThan(delays(true)[3] ?? 0);
  });

  it('goes down both ways under something that travels, and is over before it', () => {
    const y = (back: boolean, top: number) =>
      soak(top, { leaves: true, back, under: true }).delay;
    expect(y(true, 0)).toBe(y(false, 0));
    expect(y(true, 1)).toBeGreaterThan(y(true, 0));
    expect(Math.max(...ends({ back: false, under: true }))).toBeLessThan(
      TRAVEL
    );
  });

  it('does not run early or late for a part that starts off the screen', () => {
    const how = { leaves: true, back: false, under: false };
    expect(soak(-2, how)).toEqual(soak(0, how));
    expect(soak(5, how)).toEqual(soak(1, how));
  });
});

it('has nothing longer than 520 ms', () => {
  expect(Math.max(TURN, TRAVEL, PIECE)).toBeLessThanOrEqual(520);
});

describe('the circle', () => {
  const page = box(0, 0, 400, 800);
  const pressed = box(100, 600, 80, 80);
  const reach = (clip: string) => {
    const points = [...clip.matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g)].map(
      ([, x, y]) => Math.hypot(Number(x) - 140, Number(y) - 640)
    );
    // The hole's own points: a sheet's corners come first when there is one.
    return Math.round(points.at(clip.includes('evenodd') ? -3 : -2) ?? 0);
  };

  it('opens a hole in the page that leaves, from what was pressed past every corner', () => {
    const frames = circle(pressed, page, true);
    const first = frames[0]?.clipPath ?? '';
    const last = frames.at(-1)?.clipPath ?? '';
    expect(first).toMatch(/^polygon\(evenodd,/);
    expect(reach(first)).toBeLessThan(40);
    expect(reach(last)).toBeGreaterThan(Math.hypot(260, 640));
  });

  it('closes it onto that on Back', () => {
    const frames = circle(pressed, page, false);
    expect(reach(frames[0]?.clipPath ?? '')).toBeGreaterThan(
      Math.hypot(260, 640)
    );
    expect(reach(frames.at(-1)?.clipPath ?? '')).toBeLessThan(40);
  });

  it('is never a circle(), whose corners Chromium can paint black', () => {
    for (const { clipPath } of circle(pressed, page, true)) {
      expect(clipPath).not.toContain('circle');
    }
  });
});

describe('what travels', () => {
  it('starts lying on what was pressed and lands on its place at its own size', () => {
    const from = { ...box(20, 500, 160, 160), round: 4 };
    const to = { ...box(0, 60, 640, 360), round: 0 };
    const { frames, width, height } = flyPicture(from, to);
    expect([width, height]).toEqual([640, 360]);
    const start = at(frames[0].transform, 320, 180);
    expect(start.s).toBeCloseTo(0.25);
    expect(start.x).toBeCloseTo(100);
    expect(start.y).toBeCloseTo(580);
    expect(at(frames[1].transform, 0, 0)).toEqual({ x: 0, y: 60, s: 1 });
  });

  it('cuts a taller picture to the shape it had, and keeps a disc a disc', () => {
    const to = { ...box(0, 0, 400, 800), round: 0 };
    const { frames } = flyPicture({ ...box(0, 0, 100, 100), round: 50 }, to);
    // A hundred wide is a quarter: of 800 only 400 was seen, so 200 go at either end.
    expect(frames[0].clipPath).toBe('inset(200.0px 0px round 50%)');
    expect(frames[1].clipPath).toBe('inset(0.0px 0px round 0%)');
  });

  it('carries a drawing about its middle', () => {
    const { frames } = flyDrawing(box(10, 10, 50, 60), box(100, 200, 100, 100));
    const middle = at(frames[0].transform, 50, 50);
    expect(middle.x).toBeCloseTo(35);
    expect(middle.y).toBeCloseTo(40);
  });

  describe('words', () => {
    const from = { line: box(20, 700, 100, 20), size: 16, lines: 1, light: 30 };
    const to = {
      box: box(40, 100, 500, 60),
      line: box(40, 105, 200, 40),
      size: 32,
      lines: 1,
      light: 30,
    };

    it('go from their first line to their first line, at its size', () => {
      const { frames, melts } = flyWords(from, to);
      const start = at(frames[0].transform, 0, 25);
      expect(start).toEqual({ x: 20, y: 710, s: 0.5 });
      expect(melts).toBe(false);
    });

    it('melt when they do not look alike', () => {
      expect(flyWords({ ...from, lines: 2 }, to).melts).toBe(true);
      expect(flyWords({ ...from, light: 230 }, to).melts).toBe(true);
      expect(flyWords({ ...from, line: box(20, 700, 140, 20) }, to).melts).toBe(
        true
      );
    });
  });
});
