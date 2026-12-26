import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
import Doing from './Doing.svelte';

/** What can be done with a film beside its words, before it plays and while it does. The store is the real one. */

vi.mock('$lib/remote/library.remote', () => ({
  getStreamingUrl: vi.fn(),
  getPlaybackProgress: vi.fn(async () => null),
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: null,
  loadSavedFromServer: vi.fn(),
  savePiece: vi.fn(),
  unsavePiece: vi.fn(),
}));
vi.mock('$lib/collections', () => ({ useLiveQuery: vi.fn() }));

const film = (id: string) => ({
  piece: { id, kind: 'video', title: id, href: `/content/${id}` },
  stream: { src: `https://cdn.test/${id}`, initialProgress: 0 },
});
const plays = film('a') as unknown as {
  piece: PlayablePiece;
  stream: PieceStream;
};
let media: HTMLVideoElement;
let detach: () => void;
let component: ReturnType<typeof mount> | null = null;
const said = () =>
  [...document.querySelectorAll('.pc-do button')].map((one) =>
    one.textContent?.trim()
  );
const press = (words: string) => {
  const all = [...document.querySelectorAll<HTMLElement>('.pc-do button')];
  all.find((one) => one.textContent?.trim() === words)?.click();
  flushSync();
};

beforeEach(() => {
  media = document.createElement('video');
  Object.defineProperty(media, 'duration', { value: 600, configurable: true });
  vi.spyOn(media, 'play').mockResolvedValue();
  vi.spyOn(media, 'pause').mockImplementation(() => {});
  detach = player.attach({ media: () => media, home: () => {} });
  component = mount(Doing, {
    target: document.body,
    props: { shared: vi.fn(), save: null, plays },
  });
  flushSync();
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  player.close();
  detach();
  document.body.innerHTML = '';
});

describe('beside a film', () => {
  it('can be played next, and once it plays, from its beginning: Share keeps its place', () => {
    expect(said()).toEqual([m.piece_play_next(), m.piece_share()]);
    player.start(plays.piece, { stream: plays.stream });
    player.onPlay(media);
    flushSync();
    expect(said()).toEqual([m.drawn_step_start_again(), m.piece_share()]);

    media.currentTime = 300;
    vi.mocked(media.play).mockClear();
    press(m.drawn_step_start_again());
    expect(media.currentTime).toBe(0);
    expect(media.play).toHaveBeenCalledTimes(1);
  });

  it('while another plays, it can still be put next', () => {
    const other = film('b') as unknown as typeof plays;
    player.start(other.piece, { stream: other.stream });
    player.onPlay(media);
    flushSync();
    expect(said()).toEqual([m.piece_play_next(), m.piece_share()]);
  });
});
