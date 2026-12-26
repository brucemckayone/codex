/**
 * The listening room: the mark is the slider, the room is the button, and on
 * the whole screen the words leave and come back. The store is the real one;
 * the element, and the drawing (`./spiral/spiral`), stand in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type PieceStream,
  type PlayablePiece,
  player,
} from '$lib/components/player/global-player.svelte';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import { room } from './room.svelte';
import Stage from './Stage.svelte';

vi.mock('$lib/remote/library.remote', () => ({
  getStreamingUrl: vi.fn(),
  getPlaybackProgress: vi.fn(async () => null),
}));
/** On a phone a card opens its piece in a sheet, and this is that sheet's. */
const peek = vi.hoisted(() => ({
  controls: undefined as undefined | { snap: string; toFull: () => void },
}));
vi.mock('$lib/piece/peek-state.svelte', () => ({
  getPeekControls: () => peek.controls,
}));
const drawn = vi.hoisted(() => ({
  /** Where on the line a press is, or null beside it. */
  line: null as number | null,
  can: true,
  set: vi.fn(),
  end: vi.fn(),
}));
vi.mock('./spiral/spiral', () => ({
  drawSpiral: vi.fn(async () =>
    drawn.can
      ? {
          set: drawn.set,
          place: vi.fn(),
          see: vi.fn(),
          at: () => drawn.line,
          hint: vi.fn(),
          end: drawn.end,
        }
      : null
  ),
}));

const piece: PlayablePiece = {
  id: 'r',
  kind: 'audio',
  title: 'Ocean',
  href: '/content/ocean',
  poster: null,
  durationSeconds: 600,
  line: 'Recording, 10 min',
};
const stream: PieceStream = {
  src: 'https://cdn.test/r',
  waveformUrl: null,
  readyVariants: null,
  expiresAt: null,
  captions: [],
  initialProgress: 480,
  shaderPreset: null,
  poster: null,
};

let media: HTMLAudioElement;
let detach: () => void;
let component: ReturnType<typeof mount> | null = null;
const one = <T extends HTMLElement = HTMLElement>(css: string) => {
  const el = document.querySelector<T>(css);
  if (!el) throw new Error(`no ${css}`);
  return el;
};
const words = (css: string) =>
  one(css).textContent?.replace(/\s+/g, ' ').trim();
async function open(over: Record<string, unknown> = {}) {
  component = mount(Stage, {
    target: document.body,
    props: {
      piece,
      stream,
      start: { length: '10 min', resumeAt: 480 },
      ...over,
    },
  });
  flushSync();
  await vi.dynamicImportSettled();
  await vi.advanceTimersByTimeAsync(0);
  flushSync();
}
function plays() {
  player.onPlay(media);
  player.onTime(media);
  flushSync();
}
/** A finger, down over the stage and off it. */
function pullsDown(css: string) {
  const at = (type: string, y: number, time: number) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(event, {
      touches: {
        value: type === 'touchend' ? [] : [{ clientX: 100, clientY: y }],
      },
      timeStamp: { value: time },
    });
    document.querySelector(css)?.dispatchEvent(event);
  };
  at('touchstart', 100, 0);
  for (let i = 1; i <= 10; i++) at('touchmove', 100 + i * 40, i * 90);
  at('touchend', 0, 990);
  flushSync();
}
const press = (css: string) => {
  one(css).click();
  flushSync();
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  drawn.line = null;
  drawn.can = true;
  media = document.createElement('audio');
  Object.defineProperty(media, 'duration', { value: 600, configurable: true });
  vi.spyOn(media, 'play').mockImplementation(async () => {
    Object.defineProperty(media, 'paused', {
      value: false,
      configurable: true,
    });
  });
  vi.spyOn(media, 'pause').mockImplementation(() => {
    Object.defineProperty(media, 'paused', { value: true, configurable: true });
  });
  detach = player.attach({ media: () => media, home: () => {} });
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  room.set(null);
  if (component) unmount(component);
  component = null;
  player.close();
  detach();
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the room', () => {
  it('says where they were before it plays, and what to do', async () => {
    await open();
    expect(words('.listen__t')).toBe('8:00 of 10:00');
    expect(words('.listen__l')).toBe('Carry on from 8:00. Start again');
    expect(drawn.set).toHaveBeenLastCalledWith(0.8, false);
    press('.listen__play');
    expect(media.play).toHaveBeenCalledTimes(1);
  });

  it('stands from the start while it is asked whether it is theirs, and nothing in it is pressed', async () => {
    const props = $state<{ piece: PlayablePiece; stream: PieceStream | null }>({
      piece,
      stream: null,
    });
    component = mount(Stage, { target: document.body, props });
    flushSync();
    await vi.advanceTimersByTimeAsync(0);
    const stood = document.querySelector('.listen');
    expect(stood?.getAttribute('aria-busy')).toBe('true');
    expect(stood?.hasAttribute('data-plain')).toBe(false);
    expect(document.querySelector('button.listen__play')).toBeNull();
    expect(document.querySelector<HTMLElement>('.tl')?.inert).toBe(true);
    press('.listen__c');
    expect(media.play).not.toHaveBeenCalled();

    props.stream = stream;
    flushSync();
    expect(document.querySelector('.listen')).toBe(stood);
    expect(stood?.getAttribute('aria-busy')).toBe('false');
    press('button.listen__play');
    expect(media.play).toHaveBeenCalledTimes(1);
  });

  it('keeps the row of that line when it plays, said to nobody', async () => {
    await open();
    press('.listen__play');
    plays();
    const row = document.querySelector<HTMLElement>('.listen__l');
    expect(row?.hasAttribute('data-gone')).toBe(true);
    expect(row?.inert).toBe(true);
  });

  it('is the button: a press beside the line plays, and pauses', async () => {
    await open();
    press('.listen__c');
    expect(media.play).toHaveBeenCalledTimes(1);
    plays();
    press('.listen__c');
    expect(media.pause).toHaveBeenCalled();
  });

  it('has a line that is the slider: a press on it goes there', async () => {
    await open();
    media.currentTime = 480;
    plays();
    vi.mocked(media.play).mockClear();
    drawn.line = 0.25;
    press('.listen__c');
    expect(media.currentTime).toBe(150);
    expect(media.pause).not.toHaveBeenCalled();
  });

  it('plays from there when the line is pressed before it has begun', async () => {
    await open();
    drawn.line = 0.5;
    press('.listen__c');
    expect(media.currentTime).toBe(300);
    expect(media.play).toHaveBeenCalled();
  });

  it('has a real slider, and it stands alone where nothing can be drawn', async () => {
    drawn.can = false;
    await open();
    expect(one('.listen').hasAttribute('data-drawn')).toBe(false);
    expect(one('.listen').hasAttribute('data-plain')).toBe(true);
    // The still line says how far they are, as the drawn one would.
    expect(one('.listen__still .on').getAttribute('d')).toMatch(/^M/);
    const line = one<HTMLInputElement>('.listen__s');
    expect(line.getAttribute('aria-valuetext')).toBe('8:00 of 10:00');
    plays();
    line.value = '60';
    line.dispatchEvent(new Event('change', { bubbles: true }));
    expect(media.currentTime).toBe(60);
    line.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })
    );
    expect(media.currentTime).toBe(75);
  });

  it('touches nothing of another piece that plays', async () => {
    const film: PlayablePiece = { ...piece, id: 'f', kind: 'video' };
    player.start(film, { stream });
    player.onPlay(media);
    media.currentTime = 40;
    await open();
    expect(one<HTMLButtonElement>('.film__j').disabled).toBe(true);
    expect(words('.listen__t')).toBe('8:00 of 10:00');
    expect(player.piece?.id).toBe('f');
    // Pressed on its line, this one plays from there; the other is not moved.
    const seek = vi.spyOn(player, 'seek');
    drawn.line = 0.5;
    press('.listen__c');
    expect(seek).not.toHaveBeenCalled();
    expect(player.piece?.id).toBe('r');
    expect(player.stream?.initialProgress).toBe(300);
  });

  it('is stopped with the page', async () => {
    await open();
    if (component) unmount(component);
    component = null;
    expect(drawn.end).toHaveBeenCalledTimes(1);
  });
});

