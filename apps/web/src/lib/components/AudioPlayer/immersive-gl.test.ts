// @vitest-environment node
/**
 * What the immersive listening view costs (Codex-4mxee.10.6; lane A's
 * "keep", ShaderHero/gl-budget.ts): at most 0.4 megapixels a frame, at most
 * 30 frames a second, one still frame under reduced motion, and rows read
 * back from WebGL put the right way up.
 */
import { describe, expect, it } from 'vitest';
import {
  LIVE_GAP_MS,
  MAX_PIXELS,
} from '$lib/components/ui/ShaderHero/gl-budget';
import { flipRows, frameDue, immersiveSize } from './immersive-gl';

describe('immersiveSize: the drawn size, within the budget', () => {
  it('a desktop window draws at most 0.4 megapixels, near all of it', () => {
    const { width, height } = immersiveSize(1440, 900, 1);
    expect(width * height).toBeLessThanOrEqual(MAX_PIXELS);
    expect(width * height).toBeGreaterThan(MAX_PIXELS * 0.95);
    // Its shape is the window's.
    expect(width / height).toBeCloseTo(1440 / 900, 1);
  });

  it('a phone at two device pixels a point stays within it too', () => {
    const { width, height } = immersiveSize(390, 844, 2);
    expect(width * height).toBeLessThanOrEqual(MAX_PIXELS);
    expect(width / height).toBeCloseTo(390 / 844, 1);
  });

  it('never more than the device’s own pixels, nor under two', () => {
    expect(immersiveSize(400, 300, 1)).toEqual({ width: 400, height: 300 });
    expect(immersiveSize(0, 0, 1)).toEqual({ width: 2, height: 2 });
  });
});

describe('frameDue: when a frame is drawn', () => {
  it('live: at most 30 a second', () => {
    expect(
      frameDue({
        now: 100,
        last: 100 - LIVE_GAP_MS,
        reduced: false,
        wanted: false,
      })
    ).toBe(true);
    expect(
      frameDue({ now: 100, last: 90, reduced: false, wanted: false })
    ).toBe(false);
  });

  // A read that landed late shares its tick with the next draw, so two
  // frames land one tick apart: 0.8 MP in one frame by lane A's count
  // (probe-e10d, 16 Dec). A tick that lands a frame draws none.
  it('a tick that put a frame in the view draws none, live or still', () => {
    for (const reduced of [false, true]) {
      expect(
        frameDue({
          now: 100,
          last: 0,
          reduced,
          wanted: true,
          landed: true,
        })
      ).toBe(false);
    }
  });

  it('reduced motion: one still frame, and again only when asked (a new size)', () => {
    expect(frameDue({ now: 5000, last: 0, reduced: true, wanted: true })).toBe(
      true
    );
    expect(frameDue({ now: 5000, last: 0, reduced: true, wanted: false })).toBe(
      false
    );
  });
});

describe('flipRows: WebGL’s rows start at the bottom', () => {
  it('puts the top row first', () => {
    // Two rows of one pixel: bottom red, top blue.
    const raw = new Uint8Array([255, 0, 0, 255, 0, 0, 255, 255]);
    expect([...flipRows(raw, 1, 2)]).toEqual([0, 0, 255, 255, 255, 0, 0, 255]);
  });
});
