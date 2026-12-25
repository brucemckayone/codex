import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { loadPlayerPreferences } from '$lib/components/VideoPlayer/preferences';
import { AUTO_PICTURE, type Face } from './face';
import {
  NEXT_MS,
  type PieceStream,
  type PlayablePiece,
  player,
} from './global-player.svelte';

/**
 * What a look that draws the player itself asks of the one player: to a
 * second, how loud, Up next changed by hand, the wait before the next one,
 * and what the player says of itself. Without a look none of it is asked for,
 * and the next one begins at once (`global-player.test.ts`).
 */

vi.mock('$app/environment', () => ({ browser: true, dev: false }));
vi.mock('$lib/remote/library.remote', () => ({
  getStreamingUrl: vi.fn(async () => ({ streamingUrl: 'https://cdn.test/n' })),
  getPlaybackProgress: vi.fn(async () => null),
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
  src: `https://cdn.test/${id}/index.m3u8`,
  waveformUrl: null,
  readyVariants: null,
  expiresAt: null,
  captions: [],
  initialProgress: 0,
  shaderPreset: null,
  poster: null,
});
const ids = () => player.queue.map((one) => one.id);

let media: HTMLVideoElement;
let detach: () => void;
const plays = (id: string, queue: string[] = []) => {
  player.start(piece(id), { stream: stream(id), queue: queue.map(piece) });
  player.onPlay(media);
};

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  media = document.createElement('video');
  vi.spyOn(media, 'play').mockImplementation(async () => undefined);
  vi.spyOn(media, 'pause').mockImplementation(() => {});
  Object.defineProperty(media, 'duration', { value: 600, configurable: true });
  detach = player.attach({ media: () => media, home: () => {} });
  player.drawn = true;
});
afterEach(() => {
  player.close();
  player.onFace('video', null);
  player.onFace('audio', null);
  player.drawn = false;
  detach();
  vi.useRealTimers();
});

describe('the next one waits', () => {
  test('it is named at the end, and begins after its few seconds', () => {
    plays('a', ['b', 'c']);
    player.onEnded();
    expect(player.coming?.id).toBe('b');
    expect(player.piece?.id).toBe('a');
    expect(ids()).toEqual(['b', 'c']);
    vi.advanceTimersByTime(NEXT_MS - 1);
    expect(player.piece?.id).toBe('a');
    vi.advanceTimersByTime(1);
    expect(player.piece?.id).toBe('b');
    expect(player.coming).toBeNull();
    expect(ids()).toEqual(['c']);
  });

  test('somebody who stays is left alone, and can still go on', () => {
    plays('a', ['b']);
    player.onEnded();
    player.stay();
    vi.advanceTimersByTime(NEXT_MS * 3);
    expect(player.piece?.id).toBe('a');
    expect(ids()).toEqual(['b']);
    player.goOn();
    expect(player.piece?.id).toBe('b');
  });

  test('playing it again ends the wait, and so does stopping it', () => {
    plays('a', ['b']);
    player.onEnded();
    player.onPlay(media);
    expect(player.coming).toBeNull();
    player.onEnded();
    player.close();
    vi.advanceTimersByTime(NEXT_MS * 2);
    expect(player.piece).toBeNull();
  });

  test('on its own page the page goes with it; from anywhere else it does not', () => {
    const went = vi.fn();
    const heard = (e: Event) => went((e as CustomEvent<string>).detail);
    window.addEventListener('player:follow', heard);
    plays('a', ['b', 'c']);
    const el = document.createElement('div');
    player.present({ piece: piece('a'), stream: stream('a'), el });
    player.onEnded();
    vi.advanceTimersByTime(NEXT_MS);
    expect(went.mock.calls).toEqual([['/content/b']]);
    player.onPlay(media);
    player.goOn();
    expect(player.piece?.id).toBe('c');
    expect(went).toHaveBeenCalledTimes(1);
    window.removeEventListener('player:follow', heard);
  });

  test('with nothing after it, it simply ends, until it is played again', () => {
    plays('a');
    expect(player.ended).toBe(false);
    player.onEnded();
    expect(player.coming).toBeNull();
    expect(player.piece?.id).toBe('a');
    expect(player.ended).toBe(true);
    player.onPlay(media);
    expect(player.ended).toBe(false);
  });

  test('"the end of this one" stops there, and says so until it plays again', () => {
    plays('a', ['b']);
    player.setSleep('end');
    player.onEnded();
    expect(player.slept).toBe('end');
    expect(player.coming).toBeNull();
    player.onPlay(media);
    expect(player.slept).toBeNull();
  });
});

describe('Up next, by hand', () => {
  test('one goes up, and the first cannot', () => {
    plays('a', ['b', 'c', 'd']);
    player.up('d');
    expect(ids()).toEqual(['b', 'd', 'c']);
    player.up('b');
    player.up('nobody');
    expect(ids()).toEqual(['b', 'd', 'c']);
  });

  test('one comes out, and goes back where it was', () => {
    plays('a', ['b', 'c', 'd']);
    const back = player.take('c');
    expect(ids()).toEqual(['b', 'd']);
    back();
    back();
    expect(ids()).toEqual(['b', 'c', 'd']);
  });

  test('it does not go back once it plays', () => {
    plays('a', ['b', 'c']);
    const back = player.take('b');
    player.start(piece('b'), { stream: stream('b') });
    back();
    expect(ids()).toEqual(['c']);
  });

  test('taking out the one that was about to begin gives the next its own wait', () => {
    plays('a', ['b', 'c']);
    player.onEnded();
    vi.advanceTimersByTime(NEXT_MS - 1000);
    player.take('b');
    expect(player.coming?.id).toBe('c');
    vi.advanceTimersByTime(NEXT_MS - 1000);
    expect(player.piece?.id).toBe('a');
    vi.advanceTimersByTime(1000);
    expect(player.piece?.id).toBe('c');
  });
});

