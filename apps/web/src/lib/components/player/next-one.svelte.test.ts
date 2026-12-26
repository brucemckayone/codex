import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { getStreamingUrl } from '$lib/remote/library.remote';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import GlobalPlayer from './GlobalPlayer.svelte';
import {
  type PieceStream,
  type PlayablePiece,
  player,
} from './global-player.svelte';

/**
 * One film is in the player and another is started from its card or from Up
 * next (Codex-rqxo8). Its address is still to be read, and until then the
 * element has the first one's film: whose place is kept, and what is heard.
 *
 * The film player and its progress tracker are the real ones here. Only the
 * element is made up, and says "play" and "pause" a moment later, as one does.
 */

vi.mock('$app/navigation', () => ({
  goto: vi.fn(),
  beforeNavigate: vi.fn(),
  afterNavigate: vi.fn(),
}));
vi.mock('$lib/remote/library.remote', () => ({
  getStreamingUrl: vi.fn(),
  getPlaybackProgress: vi.fn(async () => null),
  refreshStreamingUrl: vi.fn(),
}));
vi.mock('$lib/components/VideoPlayer/hls', () => ({
  createHlsPlayer: async ({
    media,
    src,
  }: {
    media: HTMLMediaElement;
    src: string;
  }) => {
    media.setAttribute('src', src);
    return { hls: null, cleanup: () => {} };
  },
}));
vi.mock('media-chrome', () => ({}));
const keep = vi.hoisted(() => vi.fn());
vi.mock('$lib/collections/progress', () => ({ updateLocalProgress: keep }));

const LONG = 1200;
const piece = (id: string): PlayablePiece => ({
  id,
  kind: 'video',
  title: `Piece ${id}`,
  href: `/content/${id}`,
  poster: null,
  durationSeconds: LONG,
  line: 'Video, 20 min',
});
const stream = (id: string): PieceStream => ({
  src: `https://cdn.test/${id}/index.m3u8`,
  waveformUrl: null,
  readyVariants: null,
  expiresAt: null,
  captions: [],
  initialProgress: 0,
  shaderPreset: null,
  poster: null,
});

let paused = true;
let ended = false;
let time = 0;
const later = (el: HTMLMediaElement, type: string) =>
  setTimeout(() => el.dispatchEvent(new Event(type)));
const moment = () => new Promise((done) => setTimeout(done, 5));

/** The reads that are out, to be answered when a test says so. */
let reads: { id: string; answer: () => void; refuse: (why: unknown) => void }[];
const read = (id: string) => {
  const one = reads.findLast((asked) => asked.id === id);
  if (!one) throw new Error(`${id} was not asked for`);
  return one;
};
/** The places that were kept under this name, in turn. */
const kept = (id: string): number[] =>
  keep.mock.calls.filter(([of]) => of === id).map(([, at]) => at);

let host: ReturnType<typeof mount>;
const film = () => {
  const el = document.querySelector('video');
  if (!el) throw new Error('no film');
  return el;
};
const words = () => document.querySelector('.gp__words')?.textContent ?? '';

