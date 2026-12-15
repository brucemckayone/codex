/**
 * The portals' world renderer (Codex-4mxee.10.1): one context per page, the
 * hero's lent one; nothing drawn into the lender's own buffer; the context
 * left as the hero's renderers expect it; 30 frames a second at most; once
 * under reduced motion; nothing off screen or in a hidden tab.
 *
 * On ShaderHero's fake WebGL2 (`fake-gl.ts`), with a fence that is always
 * signalled, so a frame drawn lands on the next tick.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fakeGl } from '../../ShaderHero/__tests__/fake-gl';
import type { WorldFrame } from '../world-gl';

function readingGl() {
  const fake = fakeGl();
  const calls = { vao: [] as unknown[], fbo: [] as unknown[], lost: 0 };
  const gl = new Proxy(fake.gl, {
    get(target, key) {
      if (key === 'fenceSync') return () => ({ fence: true });
      if (key === 'getSyncParameter')
        return () => Reflect.get(target, 'SIGNALED');
      if (key === 'bindVertexArray')
        return (vao: unknown) => calls.vao.push(vao);
      if (key === 'bindFramebuffer') {
        return (to: number, fbo: unknown) => {
          calls.fbo.push(fbo);
          target.bindFramebuffer(to, fbo as WebGLFramebuffer | null);
        };
      }
      if (key === 'getExtension') {
        return (name: string) =>
          name === 'WEBGL_lose_context'
            ? {
                loseContext: () => {
                  calls.lost += 1;
                },
              }
            : {};
      }
      return Reflect.get(target, key);
    },
  });
  return { gl, fake, calls };
}

const FRAME: WorldFrame = {
  world: 'mist',
  palette: [
    [0.2, 0.1, 0.1],
    [0.1, 0.1, 0.2],
    [0.2, 0.15, 0.1],
    [0.05, 0.05, 0.05],
  ],
  arc: { travel: 0, depth: 0.3, dawn: 0, phase: 0.5 },
  time: 12,
  dim: 0.45,
  hold: 0,
};

let frames: FrameRequestCallback[] = [];
let clock = 0;
let seen = true;
let reduce = false;
let ownGl: ReturnType<typeof readingGl> | null = null;
const put = vi.fn();

/** Run the next `n` animation frames, `step` ms apart. */
function run(n: number, step = 1000 / 60) {
  for (let i = 0; i < n; i += 1) {
    clock += step;
    const due = frames;
    frames = [];
    for (const cb of due) cb(clock);
  }
}

function canvasIn(host: HTMLElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  host.appendChild(canvas);
  canvas.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      right: 200,
      bottom: 100,
      width: 200,
      height: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
  return canvas;
}

