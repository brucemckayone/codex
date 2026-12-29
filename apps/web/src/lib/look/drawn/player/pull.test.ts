import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type PieceStream,
  type PlayablePiece,
  player,
} from '$lib/components/player/global-player.svelte';
import { pull } from './pull';

/**
 * A playing film pulled down on a phone. happy-dom has no fingers: the touch
 * events are made here, and each thing is given its place on the screen.
 */

vi.mock('$lib/remote/library.remote', () => ({
  getStreamingUrl: vi.fn(),
  getPlaybackProgress: vi.fn(async () => null),
}));

let film: HTMLElement;
let leave: ReturnType<typeof vi.fn<() => void>>;
let whole: ReturnType<typeof vi.fn<(from: DOMRect) => void>>;
let off: (() => void) | undefined;
let still = false;
let finger = true;

function finger1(type: string, x: number, y: number, at: number) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    touches: { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] },
    timeStamp: { value: at },
  });
  (document.querySelector('.film__s') as HTMLElement).dispatchEvent(event);
  return event;
}
/** Down by so much, in so many steps, over so long. */
function pulls(by: number, ms: number, across = 0) {
  finger1('touchstart', 200, 100, 0);
  let last = new Event('none');
  for (let i = 1; i <= 10; i++) {
    last = finger1(
      'touchmove',
      200 + (across * i) / 10,
      100 + (by * i) / 10,
      (ms * i) / 10
    );
  }
  return last;
}
const letGo = () => finger1('touchend', 0, 0, 0);

function open(inside = '') {
  document.body.innerHTML = `${inside ? `<div ${inside}>` : ''}<div class="film"><div class="film__s"></div></div>${inside ? '</div>' : ''}<div class="small-player"></div>`;
  film = document.querySelector('.film') as HTMLElement;
  leave = vi.fn();
  whole = vi.fn();
  off =
    (pull({ small: leave, whole })(film) as (() => void) | undefined) ??
    undefined;
}

beforeEach(() => {
  vi.useFakeTimers();
  still = false;
  finger = true;
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('hover: none')
      ? finger
      : query.includes('reduced-motion') && still,
  }));
  vi.stubGlobal('scrollY', 0);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      // Where the small player would stand is asked while it is not shown.
      return this.matches('.small-player[data-show]')
        ? new DOMRect(180, 80, 200, 112)
        : this.matches('.film')
          ? new DOMRect(0, 60, 400, 225)
          : new DOMRect(0, 0, 0, 0);
    }
  );
  const piece = { id: 'a', kind: 'video' } as PlayablePiece;
  const el = document.createElement('div');
  player.present({ piece, stream: { src: 's' } as PieceStream, el });
  player.started = true;
});
afterEach(() => {
  off?.();
  off = undefined;
  player.close();
  document.body.innerHTML = '';
  delete document.documentElement.dataset.room;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a film pulled down', () => {
  it('goes along the finger to where it will stand, and the page with it', () => {
    open();
    const moved = pulls(180, 900);
    expect(moved.defaultPrevented).toBe(true);
    // All the way: its corner and its size are the small player's.
    expect(film.style.transform).toBe(
      'translate(180.0px, 20.0px) scale(0.5000)'
    );
    expect(
      document.querySelector('.small-player')?.hasAttribute('data-show')
    ).toBe(false);
    letGo();
    expect(leave).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    expect(leave).toHaveBeenCalledOnce();
  });

  it('let go early, it returns and nothing has happened', () => {
    open();
    pulls(50, 900);
    expect(film.dataset.pulled).toBe('');
    letGo();
    vi.advanceTimersByTime(300);
    expect(leave).not.toHaveBeenCalled();
    expect(film.style.transform).toBe('');
    expect(film.dataset.pulled).toBeUndefined();
  });

  it('a quick flick is enough', () => {
    open();
    pulls(60, 60);
    letGo();
    vi.advanceTimersByTime(300);
    expect(leave).toHaveBeenCalledOnce();
  });

  it('that only stays where it was is put right again', () => {
    open();
    pulls(180, 900);
    letGo();
    vi.advanceTimersByTime(5000);
    expect(film.style.transform).toBe('');
  });
});

describe('it is left alone', () => {
  const nothing = () => {
    expect(pulls(180, 900).defaultPrevented).toBe(false);
    letGo();
    vi.advanceTimersByTime(5000);
    expect(film.style.transform).toBe('');
    expect(leave).not.toHaveBeenCalled();
  };
  it('lower down the page, where a pull is a scroll', () => {
    open();
    vi.stubGlobal('scrollY', 40);
    nothing();
  });
  it('before it has played', () => {
    open();
    player.started = false;
    nothing();
  });
  it('in cinema, which is a computer’s', () => {
    open();
    document.documentElement.dataset.room = 'cinema';
    nothing();
  });
  it('with a mouse', () => {
    finger = false;
    open();
    nothing();
  });
  it('in a phone’s sheet, which is pulled itself', () => {
    open('data-piece-peek');
    nothing();
  });
  it('when the finger goes sideways', () => {
    open();
    expect(pulls(20, 900, 180).defaultPrevented).toBe(false);
    letGo();
    expect(leave).not.toHaveBeenCalled();
  });
  it('and what began sideways does not become a pull', () => {
    open();
    finger1('touchstart', 200, 100, 0);
    finger1('touchmove', 240, 104, 100);
    const down = finger1('touchmove', 240, 280, 400);
    expect(down.defaultPrevented).toBe(false);
    expect(film.style.transform).toBe('');
  });
});

describe('on the whole screen', () => {
  const full = () => {
    document.documentElement.dataset.room = 'full';
  };
  it('it goes with the finger, and off it when it is let go far enough', () => {
    open();
    full();
    expect(pulls(300, 900).defaultPrevented).toBe(true);
    expect(film.style.transform).toMatch(/^translate\(0px, 300\.0px\) scale/);
    expect(whole).not.toHaveBeenCalled();
    letGo();
    // From where the finger left it: the page's own place is found after that.
    expect(whole).toHaveBeenCalledExactlyOnceWith(expect.any(DOMRect));
    expect(film.style.transform).toBe('');
    expect(leave).not.toHaveBeenCalled();
  });

  it('let go early, it fills it again', () => {
    open();
    full();
    pulls(60, 900);
    letGo();
    vi.advanceTimersByTime(300);
    expect(whole).not.toHaveBeenCalled();
    expect(film.style.transform).toBe('');
  });

  it('wherever the page under it stands, and before it has played', () => {
    open();
    full();
    vi.stubGlobal('scrollY', 400);
    player.started = false;
    pulls(300, 900);
    letGo();
    expect(whole).toHaveBeenCalledOnce();
  });

  it('over a phone’s sheet, which does not go with it', () => {
    open('data-piece-peek');
    full();
    const sheet = vi.fn();
    const under = document.querySelector('[data-piece-peek]');
    for (const type of ['touchstart', 'touchmove', 'touchend']) {
      under?.addEventListener(type, sheet);
    }
    pulls(300, 900);
    letGo();
    expect(whole).toHaveBeenCalledOnce();
    expect(sheet).not.toHaveBeenCalled();
  });
});
