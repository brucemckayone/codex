/**
 * `captureWorld` (Codex-4mxee.12.3, the poster bake): the world drawn once at
 * its starting moment, at each size asked, as a page world's first frame:
 * the brand's lights from the host, no lift, and the words' boxes where they
 * sit. The view it draws through is stopped after, and nothing is drawn
 * without a ground or a view.
 *
 * The renderer is a double that records each capture; the colours are the
 * real formula's (`worldPalette`), read from a stubbed `brandLights`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Captured, WorldFrame } from '../world-gl';

const { captures, stop, viewMade } = vi.hoisted(() => ({
  captures: [] as {
    frame: WorldFrame;
    size?: { width: number; height: number };
  }[],
  stop: vi.fn(),
  viewMade: { value: true },
}));

vi.mock('../world-gl', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../world-gl')>();
  return {
    ...actual,
    addWorldView: vi.fn(() =>
      viewMade.value
        ? {
            start: vi.fn(),
            live: vi.fn(),
            redraw: vi.fn(),
            size: () => ({ width: 2, height: 2 }),
            frames: 0,
            stop,
            capture: async (
              frame: WorldFrame,
              size?: { width: number; height: number }
            ): Promise<Captured> => {
              captures.push({ frame, size });
              const width = size?.width ?? 2;
              const height = size?.height ?? 2;
              return {
                pixels: new Uint8ClampedArray(width * height * 4),
                width,
                height,
              };
            },
          }
        : null
    ),
  };
});

vi.mock('../world-colours', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../world-colours')>();
  return {
    ...actual,
    brandLights: vi.fn(() => [
      [0.8, 0.1, 0.1],
      [0.6, 0.2, 0.1],
      [0.9, 0.5, 0.2],
    ]),
  };
});

import { captureWorld } from '../world-driver';

const rect = (left: number, top: number, width: number, height: number) =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  }) as DOMRect;

function surface() {
  const host = document.createElement('section');
  const canvas = document.createElement('canvas');
  host.appendChild(canvas);
  canvas.getBoundingClientRect = () => rect(0, 0, 1440, 900);
  const words = document.createElement('div');
  words.getBoundingClientRect = () => rect(520, 300, 400, 300);
  return {
    canvas,
    host,
    name: 'The Front, its poster',
    world: 'water' as const,
    arc: { travel: 0, depth: 0.1, dawn: 0, phase: 0.5 },
    ground: () => ({
      colour: [0.05, 0.02, 0.02] as [number, number, number],
      dark: true,
    }),
    words: () => [words],
  };
}

afterEach(() => {
  captures.length = 0;
  stop.mockClear();
  viewMade.value = true;
});

describe('captureWorld', () => {
  it('draws the starting moment once at each size, as a page world, then stops its view', async () => {
    const sizes = [
      { width: 720, height: 450 },
      { width: 1200, height: 630 },
    ];

    const shots = await captureWorld(surface(), sizes);

    expect(shots?.map((s) => [s.width, s.height])).toEqual([
      [720, 450],
      [1200, 630],
    ]);
    expect(captures.map((c) => c.size)).toEqual(sizes);
    const { frame } = captures[0] ?? {};
    expect(frame?.time).toBe(12);
    expect(frame?.world).toBe('water');
    expect(frame?.dim).toBe(0);
    expect(frame?.hold).toBe(0);
    expect(frame?.palette).toHaveLength(4);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('keeps its light from the words where they sit, in units of the height', async () => {
    await captureWorld(surface(), [{ width: 720, height: 450 }]);

    const quiet = [...(captures[0]?.frame.quiet ?? [])].slice(0, 4);
    // Centre (720, 450) of a 1440 by 900 box: x 0.8, y 0.5; half 200 by 150.
    expect(quiet.map((v) => Number(v.toFixed(4)))).toEqual([
      0.8, 0.5, 0.2222, 0.1667,
    ]);
  });

  it('draws nothing without a ground, or without a view (no WebGL2)', async () => {
    const bare = { ...surface(), ground: () => null };
    await expect(
      captureWorld(bare, [{ width: 2, height: 2 }])
    ).resolves.toBeNull();

    viewMade.value = false;
    await expect(
      captureWorld(surface(), [{ width: 2, height: 2 }])
    ).resolves.toBeNull();
    expect(captures).toHaveLength(0);
  });
});
