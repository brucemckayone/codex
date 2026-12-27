/**
 * What For you's sky is told to draw, with the sun brought to it and without.
 * The WebGL is a stand-in that keeps the numbers; how it looks is seen in a
 * browser.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JUST_UP, lightAt, sunIn } from './hour';

/** Half past two on a winter's afternoon: well on from sunrise. */
const NOW = new Date(2026, 11, 20, 14, 30);
const BOX = { width: 1200, horizon: 160, edge: 0, small: false };

let told: [string, ...number[]][] = [];
let frames: ((stamp: number) => void)[] = [];

/** Whatever is asked of it is done, and the numbers are kept by name. */
const gl = () =>
  new Proxy({} as Record<string, unknown>, {
    get(_, name: string) {
      if (name === 'getUniformLocation') return (__: unknown, of: string) => of;
      if (/^uniform/.test(name)) {
        return (of: string, ...numbers: number[]) =>
          told.push([of, ...numbers]);
      }
      return /^[A-Z]/.test(name) ? 1 : () => ({});
    },
  });
const last = (name: string) =>
  told.findLast(([of]) => of === name)?.slice(1) as number[];
/** Runs what it asked for, as if this much time had passed. */
const at = (stamp: number) => {
  for (const run of frames.splice(0)) run(stamp);
};
const lights = ({ gold, pink, dusk, night }: typeof JUST_UP) => [
  gold,
  pink,
  dusk,
  night,
];

let box: HTMLElement;
let words: HTMLElement;
beforeEach(() => {
  vi.resetModules();
  told = [];
  frames = [];
  vi.stubGlobal('innerWidth', 1440);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  vi.stubGlobal('requestAnimationFrame', (run: (stamp: number) => void) =>
    frames.push(run)
  );
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = [];
  });
  HTMLImageElement.prototype.decode = async () => {};
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    (kind: string) =>
      (kind === 'webgl2' ? gl() : { fillStyle: '#f4e8d2' }) as never
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockReturnValue(
    BOX.width
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'clientHeight', 'get').mockReturnValue(
    220
  );
  document.documentElement.style.fontSize = '16px';
  box = document.createElement('header');
  box.style.setProperty('--hy', '10rem');
  words = document.createElement('h1');
  box.appendChild(words);
  document.body.appendChild(box);
});
afterEach(() => {
  box.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('For you’s sky', () => {
  it('with nobody bringing the sun, it comes up out of the water into the light of the hour', async () => {
    const { drawHorizon } = await import('./horizon');
    await drawHorizon(box, words, { now: NOW, still: false });
    const hour = lightAt(NOW);
    const there = sunIn(BOX, hour);
    expect(last('u_l')).toEqual(lights(hour));
    expect(last('u_sun')[1]).toBeGreaterThan(BOX.horizon);
    at(1);
    at(3001);
    expect(last('u_sun')).toEqual([there.x, there.y, there.r]);
    expect(last('u_l')).toEqual(lights(hour));
  });

  it('with the sun brought, it is just up, says where, and waits', async () => {
    const { bringTheSun, drawHorizon } = await import('./horizon');
    let done: () => void = () => {};
    const brought = vi.fn(
      () =>
        new Promise<void>((is) => {
          done = is;
        })
    );
    bringTheSun(brought);
    await drawHorizon(box, words, { now: NOW, still: false });
    const up = sunIn(BOX, JUST_UP);
    expect(last('u_sun')).toEqual([up.x, up.y, up.r]);
    expect(last('u_l')).toEqual(lights(JUST_UP));
    expect(brought).toHaveBeenCalledWith(
      expect.objectContaining({ sun: up, horizon: 160, deep: 60, pen: 1 })
    );
    expect(frames).toHaveLength(0);
    done();
    await vi.waitFor(() => expect(frames).toHaveLength(1));
    at(1);
    expect(last('u_sun')).toEqual([up.x, up.y, up.r]);
    at(3601);
    const there = sunIn(BOX, lightAt(NOW));
    expect(last('u_sun')).toEqual([there.x, there.y, there.r]);
    expect(last('u_l')).toEqual(lights(lightAt(NOW)));
  });

  it('it is brought once: the next one drawn is as ever', async () => {
    const { bringTheSun, drawHorizon } = await import('./horizon');
    const brought = vi.fn(async () => {});
    bringTheSun(brought);
    (await drawHorizon(box, words, { now: NOW, still: false })).end();
    await drawHorizon(box, words, { now: NOW, still: false });
    expect(brought).toHaveBeenCalledOnce();
    expect(last('u_l')).toEqual(lights(lightAt(NOW)));
  });

  it('with less movement, or taken back, nobody is asked and it is drawn as it ends', async () => {
    const { bringTheSun, drawHorizon } = await import('./horizon');
    const brought = vi.fn(async () => {});
    bringTheSun(brought);
    await drawHorizon(box, words, { now: NOW, still: true });
    const there = sunIn(BOX, lightAt(NOW));
    expect(last('u_sun')).toEqual([there.x, there.y, there.r]);
    bringTheSun(brought)();
    await drawHorizon(box, words, { now: NOW, still: false });
    expect(brought).not.toHaveBeenCalled();
  });
});
