import { describe, expect, it } from 'vitest';
import { circleOf } from './ripple';

const box = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  width,
  height,
});

describe('Search’s circle', () => {
  it('starts in the middle of the button', () => {
    expect(circleOf(box(300, 760, 72, 72), box(0, 0, 390, 844))).toMatchObject({
      x: 336,
      y: 796,
    });
  });

  it('reaches past the furthest corner, from any button and beside the panel too', () => {
    for (const screen of [box(0, 0, 390, 844), box(240, 0, 1200, 900)]) {
      for (const button of [
        box(300, 760, 72, 72),
        box(20, 90, 24, 24),
        box(1000, 830, 56, 56),
      ]) {
        const { x, y, far } = circleOf(button, screen);
        for (const cx of [screen.left, screen.left + screen.width]) {
          for (const cy of [screen.top, screen.top + screen.height]) {
            expect(Math.hypot(cx - x, cy - y)).toBeLessThan(far);
          }
        }
      }
    }
  });
});
