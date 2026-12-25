import { afterEach, describe, expect, test } from 'vitest';
import type { PlayablePiece } from './global-player.svelte';
import { offerPlayable, queueFrom } from './queue';

/**
 * Up next is what came after it where you pressed play (Codex-4mxee.8.3;
 * prototype H, kit/player.js `queueFrom`): the rest of that row, else the
 * page's other pieces of its kind.
 */
const p = (id: string, kind: 'video' | 'audio' = 'video'): PlayablePiece => ({
  id,
  kind,
  title: id,
  href: `/content/${id}`,
  poster: null,
  durationSeconds: 60,
  line: '',
});
const offers: (() => void)[] = [];
const offer = (...pieces: PlayablePiece[]) => {
  for (const x of pieces) offers.push(offerPlayable(x));
};
const btn = (id: string) => `<button data-play-id="${id}">Watch</button>`;

afterEach(() => {
  while (offers.length) offers.pop()?.();
  document.body.innerHTML = '';
});

describe('Up next', () => {
  test('the rest of the row it was pressed in, named after the row', () => {
    offer(p('a'), p('b'), p('c'), p('x'));
    document.body.innerHTML = `<section><h2>Healing<span>4</span></h2>${btn('a')}${btn('b')}${btn('c')}</section><section><h2>Other</h2>${btn('x')}</section>`;
    const from = document.querySelector('[data-play-id="a"]') as HTMLElement;
    const q = queueFrom(from, 'a');
    expect(q.pieces.map((x) => x.id)).toEqual(['b', 'c']);
    expect(q.from).toBe('Healing');
  });

  test("a list whose heading stands outside it gives its own name, not its first card's title", () => {
    offer(p('a'), p('b'));
    const list = (name: string) =>
      `<section><h2>Carry on</h2><ul${name}><li><h3>Sound Therapy</h3>${btn('a')}</li><li><h3>Moon</h3>${btn('b')}</li></ul></section>`;
    const from = () =>
      queueFrom(
        document.querySelector('[data-play-id="a"]') as HTMLElement,
        'a'
      ).from;
    document.body.innerHTML = list(' data-queue="Carry on"');
    expect(from()).toBe('Carry on');
    // Marked and not named, or not marked: the first heading in it, as ever.
    document.body.innerHTML = list(' data-queue');
    expect(from()).toBe('Sound Therapy');
    document.body.innerHTML = list('');
    expect(from()).toBe('Sound Therapy');
  });

  test('pressed mid-row: only what comes after it, at most eight', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'];
    offer(...ids.map((id) => p(id)));
    document.body.innerHTML = `<section><h2>Row</h2>${ids.map(btn).join('')}</section>`;
    const q = queueFrom(
      document.querySelector('[data-play-id="b"]') as HTMLElement,
      'b'
    );
    expect(q.pieces.map((x) => x.id)).toEqual([
      'c',
      'd',
      'e',
      'f',
      'g',
      'h',
      'i',
      'j',
    ]);
  });

  test("the last of its row: the page's other pieces of its kind", () => {
    offer(p('a'), p('b'), p('r', 'audio'), p('c'));
    document.body.innerHTML = `<section><h2>One</h2>${btn('a')}${btn('b')}</section><section><h2>Two</h2>${btn('r')}${btn('c')}</section>`;
    const q = queueFrom(
      document.querySelector('[data-play-id="b"]') as HTMLElement,
      'b'
    );
    expect(q.pieces.map((x) => x.id)).toEqual(['a', 'c']);
    expect(q.from).toBe('Watch');
  });

  test('a card that left the page is not in it', () => {
    offer(p('a'), p('b'));
    const gone = offerPlayable(p('c'));
    gone();
    document.body.innerHTML = `<section><h2>Row</h2>${btn('a')}${btn('b')}${btn('c')}</section>`;
    expect(
      queueFrom(
        document.querySelector('[data-play-id="a"]') as HTMLElement,
        'a'
      ).pieces.map((x) => x.id)
    ).toEqual(['b']);
  });
});
