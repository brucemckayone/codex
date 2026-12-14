/**
 * Which part of the shader's canvas lies behind a window, and where in the
 * window it lands: CSS px into each backing store, clipped to the canvas.
 */
import { describe, expect, it } from 'vitest';
import {
  computeShaderPatch,
  levelsFilter,
  shaderLevels,
} from '../shader-window-math';

/** The fullpage shader: the whole 1200x800 window. */
const viewport = { left: 0, top: 0, width: 1200, height: 800 };
/** A 320x180 window at (100, 200). */
const plate = { left: 100, top: 200, width: 320, height: 180 };

function patch(
  overrides: Partial<Parameters<typeof computeShaderPatch>[0]> = {}
) {
  return computeShaderPatch({
    windowRect: plate,
    sourceRect: viewport,
    sourceWidth: 1200,
    sourceHeight: 800,
    targetWidth: 320,
    targetHeight: 180,
    ...overrides,
  });
}

describe('computeShaderPatch', () => {
  it('copies the patch behind a window inside the canvas, one to one', () => {
    expect(patch()).toEqual({
      sx: 100,
      sy: 200,
      sw: 320,
      sh: 180,
      dx: 0,
      dy: 0,
      dw: 320,
      dh: 180,
    });
  });

  it('reads a canvas drawn at DPR 2 in its own pixels', () => {
    expect(patch({ sourceWidth: 2400, sourceHeight: 1600 })).toEqual({
      sx: 200,
      sy: 400,
      sw: 640,
      sh: 360,
      dx: 0,
      dy: 0,
      dw: 320,
      dh: 180,
    });
  });

  it('draws into a window backing store of another scale', () => {
    expect(patch({ targetWidth: 160, targetHeight: 90 })).toEqual({
      sx: 100,
      sy: 200,
      sw: 320,
      sh: 180,
      dx: 0,
      dy: 0,
      dw: 160,
      dh: 90,
    });
  });

  it('measures from a canvas that does not start at the origin', () => {
    expect(
      patch({ sourceRect: { ...viewport, left: 50, top: 20 } })
    ).toMatchObject({
      sx: 50,
      sy: 180,
    });
  });

  describe('clips a window that runs past the canvas, in both rects alike', () => {
    it('past the left edge', () => {
      // 100px of 320 lie left of the canvas: the rest lands 100px in.
      expect(
        patch({
          windowRect: { ...plate, left: -100 },
          sourceWidth: 2400,
          sourceHeight: 1600,
        })
      ).toEqual({
        sx: 0,
        sy: 400,
        sw: 440,
        sh: 360,
        dx: 100,
        dy: 0,
        dw: 220,
        dh: 180,
      });
    });

    it('past the top edge', () => {
      expect(patch({ windowRect: { ...plate, top: -80 } })).toEqual({
        sx: 100,
        sy: 0,
        sw: 320,
        sh: 100,
        dx: 0,
        dy: 80,
        dw: 320,
        dh: 100,
      });
    });

    it('past the right edge', () => {
      expect(patch({ windowRect: { ...plate, left: 1000 } })).toEqual({
        sx: 1000,
        sy: 200,
        sw: 200,
        sh: 180,
        dx: 0,
        dy: 0,
        dw: 200,
        dh: 180,
      });
    });

    it('past the bottom edge, into a half-scale window', () => {
      expect(
        patch({
          windowRect: { ...plate, top: 700 },
          targetWidth: 160,
          targetHeight: 90,
        })
      ).toEqual({
        sx: 100,
        sy: 700,
        sw: 320,
        sh: 100,
        dx: 0,
        dy: 0,
        dw: 160,
        dh: 50,
      });
    });
  });

  it('is null for a window wholly off the canvas, or only touching its edge', () => {
    for (const windowRect of [
      { ...plate, top: 900 },
      { ...plate, top: -400 },
      { ...plate, left: -500 },
      { ...plate, left: 1300 },
      { ...plate, top: 800 },
      { ...plate, left: -320 },
    ])
      expect(patch({ windowRect })).toBeNull();
  });

  it('is null when there is nothing to copy from or into', () => {
    expect(patch({ sourceWidth: 0 })).toBeNull();
    expect(patch({ sourceHeight: Number.NaN })).toBeNull();
    expect(patch({ targetWidth: 0 })).toBeNull();
    expect(patch({ windowRect: { ...plate, height: 0 } })).toBeNull();
    expect(patch({ sourceRect: { ...viewport, width: 0 } })).toBeNull();
  });
});

