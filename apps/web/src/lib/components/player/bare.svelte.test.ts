import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import AudioPlayer from '$lib/components/AudioPlayer/AudioPlayer.svelte';
import VideoPlayer from '$lib/components/VideoPlayer/VideoPlayer.svelte';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import { AUTO_PICTURE, type Face } from './face';

/**
 * The two players as a look has them (`bare`): the element and nothing else,
 * with all of the hard part still theirs. What the room needs to know comes
 * through `onface`.
 */

interface Built {
  media: HTMLMediaElement;
  src: string;
  onError: (message: string, kind: string, at: number) => void;
}
let built: Built[] = [];
let heard: Record<string, (event: string, data: { level: number }) => void> =
  {};
const hls = {
  destroy: vi.fn(),
  levels: [{ height: 360 }, { height: 720 }],
  nextLevel: AUTO_PICTURE,
  on: (event: string, fn: (typeof heard)[string]) => {
    heard[event] = fn;
  },
};
vi.mock('$lib/components/VideoPlayer/hls', () => ({
  createHlsPlayer: vi.fn(async (asked: Built) => {
    built.push(asked);
    return { hls, cleanup: vi.fn() };
  }),
}));
vi.mock('hls.js', () => ({
  default: {
    Events: { MANIFEST_PARSED: 'parsed', LEVEL_SWITCHED: 'switched' },
  },
}));
const refresh = vi.hoisted(() =>
  vi.fn(async () => ({
    streamingUrl: 'https://cdn.test/fresh',
    expiresAt: null,
  }))
);
vi.mock('$lib/remote/library.remote', () => ({ refreshStreamingUrl: refresh }));
const analyser = vi.hoisted(() => vi.fn());
vi.mock('$lib/components/AudioPlayer/audio-analyser', () => ({
  createAudioAnalyser: analyser,
}));
/** Loaded once for the whole file, so it is counted over all of it. */
const chrome = vi.hoisted(() => ({ loads: 0 }));
vi.mock('media-chrome', () => {
  chrome.loads++;
  return {};
});

let face: Face | null = null;
const onface = vi.fn((given: Face | null) => {
  face = given;
});
let component: ReturnType<typeof mount> | null = null;
const PROPS = { src: 'https://cdn.test/a', contentId: 'a', bare: true, onface };
async function open(
  Player: typeof VideoPlayer | typeof AudioPlayer,
  more: Record<string, unknown> = {}
) {
  component = mount(Player as typeof VideoPlayer, {
    target: document.body,
    props: { ...PROPS, ...more },
  });
  flushSync();
  await vi.waitFor(() => expect(built).toHaveLength(1));
  await new Promise((ok) => setTimeout(ok));
  flushSync();
  const media = document.querySelector<HTMLMediaElement>('video, audio');
  if (!media) throw new Error('no element');
  return media;
}

beforeEach(() => {
  built = [];
  heard = {};
  vi.clearAllMocks();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe.each([
  ['a film', VideoPlayer, 'VIDEO'],
  ['a recording', AudioPlayer, 'AUDIO'],
] as const)('%s, drawn by a look', (_, Player, tag) => {
  test('is its element and nothing else', async () => {
    const media = await open(Player);
    expect(media.tagName).toBe(tag);
    expect(document.querySelectorAll('body *')).toHaveLength(1);
    expect(built[0]?.src).toBe('https://cdn.test/a');
  });

  test('says when it is not there yet, and when it is', async () => {
    const media = await open(Player);
    expect(face?.waiting).toBe(true);
    media.dispatchEvent(new Event('canplay'));
    flushSync();
    expect(face?.waiting).toBe(false);
    expect(face?.failed).toBeNull();
  });

  test('says why it failed, and tries again on a fresh link', async () => {
    await open(Player);
    built[0]?.onError('The line went.', 'network', 42);
    flushSync();
    expect(face?.failed).toBe('The line went.');
    expect(face?.waiting).toBe(false);
    face?.retry();
    await vi.waitFor(() => expect(built).toHaveLength(2));
    expect(refresh).toHaveBeenCalledWith('a');
    expect(built[1]?.src).toBe('https://cdn.test/fresh');
    expect(built[1]?.media).toBe(built[0]?.media);
    expect(face?.failed).toBeNull();
  });

  test('says that it has gone', async () => {
    await open(Player);
    if (component) unmount(component);
    component = null;
    expect(onface).toHaveBeenLastCalledWith(null);
  });
});

test('a film brings no controls, and offers the pictures its file has', async () => {
  await open(VideoPlayer, { readyVariants: ['360p', '1080p', '720p'] });
  expect(chrome.loads).toBe(0);
  expect(face?.pictures).toEqual([]);
  heard.parsed?.('parsed', { level: 0 });
  flushSync();
  // 1080 is not in the stream, so it is not offered.
  expect(face?.pictures).toEqual([
    { label: '720p', level: 1 },
    { label: '360p', level: 0 },
  ]);
  expect(face?.picture).toBe(AUTO_PICTURE);
  face?.setPicture(1);
  expect(hls.nextLevel).toBe(1);
  expect(face?.picture).toBe(1);
});

test('a recording goes straight out, with no analyser between', async () => {
  const media = await open(AudioPlayer);
  media.dispatchEvent(new Event('play'));
  expect(analyser).not.toHaveBeenCalled();
});
