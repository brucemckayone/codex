/**
 * The small player and Up next, drawn: the layout's own player with what the
 * look gives it. The store and the layout's player are the real ones; only
 * the film's element, and where things stand on the screen, stand in.
 */
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { goto } from '$app/navigation';
import GlobalPlayer from '$lib/components/player/GlobalPlayer.svelte';
import {
  type PieceStream,
  type PlayablePiece,
  player,
} from '$lib/components/player/global-player.svelte';
import { toast } from '$lib/components/ui/Toast';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import Docked from './Docked.svelte';
import { Player } from './small';

vi.mock('$app/navigation', async () =>
  (await import('$tests/utils/kit')).navigation()
);
/** This browser's own rows of what they played. */
const rows = vi.hoisted(() => ({ data: [] as object[] }));
vi.mock('$lib/collections', async (load) => ({
  ...(await load<typeof import('$lib/collections')>()),
  useLiveQuery: () => rows,
}));
vi.mock('$lib/remote/library.remote', () => ({
  getStreamingUrl: vi.fn(async () => ({ streamingUrl: 'https://cdn.test/n' })),
  getPlaybackProgress: vi.fn(async () => null),
}));
vi.mock('$lib/components/VideoPlayer/VideoPlayer.svelte', async () => ({
  default: (
    await import('$lib/components/player/__fixtures__/MediaStub.svelte')
  ).default,
}));
vi.mock('$lib/components/AudioPlayer', async () => ({
  AudioPlayer: (
    await import('$lib/components/player/__fixtures__/MediaStub.svelte')
  ).default,
}));
vi.mock('$lib/components/ui/Toast', () => ({
  toast: { add: vi.fn(() => ({ id: 'one' })), dismiss: vi.fn() },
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

let wide = true;
let components: ReturnType<typeof mount>[] = [];
const one = <T extends HTMLElement = HTMLElement>(css: string) =>
  document.querySelector<T>(css);
const words = (css: string) =>
  one(css)?.textContent?.replace(/\s+/g, ' ').trim();
const press = (css: string) => {
  one(css)?.click();
  flushSync();
};
const media = () =>
  one<HTMLMediaElement>('.small video, .small audio') as HTMLMediaElement;
const offered = () => vi.mocked(toast.add).mock.lastCall?.[0];

/** It plays, away from its own page. */
async function plays(it: PlayablePiece, queue: PlayablePiece[] = []) {
  player.start(it, { stream: stream(it.id), queue, from: 'Carry on' });
  await vi.waitFor(() => expect(media()).not.toBeNull());
  player.onPlay(media());
  flushSync();
}
function open(inside = true) {
  components.push(
    mount(GlobalPlayer, {
      target: document.body,
      props: { inside, bare: true, drawn: Player },
    })
  );
  flushSync();
}

beforeAll(async () => {
  await import('$lib/components/VideoPlayer/VideoPlayer.svelte');
  await import('$lib/components/AudioPlayer');
});
beforeEach(() => {
  wide = true;
  vi.mocked(toast.add).mockClear();
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width: 64rem')
      ? wide
      : query.includes('max-width')
        ? !wide
        : query.includes('reduced-motion'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(
    async () => undefined
  );
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});
afterEach(() => {
  // Where a kind was put is kept for the visit: each test begins afresh.
  for (const kind of ['video', 'audio'] as const) {
    player.piece = piece('x', kind);
    player.spot = null;
  }
  player.close();
  flushSync();
  for (const it of components) unmount(it);
  components = [];
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('in a corner', () => {
  it('leads back to its page, and says how long is left', async () => {
    open();
    await plays(piece('a'));
    Object.defineProperty(media(), 'duration', { value: 600 });
    Object.defineProperty(media(), 'currentTime', { value: 60 });
    player.onTime(media());
    flushSync();
    expect(one('.small')?.dataset.spot).toBe('br');
    expect(one('.small__a')?.getAttribute('href')).toBe('/content/a');
    expect(words('.small__a')).toBe('Piece a 9:00 left');
    // Today's own drawing of it is not there as well.
    expect(one('.gp__toggle')).toBeNull();
    expect(one('.gp-bin')).toBeNull();
  });

  it('stopped, it can be carried on where it was, with what waited after it', async () => {
    open();
    await plays(piece('a'), [piece('b')]);
    Object.defineProperty(media(), 'currentTime', { value: 125 });
    player.onTime(media());
    press('.small [data-pl="stop"]');
    expect(player.piece).toBeNull();
    expect(offered()?.title).toBe(m.drawn_player_small_stopped());
    const back = offered()?.action;
    if (!back || !('onPress' in back)) throw new Error('nothing to press');
    back.onPress();
    flushSync();
    expect(player.piece?.id).toBe('a');
    expect(player.stream?.initialProgress).toBe(125);
    expect(player.queue.map(({ id }) => id)).toEqual(['b']);
    expect(player.from).toBe('Carry on');
    // Something plays: there is nothing to have back any more.
    player.onPlay(media());
    flushSync();
    expect(toast.dismiss).toHaveBeenCalledWith('one');
  });

  it('says that the next is about to begin, and can be told to stay', async () => {
    open();
    await plays(piece('a'), [piece('b')]);
    player.onEnded();
    flushSync();
    expect(words('.small__n b')).toBe('Piece b');
    expect(one('.small__o')).toBeNull();
    press('.small__n button:last-of-type');
    expect(player.coming).toBeNull();
    expect(player.piece?.id).toBe('a');
    expect(one('.small__o')).not.toBeNull();
  });

  it('says why it does not play, and tries again', async () => {
    open();
    await plays(piece('a'));
    const retry = vi.fn();
    player.onFace('video', {
      waiting: false,
      failed: 'It did not load.',
      retry,
      pictures: [],
      picture: -1,
      setPicture: () => {},
    });
    flushSync();
    expect(words('.small__bad')).toBe('It did not load.');
    press('.small [data-pl="toggle"]');
    expect(retry).toHaveBeenCalledOnce();
    player.onFace('video', null);
  });
});

/** happy-dom lays nothing out: each thing is given its place. */
function stands(places: Record<string, [number, number, number, number]>) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const at = Object.entries(places).find(([css]) => this.matches(css));
      return new DOMRect(...(at?.[1] ?? [0, 0, 0, 0]));
    }
  );
  vi.stubGlobal('innerWidth', 1000);
  vi.stubGlobal('innerHeight', 800);
}
function drag(css: string, ...way: [number, number][]) {
  const [first, ...rest] = way;
  const say = (type: string, [x, y]: [number, number], target: EventTarget) => {
    target.dispatchEvent(
      new PointerEvent(type, {
        pointerId: 7,
        clientX: x,
        clientY: y,
        bubbles: true,
        button: 0,
      })
    );
    flushSync();
  };
  say('pointerdown', first as [number, number], one(css) as HTMLElement);
  for (const at of rest) say('pointermove', at, window);
  return () => say('pointerup', way.at(-1) as [number, number], window);
}
const PLACES: Parameters<typeof stands>[0] = {
  '.small': [720, 560, 256, 144],
  '.dr-act__bar': [300, 720, 400, 56],
  '.small__bin': [470, 613, 62, 62],
};

describe('carried about', () => {
  beforeEach(() => {
    const bar = document.createElement('div');
    bar.className = 'dr-act__bar';
    document.body.appendChild(bar);
    stands(PLACES);
  });

  it('let go over the bar, it goes into it; a throw at the foot goes to a corner', async () => {
    open();
    await plays(piece('a'));
    const letGo = drag('.small__a', [800, 600], [780, 640], [500, 740]);
    expect(one('.small')?.dataset.over).toBe('dock');
    expect(words('.small__let')).toBe(m.drawn_player_small_let_in());
    letGo();
    await Promise.resolve();
    expect(player.docked).toBe(true);
  });

  it('beside the bar, it only goes to the corner it is near', async () => {
    open();
    await plays(piece('a'));
    drag('.small__a', [800, 600], [780, 640], [100, 770])();
    await Promise.resolve();
    expect(player.at).not.toBe('dock');
  });

  it('let go over the mark, it stops, and can be carried on', async () => {
    open();
    await plays(piece('a'));
    expect(one('.small__bin')).toBeNull();
    const letGo = drag('.small__a', [800, 600], [780, 640], [500, 640]);
    expect(one('.small__bin')?.dataset.hot).toBe('');
    // The mark comes before the bar under it.
    expect(one('.small')?.dataset.over).toBe('bin');
    letGo();
    await vi.waitFor(() => expect(player.piece).toBeNull());
    expect(offered()?.title).toBe(m.drawn_player_small_stopped());
    flushSync();
    expect(one('.small__bin')).toBeNull();
  });

  it('drawn out of the bar, it is under the finger, and stays where it is let go', async () => {
    open();
    await plays(piece('a', 'audio'));
    expect(player.docked).toBe(true);
    components.push(
      mount(Docked, { target: document.body, props: { variant: 'bar' } })
    );
    flushSync();
    const letGo = drag(
      '[data-now-playing] .small__a',
      [320, 740],
      [330, 700],
      [200, 200]
    );
    expect(player.docked).toBe(false);
    // Its middle is where the finger is: 848, 632 is where it would stand.
    expect(one('.small')?.style.translate).toBe('-648px -432px');
    letGo();
    await Promise.resolve();
    expect(player.at).not.toBe('dock');
  });

  it('a button on it is pressed, not dragged', async () => {
    open();
    await plays(piece('a'));
    drag('.small [data-pl="toggle"]', [800, 600], [500, 640]);
    expect(one('.small')?.dataset.drag).toBeUndefined();
  });
});

describe('Up next', () => {
  it('stands beside the page with what waits, and plays the one that is pressed', async () => {
    open();
    await plays(piece('a'), [piece('b'), piece('c'), piece('d')]);
    expect(one('.un')).toBeNull();
    press('.small [data-pl="queue"]');
    expect(words('.un h2')).toBe(m.drawn_player_next());
    expect(words('.un__f')).toBe('From Carry on');
    expect(
      [...document.querySelectorAll('.un__a b')].map((b) => b.textContent)
    ).toEqual(['Piece b', 'Piece c', 'Piece d']);
    expect(document.activeElement).toBe(one('.un__x'));
    one('.un__i:nth-child(2) .un__a')?.click();
    flushSync();
    expect(player.piece?.id).toBe('c');
    expect(player.queue.map(({ id }) => id)).toEqual(['d']);
    // It stays open: only what is in it has changed.
    expect(one('.un')).not.toBeNull();
  });

  it('says what is left of one they have begun, and what the others are', async () => {
    rows.data = [
      {
        contentId: 'c',
        positionSeconds: 300,
        durationSeconds: 600,
        completed: false,
        updatedAt: '2026-12-25T09:00:00.000Z',
      },
    ];
    open();
    await plays(piece('a'), [piece('b'), piece('c')]);
    press('.small [data-pl="queue"]');
    expect(
      [...document.querySelectorAll('.un__a > span:last-child')].map(
        (line) => line.lastChild?.textContent
      )
    ).toEqual(['Film, 10 min', 'Film, 5 min left']);
    rows.data = [];
  });

  it('moves one up, and keeps the focus with it', async () => {
    open();
    await plays(piece('a'), [piece('b'), piece('c'), piece('d')]);
    player.upNext = true;
    flushSync();
    expect(document.querySelectorAll('[data-up]')).toHaveLength(2);
    press('[data-up="d"]');
    expect(player.queue.map(({ id }) => id)).toEqual(['b', 'd', 'c']);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(one('[data-up="d"]'))
    );
    press('[data-up="d"]');
    // First now: it has no way up, and the focus is on what it does have.
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(one('[data-take="d"]'))
    );
  });

  it('takes one out, and has it back where it was', async () => {
    open();
    await plays(piece('a'), [piece('b'), piece('c')]);
    player.upNext = true;
    flushSync();
    press('[data-take="b"]');
    expect(player.queue.map(({ id }) => id)).toEqual(['c']);
    expect(offered()?.title).toBe('Piece b is out.');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(one('[data-take="c"]'))
    );
    const back = offered()?.action;
    if (back && 'onPress' in back) back.onPress();
    flushSync();
    expect(player.queue.map(({ id }) => id)).toEqual(['b', 'c']);
  });

  it('on a phone, the next one’s page takes the place of this one, with no step left between them', async () => {
    wide = false;
    const steps = () => history.state?.['sveltekit:states']?.raised ?? 0;
    open();
    await plays(piece('a'), [piece('b')]);
    player.upNext = true;
    flushSync();
    await vi.waitFor(() => expect(steps()).toBe(1));
    const at: number[] = [];
    vi.mocked(goto).mockClear();
    vi.mocked(goto).mockImplementation(async () => {
      at.push(steps());
    });
    dispatchEvent(new CustomEvent('player:follow', { detail: '/content/b' }));
    await vi.waitFor(() => expect(goto).toHaveBeenCalled());
    await new Promise((done) => setTimeout(done, 30));
    expect(at).toEqual([0]);
    expect(goto).toHaveBeenCalledExactlyOnceWith('/content/b', {
      replaceState: true,
      noScroll: false,
    });
  });

  it('says that it stops at the end, and how to put something here', async () => {
    open();
    await plays(piece('a'));
    player.upNext = true;
    flushSync();
    expect(words('.un__w')).toBe(
      `${m.drawn_player_next_none()} ${m.drawn_player_next_how()}`
    );
  });

  it('Escape puts it away, and the focus goes back to its button', async () => {
    open();
    await plays(piece('a'), [piece('b')]);
    const button = one('.small [data-pl="queue"]') as HTMLElement;
    button.focus();
    button.click();
    flushSync();
    const event = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    one('.un__x')?.dispatchEvent(event);
    flushSync();
    // The room it may stand in does not hear of it.
    expect(event.defaultPrevented).toBe(true);
    expect(player.upNext).toBe(false);
    expect(document.activeElement).toBe(button);
  });
});

