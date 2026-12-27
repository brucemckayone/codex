/**
 * What plays, on its own page: the app's one player, drawn. The store is the
 * real one; only the element and the layout that holds it stand in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { preloadData } from '$app/navigation';
import { AUTO_PICTURE, type Face } from '$lib/components/player/face';
import {
  type PieceStream,
  type PlayablePiece,
  player,
} from '$lib/components/player/global-player.svelte';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import type { Step } from '../piece/step';
import Next from './Next.svelte';
import { room } from './room.svelte';
import Stage from './Stage.svelte';

vi.mock('$lib/remote/library.remote', () => ({
  getStreamingUrl: vi.fn(),
  getPlaybackProgress: vi.fn(async () => null),
}));

/** Who is here; nobody we know, until a test says so. */
const who = vi.hoisted(() => ({ user: null as null | { id: string } }));
const place = $state<{ url: URL; error: { message: string } | null }>({
  url: new URL('http://marrow.test/content/a'),
  error: null,
});
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return place.url;
    },
    get error() {
      return place.error;
    },
    state: {},
    data: who,
  },
  navigating: { to: null },
}));
vi.mock('$app/navigation', async () =>
  (await import('$tests/utils/kit')).navigation()
);

/** On a phone a card opens its piece in a sheet, and this is that sheet's. */
const peek = vi.hoisted(() => ({
  controls: undefined as undefined | { snap: string; toFull: () => void },
}));
vi.mock('$lib/piece/peek-state.svelte', () => ({
  getPeekControls: () => peek.controls,
}));

const piece = (id: string): PlayablePiece => ({
  id,
  kind: 'video',
  title: `Piece ${id}`,
  href: `/content/${id}`,
  poster: null,
  durationSeconds: 600,
  line: 'Film, 10 min',
});
const stream = (id: string): PieceStream => ({
  src: `https://cdn.test/${id}`,
  waveformUrl: null,
  readyVariants: null,
  expiresAt: null,
  captions: [],
  initialProgress: 0,
  shaderPreset: null,
  poster: null,
});
const STEP: Step = {
  main: { words: 'Carry on from 8:00', act: 'play' },
  second: { words: 'Start again', act: 'again' },
  line: '2 min left.',
};

let media: HTMLVideoElement;
let play: ReturnType<typeof vi.spyOn>;
let detach: () => void;
let component: ReturnType<typeof mount> | null = null;
/** What the layout keeps beside it. */
const beside: ReturnType<typeof mount>[] = [];
const one = <T extends HTMLElement = HTMLElement>(css: string) =>
  document.querySelector<T>(css);
const words = (css: string) =>
  one(css)?.textContent?.replace(/\s+/g, ' ').trim();

