/**
 * Where a thing in hand would land, from boxes alone; and what a carry does
 * with the hand itself: it starts late, follows, and can be called off.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type Box,
  type Carried,
  createCarry,
  type Lay,
  landing,
  pull,
} from '../carry.svelte';

const box = (
  left: number,
  top: number,
  width: number,
  height: number
): Box => ({
  left,
  top,
  width,
  height,
});
/** A folded, B open with two rows, C empty. Each 100 tall, with 10 between. */
const LAYS: Lay[] = [
  {
    stage: 'A',
    box: box(0, 0, 300, 100),
    along: 'x',
    parts: [box(50, 40, 100, 50), box(155, 40, 40, 50)],
    empty: box(50, 40, 250, 50),
  },
  {
    stage: 'B',
    box: box(0, 110, 300, 100),
    along: 'y',
    parts: [box(50, 130, 250, 30), box(50, 165, 250, 30)],
    empty: box(50, 130, 250, 60),
  },
  {
    stage: 'C',
    box: box(0, 220, 300, 100),
    along: 'x',
    parts: [],
    empty: box(50, 260, 250, 40),
  },
];
const piece: Carried = { stage: 'A', content: 'a' };
const stage: Carried = { stage: 'A', content: null };

describe('where it would land', () => {
  it.each([
    [20, 60, 'A', 0],
    [99, 60, 'A', 0],
    [101, 60, 'A', 1],
    [170, 60, 'A', 1],
    [290, 60, 'A', 2],
    [100, 105, 'B', 0],
    [100, 144, 'B', 0],
    [100, 146, 'B', 1],
    [100, 205, 'B', 2],
    [100, 230, 'C', 0],
    [100, 900, 'C', 0],
    [100, -50, 'A', 1],
  ])('a practice at %i, %i goes into %s, gap %i', (x, y, into, gap) => {
    expect(landing(piece, { x, y }, LAYS)).toMatchObject({ stage: into, gap });
  });

  it.each([
    [40, 0],
    [60, 1],
    [159, 1],
    [161, 2],
    [271, 3],
    [900, 3],
  ])('a stage at %i goes into gap %i', (y, gap) => {
    expect(landing(stage, { x: 10, y }, LAYS)).toMatchObject({
      stage: null,
      gap,
    });
  });

  it('is marked by a line between, and an empty stage by the whole of its place', () => {
    const mark = (x: number, y: number) => landing(piece, { x, y }, LAYS)?.mark;
    expect(mark(20, 60)).toEqual(box(48.5, 40, 3, 50));
    expect(mark(290, 60)).toEqual(box(193.5, 40, 3, 50));
    expect(mark(100, 205)).toEqual(box(50, 193.5, 250, 3));
    expect(landing(piece, { x: 100, y: 230 }, LAYS)).toMatchObject({
      mark: box(50, 260, 250, 40),
      fills: true,
    });
  });

  it('is nowhere on a path with nothing in it', () => {
    expect(landing(stage, { x: 0, y: 0 }, [])).toBeNull();
  });

  it('brings the page along near its edges, the nearer the faster', () => {
    expect(pull(400, 100, 800)).toBe(0);
    expect(pull(170, 100, 800)).toBeLessThan(0);
    expect(pull(120, 100, 800)).toBeLessThan(pull(170, 100, 800));
    expect(pull(790, 100, 800)).toBeGreaterThan(pull(730, 100, 800));
    expect(pull(-500, 100, 800)).toBe(-20);
  });
});

describe('the hand', () => {
  let frames: FrameRequestCallback[] = [];
  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) =>
      frames.push(f)
    );
    vi.stubGlobal('cancelAnimationFrame', () => {
      frames = [];
    });
    vi.stubGlobal('scrollBy', vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());

  const send = (type: string, x: number, y: number, over = {}) => {
    const event = new MouseEvent(type, {
      clientX: x,
      clientY: y,
      bubbles: true,
    });
    Object.assign(event, { pointerId: 1, ...over });
    window.dispatchEvent(event);
    return event as PointerEvent;
  };
  const down = (x: number, y: number) =>
    Object.assign(new MouseEvent('pointerdown', { clientX: x, clientY: y }), {
      pointerId: 1,
    }) as unknown as PointerEvent;
  function open() {
    const drop = vi.fn();
    const root = document.createElement('div');
    const carry = createCarry({
      root: () => root,
      lays: () => LAYS,
      top: () => 0,
      drop,
    });
    return { carry, drop };
  }

  it('lifts nothing for a press, and nothing is dropped', () => {
    const { carry, drop } = open();
    carry.start(down(60, 60), piece);
    send('pointermove', 62, 61);
    expect(carry.what).toBeNull();
    send('pointerup', 62, 61);
    expect(drop).not.toHaveBeenCalled();
    expect(carry.justNow).toBe(false);
  });

  it('carries, shows where, and drops there', async () => {
    vi.useFakeTimers();
    const { carry, drop } = open();
    carry.start(down(60, 60), piece);
    send('pointermove', 100, 300);
    expect(carry.what).toEqual(piece);
    expect(carry.to).toMatchObject({ stage: 'C', fills: true });
    // Another finger changes nothing.
    send('pointermove', 100, 60, { pointerId: 2 });
    send('pointerup', 100, 60, { pointerId: 2 });
    expect(drop).not.toHaveBeenCalled();
    send('pointerup', 100, 300);
    expect(drop).toHaveBeenCalledWith(
      piece,
      expect.objectContaining({ stage: 'C', gap: 0 })
    );
    expect(carry.what).toBeNull();
    // The click of the same press is not one on what lies there.
    expect(carry.justNow).toBe(true);
    vi.runAllTimers();
    expect(carry.justNow).toBe(false);
    vi.useRealTimers();
  });

  it.each([
    [
      'Escape',
      () =>
        window.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Escape',
            cancelable: true,
            bubbles: true,
          })
        ),
    ],
    ['a call', () => send('pointercancel', 0, 0)],
  ])('is called off by %s: nothing is dropped, and nothing follows', (_, off) => {
    const { carry, drop } = open();
    carry.start(down(60, 60), piece);
    send('pointermove', 100, 300);
    off();
    expect(carry.what).toBeNull();
    expect(frames).toEqual([]);
    send('pointerup', 100, 300);
    expect(drop).not.toHaveBeenCalled();
    // And the next one starts as if nothing had been.
    carry.start(down(60, 60), piece);
    send('pointermove', 100, 300);
    send('pointerup', 100, 300);
    expect(drop).toHaveBeenCalledTimes(1);
  });

  it('starts only with the first button', () => {
    const { carry } = open();
    carry.start(
      Object.assign(new MouseEvent('pointerdown', { button: 2 }), {
        pointerId: 1,
      }) as unknown as PointerEvent,
      piece
    );
    send('pointermove', 200, 300);
    expect(carry.what).toBeNull();
  });
});
