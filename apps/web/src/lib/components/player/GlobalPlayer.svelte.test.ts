import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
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
 * The layout's one player (Codex-4mxee.8.1). The players are keyed on their
 * KIND, so one element carries every piece of its kind (an iOS tap's
 * blessing with it, for Up next); what reads the piece must still never see
 * it null mid-change (the #724 freeze). These change the piece under a
 * mounted player and close it, and check the element and the words follow.
 * The real players are stubbed: one bare media element each.
 */

vi.mock('$app/navigation', () => ({
  goto: vi.fn(),
  beforeNavigate: vi.fn(),
  afterNavigate: vi.fn(),
}));
vi.mock('$lib/remote/library.remote', () => ({
  getStreamingUrl: vi.fn(),
  getPlaybackProgress: vi.fn(async () => null),
}));
vi.mock('$lib/components/VideoPlayer/VideoPlayer.svelte', async () => ({
  default: (await import('./__fixtures__/MediaStub.svelte')).default,
}));
vi.mock('$lib/components/AudioPlayer', async () => ({
  AudioPlayer: (await import('./__fixtures__/MediaStub.svelte')).default,
}));

const piece = (
  id: string,
  kind: 'video' | 'audio' = 'video'
): PlayablePiece => ({
  id,
  kind,
  title: `Piece ${id}`,
  href: `/content/${id}`,
  poster: null,
  durationSeconds: 600,
  line: kind === 'video' ? 'Video, 10 min' : 'Recording, 10 min',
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

const g = globalThis as { __mediaStubMounts?: number };

// The player reads these when it is first wanted: read once here, so a busy
// machine does not decide whether they came in time.
beforeAll(async () => {
  await import('$lib/components/VideoPlayer/VideoPlayer.svelte');
  await import('$lib/components/AudioPlayer');
});

beforeEach(() => {
  g.__mediaStubMounts = 0;
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(
    async () => undefined
  );
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});

afterEach(() => {
  player.close();
  flushSync();
});

async function mountHost() {
  const component = mount(GlobalPlayer, {
    target: document.body,
    props: { inside: true },
  });
  flushSync();
  return component;
}

async function started(id: string) {
  await vi.waitFor(() =>
    expect(document.querySelector(`[data-content-id="${id}"]`)).not.toBeNull()
  );
  return document.querySelector<HTMLMediaElement>(`[data-content-id="${id}"]`);
}

describe('GlobalPlayer — the piece changes under it', () => {
  test('a new piece of the same kind plays on the same element', async () => {
    const host = await mountHost();
    player.start(piece('a'), { stream: stream('a') });
    flushSync();
    const first = await started('a');

    player.start(piece('b'), { stream: stream('b') });
    flushSync();
    const second = await started('b');

    expect(second).toBe(first);
    expect(second?.dataset.src).toBe('https://cdn.test/b/index.m3u8');
    expect(g.__mediaStubMounts).toBe(1);
    // The small player's words follow the piece, never left on the old one.
    expect(document.querySelector('.gp__words b')?.textContent).toBe('Piece b');
    unmount(host);
  });

  test('a film keeps its own name until the next one’s is there: its place is kept by it', async () => {
    let answer: (read: unknown) => void = () => {};
    vi.mocked(getStreamingUrl).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }) as never
    );
    const host = await mountHost();
    player.start(piece('a'), { stream: stream('a') });
    flushSync();
    const film = await started('a');

    player.start(piece('b'));
    flushSync();
    expect(film?.dataset.contentId).toBe('a');
    expect(film?.dataset.src).toBe('https://cdn.test/a/index.m3u8');
    expect(document.querySelector('.gp__words b')?.textContent).toBe('Piece b');

    answer({ streamingUrl: 'https://cdn.test/b/index.m3u8' });
    expect(await started('b')).toBe(film);
    expect(film?.dataset.src).toBe('https://cdn.test/b/index.m3u8');
    unmount(host);
  });

  test('its time reads hours past the hour, as the stage does', async () => {
    const host = await mountHost();
    player.start(
      { ...piece('long', 'audio'), durationSeconds: 4503 },
      { stream: stream('long') }
    );
    flushSync();
    await started('long');
    expect(document.querySelector('.gp__time')?.textContent).toBe(
      '0:00 of 1:15:03'
    );
    unmount(host);
  });

  test('closing it takes the player and its words away without a throw', async () => {
    const host = await mountHost();
    player.start(piece('a'), { stream: stream('a') });
    flushSync();
    await started('a');

    expect(() => {
      player.close();
      flushSync();
    }).not.toThrow();
    expect(document.querySelector('[data-content-id]')).toBeNull();
    expect(document.querySelector('.gp__words')).toBeNull();
    unmount(host);
  });

  test('another kind mounts its own player', async () => {
    const host = await mountHost();
    player.start(piece('a'), { stream: stream('a') });
    flushSync();
    await started('a');

    player.start(piece('r', 'audio'), { stream: stream('r') });
    flushSync();
    const audio = await started('r');

    expect(audio?.tagName).toBe('AUDIO');
    expect(document.querySelector('video')).toBeNull();
    unmount(host);
  });
});
