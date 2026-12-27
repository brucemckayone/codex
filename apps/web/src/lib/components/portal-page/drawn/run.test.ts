/**
 * The runner every drawn page hands its picture to. What is asked here is
 * asked once for all of them: that it starts once, rests, draws a new size at
 * once, comes back when the graphics card was taken away, and lets go.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askFor } from './__fixtures__/ask';
import { watcher } from './__fixtures__/watcher';
import { type Drawing, type Life, type Next, type Running, run } from './run';

/** The frames that were asked for and have not come yet. */
let asked: FrameRequestCallback[] = [];
let resized: () => void = () => {};
/** The browser has laid the page out, and told of what it began to watch. */
let seen = true;
function laidOut(): void {
  if (!seen) resized();
  seen = true;
}
let hidden = false;
let fontsCame: () => Promise<void>;
let root: HTMLElement;
let open: Running[] = [];

/** Starts a page, which is left when its test is over. */
function start(make: (life: Life) => Drawing): Running {
  const page = run(root, make);
  open.push(page);
  return page;
}

beforeEach(() => {
  vi.useFakeTimers();
  asked = [];
  hidden = false;
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) =>
    asked.push(frame)
  );
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    asked[id - 1] = () => {};
    if (id === asked.length) asked.pop();
  });
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
  }));
  vi.stubGlobal(
    'ResizeObserver',
    watcher((tell) => {
      resized = tell;
      seen = false;
    })
  );
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: {
      ready: new Promise<void>((come) => {
        fontsCame = async () => {
          come();
          await Promise.resolve();
          await Promise.resolve();
        };
      }),
    },
  });
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
  root = document.createElement('div');
  document.body.appendChild(root);
});
afterEach(() => {
  for (const page of open) page.destroy();
  open = [];
  root.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Lets the frames come that were asked for. */
const frames = (now = performance.now()) => {
  const now_ = asked;
  asked = [];
  for (const frame of now_) frame(now);
};
const wide = (value: number) =>
  Object.defineProperty(root, 'offsetWidth', { configurable: true, value });

/** A page's picture that only notes what it is asked. */
function picture(
  next: Next = 'resting',
  takes: ('webgl' | 'flat')[] = ['webgl', 'flat']
) {
  const log: string[] = [];
  const canvases: HTMLCanvasElement[] = [];
  const it_ = {
    log,
    canvases,
    next,
    takes,
    life: null as Life | null,
    /** What the last measure was told. */
    resized: false,
    /** Whether it can go where it is asked to, and where it went. */
    goes: true,
    went: [] as string[],
    make: (life: Life): Drawing => {
      it_.life = life;
      return {
        take(canvas, how) {
          canvases.push(canvas);
          log.push(how);
          return it_.takes.includes(how);
        },
        measure: (resized) => {
          log.push('measure');
          it_.resized = resized;
        },
        frame() {
          log.push('frame');
          return it_.next;
        },
        go(to) {
          if (it_.goes) it_.went.push(to.id);
          return it_.goes;
        },
        release: () => void log.push('release'),
      };
    },
  };
  return it_;
}

describe('starting', () => {
  it('makes its own canvas, reads the page and draws it in one go', () => {
    const p = picture();
    start(p.make);
    expect(p.log).toEqual(['webgl', 'measure', 'frame']);
    expect(root.querySelectorAll('canvas.view[aria-hidden]')).toHaveLength(1);
    expect(root.dataset.painted).toBe('');
  });

  it('paints flat, on another canvas, where WebGL is not to be had', () => {
    const p = picture('resting', ['flat']);
    start(p.make);
    expect(p.log).toEqual(['webgl', 'flat', 'measure', 'frame']);
    expect(p.canvases[0]).not.toBe(p.canvases[1]);
    expect(root.querySelector('canvas')).toBe(p.canvases[1]);
  });

  it('hands back the context of shaders that would not compile', () => {
    const loseContext = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      getExtension: () => ({ loseContext }),
    } as never);
    const p = picture('resting', ['flat']);
    start(p.make);
    expect(loseContext).toHaveBeenCalledOnce();
  });

  it('leaves the page as it is when nothing can be painted', () => {
    const p = picture('resting', []);
    start(p.make);
    expect(root.querySelector('canvas')).toBeNull();
    expect(root.dataset.painted).toBeUndefined();
    p.life?.wake();
    expect(asked).toHaveLength(0);
  });
});

describe('a page that draws on elements of its own', () => {
  it('is given no canvas, and everything else', () => {
    const p = picture('resting');
    const own = (life: Life): Drawing => {
      const { take: _, ...rest } = p.make(life);
      return rest;
    };
    const page = start(own);
    expect(root.querySelector('canvas')).toBeNull();
    expect(p.log).toEqual(['measure', 'frame']);
    expect(root.dataset.painted).toBe('');
    p.life?.wake();
    expect(asked).toHaveLength(1);
    page.destroy();
    expect(p.log.at(-1)).toBe('release');
    expect(root.dataset.painted).toBeUndefined();
  });
});

