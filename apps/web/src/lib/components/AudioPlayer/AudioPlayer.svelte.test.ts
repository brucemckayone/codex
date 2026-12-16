import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  currentDockBanner,
  DOCK_BANNER_PRIORITY,
} from '$lib/components/layout/DockBanner';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import AudioPlayer from './AudioPlayer.svelte';

/**
 * `AudioPlayer` source-swap tests (Codex-1g5lh.12).
 *
 * THE BUG: on a course page the in-course player route
 * (`/journeys/[journeySlug]/practice/[contentSlug]`) keeps the SAME component
 * instance across sessions — SvelteKit reuses the page and its children when
 * only the route params change. `AudioPlayer.initPlayer()` ran once in
 * `onMount` and nothing re-ran it, so moving to the next session left the
 * previous track playing and never loaded the new manifest. `VideoPlayer` had
 * a src-change `$effect`; `AudioPlayer` never did.
 *
 * WHAT IS AND IS NOT VERIFIED HERE. jsdom has no media pipeline:
 * `HTMLMediaElement.play/pause/load` are stubs and nothing decodes, so "the
 * old audio goes silent" cannot be observed directly. What IS observable, and
 * is what these tests assert, is the mechanism that produces silence:
 *
 *   • `pause()` is called on the element that held the OUTGOING source,
 *   • its `src` attribute is gone by the time the new source is built (read
 *     inside the `createHlsPlayer` mock at call time, not after the fact),
 *   • `load()` is called, so any in-flight fetch is aborted,
 *   • the outgoing HLS.js instance is `destroy()`ed (a leaked instance keeps
 *     pulling segments forever — an audio bug and a bandwidth bug),
 *   • and the NEW manifest URL actually reaches `createHlsPlayer`.
 *
 * Audible silence in a real browser is therefore reasoned, not measured.
 *
 * `createHlsPlayer` is mocked because it is the seam between the component and
 * the two playback paths. The default mock emulates the NATIVE branch
 * (`attachNative` in hls.ts, which assigns `media.src` directly) — which is
 * also the branch jsdom would genuinely take, since `Hls.isSupported()` is
 * false without MSE. `hlsMode = 'mse'` switches it to the HLS.js branch so the
 * `destroy()` / `loadSource()` behaviour of that path is covered too.
 */

// --- test doubles ---------------------------------------------------------

type HlsMode = 'native' | 'mse';
let hlsMode: HlsMode = 'native';

interface RecordedCall {
  src: string;
  /** `src` attribute on the element AT THE MOMENT the player was built. */
  srcAttrAtCall: string | null;
  /** How many times `pause()` had been called by then. */
  pauseCountAtCall: number;
  /** What `hls.ts` calls when the stream fails for good, or expires. */
  onError?: (message: string, kind: string, at: number) => void;
  onUrlExpired?: (at: number) => void;
}
let recorded: RecordedCall[] = [];
const destroyedInstances: string[] = [];
const loadSourceCalls: string[] = [];

const pauseSpy = vi.fn();
const loadSpy = vi.fn();

vi.mock('$lib/components/VideoPlayer/hls', () => ({
  createHlsPlayer: vi.fn(
    async ({
      media,
      src,
      onError,
      onUrlExpired,
    }: Pick<RecordedCall, 'onError' | 'onUrlExpired'> & {
      media: HTMLMediaElement;
      src: string;
    }) => {
      recorded.push({
        src,
        srcAttrAtCall: media.getAttribute('src'),
        pauseCountAtCall: pauseSpy.mock.calls.length,
        onError,
        onUrlExpired,
      });
      if (hlsMode === 'native') {
        // Mirrors attachNative(): the manifest goes straight on the element.
        media.setAttribute('src', src);
        return { hls: null, cleanup: vi.fn() };
      }
      const hls = {
        destroy: vi.fn(() => destroyedInstances.push(src)),
        loadSource: vi.fn((next: string) => loadSourceCalls.push(next)),
      };
      return { hls, cleanup: vi.fn() };
    }
  ),
}));

