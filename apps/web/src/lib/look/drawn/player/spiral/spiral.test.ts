/**
 * The spiral's own arithmetic: the line the recording draws, and the map a
 * press is read from. What it looks like is seen in a browser.
 */
import { describe, expect, it } from 'vitest';
import { alongAt, fieldOf } from './field';
import { LINE, pathTo, pointAt, SQUARE } from './line';

describe('the line', () => {
  it('is one, from the middle out, and the pen lifts twice', () => {
    expect(LINE.length).toBeGreaterThan(800);
    expect(LINE[0]?.along).toBe(0);
    expect(LINE.at(-1)?.along).toBe(1);
    expect(LINE.filter((pen) => pen.lifted)).toHaveLength(2);
    for (let i = 1; i < LINE.length; i++) {
      expect(LINE[i]?.along).toBeGreaterThanOrEqual(LINE[i - 1]?.along ?? 0);
    }
    const out = (at: number) => {
      const [x, y] = pointAt(at);
      return Math.hypot(x - 50, y - 50);
    };
    expect([0, 0.2, 0.5, 1].map(out)).toEqual(
      [0, 0.2, 0.5, 1].map(out).sort((a, b) => a - b)
    );
    expect(out(0)).toBeLessThan(3);
  });

  it('goes as far as it is asked to, and says nothing at the start', () => {
    expect(pathTo(0)).toBe('');
    expect(pathTo(1).match(/M/g)).toHaveLength(3);
    const [x, y] = pointAt(0.4);
    expect(pathTo(0.4).endsWith(`L${x.toFixed(1)} ${y.toFixed(1)}`)).toBe(true);
    expect(pathTo(0.4).length).toBeLessThan(pathTo(0.8).length);
    // Past either end it stays at the end.
    expect(pointAt(3)).toEqual(pointAt(1));
    expect(pointAt(-1)).toEqual(pointAt(0));
  });
});

describe('the map', () => {
  const field = fieldOf(384);
  const on = (pen: { x: number; y: number }) =>
    [pen.x / SQUARE, 1 - pen.y / SQUARE] as const;

  it('says how far along a place on the line is', () => {
    for (const i of [40, 300, 500, 780]) {
      const pen = LINE[i];
      if (!pen) throw new Error('no such point');
      const at = alongAt(field, ...on(pen), 3);
      expect(at).not.toBeNull();
      expect(Math.abs((at ?? 0) - pen.along)).toBeLessThan(0.004);
    }
  });

  it('says nothing beside it, unless a finger is near enough', () => {
    expect(alongAt(field, 0.01, 0.01, 10)).toBeNull();
    const last = LINE.at(-1);
    if (!last) throw new Error('no end');
    // Straight down from the outermost turn's lowest point.
    const low = LINE.reduce((a, b) => (b.y + b.half > a.y + a.half ? b : a));
    const v = 1 - (low.y + low.half) / SQUARE - 8 / field.size;
    expect(alongAt(field, low.x / SQUARE, v, 4)).toBeNull();
    expect(alongAt(field, low.x / SQUARE, v, 16)).not.toBeNull();
  });

  it('is in the ink on the line, and far from it elsewhere', () => {
    const edge = (u: number, v: number) => {
      const x = Math.round(u * field.size);
      const y = Math.round(v * field.size);
      return field.map[(y * field.size + x) * 4] ?? 0;
    };
    expect(edge(...on(LINE[400] as (typeof LINE)[number]))).toBeLessThan(0);
    expect(edge(0.02, 0.5)).toBeGreaterThan(0.05);
    expect(field.eye.every((n) => Math.abs(n - 0.5) < 0.03)).toBe(true);
  });
});