describe('in the dock', () => {
  const dock = (props: {
    variant: 'seg' | 'slot' | 'bar';
    compact?: boolean;
  }) => {
    components.push(mount(Docked, { target: document.body, props }));
    flushSync();
  };
  const buttons = () =>
    [...document.querySelectorAll<HTMLElement>('.now button')].map(
      (b) => b.dataset.pl
    );

  it('is a row with all its buttons; beside the kinds, and drawn in, play alone', async () => {
    open();
    await plays(piece('r', 'audio'), [piece('b')]);
    dock({ variant: 'slot' });
    expect(buttons()).toEqual(['toggle', 'queue', 'stop']);
    expect(words('.now__w b')).toBe('Piece r');
    unmount(components.pop() as ReturnType<typeof mount>);
    dock({ variant: 'slot', compact: true });
    expect(buttons()).toEqual(['toggle']);
    unmount(components.pop() as ReturnType<typeof mount>);
    dock({ variant: 'seg' });
    expect(buttons()).toEqual(['toggle']);
    expect(one('.now__w')).toBeNull();
  });

  it('Arrow Up has it out of the dock', async () => {
    open();
    await plays(piece('r', 'audio'));
    dock({ variant: 'bar' });
    expect(player.docked).toBe(true);
    one('.now .small__a')?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })
    );
    expect(player.at).toBe('br');
    expect(player.docked).toBe(false);
  });

  it('beside the kinds there is still a way to stay when the next is coming', async () => {
    open();
    await plays(piece('r', 'audio'), [piece('b')]);
    dock({ variant: 'seg' });
    player.onEnded();
    flushSync();
    const [now, stay] = document.querySelectorAll<HTMLElement>('.now button');
    expect(now?.getAttribute('aria-label')).toContain('Piece b');
    expect(stay?.getAttribute('aria-label')).toBe(m.drawn_inside_stay());
    stay?.click();
    expect(player.coming).toBeNull();
    expect(player.piece?.id).toBe('r');
  });
});