describe('its frames', () => {
  it('asks for none while nothing moves', () => {
    const p = picture('resting');
    start(p.make);
    vi.advanceTimersByTime(5000);
    expect(asked).toHaveLength(0);
    p.life?.wake();
    p.life?.wake();
    expect(asked).toHaveLength(1);
  });

  it('asks for every one while something is on its way, until it is there', () => {
    const p = picture('moving');
    start(p.make);
    expect(asked).toHaveLength(1);
    frames();
    expect(asked).toHaveLength(1);
    p.next = 'resting';
    frames();
    expect(asked).toHaveLength(0);
  });

  it('waits between two when only the air moves', () => {
    const p = picture('drifting');
    start(p.make);
    expect(asked).toHaveLength(0);
    vi.advanceTimersByTime(30);
    expect(asked).toHaveLength(1);
  });

  it('asks for none in a tab nobody sees, and goes on when it is seen', () => {
    const p = picture('drifting');
    start(p.make);
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(5000);
    expect(asked).toHaveLength(0);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(asked).toHaveLength(1);
    expect(p.log.filter((what) => what === 'webgl')).toHaveLength(1);
  });

  it('never tells of time that went backwards, or of a whole rest as one step', () => {
    const steps: number[] = [];
    let next: Next = 'moving';
    let wake = () => {};
    start((life) => {
      wake = life.wake;
      return {
        take: () => true,
        measure() {},
        go: () => false,
        release() {},
        frame(_, dt) {
          steps.push(dt);
          return next;
        },
      };
    });
    frames(performance.now() - 5);
    next = 'resting';
    frames(performance.now() + 9000);
    wake();
    frames(performance.now() + 90000);
    expect(steps.every((dt) => dt >= 0 && dt <= 0.04)).toBe(true);
  });
});

describe('a page that changes', () => {
  it('reads new words without starting again', () => {
    const p = picture();
    const page = start(p.make);
    page.refresh();
    expect(p.log).toEqual(['webgl', 'measure', 'frame', 'measure', 'frame']);
    expect(p.canvases).toHaveLength(1);
    expect(p.resized).toBe(false);
  });

  it('draws a new size before it can be seen, and an old one not at all', () => {
    const p = picture();
    start(p.make);
    p.log.length = 0;
    resized();
    expect(p.log).toEqual([]);
    wide(320);
    resized();
    expect(p.log).toEqual(['measure', 'frame']);
    expect(p.resized).toBe(true);
  });

  it('draws a new size of the window too, when the page is as long as it was', () => {
    const p = picture();
    start(p.make);
    laidOut();
    p.log.length = 0;
    vi.stubGlobal('innerHeight', innerHeight - 180);
    dispatchEvent(new Event('resize'));
    expect(p.log).toEqual([]);
    laidOut();
    expect(p.log).toEqual(['measure', 'frame']);
    expect(p.resized).toBe(true);
  });

  it('reads the page again when its letters have come', async () => {
    const p = picture();
    start(p.make);
    p.log.length = 0;
    await fontsCame();
    expect(p.log).toEqual(['measure', 'frame']);
  });
});

describe('the graphics card is taken away', () => {
  const lose = (p: ReturnType<typeof picture>) =>
    p.canvases.at(-1)?.dispatchEvent(new Event('webglcontextlost'));

  it('starts afresh on a new canvas, with WebGL', () => {
    const p = picture();
    start(p.make);
    p.log.length = 0;
    lose(p);
    expect(p.log).toEqual(['release', 'webgl', 'measure', 'frame']);
    expect(root.querySelectorAll('canvas')).toHaveLength(1);
    expect(root.querySelector('canvas')).toBe(p.canvases[1]);
  });

  it('waits until somebody looks, and the words stand on paper until then', () => {
    const p = picture();
    start(p.make);
    p.log.length = 0;
    hidden = true;
    lose(p);
    expect(p.log).toEqual(['release']);
    expect(root.dataset.painted).toBeUndefined();
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(p.log).toEqual(['release', 'webgl', 'measure', 'frame']);
  });

  it('paints flat when it is taken away again and again', () => {
    const p = picture();
    start(p.make);
    for (let i = 0; i < 3; i++) lose(p);
    expect(p.log.filter((what) => what === 'flat')).toHaveLength(1);
    expect(p.log.at(-1)).toBe('frame');
  });
});

describe('the maker asks for a part', () => {
  beforeEach(() => {
    root.className = 'dp';
    root.innerHTML = `
      <section id="why" data-part="why"></section>
      <section id="price" data-part="price"><form id="ways"></form></section>`;
  });

  it('goes there, says so, and leaves the keyboard where somebody types', () => {
    const p = picture();
    start(p.make);
    expect(askFor('why')).toEqual({ went: true, types: true });
    expect(p.went).toEqual(['why']);
  });

  it('goes to the ways to pay when the price is asked for: they are what is being set', () => {
    const p = picture();
    start(p.make);
    askFor('price');
    root.querySelector('#ways')?.remove();
    askFor('price');
    expect(p.went).toEqual(['ways', 'price']);
  });

  it('leaves it to the maker where it cannot: no such part, nothing painted, or it says so', () => {
    const p = picture();
    start(p.make);
    expect(askFor('voices').went).toBe(false);
    p.goes = false;
    expect(askFor('why').went).toBe(false);
    const bare = picture('resting', []);
    open.pop()?.destroy();
    start(bare.make);
    expect(askFor('why').went).toBe(false);
    expect([...p.went, ...bare.went]).toEqual([]);
  });

  it('is not listened for any more once the page is left', () => {
    const p = picture();
    start(p.make).destroy();
    expect(askFor('why').went).toBe(false);
  });
});

describe('leaving', () => {
  it('lets go of everything, once', async () => {
    const p = picture('moving');
    const page = start(p.make);
    page.destroy();
    page.destroy();
    expect(p.log.filter((what) => what === 'release')).toHaveLength(1);
    expect(p.life?.signal.aborted).toBe(true);
    expect(root.querySelector('canvas')).toBeNull();
    p.log.length = 0;
    await fontsCame();
    wide(500);
    resized();
    page.refresh();
    p.life?.wake();
    p.canvases[0]?.dispatchEvent(new Event('webglcontextlost'));
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(1000);
    frames();
    expect(p.log).toEqual([]);
    expect(root.querySelector('canvas')).toBeNull();
  });
});
