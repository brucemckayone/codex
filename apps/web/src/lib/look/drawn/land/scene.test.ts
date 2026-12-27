/**
 * When a scene is opened, when a frame of it is drawn, and that all of it is
 * given back. The picture is a stand-in: what it looks like is not seen here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PictureAsk } from './picture';

const gl = vi.hoisted(() => ({
  there: true,
  ask: null as null | PictureAsk<string>,
  read: 0,
  picture: {
    lost: false,
    scale: 1,
    dpr: 1,
    size: vi.fn(),
    set: vi.fn(),
    map: vi.fn(),
    draw: vi.fn(),
    end: vi.fn(),
  },
}));
vi.mock('./picture', () => ({
  openPicture: async (
    _: HTMLCanvasElement,
    read: () => Promise<string>,
    ask: PictureAsk<string>
  ) => {
    gl.ask = ask;
    if (!gl.there) return null;
    await read();
    gl.read++;
    return gl.picture;
  },
}));
const less = vi.hoisted(() => ({ asked: false }));
vi.mock('$lib/motion/view-transition', () => ({
  reducedMotion: () => less.asked,
}));

import { oncePainted } from './after-paint';
import { type Drawing, startScene } from './scene';

/** Each sight that is watched for, and how far off it looks. */
const sights: {
  see: (seen: boolean) => void;
  margin?: string;
  ended: boolean;
}[] = [];
let frames: FrameRequestCallback[] = [];
let clock = 0;
/** As many frames as the browser would give. */
function pass(count: number): number {
  const before = gl.picture.draw.mock.calls.length;
  for (let i = 0; i < count; i++) {
    clock += 16;
    const due = frames;
    frames = [];
    for (const one of due) one(clock);
  }
  return gl.picture.draw.mock.calls.length - before;
}
const soon = () => new Promise((done) => setTimeout(done, 0));
let hidden = false;

beforeEach(() => {
  frames = [];
  sights.length = 0;
  hidden = false;
  less.asked = false;
  Object.assign(gl, { there: true, ask: null, read: 0 });
  gl.picture.lost = false;
  vi.clearAllMocks();
  vi.stubGlobal('requestAnimationFrame', (one: FrameRequestCallback) =>
    frames.push(one)
  );
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = [];
  });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      private at;
      constructor(
        heard: (entries: { isIntersecting: boolean }[]) => void,
        options?: { rootMargin?: string }
      ) {
        this.at = {
          see: (seen: boolean) => heard([{ isIntersecting: seen }]),
          margin: options?.rootMargin,
          ended: false,
        };
        sights.push(this.at);
      }
      observe() {}
      disconnect() {
        this.at.ended = true;
      }
    }
  );
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
});
/** Each scene is stopped at the end of its test: it listens to the window. */
const standing: { stop(): void }[] = [];
afterEach(() => {
  for (const one of standing.splice(0)) one.stop();
  vi.restoreAllMocks();
});

const moving: Drawing = { frame: () => true };
function scene(
  more: Partial<Parameters<typeof startScene>[0]> = {},
  drawing: Drawing | null = moving
) {
  const told = {
    still: vi.fn(),
    drawn: vi.fn(),
    gone: null as AbortSignal | null,
  };
  const made = startScene({
    canvas: document.createElement('canvas'),
    shader: async () => 'void main(){}',
    begin: ({ gone }) => {
      told.gone = gone;
      return drawing;
    },
    onstill: told.still,
    ondrawn: told.drawn,
    ...more,
  });
  standing.push(made);
  return { made, told };
}

