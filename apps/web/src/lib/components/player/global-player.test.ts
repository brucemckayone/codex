import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { getStreamingUrl } from '$lib/remote/library.remote';
import {
  type PieceStream,
  type PlayablePiece,
  player,
} from './global-player.svelte';
import { refusalOf } from './refusal';

/**
 * The one player's model (Codex-4mxee.8.1, 8.3): a page presents its stage,
 * leaving it keeps what started and drops what did not, a refused read says
 * why, Up next plays on, and the sleep timer is one timeout.
 */

vi.mock('$lib/remote/library.remote', () => ({
  getStreamingUrl: vi.fn(),
  getPlaybackProgress: vi.fn(async () => null),
}));

const piece = (
  id: string,
  extra: Partial<PlayablePiece> = {}
): PlayablePiece => ({
  id,
  kind: 'video',
  title: `Piece ${id}`,
  href: `/content/${id}`,
  poster: null,
  durationSeconds: 600,
  line: 'Video, 10 min',
  ...extra,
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

let media: HTMLVideoElement;
const home = vi.fn();
let detach: () => void;

beforeEach(() => {
  media = document.createElement('video');
  vi.spyOn(media, 'play').mockImplementation(async () => undefined);
  vi.spyOn(media, 'pause').mockImplementation(() => {});
  home.mockClear();
  detach = player.attach({ media: () => media, home });
});

afterEach(() => {
  player.close();
  detach();
  vi.useRealTimers();
});

const stageOf = (id: string) => ({
  piece: piece(id),
  stream: stream(id),
  el: document.createElement('div'),
});

describe('a page and the player', () => {
  test('an idle player takes the page piece in place, paused', () => {
    const stage = stageOf('a');
    player.present(stage);
    expect(player.piece?.id).toBe('a');
    expect(player.big).toBe(true);
    expect(player.small).toBe(false);
    expect(player.paused).toBe(true);
  });

  test('another piece playing keeps the player: the page only offers its own Play', () => {
    player.start(piece('a'), { stream: stream('a') });
    player.onPlay(media);
    player.present(stageOf('b'));
    expect(player.piece?.id).toBe('a');
    expect(player.big).toBe(false);
    expect(player.small).toBe(true);
  });

  test('leaving the page of a piece that played keeps it, small, and moves it home', () => {
    const stage = stageOf('a');
    player.present(stage);
    player.onPlay(media);
    player.withdraw(stage.el);
    expect(home).toHaveBeenCalledTimes(1);
    expect(player.piece?.id).toBe('a');
    expect(player.small).toBe(true);
  });

  test('leaving the page of a piece never played takes it away with the page', () => {
    const stage = stageOf('a');
    player.present(stage);
    player.withdraw(stage.el);
    expect(home).toHaveBeenCalledTimes(1);
    expect(player.piece).toBeNull();
  });

  test('a closed player stays closed: nothing comes back until the next press', () => {
    player.start(piece('a'), { stream: stream('a') });
    player.onPlay(media);
    player.close();
    expect(player.piece).toBeNull();
    expect(player.small).toBe(false);
    player.onEnded();
    expect(player.piece).toBeNull();
  });
});

/**
 * On a phone a card's piece rises in a sheet over another piece's page, and
 * both have a stage. Each presents again whenever the player's piece changes
 * (`PlayerStage`), so here a stage that hears of it is presented once more.
 */
describe('a sheet over a page', () => {
  const sheetOf = (id: string) => {
    const stage = stageOf(id);
    const sheet = document.createElement('div');
    sheet.dataset.piecePeek = '';
    sheet.appendChild(stage.el);
    return stage;
  };
  const has = (stage: { piece: PlayablePiece; el: HTMLElement }) => {
    expect(player.piece?.id).toBe(stage.piece.id);
    expect(player.stage?.el).toBe(stage.el);
  };

  test('nothing started: the player is the sheet’s, and the page’s again after it', () => {
    const page = stageOf('a');
    const sheet = sheetOf('b');
    player.present(page);
    player.present(sheet);
    has(sheet);
    player.present(page);
    has(sheet);
    player.withdraw(sheet.el);
    expect(player.piece).toBeNull();
    player.present(page);
    has(page);
    player.withdraw(page.el);
  });

  test('the page’s stage comes after the sheet’s: it lies under it all the same', () => {
    const page = stageOf('a');
    const sheet = sheetOf('b');
    player.present(sheet);
    player.present(page);
    has(sheet);
    player.withdraw(sheet.el);
    player.present(page);
    has(page);
    player.withdraw(page.el);
  });

  test('and Play in the sheet is the sheet’s', () => {
    const page = stageOf('a');
    const sheet = sheetOf('b');
    player.present(sheet);
    player.present(page);
    player.start(sheet.piece, { stream: sheet.stream });
    player.onPlay(media);
    player.present(page);
    player.present(sheet);
    has(sheet);
    expect(player.started).toBe(true);
    player.withdraw(sheet.el);
    player.withdraw(page.el);
  });

  test('the page’s piece plays on, at its own time, as a sheet comes and goes', () => {
    const page = stageOf('a');
    const sheet = sheetOf('b');
    const playsOn = () => {
      has(page);
      expect(player.started).toBe(true);
      expect(player.paused).toBe(false);
      expect(player.time).toBe(42);
      expect(home).not.toHaveBeenCalled();
      expect(media.pause).not.toHaveBeenCalled();
    };
    player.present(page);
    player.onPlay(media);
    media.currentTime = 42;
    player.onTime(media);
    vi.mocked(media.pause).mockClear();
    playsOn();
    player.present(sheet);
    player.present(page);
    playsOn();
    player.withdraw(sheet.el);
    playsOn();
    player.withdraw(page.el);
  });
});

describe('a press', () => {
  test('blesses the element inside the tap: play, then pause, before any read', () => {
    vi.mocked(getStreamingUrl).mockReturnValue(new Promise(() => {}) as never);
    player.start(piece('a'), { stream: stream('a') });
    vi.mocked(media.play).mockClear();
    vi.mocked(media.pause).mockClear();
    vi.mocked(getStreamingUrl).mockClear();
    player.start(piece('b'));
    expect(media.play).toHaveBeenCalledTimes(1);
    expect(media.pause).toHaveBeenCalledTimes(1);
    expect(vi.mocked(media.play).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(getStreamingUrl).mock.invocationCallOrder[0]
    );
    expect(player.loading).toBe(true);
  });

  test('the film that ended does not begin again while the next one is read', async () => {
    let answer: (read: unknown) => void = () => {};
    vi.mocked(getStreamingUrl).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }) as never
    );
    player.start(piece('a'), { stream: stream('a'), queue: [piece('b')] });
    player.onPlay(media);
    Object.defineProperty(media, 'ended', { value: true, configurable: true });
    vi.mocked(media.play).mockClear();
    player.onEnded();
    player.goOn();
    expect(player.piece?.id).toBe('b');
    // One that ended goes back to its start with `play()`, and says it can play.
    expect(media.play).not.toHaveBeenCalled();
    player.onReady(media);
    expect(media.play).not.toHaveBeenCalled();

    answer({ streamingUrl: 'https://cdn.test/b/index.m3u8' });
    await vi.waitFor(() => expect(player.loading).toBe(false));
    player.onReady(media);
    expect(media.play).toHaveBeenCalledTimes(1);
  });

  describe('while the next one’s address is read, the element has the last one’s film', () => {
    let answer: (read: unknown) => void;
    /** What the element does here is what an element does. */
    const real = () => {
      let paused = true;
      Object.defineProperty(media, 'paused', { get: () => paused });
      vi.mocked(media.play).mockImplementation(async () => {
        paused = false;
      });
      vi.mocked(media.pause).mockImplementation(() => {
        paused = true;
      });
    };
    beforeEach(() => {
      real();
      vi.mocked(getStreamingUrl).mockReset();
      vi.mocked(getStreamingUrl).mockImplementation(
        () =>
          new Promise((resolve) => {
            answer = resolve;
          }) as never
      );
      player.start(piece('a'), { stream: stream('a') });
      player.onPlay(media);
      void media.play();
      media.currentTime = 300;
      player.onTime(media);
    });

    test('it stops at the press, and its time is not the next one’s', async () => {
      player.start(piece('b'));
      expect(media.paused).toBe(true);
      expect(player.held?.id).toBe('a');
      player.onTime(media);
      player.onPlay(media);
      expect(player.time).toBe(0);
      expect(player.started).toBe(false);
      answer({ streamingUrl: 'https://cdn.test/b/index.m3u8' });
      await vi.waitFor(() => expect(player.loading).toBe(false));
      expect(player.held).toBeNull();
      player.onReady(media);
      expect(media.paused).toBe(false);
    });

    test('its place is not moved, nor is it heard, by what is pressed for the next one', () => {
      player.start(piece('b'));
      player.toggle();
      player.seek(30);
      player.skip(15);
      expect(media.paused).toBe(true);
      expect(media.currentTime).toBe(300);
    });

    test('the next one pressed twice is still the next one', async () => {
      player.start(piece('b'));
      player.start(piece('b'));
      expect(media.paused).toBe(true);
      expect(player.loading).toBe(true);
      expect(player.held?.id).toBe('a');
      answer({ streamingUrl: 'https://cdn.test/b/index.m3u8' });
      await vi.waitFor(() => expect(player.loading).toBe(false));
      player.onReady(media);
      expect(media.paused).toBe(false);
    });

    test('the last one, asked for again, carries on where it was', async () => {
      player.start(piece('b'));
      const late = answer;
      player.start(piece('a'));
      expect(player.piece?.id).toBe('a');
      expect(player.held).toBeNull();
      expect(player.loading).toBe(false);
      expect(player.time).toBe(300);
      expect(media.paused).toBe(false);
      late({ streamingUrl: 'https://cdn.test/b/index.m3u8' });
      await new Promise((done) => setTimeout(done));
      expect(player.stream?.src).toBe(stream('a').src);
    });
  });

  test('nor one whose line is moved in the meantime', async () => {
    vi.mocked(getStreamingUrl).mockReturnValue(new Promise(() => {}) as never);
    player.start(piece('a'), { stream: stream('a') });
    player.start(piece('b'));
    vi.mocked(media.play).mockClear();
    player.seek(30);
    player.onReady(media);
    expect(media.play).not.toHaveBeenCalled();
  });

  test('it stays small from the press, while its film loads and when it cannot, until it is closed', async () => {
    vi.mocked(getStreamingUrl).mockResolvedValue({
      streamingUrl: 'https://cdn.test/a/index.m3u8',
    } as never);
    player.start(piece('a'));
    expect(player.small).toBe(true);
    await vi.waitFor(() => expect(player.stream).not.toBeNull());
    // The address is read; the film has not played, and may never.
    expect(player.loading).toBe(false);
    expect(player.started).toBe(false);
    expect(player.small).toBe(true);
    player.close();
    expect(player.small).toBe(false);
  });

  test('the page it was pressed on does not take the player back while the film loads', async () => {
    vi.mocked(getStreamingUrl).mockResolvedValue({
      streamingUrl: 'https://cdn.test/b/index.m3u8',
    } as never);
    const stage = stageOf('a');
    player.present(stage);
    player.start(piece('b'));
    await vi.waitFor(() => expect(player.stream).not.toBeNull());
    await vi.waitFor(() => expect(player.loading).toBe(false));
    player.present(stage);
    expect(player.piece?.id).toBe('b');
    expect(player.small).toBe(true);
  });

  test('a refused read says why, from its status and what the piece takes', async () => {
    vi.mocked(getStreamingUrl).mockRejectedValue({ status: 403 } as never);
    player.start(piece('a', { takes: 'buy' }));
    await vi.waitFor(() => expect(player.refusal).toBe('buy'));
    expect(player.loading).toBe(false);
    expect(player.stream).toBeNull();
  });

  test('refusalOf: sign in, then what it takes, then a plain failure', () => {
    expect(refusalOf({ status: 401 }, 'buy')).toBe('signin');
    expect(refusalOf({ status: 403 }, 'follow')).toBe('follow');
    expect(refusalOf({ status: 403 }, null)).toBe('members');
    expect(refusalOf(new Error('network'), 'buy')).toBe('failed');
  });
});