vi.mock('$lib/remote/library.remote', () => ({
  refreshStreamingUrl: vi.fn(async () => ({
    streamingUrl: 'https://cdn.test/refreshed/index.m3u8',
    waveformUrl: null,
  })),
}));

const updateLocalProgress = vi.fn();
vi.mock('$lib/collections/progress', () => ({
  updateLocalProgress: (...args: unknown[]) => updateLocalProgress(...args),
}));

vi.mock('./audio-analyser', () => ({
  createAudioAnalyser: vi.fn(() => ({
    getAnalysis: () => ({
      bass: 0,
      mids: 0,
      treble: 0,
      amplitude: 0,
      bassSmooth: 0,
      midsSmooth: 0,
      trebleSmooth: 0,
      amplitudeSmooth: 0,
      beatPulse: 0,
      energy: 0,
      flux: 0,
      centroid: 0,
      beatPhase: 0,
      onsetCount: 0,
      active: true,
    }),
    getFrequencyData: () => new Uint8Array(0),
    resume: vi.fn(),
    destroy: vi.fn(),
  })),
}));

// jsdom implements neither observer; both players' shells construct them.
class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

// --- harness -------------------------------------------------------------

const SRC_A = 'https://cdn.test/item-a/index.m3u8';
const SRC_B = 'https://cdn.test/item-b/index.m3u8';

interface PlayerProps {
  src: string;
  contentId: string;
  initialProgress: number;
  waveformUrl: string | null;
  title: string;
  immersiveButton?: boolean;
}

function audioElement(): HTMLAudioElement {
  const el = document.body.querySelector('audio');
  if (!el) throw new Error('no <audio> element rendered');
  return el as HTMLAudioElement;
}

/**
 * Make the element look like it is mid-playback: a non-`true` `paused` (jsdom
 * hard-codes `true`) plus a real `play` event so the component's own handlers
 * flip into the playing state, and a finite duration so the progress tracker
 * is willing to save.
 */
function simulatePlaying(el: HTMLAudioElement, atSeconds: number) {
  Object.defineProperty(el, 'paused', { configurable: true, value: false });
  Object.defineProperty(el, 'duration', { configurable: true, value: 600 });
  Object.defineProperty(el, 'currentTime', {
    configurable: true,
    writable: true,
    value: atSeconds,
  });
  el.dispatchEvent(new Event('play'));
}

async function mountPlayer(overrides: Partial<PlayerProps> = {}) {
  const props = $state<PlayerProps>({
    src: SRC_A,
    contentId: 'item-a',
    initialProgress: 0,
    waveformUrl: null,
    title: 'Session one',
    ...overrides,
  });
  const component = mount(AudioPlayer, { target: document.body, props });
  flushSync();
  await vi.waitFor(() => expect(recorded).toHaveLength(1));
  return { component, props };
}

/** Move to the next course item: both `src` and `contentId` change together. */
async function navigateToNextItem(props: PlayerProps) {
  props.src = SRC_B;
  props.contentId = 'item-b';
  flushSync();
  await vi.waitFor(() => expect(recorded).toHaveLength(2));
}