function open(over: Record<string, unknown> = {}) {
  component = mount(Stage, {
    target: document.body,
    props: { piece: piece('a'), stream: stream('a'), step: STEP, ...over },
  });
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
const key = (name: string) => {
  dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
  flushSync();
};

beforeEach(() => {
  media = document.createElement('video');
  Object.defineProperty(media, 'duration', { value: 600, configurable: true });
  play = vi.spyOn(media, 'play').mockResolvedValue();
  vi.spyOn(media, 'pause').mockImplementation(() => {});
  detach = player.attach({ media: () => media, home: () => {} });
  player.drawn = true;
  who.user = null;
  vi.stubGlobal('scrollTo', vi.fn());
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  for (const one of beside.splice(0)) unmount(one);
  player.close();
  player.onFace('video', null);
  player.drawn = false;
  detach();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('before it plays', () => {
  it('stands ready in the player, with its next step on it', () => {
    open();
    expect(player.big).toBe(true);
    expect(player.stage?.el).toBe(one('.film__v'));
    expect(words('.film__go b')).toBe('Carry on from 8:00');
    expect(words('.film__go small')).toBe('2 min left.');
    expect(words('.film__2')).toBe('Start again');
    // Its controls are there, and nobody can reach them yet.
    expect(one('.film__c')?.inert).toBe(true);
  });

  it('plays inside the press, with nothing waited for', () => {
    open();
    play.mockClear();
    one<HTMLButtonElement>('.film__go')?.click();
    expect(play).toHaveBeenCalledTimes(1);
    plays();
    expect(one('.film__go')).toBeNull();
    expect(one('.film__c')?.inert).toBe(false);
  });

  it('in a phone’s sheet opens the page with it, once', () => {
    const toFull = vi.fn(() => {
      if (peek.controls) peek.controls.snap = 'full';
    });
    peek.controls = { snap: 'peek', toFull };
    open();
    one('.film__go')?.click();
    expect(play).toHaveBeenCalled();
    expect(toFull).toHaveBeenCalledOnce();
    one('.film__2')?.click();
    expect(toFull).toHaveBeenCalledOnce();
    peek.controls = undefined;
  });

  it('starts again from its beginning', () => {
    open();
    media.currentTime = 480;
    one<HTMLButtonElement>('.film__2')?.click();
    expect(media.currentTime).toBe(0);
  });

  it('offers its own Play while another piece plays, and takes nothing from it', () => {
    player.start(piece('b'), { stream: stream('b') });
    player.onPlay(media);
    open();
    expect(player.piece?.id).toBe('b');
    expect(player.small).toBe(true);
    expect(one('.film__c')).toBeNull();
    one<HTMLButtonElement>('.film__go')?.click();
    flushSync();
    expect(player.piece?.id).toBe('a');
    expect(player.big).toBe(true);
  });
});

describe('while it plays', () => {
  it('says where it is, and a press turns that into what is left', () => {
    open();
    plays();
    media.currentTime = 125;
    player.onTime(media);
    flushSync();
    expect(words('.film__t')).toBe('2:05 of 10:00');
    one<HTMLButtonElement>('.film__t')?.click();
    flushSync();
    expect(words('.film__t')).toBe('7:55 left');
    expect(one('.film__l input')?.getAttribute('aria-valuetext')).toBe(
      '2:05 of 10:00'
    );
  });

  it('goes to where the line is let go, not to every place on the way', () => {
    open();
    plays();
    const line = one<HTMLInputElement>('.film__l input');
    if (!line) throw new Error('no line');
    line.value = '300';
    line.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(words('.film__t')).toBe('5:00 of 10:00');
    expect(media.currentTime).toBe(0);
    line.dispatchEvent(new Event('change', { bubbles: true }));
    expect(media.currentTime).toBe(300);
  });

  it('has its keys on the page, and only once it has begun', () => {
    open();
    key('l');
    expect(media.currentTime).toBe(0);
    plays();
    key('l');
    expect(media.currentTime).toBe(15);
    key('j');
    expect(media.currentTime).toBe(0);
    key('t');
    expect(room.is).toBe('cinema');
    key('t');
    expect(room.is).toBeNull();
  });

  it('is pulled off the whole screen by a finger, and plays on', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('hover: none'),
      addEventListener() {},
      removeEventListener() {},
    }));
    open();
    plays();
    one<HTMLButtonElement>('[data-tool="full"]')?.click();
    flushSync();
    expect(document.documentElement.dataset.room).toBe('full');
    pullsDown('.film__s');
    expect(document.documentElement.dataset.room).toBeUndefined();
    expect(one('.film')?.style.transform).toBe('');
    expect(media.pause).not.toHaveBeenCalled();
  });

  it('has one step in the history on the whole screen, taken back once whichever way it is left', async () => {
    beside.push(mount(Next, { target: document.body }));
    // A page under a card's sheet has a stage of its own.
    beside.push(
      mount(Stage, {
        target: document.body,
        props: { piece: piece('under'), stream: stream('under') },
      })
    );
    const steps = () => history.state?.['sveltekit:states']?.raised ?? 0;
    const back = vi.spyOn(history, 'go');
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('hover: none'),
      addEventListener() {},
      removeEventListener() {},
    }));
    open();
    plays();
    const ways: Record<string, () => void> = {
      Escape: () => key('Escape'),
      'its button': () => one('[data-tool="full"]')?.click(),
      'a finger': () => pullsDown('.film__s'),
    };
    for (const [way, leave] of Object.entries(ways)) {
      back.mockClear();
      key('f');
      await vi.waitFor(() => expect(steps(), way).toBe(1));
      leave();
      flushSync();
      expect(document.documentElement.dataset.room, way).toBeUndefined();
      await vi.waitFor(() => expect(steps(), way).toBe(0));
      await new Promise((done) => setTimeout(done, 30));
      expect(back.mock.calls, way).toEqual([[-1]]);
    }
    // Cinema is the page itself, and has none.
    key('t');
    await new Promise((done) => setTimeout(done, 30));
    expect(steps()).toBe(0);
    key('t');
  });

  it('comes off the whole screen by Back, and plays on where it stood', async () => {
    beside.push(mount(Next, { target: document.body }));
    const back = vi.spyOn(history, 'go');
    open();
    plays();
    const stands = one('.film');
    key('f');
    await vi.waitFor(() =>
      expect(history.state?.['sveltekit:states']?.raised).toBe(1)
    );
    back.mockClear();
    history.back();
    await vi.waitFor(() =>
      expect(document.documentElement.dataset.room).toBeUndefined()
    );
    await new Promise((done) => setTimeout(done, 30));
    // Back was theirs, and nothing goes back after it.
    expect(back).not.toHaveBeenCalled();
    expect(one('.film')).toBe(stands);
    expect(media.pause).not.toHaveBeenCalled();
    expect(player.big).toBe(true);
  });

  it('stays on the whole screen when its page hears more of it, as with each new link', () => {
    const props = $state({
      piece: piece('a'),
      stream: stream('a') as PieceStream | null,
      step: STEP,
    });
    component = mount(Stage, { target: document.body, props });
    flushSync();
    plays();
    key('f');
    expect(document.documentElement.dataset.room).toBe('full');
    props.piece = piece('a');
    props.stream = { ...stream('a'), src: 'https://cdn.test/a-again' };
    flushSync();
    expect(document.documentElement.dataset.room).toBe('full');
    key('Escape');
  });

  it('leaves cinema and the whole screen for good, and stands where it stood', () => {
    open();
    plays();
    const room = () => document.documentElement.dataset.room;
    const stands = one('.film');
    for (const [way, is] of [
      ['t', 'cinema'],
      ['f', 'full'],
    ] as const) {
      key(way);
      expect(room()).toBe(is);
      key('Escape');
      expect(room()).toBeUndefined();
      key(way);
      expect(room()).toBe(is);
      key(way);
      expect(room()).toBeUndefined();
    }
    expect(one('.film')).toBe(stands);
  });

  it('a finger’s first press only shows its controls, though a finger moves as it presses', () => {
    vi.useFakeTimers();
    const pause = vi.spyOn(media, 'pause');
    Object.defineProperty(media, 'paused', { value: false });
    open();
    plays();
    const awake = () => one('.film')?.hasAttribute('data-awake');
    const tap = () => {
      const on = one('.film__s') as HTMLElement;
      for (const type of ['pointerdown', 'pointermove', 'pointerup', 'click']) {
        const event = new MouseEvent(type, { bubbles: true, clientX: 10 });
        Object.defineProperty(event, 'pointerType', { value: 'touch' });
        on.dispatchEvent(event);
      }
      vi.advanceTimersByTime(300);
      flushSync();
    };
    vi.advanceTimersByTime(3000);
    flushSync();
    expect(awake()).toBe(false);
    tap();
    expect(awake()).toBe(true);
    expect(pause).not.toHaveBeenCalled();
    tap();
    expect(pause).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it('says why it failed, and tries again', () => {
    const retry = vi.fn();
    const face: Face = {
      waiting: false,
      failed: 'The line went.',
      retry,
      pictures: [],
      picture: AUTO_PICTURE,
      setPicture: () => {},
    };
    open();
    player.onFace('video', face);
    flushSync();
    expect(one('[role=alert]')?.textContent).toContain('The line went.');
    one<HTMLButtonElement>('[role=alert] button')?.click();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe('at its end', () => {
  it('names the next one, which can be had now or not at all', () => {
    open({ queue: [piece('b'), piece('c')] });
    plays();
    player.onEnded();
    flushSync();
    expect(words('.fin')).toBe('Finished. Next: Piece b Play it now Stay here');
    const [, stay] =
      document.querySelectorAll<HTMLButtonElement>('.fin button');
    stay?.click();
    flushSync();
    expect(words('.fin')).toBe('Finished. Next: Piece b Play it again');
    expect(player.piece?.id).toBe('a');
  });

  it('with nothing waiting, leads to what is good after it', () => {
    open({
      step: {
        main: { words: 'Play it again', act: 'again' },
        second: { words: 'Next: Two', href: '/content/two' },
        line: 'You finished it.',
      },
    });
    plays();
    player.onEnded();
    flushSync();
    expect(one<HTMLAnchorElement>('.fin a')?.getAttribute('href')).toBe(
      '/content/two'
    );
    media.currentTime = 600;
    one<HTMLButtonElement>('.fin button')?.click();
    expect(media.currentTime).toBe(0);
    plays();
    expect(one('.fin')).toBeNull();
  });
});

describe('from one to the next', () => {
  /** It has ended on the whole screen, and the next one's page is on its way. */
  function goesOn() {
    beside.push(mount(Next, { target: document.body }));
    open();
    plays();
    key('f');
    dispatchEvent(new CustomEvent('player:follow', { detail: '/content/b' }));
    history.replaceState({}, '', '/content/b');
    if (component) unmount(component);
    component = null;
    flushSync();
    expect(document.documentElement.dataset.room).toBe('full');
  }
  afterEach(() => {
    room.set(null);
    place.error = null;
    history.replaceState({}, '', '/');
  });

  it('has the next one’s page fetched while it is announced', () => {
    vi.mocked(preloadData).mockClear();
    beside.push(mount(Next, { target: document.body }));
    open({ queue: [piece('b')] });
    plays();
    expect(preloadData).not.toHaveBeenCalled();
    player.onEnded();
    flushSync();
    expect(preloadData).toHaveBeenCalledExactlyOnceWith('/content/b');
  });

  it('keeps the whole screen for it, but not where its page failed', () => {
    goesOn();
    place.error = { message: 'It could not be read.' };
    flushSync();
    expect(document.documentElement.dataset.room).toBeUndefined();
  });

  it('nor where it is refused', () => {
    goesOn();
    player.refusal = 'members';
    flushSync();
    expect(document.documentElement.dataset.room).toBeUndefined();
  });
});

describe('at its end, with nothing after it at all', () => {
  const ends = (over: Record<string, unknown> = {}) => {
    open({ step: null, ...over });
    plays();
    player.onEnded();
    flushSync();
  };
  const library = () => one<HTMLAnchorElement>('.fin a[href="/library"]');

  it('says where it is kept, to somebody who has a library', () => {
    who.user = { id: 'sam' };
    ends();
    expect(library()?.textContent).toBe(m.drawn_player_in_library());
    expect(one('.fin button')?.textContent).toBe(m.drawn_step_play_again());
  });

  it('does not, to a stranger, inside a portal, or where something waits', () => {
    ends();
    expect(one('.fin')).not.toBeNull();
    expect(library()).toBeNull();
    if (component) unmount(component);
    who.user = { id: 'sam' };
    ends({ leads: true });
    expect(library()).toBeNull();
    if (component) unmount(component);
    ends({ queue: [piece('b')] });
    expect(library()).toBeNull();
  });
});

it('goes on, small, when its page goes', () => {
  open();
  plays();
  if (component) unmount(component);
  component = null;
  expect(player.piece?.id).toBe('a');
  expect(player.small).toBe(true);
});