beforeAll(async () => {
  await import('$lib/components/VideoPlayer/VideoPlayer.svelte');
});
beforeEach(async () => {
  paused = true;
  ended = false;
  time = 0;
  reads = [];
  class Watcher {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  vi.stubGlobal('ResizeObserver', Watcher);
  vi.stubGlobal('IntersectionObserver', Watcher);
  const element = HTMLMediaElement.prototype;
  vi.spyOn(element, 'paused', 'get').mockImplementation(() => paused);
  vi.spyOn(element, 'ended', 'get').mockImplementation(() => ended);
  vi.spyOn(element, 'duration', 'get').mockReturnValue(LONG);
  vi.spyOn(element, 'currentTime', 'get').mockImplementation(() => time);
  vi.spyOn(element, 'currentTime', 'set').mockImplementation((to) => {
    time = to;
  });
  vi.spyOn(element, 'play').mockImplementation(async function (
    this: HTMLMediaElement
  ) {
    if (paused) later(this, 'play');
    // Played again, one that has ended begins from its start.
    if (ended) {
      time = 0;
      later(this, 'timeupdate');
    }
    ended = false;
    paused = false;
  });
  vi.spyOn(element, 'pause').mockImplementation(function (
    this: HTMLMediaElement
  ) {
    if (!paused) later(this, 'pause');
    paused = true;
  });
  vi.spyOn(element, 'load').mockImplementation(() => {
    paused = true;
    ended = false;
    time = 0;
  });
  vi.mocked(getStreamingUrl).mockImplementation(
    (id) =>
      new Promise((resolve, refuse) => {
        reads.push({
          id: String(id),
          answer: () => resolve({ streamingUrl: stream(String(id)).src }),
          refuse,
        });
      }) as never
  );

  host = mount(GlobalPlayer, {
    target: document.body,
    props: { inside: true },
  });
  flushSync();
  // The first one plays, and is at five minutes.
  player.start(piece('a'), { stream: stream('a') });
  flushSync();
  await vi.waitFor(() => expect(film().getAttribute('src')).toContain('/a/'));
  film().dispatchEvent(new Event('canplay'));
  void film().play();
  await moment();
  time = 300;
  film().dispatchEvent(new Event('timeupdate'));
  keep.mockClear();
});
afterEach(() => {
  player.close();
  flushSync();
  unmount(host);
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The one that is asked for has come, and plays. */
async function comes(id: string) {
  read(id).answer();
  await vi.waitFor(() =>
    expect(film().getAttribute('src')).toContain(`/${id}/`)
  );
  film().dispatchEvent(new Event('canplay'));
  await moment();
}

test('paused: its place stays its own, and the next one has none by the press', async () => {
  film().pause();
  await moment();
  keep.mockClear();
  player.start(piece('b'));
  flushSync();
  await moment();
  expect(kept('b')).toEqual([]);
  await comes('b');
  expect(kept('b')).toEqual([]);
  expect(kept('a').at(-1)).toBe(300);
});

test('playing: it is quiet at the press, and its last moment is kept as its own', async () => {
  time = 312;
  player.start(piece('b'));
  flushSync();
  expect(paused).toBe(true);
  expect(words()).toContain('Piece b');
  expect(words()).toContain('Loading');
  await moment();
  // They look away meanwhile: that keeps a place too.
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  document.dispatchEvent(new Event('visibilitychange'));
  expect(kept('a').at(-1)).toBe(312);
  await comes('b');
  expect(paused).toBe(false);
  expect(kept('b')).toEqual([]);
  expect(kept('a').at(-1)).toBe(312);
});

test.each([
  ['refused', { status: 403 }],
  ['not read', new Error('no answer')],
])('the next one %s: nothing is kept for it', async (_, why) => {
  film().pause();
  player.start(piece('b'));
  flushSync();
  await moment();
  read('b').refuse(why);
  await vi.waitFor(() => expect(player.refusal).not.toBeNull());
  flushSync();
  await moment();
  expect(document.querySelector('video')).toBeNull();
  expect(kept('b')).toEqual([]);
  expect(kept('a').at(-1)).toBe(300);
});

test('near its end: only it is finished, not the next one', async () => {
  time = LONG - 5;
  film().pause();
  await moment();
  player.start(piece('b'));
  flushSync();
  await moment();
  await comes('b');
  expect(kept('a').at(-1)).toBe(LONG - 5);
  expect(kept('b')).toEqual([]);
});

// Red on what was live until a861559d2: there the one that had ended was played
// and paused once more in the hand-over, and the next one's place became 0.
test('it ends and the next one begins by itself: the end is its own', async () => {
  player.queue = [piece('b')];
  // An element that has ended stands still, and says so to the player first.
  time = LONG;
  paused = true;
  ended = true;
  film().dispatchEvent(new Event('ended'));
  flushSync();
  await moment();
  expect(player.piece?.id).toBe('b');
  expect(kept('b')).toEqual([]);
  expect(kept('a').at(-1)).toBe(LONG);
  await comes('b');
  expect(kept('b')).toEqual([]);
  expect(kept('a').at(-1)).toBe(LONG);
});

test('two presses, one after the other: from then on only the last one’s place is kept', async () => {
  film().pause();
  await moment();
  player.start(piece('b'));
  flushSync();
  player.start(piece('c'));
  flushSync();
  await moment();
  read('b').answer();
  await comes('c');
  expect([...kept('b'), ...kept('c')]).toEqual([]);
  expect(film().getAttribute('src')).toContain('/c/');
  expect(kept('a').at(-1)).toBe(300);
  keep.mockClear();
  time = 7;
  film().pause();
  await moment();
  expect(kept('c')).toEqual([7]);
  expect(keep.mock.calls.every(([of]) => of === 'c')).toBe(true);
});

test('a phone lets it be heard: the element is played inside the press', async () => {
  film().pause();
  await moment();
  const asked = vi.mocked(film().play);
  asked.mockClear();
  player.start(piece('b'));
  expect(asked).toHaveBeenCalledTimes(1);
  expect(paused).toBe(true);
  await comes('b');
  expect(paused).toBe(false);
});