beforeEach(() => {
  vi.resetModules();
  frames = [];
  clock = 0;
  seen = true;
  reduce = false;
  ownGl = null;
  put.mockClear();
  vi.stubGlobal('WebGL2RenderingContext', class {});
  vi.stubGlobal(
    'ImageData',
    class {
      constructor(
        public data: Uint8ClampedArray,
        public width: number,
        public height: number
      ) {}
    }
  );
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.push(cb);
    return frames.length;
  });
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduce && query.includes('reduce'),
    addEventListener: () => {},
  }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        private cb: (entries: { isIntersecting: boolean }[]) => void
      ) {}
      observe() {
        this.cb([{ isIntersecting: seen }]);
      }
      disconnect() {}
    }
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  document.elementFromPoint = () => document.body.firstElementChild;
  Object.defineProperty(document, 'hidden', {
    value: false,
    configurable: true,
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    function (this: HTMLCanvasElement, type: string) {
      if (type === '2d')
        return { putImageData: put } as unknown as CanvasRenderingContext2D;
      if (type === 'webgl2') {
        ownGl ??= readingGl();
        return ownGl.gl;
      }
      return null;
    } as typeof HTMLCanvasElement.prototype.getContext
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

async function load() {
  const lent = await import('../../ShaderHero/lent-context');
  const renderer = await import('../world-gl');
  return { ...lent, ...renderer };
}

function aView(addWorldView: Awaited<ReturnType<typeof load>>['addWorldView']) {
  const host = document.createElement('article');
  document.body.appendChild(host);
  const view = addWorldView(canvasIn(host), {
    name: 'a card',
    host,
    frame: () => FRAME,
  });
  if (!view) throw new Error('no view');
  return view;
}

describe('one context per page', () => {
  test("draws through the hero's lent context, into its own framebuffer, and makes none", async () => {
    const { lendContext, addWorldView, stats } = await load();
    const hero = readingGl();
    lendContext(hero.gl);
    aView(addWorldView).start();
    run(3);
    expect(stats.made).toBe(0);
    expect(ownGl).toBeNull();
    expect(hero.fake.counts.sim).toBeGreaterThan(0);
    // Never a draw into the lender's own drawing buffer.
    expect(hero.fake.counts.screen).toBe(0);
    expect(put).toHaveBeenCalled();
  });

  test('leaves the context as the hero expects it: no vertex array, the output bound', async () => {
    const { lendContext, addWorldView } = await load();
    const hero = readingGl();
    lendContext(hero.gl);
    aView(addWorldView).start();
    run(3);
    expect(hero.calls.vao.at(-1)).toBeNull();
    expect(hero.calls.fbo.at(-1)).toBeNull();
  });

  test('with nothing lent it makes one of its own, and gives it up the moment one is lent', async () => {
    const { lendContext, addWorldView, stats, ownsContext } = await load();
    aView(addWorldView).start();
    run(3);
    expect(stats.made).toBe(1);
    expect(ownsContext()).toBe(true);
    const hero = readingGl();
    lendContext(hero.gl);
    expect(ownGl?.calls.lost).toBe(1);
    run(3);
    expect(ownsContext()).toBe(false);
    expect(stats.made).toBe(1);
    expect(hero.fake.counts.sim).toBeGreaterThan(0);
  });

  test('a lost context draws nothing until it comes back, and no second is made meanwhile', async () => {
    const { lendContext, addWorldView, stats } = await load();
    const hero = readingGl();
    const lender = lendContext(hero.gl);
    const view = aView(addWorldView);
    view.start();
    view.live(true);
    run(2);
    lender.lost();
    const before = hero.fake.counts.sim;
    run(10);
    expect(hero.fake.counts.sim).toBe(before);
    expect(stats.made).toBe(0);
    expect(ownGl).toBeNull();
    lender.restored();
    run(3);
    expect(hero.fake.counts.sim).toBeGreaterThan(before);
  });
});

describe('what it costs', () => {
  test('a live view draws at most 30 frames a second', async () => {
    const { lendContext, addWorldView } = await load();
    const hero = readingGl();
    lendContext(hero.gl);
    const view = aView(addWorldView);
    view.start();
    view.live(true);
    run(60);
    expect(hero.fake.counts.sim).toBeGreaterThanOrEqual(25);
    expect(hero.fake.counts.sim).toBeLessThanOrEqual(31);
  });

  test('under reduced motion a live view is drawn once', async () => {
    reduce = true;
    const { lendContext, addWorldView } = await load();
    const hero = readingGl();
    lendContext(hero.gl);
    const view = aView(addWorldView);
    view.start();
    view.live(true);
    run(60);
    expect(hero.fake.counts.sim).toBe(1);
    expect(view.frames).toBe(1);
  });

  test('a still view is drawn once and stops', async () => {
    const { lendContext, addWorldView } = await load();
    const hero = readingGl();
    lendContext(hero.gl);
    aView(addWorldView).start();
    run(60);
    expect(hero.fake.counts.sim).toBe(1);
    expect(frames).toHaveLength(0);
  });

  test('off the screen nothing is drawn', async () => {
    seen = false;
    const { lendContext, addWorldView } = await load();
    const hero = readingGl();
    lendContext(hero.gl);
    const view = aView(addWorldView);
    view.start();
    view.live(true);
    run(30);
    expect(hero.fake.counts.sim).toBe(0);
  });

  test('in a hidden tab nothing is drawn', async () => {
    Object.defineProperty(document, 'hidden', {
      value: true,
      configurable: true,
    });
    const { lendContext, addWorldView } = await load();
    const hero = readingGl();
    lendContext(hero.gl);
    const view = aView(addWorldView);
    view.start();
    view.live(true);
    run(30);
    expect(hero.fake.counts.sim).toBe(0);
  });

  test('under something that covers it, a live view draws nothing', async () => {
    const { lendContext, addWorldView } = await load();
    const hero = readingGl();
    lendContext(hero.gl);
    const cover = document.createElement('div');
    document.elementFromPoint = () => cover;
    const view = aView(addWorldView);
    view.start();
    view.live(true);
    run(30);
    expect(hero.fake.counts.sim).toBe(0);
  });
});