describe('in a phone’s small sheet', () => {
  /** Where the mark ends, and the row with Play. */
  const stands = (foot: number, play: number) =>
    vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        if (this.matches('.listen__mark')) return new DOMRect(0, 0, 160, foot);
        if (this.matches('.listen__words'))
          return new DOMRect(0, foot, 350, 500);
        if (this.matches('.listen__go'))
          return new DOMRect(0, play - 74, 350, 74);
        return new DOMRect();
      });
  const mark = () => one('.listen__mark').style.getPropertyValue('--mark');
  beforeEach(() => {
    peek.controls = { snap: 'peek', toFull: () => {} };
    vi.stubGlobal('innerHeight', 640);
  });
  afterEach(() => {
    peek.controls = undefined;
  });

  it('the mark gives way to a long title, so that Play is whole in it', async () => {
    // The sheet has 82 of 100 of the screen at most, and 20 px under its last row.
    stands(160, 160 + 380);
    await open();
    expect(mark()).toBe('125px');
  });

  it('but it stays a mark', async () => {
    stands(160, 160 + 470);
    await open();
    expect(mark()).toBe('48px');
  });

  it('on a page of its own it gives way to nothing', async () => {
    peek.controls = undefined;
    stands(160, 160 + 470);
    await open();
    expect(mark()).toBe('');
  });
});

describe('on the whole screen', () => {
  const REST = 4000;
  const away = () => one('.listen').hasAttribute('data-away');

  it('the words leave after a while, and a touch brings them back and does nothing else', async () => {
    await open();
    press('.listen__play');
    plays();
    vi.advanceTimersByTime(REST);
    flushSync();
    expect(away()).toBe(false);
    room.set('full');
    flushSync();
    expect(words('.listen__name')).toBe('Ocean');
    vi.advanceTimersByTime(REST);
    flushSync();
    expect(away()).toBe(true);
    const canvas = one('.listen__c');
    vi.mocked(media.pause).mockClear();
    canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    canvas.click();
    flushSync();
    expect(away()).toBe(false);
    expect(media.pause).not.toHaveBeenCalled();
    // The next one is a press again.
    canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    canvas.click();
    expect(media.pause).toHaveBeenCalledTimes(1);
  });

  it('is pulled off the whole screen by a finger', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('hover: none'),
      addEventListener() {},
      removeEventListener() {},
    }));
    await open();
    room.set('full');
    flushSync();
    expect(document.documentElement.dataset.room).toBe('full');
    pullsDown('.listen__c');
    expect(document.documentElement.dataset.room).toBeUndefined();
    expect(media.play).not.toHaveBeenCalled();
  });

  it('they stay while it is paused', async () => {
    await open();
    plays();
    room.set('full');
    player.onPause();
    flushSync();
    vi.advanceTimersByTime(REST * 2);
    flushSync();
    expect(away()).toBe(false);
  });
});