// Codex-4mxee.10.6 (prototype H, kit/piece.js `data-pc="immersive"`): the
// stage's Immersive opens the recording's view through the player's host.
describe('immersive', () => {
  test('a recording opens it through the host; a video never asks', () => {
    const immersive = vi.fn(() => true);
    detach();
    detach = player.attach({ media: () => media, home, immersive });
    const opener = document.createElement('button');

    player.start(piece('a'), { stream: stream('a') });
    expect(player.immersive(opener)).toBe(false);
    expect(immersive).not.toHaveBeenCalled();

    player.start(piece('r', { kind: 'audio' }), { stream: stream('r') });
    expect(player.immersive(opener)).toBe(true);
    expect(immersive).toHaveBeenCalledWith(opener);
  });
});

describe('Up next, speed, skip and sleep', () => {
  test('at the end it plays on with the next, and that one leaves the queue', () => {
    player.start(piece('a'), {
      stream: stream('a'),
      queue: [piece('b'), piece('c')],
      from: 'Healing',
    });
    expect(player.queue.map((p) => p.id)).toEqual(['b', 'c']);
    expect(player.from).toBe('Healing');
    vi.mocked(getStreamingUrl).mockReturnValue(new Promise(() => {}) as never);
    player.onEnded();
    expect(player.piece?.id).toBe('b');
    expect(player.queue.map((p) => p.id)).toEqual(['c']);
  });

  test('the queue never holds the piece that is playing', () => {
    player.start(piece('a'), {
      stream: stream('a'),
      queue: [piece('a'), piece('b')],
    });
    expect(player.queue.map((p) => p.id)).toEqual(['b']);
  });

  test('jump plays one from Up next and drops what was before it', () => {
    player.start(piece('a'), {
      stream: stream('a'),
      queue: [piece('b'), piece('c'), piece('d')],
    });
    vi.mocked(getStreamingUrl).mockReturnValue(new Promise(() => {}) as never);
    player.jump('c');
    expect(player.piece?.id).toBe('c');
    expect(player.queue.map((p) => p.id)).toEqual(['d']);
  });

  test('"end of this one" stops at the end instead of playing on, then turns off', () => {
    player.start(piece('a'), { stream: stream('a'), queue: [piece('b')] });
    player.setSleep('end');
    player.onEnded();
    expect(player.piece?.id).toBe('a');
    expect(player.sleep).toBe('off');
  });

  test('a 15 minute sleep is one timer: it pauses at 15 minutes of playing', () => {
    vi.useFakeTimers();
    player.start(piece('a'), { stream: stream('a') });
    player.onPlay(media);
    player.setSleep('15');
    vi.mocked(media.pause).mockClear(); // the press's own blessing
    vi.advanceTimersByTime(14 * 60_000);
    expect(media.pause).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(media.pause).toHaveBeenCalledTimes(1);
    expect(player.sleep).toBe('off');
  });

  test('a pause stops the sleep clock; playing again counts what was left', () => {
    vi.useFakeTimers();
    player.start(piece('a'), { stream: stream('a') });
    player.onPlay(media);
    player.setSleep('15');
    vi.mocked(media.pause).mockClear(); // the press's own blessing
    vi.advanceTimersByTime(10 * 60_000);
    player.onPause();
    vi.advanceTimersByTime(30 * 60_000);
    expect(media.pause).not.toHaveBeenCalled();
    player.onPlay(media);
    vi.advanceTimersByTime(5 * 60_000 - 1);
    expect(media.pause).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(media.pause).toHaveBeenCalledTimes(1);
  });

  test('closing clears the sleep timer', () => {
    vi.useFakeTimers();
    player.start(piece('a'), { stream: stream('a') });
    player.onPlay(media);
    player.setSleep('30');
    player.close();
    vi.mocked(media.pause).mockClear();
    vi.advanceTimersByTime(31 * 60_000);
    expect(media.pause).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  test('skip moves 15 seconds, never past either end; speed sets the element', () => {
    Object.defineProperty(media, 'duration', {
      configurable: true,
      get: () => 100,
    });
    Object.defineProperty(media, 'currentTime', {
      configurable: true,
      writable: true,
      value: 10,
    });
    player.skip(-15);
    expect(media.currentTime).toBe(0);
    media.currentTime = 90;
    player.skip(15);
    expect(media.currentTime).toBe(100);
    player.setRate(1.5);
    expect(media.playbackRate).toBe(1.5);
    expect(player.rate).toBe(1.5);
  });
});

describe('the piece page (Codex-4mxee.9.2)', () => {
  test('Play next puts the piece after what is playing, once, at the front', () => {
    player.start(piece('a'), {
      stream: stream('a'),
      queue: [piece('b'), piece('c')],
    });
    player.onPlay(media);
    expect(player.queueNext(piece('c'))).toBe(true);
    expect(player.queue.map((p) => p.id)).toEqual(['c', 'b']);
  });

  test('Play next with nothing playing queues nothing (the page plays it instead)', () => {
    player.present(stageOf('a'));
    expect(player.queueNext(piece('a'))).toBe(false);
    expect(player.queue).toEqual([]);
  });

  test('Start again plays the loaded piece from the start, in the tap', () => {
    player.present(stageOf('a'));
    media.currentTime = 0;
    Object.defineProperty(media, 'currentTime', {
      value: 564,
      writable: true,
      configurable: true,
    });
    vi.mocked(media.play).mockClear();
    player.start(piece('a'), { stream: stream('a'), at: 0 });
    expect(media.currentTime).toBe(0);
    expect(media.play).toHaveBeenCalledTimes(1);
  });

  test('Start again on a piece not yet loaded starts its stream at the start', () => {
    player.start(piece('a'), {
      stream: { ...stream('a'), initialProgress: 564 },
      at: 0,
    });
    expect(player.stream?.initialProgress).toBe(0);
  });
});