describe('opening it', () => {
  it('draws, and says so once', async () => {
    const { told } = scene();
    await soon();
    expect(pass(5)).toBe(5);
    expect(told.drawn).toHaveBeenCalledOnce();
    expect(told.still).not.toHaveBeenCalled();
  });

  it('reads no shader where it cannot be drawn, and gives the still back', async () => {
    gl.there = false;
    const { told } = scene();
    await soon();
    expect(gl.read).toBe(0);
    expect(told.still).toHaveBeenCalledOnce();
    expect(pass(3)).toBe(0);
  });

  it('gives the still back when what it needs is not there', async () => {
    const { told } = scene({}, null);
    await soon();
    expect(told.still).toHaveBeenCalledOnce();
    const failed = scene({
      begin: () => {
        throw new Error('no map');
      },
    });
    await soon();
    expect(failed.told.still).toHaveBeenCalledOnce();
  });

  it('waits until it is near, when it is told how near', async () => {
    scene({ near: 2 });
    await soon();
    expect(gl.ask).toBeNull();
    expect(sights[0]?.margin).toBe('200% 0px');
    sights[0]?.see(false);
    await soon();
    expect(gl.ask).toBeNull();
    sights[0]?.see(true);
    await soon();
    expect(gl.ask).not.toBeNull();
    expect(sights[0]?.ended).toBe(true);
  });
});

describe('while it stands', () => {
  it('draws nothing off the screen, in a hidden tab, or under something', async () => {
    const { made } = scene();
    await soon();
    pass(1);
    const sight = sights.at(-1);
    sight?.see(false);
    expect(pass(3)).toBe(0);
    sight?.see(true);
    expect(pass(3)).toBe(3);

    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pass(3)).toBe(0);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pass(3)).toBe(3);

    made.cover(true);
    made.wake();
    expect(pass(3)).toBe(0);
    made.cover(false);
    expect(pass(3)).toBe(3);
  });

  it('stops when nothing moves, until it is woken or they scroll', async () => {
    const { made } = scene({}, { frame: () => false });
    await soon();
    expect(pass(4)).toBe(1);
    made.wake();
    expect(pass(4)).toBe(1);
    window.dispatchEvent(new Event('scroll'));
    expect(pass(4)).toBe(1);
  });

  it('draws every second frame while it rests', async () => {
    scene({}, { frame: () => true, resting: () => true });
    await soon();
    expect(pass(20)).toBeGreaterThanOrEqual(10);
    expect(pass(20)).toBe(10);
  });

  it('is one picture with less movement, drawn again as they scroll; or none', async () => {
    less.asked = true;
    scene();
    await soon();
    expect(pass(5)).toBe(1);
    window.dispatchEvent(new Event('scroll'));
    expect(pass(5)).toBe(1);
    gl.ask = null;
    const { told } = scene({ less: 'none' });
    await soon();
    expect(gl.ask).toBeNull();
    expect(told.still).toHaveBeenCalledOnce();
  });

  it('gives the still back when it is taken away', async () => {
    const { told } = scene();
    await soon();
    pass(1);
    gl.picture.lost = true;
    gl.ask?.onlost();
    expect(told.still).toHaveBeenCalledOnce();
    expect(pass(3)).toBe(0);
  });
});

describe('when they leave', () => {
  it('gives everything back, and draws no more', async () => {
    const { made, told } = scene();
    await soon();
    pass(1);
    made.stop();
    expect(told.gone?.aborted).toBe(true);
    expect(gl.picture.end).toHaveBeenCalledOnce();
    expect(sights.every((sight) => sight.ended)).toBe(true);
    window.dispatchEvent(new Event('scroll'));
    made.wake();
    expect(pass(3)).toBe(0);
    // The page is gone: there is nobody to give a still to.
    expect(told.still).not.toHaveBeenCalled();
  });

  it('gives back what was still being opened', async () => {
    const { made } = scene();
    made.stop();
    await soon();
    expect(gl.picture.end).toHaveBeenCalledOnce();
    expect(pass(3)).toBe(0);
  });

  it('lets go of a drawing that was still being read', async () => {
    const stop = vi.fn();
    let ready = (_: { stop(): void }) => {};
    const leave = oncePainted(
      () =>
        new Promise((done) => {
          ready = done;
        })
    );
    pass(1);
    await soon();
    await soon();
    leave();
    ready({ stop });
    await soon();
    expect(stop).toHaveBeenCalledOnce();
  });
});