describe('where it is, and how loud', () => {
  test('to a second, never past either end, and said at once', () => {
    plays('a');
    player.seek(90);
    expect([media.currentTime, player.time]).toEqual([90, 90]);
    player.seek(9999);
    expect(media.currentTime).toBe(600);
    player.seek(-5);
    expect(media.currentTime).toBe(0);
    player.seek(Number.NaN);
    expect(media.currentTime).toBe(0);
  });

  test('how loud is kept, and asking for more ends the silence', () => {
    plays('a');
    player.setVolume(0.5);
    player.toggleSound();
    expect([media.muted, player.muted]).toEqual([true, true]);
    expect(loadPlayerPreferences()).toMatchObject({ volume: 0.5, muted: true });
    player.setVolume(0.75);
    expect([media.volume, media.muted]).toEqual([0.75, false]);
    player.setVolume(0);
    expect(player.muted).toBe(true);
    player.toggleSound();
    expect([media.volume, media.muted]).toEqual([0.5, false]);
  });

  test('it follows the element, whoever changed it', () => {
    media.volume = 0.25;
    media.muted = true;
    player.onVolume(media);
    expect([player.volume, player.muted]).toEqual([0.25, true]);
  });

  test('what is left of the sleep timer goes down only while it plays', () => {
    plays('a');
    expect(player.sleepLeft).toBeNull();
    player.setSleep('15');
    vi.advanceTimersByTime(60_000);
    expect(player.sleepLeft).toBe(14 * 60);
    player.onPause();
    vi.advanceTimersByTime(60_000);
    expect(player.sleepLeft).toBe(14 * 60);
    player.onPlay(media);
    vi.advanceTimersByTime(14 * 60_000);
    expect(player.slept).toBe('time');
    expect(player.sleepLeft).toBeNull();
  });
});

describe('what the player says of itself', () => {
  const face = (failed: string | null): Face => ({
    waiting: false,
    failed,
    retry: () => {},
    pictures: [],
    picture: AUTO_PICTURE,
    setPicture: () => {},
  });

  test('a film going after a recording came does not take its place', () => {
    const [film, recording] = [face('film'), face('recording')];
    player.onFace('video', film);
    player.onFace('audio', recording);
    player.onFace('video', null);
    expect(player.face).toBe(recording);
    player.onFace('audio', null);
    expect(player.face).toBeNull();
  });
});

describe('a page that leads on itself', () => {
  const stage = (leads: boolean) => ({
    piece: piece('a'),
    stream: stream('a'),
    el: document.createElement('div'),
    leads,
  });

  test('nothing begins by itself on it, whatever waited from before', () => {
    player.present(stage(true));
    plays('a', ['b']);
    player.onEnded();
    expect(player.coming).toBeNull();
    vi.advanceTimersByTime(NEXT_MS * 2);
    expect(player.piece?.id).toBe('a');
    expect(player.ended).toBe(true);
  });

  test('away from that page, the next one waits as ever', () => {
    const its = stage(true);
    player.present(its);
    plays('a', ['b']);
    player.withdraw(its.el);
    player.onEnded();
    expect(player.coming?.id).toBe('b');
  });
});

describe('Up next, open beside what plays', () => {
  test('it stands open when another is played, and goes when it is stopped', () => {
    plays('a', ['b', 'c']);
    player.upNext = true;
    player.jump('b');
    expect(player.upNext).toBe(true);
    player.close();
    expect(player.upNext).toBe(false);
  });

  test('one pressed on its own page takes the page along', () => {
    const went = vi.fn();
    const heard = (e: Event) => went((e as CustomEvent<string>).detail);
    window.addEventListener('player:follow', heard);
    plays('a', ['b', 'c', 'd']);
    player.jump('b');
    expect(went).not.toHaveBeenCalled();
    player.present({
      piece: piece('b'),
      stream: stream('b'),
      el: document.createElement('div'),
    });
    player.jump('d');
    window.removeEventListener('player:follow', heard);
    expect(went).toHaveBeenCalledWith('/content/d');
    // What was before it went.
    expect(ids()).toEqual([]);
  });

  test('without a look, it closes and the page stays, as it always has', () => {
    player.drawn = false;
    const went = vi.fn();
    window.addEventListener('player:follow', went);
    player.present({
      piece: piece('a'),
      stream: stream('a'),
      el: document.createElement('div'),
    });
    plays('a', ['b']);
    player.upNext = true;
    player.jump('b');
    window.removeEventListener('player:follow', went);
    expect(player.upNext).toBe(false);
    expect(went).not.toHaveBeenCalled();
  });
});

describe('where the small player was put', () => {
  const recording = (id: string): PlayablePiece => ({
    ...piece(id),
    kind: 'audio',
  });
  afterEach(() => {
    player.frame = { narrow: true, docks: false };
  });

  test('a film and a recording each keep a place of their own', () => {
    player.frame = { narrow: false, docks: true, corners: true };
    plays('a');
    expect(player.at).toBe('br');
    player.spot = 'tl';
    player.start(recording('r'), { stream: stream('r') });
    expect(player.at).toBe('dock');
    player.spot = 'tr';
    plays('b');
    expect(player.at).toBe('tl');
    // As they came, for the tests after this one.
    player.spot = null;
    player.start(recording('r'), { stream: stream('r') });
    player.spot = null;
  });

  test('without a look, one place is for both', () => {
    player.frame = { narrow: false, docks: true };
    plays('a');
    player.spot = 'tl';
    player.start(recording('r'), { stream: stream('r') });
    expect(player.at).toBe('tl');
    player.spot = null;
  });
});