beforeEach(() => {
  hlsMode = 'native';
  recorded = [];
  destroyedInstances.length = 0;
  loadSourceCalls.length = 0;
  pauseSpy.mockClear();
  loadSpy.mockClear();
  updateLocalProgress.mockClear();

  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('IntersectionObserver', NoopObserver);

  // Spy rather than assume: jsdom's media methods are inert stubs, so the only
  // thing an assertion can honestly claim is that they were CALLED.
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {
    pauseSpy();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {
    loadSpy();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(
    async () => undefined
  );
});

// --- tests ---------------------------------------------------------------

describe('AudioPlayer — moving between course items', () => {
  test('adopts the new item’s manifest instead of staying on the old one', async () => {
    const { component, props } = await mountPlayer();
    expect(recorded[0].src).toBe(SRC_A);

    await navigateToNextItem(props);

    // The regression: only ever one call, always the first item's URL.
    expect(recorded[1].src).toBe(SRC_B);
    expect(audioElement().getAttribute('src')).toBe(SRC_B);

    unmount(component);
  });

  test('releases the previous source before the new one is built', async () => {
    const { component, props } = await mountPlayer();
    const el = audioElement();
    expect(el.getAttribute('src')).toBe(SRC_A);

    await navigateToNextItem(props);

    // Read at call time, so this proves ORDER: the old source was gone from
    // the element before the new player was constructed. Asserting after the
    // fact would pass even if the old source had never been cleared.
    expect(recorded[1].srcAttrAtCall).toBeNull();
    expect(recorded[1].pauseCountAtCall).toBeGreaterThan(0);
    expect(loadSpy).toHaveBeenCalled();

    unmount(component);
  });

  test('stops a PLAYING item — the bead’s first state', async () => {
    const { component, props } = await mountPlayer();
    simulatePlaying(audioElement(), 42);
    flushSync();

    await navigateToNextItem(props);

    expect(recorded[1].pauseCountAtCall).toBeGreaterThan(0);
    expect(recorded[1].srcAttrAtCall).toBeNull();
    expect(recorded[1].src).toBe(SRC_B);

    unmount(component);
  });

  test('stops a PAUSED item too — the owner ruled out a play-state race', async () => {
    const { component, props } = await mountPlayer();
    // Untouched after mount: jsdom reports `paused === true`.
    expect(audioElement().paused).toBe(true);

    await navigateToNextItem(props);

    expect(recorded[1].pauseCountAtCall).toBeGreaterThan(0);
    expect(recorded[1].srcAttrAtCall).toBeNull();
    expect(recorded[1].src).toBe(SRC_B);

    unmount(component);
  });

  test('destroys the outgoing HLS.js instance rather than leaking it', async () => {
    hlsMode = 'mse';
    const { component, props } = await mountPlayer();

    await navigateToNextItem(props);

    // A leaked instance keeps fetching segments forever.
    expect(destroyedInstances).toContain(SRC_A);
    // And the new item is a fresh build, not a loadSource() on the old one:
    // the outgoing instance is dead, so loadSource would silently drop it.
    expect(loadSourceCalls).not.toContain(SRC_B);
    expect(recorded[1].src).toBe(SRC_B);

    unmount(component);
  });

  test('files the outgoing position against the OUTGOING item id', async () => {
    const { component, props } = await mountPlayer();
    simulatePlaying(audioElement(), 42);
    flushSync();

    await navigateToNextItem(props);

    // Both props change in the same update, so a save that reads the live
    // `contentId` writes item A's playhead onto item B and corrupts B's
    // resume point. Every save triggered by the swap must name item A.
    expect(updateLocalProgress).toHaveBeenCalled();
    for (const call of updateLocalProgress.mock.calls) {
      expect(call[0]).toBe('item-a');
    }
    expect(updateLocalProgress).toHaveBeenCalledWith('item-a', 42, 600);

    unmount(component);
  });
});

/**
 * The page's access load re-runs on every tab return and on the org version
 * poll, signing the same item again. hls.js 1.6.15's `loadSource()` would
 * restart the stream at 0:00, paused (mirrors VideoPlayer), so a live stream
 * is left alone.
 */
describe('AudioPlayer — same item, freshly signed URL', () => {
  test('leaves a live stream alone: no loadSource, no rebuild, no pause', async () => {
    hlsMode = 'mse';
    const { component, props } = await mountPlayer();

    props.src = 'https://cdn.test/item-a/resigned.m3u8';
    flushSync();
    await Promise.resolve();

    expect(loadSourceCalls).toHaveLength(0);
    expect(recorded).toHaveLength(1);
    expect(destroyedInstances).toHaveLength(0);
    expect(pauseSpy).not.toHaveBeenCalled();

    unmount(component);
  });

  test('rebuilds an errored player at the place it kept, not 0:00', async () => {
    hlsMode = 'mse';
    const { component, props } = await mountPlayer();
    const el = audioElement();
    Object.defineProperty(el, 'duration', { configurable: true, value: 3600 });
    Object.defineProperty(el, 'currentTime', {
      configurable: true,
      writable: true,
      value: 0,
    });

    recorded[0]?.onError?.(
      'This could not be loaded. Please try again.',
      'network',
      2420
    );
    flushSync();
    props.src = 'https://cdn.test/item-a/resigned.m3u8';
    flushSync();
    await vi.waitFor(() => expect(recorded).toHaveLength(2));
    el.dispatchEvent(new Event('loadedmetadata'));

    expect(el.currentTime).toBe(2420);
    el.currentTime = 2500;
    el.dispatchEvent(new Event('pause'));
    expect(updateLocalProgress).toHaveBeenLastCalledWith('item-a', 2500, 3600);

    unmount(component);
  });
});

/**
 * A rebuilt stream keeps the listener's place (mirrors VideoPlayer). `hls.ts`
 * destroys a failed or expired stream, which resets the element to 0, so it
 * reads the playhead first and passes it on (`at`); the progress tracker
 * saves that place until the rebuilt stream has it, never the reset 0.
 */
describe('AudioPlayer — a rebuilt stream keeps the listener’s place', () => {
  /** The element after the helper's destroy: back at 0, its length known again once rebuilt. */
  function resetElement(el: HTMLAudioElement) {
    Object.defineProperty(el, 'duration', { configurable: true, value: 3600 });
    Object.defineProperty(el, 'currentTime', {
      configurable: true,
      writable: true,
      value: 0,
    });
  }

  test('Retry after a network failure resumes where it failed; no save writes 0 meanwhile', async () => {
    const { component } = await mountPlayer();
    const el = audioElement();
    resetElement(el);

    recorded[0]?.onError?.(
      'This could not be loaded. Please try again.',
      'network',
      2420
    );
    flushSync();
    document.body
      .querySelector<HTMLButtonElement>('.audio-player__error-retry')
      ?.click();
    await vi.waitFor(() => expect(recorded).toHaveLength(2));

    el.dispatchEvent(new Event('pause'));
    expect(updateLocalProgress).toHaveBeenLastCalledWith('item-a', 2420, 3600);
    expect(updateLocalProgress).not.toHaveBeenCalledWith('item-a', 0, 3600);
    el.dispatchEvent(new Event('loadedmetadata'));
    expect(el.currentTime).toBe(2420);

    unmount(component);
  });

  test('an expiry resumes where the helper read the playhead, not the reset 0', async () => {
    const { component } = await mountPlayer();
    const el = audioElement();
    resetElement(el);

    recorded[0]?.onUrlExpired?.(845);
    await vi.waitFor(() => expect(recorded).toHaveLength(2));
    el.dispatchEvent(new Event('loadedmetadata'));
    expect(el.currentTime).toBe(845);

    unmount(component);
  });

  test('a failure while playing stops the renewal and the mirror; Retry plays on at its place', async () => {
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    const { component } = await mountPlayer();
    const el = audioElement();
    resetElement(el);

    el.dispatchEvent(new Event('play'));
    recorded[0]?.onError?.(
      'This could not be loaded. Please try again.',
      'network',
      1200
    );
    flushSync();

    play.mockClear();
    document.body
      .querySelector<HTMLButtonElement>('.audio-player__error-retry')
      ?.click();
    await vi.waitFor(() => expect(recorded).toHaveLength(2));
    el.dispatchEvent(new Event('loadedmetadata'));
    expect(el.currentTime).toBe(1200);
    expect(play).toHaveBeenCalledTimes(1);

    unmount(component);
  });

  test('a play under the error card is refused, and the player keys stand aside', async () => {
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    const { component } = await mountPlayer();
    recorded[0]?.onError?.(
      'This could not be loaded. Please try again.',
      'network',
      300
    );
    flushSync();
    pauseSpy.mockClear();

    // Media keys press play on the dead element.
    audioElement().dispatchEvent(new Event('play'));
    expect(pauseSpy).toHaveBeenCalled();

    // Space on a focused Try Again is the button's, not the player's
    // play/pause, which would call play() under the card.
    const retry = document.body.querySelector<HTMLButtonElement>(
      '.audio-player__error-retry'
    );
    retry?.focus();
    play.mockClear();
    const space = new KeyboardEvent('keydown', {
      key: ' ',
      bubbles: true,
      cancelable: true,
    });
    retry?.dispatchEvent(space);
    expect(space.defaultPrevented).toBe(false);
    expect(play).not.toHaveBeenCalled();

    unmount(component);
  });

  test('a 403 on a renewed stream before it plays is a refusal: no second ask', async () => {
    const { component } = await mountPlayer();
    const el = audioElement();
    resetElement(el);

    recorded[0]?.onUrlExpired?.(845);
    await vi.waitFor(() => expect(recorded).toHaveLength(2));
    recorded[1]?.onUrlExpired?.(0);
    flushSync();
    await Promise.resolve();

    expect(recorded).toHaveLength(2);
    expect(
      document.body.querySelector('.audio-player__error-retry')
    ).not.toBeNull();

    unmount(component);
  });

  test('a renewal of PLAYING audio plays on once it lands; paused audio stays paused', async () => {
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    const { component } = await mountPlayer();
    const el = audioElement();
    resetElement(el);

    el.dispatchEvent(new Event('play'));
    play.mockClear();
    recorded[0]?.onUrlExpired?.(845);
    await vi.waitFor(() => expect(recorded).toHaveLength(2));
    el.dispatchEvent(new Event('loadedmetadata'));
    expect(el.currentTime).toBe(845);
    expect(play).toHaveBeenCalledTimes(1);
    // It plays: from here a 403 is an expiry again, not a refusal.
    el.dispatchEvent(new Event('canplay'));

    el.dispatchEvent(new Event('pause'));
    play.mockClear();
    recorded[1]?.onUrlExpired?.(900);
    await vi.waitFor(() => expect(recorded).toHaveLength(3));
    el.dispatchEvent(new Event('loadedmetadata'));
    expect(el.currentTime).toBe(900);
    expect(play).not.toHaveBeenCalled();

    unmount(component);
  });
});

describe('AudioPlayer — unmount', () => {
  test('pauses, clears the source and destroys HLS.js', async () => {
    hlsMode = 'mse';
    const { component } = await mountPlayer();
    const el = audioElement();

    unmount(component);

    expect(pauseSpy).toHaveBeenCalled();
    expect(loadSpy).toHaveBeenCalled();
    expect(el.getAttribute('src')).toBeNull();
    expect(destroyedInstances).toContain(SRC_A);
  });

  test('clears a natively-attached source on unmount', async () => {
    // The native branch has no HLS.js instance to destroy, so `teardownHls()`
    // alone leaves a detached element holding a live URL — which can keep
    // playing. This is the case a `{#key}` remount would NOT have fixed.
    const { component } = await mountPlayer();
    const el = audioElement();
    expect(el.getAttribute('src')).toBe(SRC_A);

    unmount(component);

    expect(el.getAttribute('src')).toBeNull();
    expect(pauseSpy).toHaveBeenCalled();
  });
});

/**
 * The mini-player is a banner OFFER (Codex-r9ws7): the player renders no
 * floating bar, it hands the page's banner slot a description, and the slot
 * (the phone dock, or DockBannerHost elsewhere) draws it. So these tests read
 * the slot, not the DOM. The observer is the real one the component builds;
 * only its callback is driven, as a scroll would.
 */
describe('AudioPlayer — mini-player banner', () => {
  /** The callback watching each element, so a test can scroll the player. */
  let watching: Map<Element, IntersectionObserverCallback>;
  /**
   * The player under test. `afterEach` unmounts it: the slot is
   * module-level, so a test that fails before its own cleanup would leave
   * its offer there for the next test to read.
   */
  let player: Awaited<ReturnType<typeof mountPlayer>>['component'] | null =
    null;

  class WatchingObserver {
    readonly callback: IntersectionObserverCallback;
    constructor(callback: IntersectionObserverCallback) {
      this.callback = callback;
    }
    observe(el: Element) {
      watching.set(el, this.callback);
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }

  function playerRegion(): HTMLElement {
    const el = document.body.querySelector<HTMLElement>('.audio-player');
    if (!el) throw new Error('no player rendered');
    return el;
  }

  function scrollPlayer(inView: boolean) {
    const callback = watching.get(playerRegion());
    if (!callback) throw new Error('nothing observes the player');
    callback(
      [{ isIntersecting: inView } as IntersectionObserverEntry],
      {} as IntersectionObserver
    );
    flushSync();
  }

  async function mountHere() {
    ({ component: player } = await mountPlayer());
  }

  /** Mounted, playing, and scrolled out of view: the banner is on offer. */
  async function playOutOfView() {
    await mountHere();
    simulatePlaying(audioElement(), 42);
    flushSync();
    scrollPlayer(false);
  }

  beforeEach(() => {
    watching = new Map();
    vi.stubGlobal('IntersectionObserver', WatchingObserver);
  });

  afterEach(() => {
    if (player) unmount(player);
    player = null;
  });

  test('offers nothing while the player is in view', async () => {
    await mountHere();
    simulatePlaying(audioElement(), 42);
    scrollPlayer(true);

    expect(currentDockBanner()).toBeNull();
  });

  test('offers nothing when a paused player scrolls away', async () => {
    await mountHere();
    scrollPlayer(false);

    expect(currentDockBanner()).toBeNull();
  });

  test('playing out of view offers the mini-player; back in view withdraws it', async () => {
    await playOutOfView();

    const offer = currentDockBanner();
    expect(offer).toMatchObject({
      priority: DOCK_BANNER_PRIORITY.audio,
      region: 'Audio mini player',
      title: 'Session one',
      subtitle: 'Now playing',
      titleActionLabel: 'Back to the player',
      action: { icon: 'pause', label: 'Pause' },
      dismiss: { label: 'Close mini player' },
    });
    expect(offer?.id).toMatch(/^audio-mini-player-/);

    scrollPlayer(true);
    expect(currentDockBanner()).toBeNull();
  });

  test('a pause keeps the banner as the resume target, its action now Play', async () => {
    await playOutOfView();
    const el = audioElement();
    Object.defineProperty(el, 'paused', { configurable: true, value: true });
    el.dispatchEvent(new Event('pause'));
    flushSync();

    expect(currentDockBanner()?.action).toMatchObject({
      icon: 'play',
      label: 'Play',
    });
  });

  test('its action plays and pauses the player', async () => {
    await playOutOfView();
    pauseSpy.mockClear();

    currentDockBanner()?.action.onclick?.();

    expect(pauseSpy).toHaveBeenCalledTimes(1);
  });

  test('pressing it leaves focus on the banner, not the off-screen player', async () => {
    await playOutOfView();
    const focus = vi.spyOn(playerRegion(), 'focus');

    currentDockBanner()?.action.onclick?.();

    expect(pauseSpy).toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
  });

  test('its headline scrolls back to the full player', async () => {
    await playOutOfView();
    // jsdom does not implement scrollIntoView.
    const scrollIntoView = vi.fn();
    playerRegion().scrollIntoView = scrollIntoView;

    currentDockBanner()?.onTitleClick?.();

    expect(scrollIntoView).toHaveBeenCalledWith(
      expect.objectContaining({ block: 'center' })
    );
  });

  test('its dismiss withdraws the offer', async () => {
    await playOutOfView();

    currentDockBanner()?.dismiss?.onclick();
    flushSync();

    expect(currentDockBanner()).toBeNull();
  });

  test('a failed stream withdraws it: the error card lives in the main player', async () => {
    await playOutOfView();

    recorded[0].onError?.('The stream failed', 'network', 42);
    flushSync();

    expect(currentDockBanner()).toBeNull();
  });

  test('unmounting withdraws it', async () => {
    await playOutOfView();
    expect(currentDockBanner()).not.toBeNull();
    const mounted = player;
    player = null;
    if (mounted) unmount(mounted);

    expect(currentDockBanner()).toBeNull();
  });
});

describe('AudioPlayer — immersive mode', () => {
  const proto = HTMLDialogElement.prototype as Partial<HTMLDialogElement>;
  const realShowModal = proto.showModal;
  const realClose = proto.close;
  const realFullscreen = document.documentElement.requestFullscreen;
  const realExitFullscreen = document.exitFullscreen;

  beforeEach(() => {
    // jsdom has neither a modal <dialog> nor the Fullscreen API.
    proto.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
    document.documentElement.requestFullscreen = vi.fn(() => Promise.resolve());
  });

  afterEach(() => {
    proto.showModal = realShowModal;
    proto.close = realClose;
    document.documentElement.requestFullscreen = realFullscreen;
    document.exitFullscreen = realExitFullscreen;
    Reflect.deleteProperty(document, 'fullscreenElement');
  });

  /**
   * Fullscreen as a browser grants it: later, once the press's request
   * resolves. `enter()` grants it; `exit` is the page's way back out.
   */
  function fakeFullscreen() {
    let fullscreen: Element | null = null;
    let enter = () => {};
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreen,
    });
    const exit = vi.fn(() => {
      fullscreen = null;
      return Promise.resolve();
    });
    document.exitFullscreen = exit;
    document.documentElement.requestFullscreen = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          enter = () => {
            fullscreen = document.documentElement;
            resolve();
          };
        })
    );
    return { enter: () => enter(), exit };
  }

  const immersiveButton = () => {
    const button = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Enter immersive mode"]'
    );
    if (!button) throw new Error('no immersive button');
    return button;
  };

  // iPhone Safari has no Fullscreen API for a page.
  test('opens where there is no full screen, and the press throws nothing', async () => {
    Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
    expect(document.documentElement.requestFullscreen).toBeUndefined();
    const { component } = await mountPlayer();
    const thrown: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      thrown.push(event.error);
      event.preventDefault();
    };
    window.addEventListener('error', onError);

    immersiveButton().click();
    flushSync();
    window.removeEventListener('error', onError);

    expect(thrown).toEqual([]);
    expect(document.querySelector('dialog.immersive[open]')).not.toBeNull();
    unmount(component);
  });

  // Codex-4mxee.10.6: inside the org the piece's stage offers H's labelled
  // Immersive; the org's one player hosts this one without its own button
  // and opens the same view through `openImmersive`, in the press.
  test('without its own button, openImmersive opens the same view', async () => {
    const { component } = await mountPlayer({ immersiveButton: false });
    expect(
      document.querySelector('button[aria-label="Enter immersive mode"]')
    ).toBeNull();

    const opener = document.createElement('button');
    const opened = (
      component as unknown as { openImmersive: (o: HTMLElement) => boolean }
    ).openImmersive(opener);
    flushSync();

    expect(opened).toBe(true);
    expect(document.querySelector('dialog.immersive[open]')).not.toBeNull();
    expect(document.documentElement.requestFullscreen).toHaveBeenCalledTimes(1);
    unmount(component);
  });

  // A browser may refuse full screen: the player opens all the same.
  test('opens when full screen is refused', async () => {
    document.documentElement.requestFullscreen = vi.fn(() =>
      Promise.reject(new TypeError('Permissions check failed'))
    );
    const { component } = await mountPlayer();

    immersiveButton().click();
    flushSync();
    await Promise.resolve();

    expect(document.querySelector('dialog.immersive[open]')).not.toBeNull();
    unmount(component);
  });

  test('a player that failed to open takes the page back out of full screen', async () => {
    proto.showModal = () => {
      throw new DOMException('The dialog is already open', 'InvalidStateError');
    };
    const fullscreen = fakeFullscreen();
    const { component } = await mountPlayer();

    immersiveButton().click();
    flushSync();
    expect(document.querySelector('dialog.immersive')).toBeNull();
    fullscreen.enter();

    await vi.waitFor(() => expect(fullscreen.exit).toHaveBeenCalledTimes(1));
    expect(document.fullscreenElement).toBeNull();
    unmount(component);
  });

  // A same-document Back takes the whole AudioPlayer away mid-request.
  test('a player gone from the page by the grant takes it back out of full screen', async () => {
    const fullscreen = fakeFullscreen();
    const { component } = await mountPlayer();

    immersiveButton().click();
    flushSync();
    expect(document.querySelector('dialog.immersive[open]')).not.toBeNull();
    unmount(component);
    fullscreen.enter();

    await vi.waitFor(() => expect(fullscreen.exit).toHaveBeenCalledTimes(1));
    expect(document.fullscreenElement).toBeNull();
  });

  test('an open player keeps the page full screen', async () => {
    const fullscreen = fakeFullscreen();
    const { component } = await mountPlayer();

    immersiveButton().click();
    flushSync();
    fullscreen.enter();
    await Promise.resolve();
    await Promise.resolve();

    expect(document.querySelector('dialog.immersive[open]')).not.toBeNull();
    expect(fullscreen.exit).not.toHaveBeenCalled();
    expect(document.fullscreenElement).toBe(document.documentElement);
    unmount(component);
  });

  test('gives focus back to its button, which the press never focused', async () => {
    const { component } = await mountPlayer();
    const button = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Enter immersive mode"]'
    );
    if (!button) throw new Error('no immersive button');

    // A click or a tap in WebKit focuses no button: <body> keeps focus.
    button.click();
    flushSync();
    expect(document.activeElement).not.toBe(button);
    document
      .querySelector<HTMLButtonElement>(
        'dialog.immersive button[aria-label="Exit immersive mode"]'
      )
      ?.click();
    flushSync();

    expect(document.querySelector('dialog.immersive')).toBeNull();
    expect(document.activeElement).toBe(button);
    unmount(component);
  });
});

/**
 * Speed is one saved preference for both players (Codex-4mxee.8.3;
 * VideoPlayer/preferences.ts): a recording opens at the speed last chosen,
 * a change is saved, and a speed set on the element itself (the one
 * player's tools) is what the player's own control shows.
 */
describe('AudioPlayer — speed, the saved preference', () => {
  afterEach(() => {
    localStorage.removeItem('codex-player-prefs');
  });

  test('opens at the saved speed', async () => {
    localStorage.setItem(
      'codex-player-prefs',
      JSON.stringify({ playbackRate: 1.5 })
    );
    const { component } = await mountPlayer();
    expect(audioElement().playbackRate).toBe(1.5);
    expect(document.body.textContent).toContain('1.5x');
    unmount(component);
  });

  test('a speed set on the element is shown and saved', async () => {
    const { component } = await mountPlayer();
    const el = audioElement();
    el.playbackRate = 2;
    el.dispatchEvent(new Event('ratechange'));
    flushSync();
    expect(document.body.textContent).toContain('2x');
    expect(
      JSON.parse(localStorage.getItem('codex-player-prefs') ?? '{}')
        .playbackRate
    ).toBe(2);
    unmount(component);
  });
});