/**
 * The window's levels (Codex-4mxee.5): a soft, pale shader copied as it is
 * reads as a flat panel under a veil. Its own light and shade, stretched to
 * the full range, is what the veil then shades in the brand's colour.
 */
describe('shaderLevels', () => {
  const pixels = (values: number[]) =>
    Uint8ClampedArray.from(values.flatMap((v) => [v, v, v, 255]));

  it('reads a flat patch as one level', () => {
    expect(shaderLevels(pixels([128, 128, 128, 128]))).toEqual({
      lo: 128 / 255,
      hi: 128 / 255,
    });
  });

  it('reads its light and shade past the odd bright or dark pixel', () => {
    const values = [
      0,
      ...Array.from({ length: 98 }, (_, i) => 100 + (i % 50)),
      255,
    ];
    const levels = shaderLevels(pixels(values));
    expect(levels?.lo).toBeGreaterThanOrEqual(100 / 255);
    expect(levels?.hi).toBeLessThanOrEqual(149 / 255);
  });

  it('weights the channels as lightness does', () => {
    const green = Uint8ClampedArray.from([0, 255, 0, 255]);
    const blue = Uint8ClampedArray.from([0, 0, 255, 255]);
    expect(shaderLevels(green)?.lo).toBeGreaterThan(
      shaderLevels(blue)?.lo ?? 1
    );
  });

  it('has no levels for no pixels', () => {
    expect(shaderLevels(new Uint8ClampedArray(0))).toBeNull();
  });
});

describe('levelsFilter', () => {
  /** What `brightness(a) contrast(k)` does to one channel. */
  const apply = (filter: string, x: number) => {
    const [, a, k] =
      /brightness\(([\d.]+)\) contrast\(([\d.]+)\)/.exec(filter) ?? [];
    return Number(k) * (Number(a) * x - 0.5) + 0.5;
  };

  it('stretches the patch’s levels to the full range', () => {
    const filter = levelsFilter({ lo: 0.45, hi: 0.85 });
    expect(apply(filter, 0.45)).toBeCloseTo(0, 2);
    expect(apply(filter, 0.85)).toBeCloseTo(1, 2);
  });

  it('never stretches by more than its gain: a flat patch stays soft', () => {
    const filter = levelsFilter({ lo: 0.6, hi: 0.62 }, 4);
    const slope = (apply(filter, 0.62) - apply(filter, 0.6)) / 0.02;
    expect(slope).toBeCloseTo(4, 1);
  });

  // A stretch by `gain` multiplies the channels' differences, so the shader's
  // colour by as much: it is taken back, so only the light and shade grows.
  it('stretches the light and shade, not the colour', () => {
    expect(levelsFilter({ lo: 0.6, hi: 0.62 }, 4)).toMatch(
      / saturate\(0\.250\)$/
    );
    expect(levelsFilter({ lo: 0.2, hi: 0.7 }, 4)).toMatch(
      / saturate\(0\.500\)$/
    );
  });

  it('keeps a narrow range inside the scale at its ends', () => {
    const filter = levelsFilter({ lo: 0.97, hi: 0.99 }, 4);
    expect(apply(filter, 1)).toBeCloseTo(1, 2);
    expect(apply(filter, 0.75)).toBeCloseTo(0, 2);
  });
});
