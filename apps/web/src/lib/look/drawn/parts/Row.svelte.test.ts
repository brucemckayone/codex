/**
 * A drawn row: Up next is named after it, and an arrow that has nowhere left
 * to go keeps the focus of whoever pressed it. How far a press goes, and how
 * the row looks, is seen in a browser.
 */
import { createRawSnippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayablePiece } from '$lib/components/player/global-player.svelte';
import { offerPlayable, queueFrom } from '$lib/components/player/queue';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

import { HistorySteps } from './__fixtures__/history-steps';
import Row from './Row.svelte';

const TITLE = 'Carry on';
let component: ReturnType<typeof mount> | null = null;
const offers: (() => void)[] = [];
afterEach(() => {
  while (offers.length) offers.pop()?.();
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

let items = $state.raw<string[]>([]);
function draw(ids: string[]) {
  items = ids;
  component = mount(Row, {
    target: document.body,
    props: {
      title: TITLE,
      get items() {
        return items;
      },
      key: (id: string) => id,
      cols: 2,
      card: createRawSnippet((id: () => string) => ({
        render: () =>
          `<article><h3>Piece ${id()}</h3><button data-play-id="${id()}">Play</button></article>`,
      })),
    } as never,
  });
  flushSync();
}
const arrow = (label: string) =>
  document.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;

describe('a drawn row', () => {
  it('gives Up next its own name, never its first card’s title', () => {
    for (const id of ['a', 'b'])
      offers.push(
        offerPlayable({ id, kind: 'video', title: id } as PlayablePiece)
      );
    draw(['a', 'b']);
    const queue = queueFrom(
      document.querySelector('[data-play-id="a"]') as HTMLElement,
      'a'
    );
    expect(queue.from).toBe(TITLE);
    expect(queue.pieces.map((piece) => piece.id)).toEqual(['b']);
  });

  it('keeps the focus on an arrow that has reached the end', () => {
    draw(['a', 'b', 'c', 'd']);
    const track = document.querySelector('.row__r') as HTMLElement;
    Object.defineProperty(track, 'clientWidth', { value: 200 });
    Object.defineProperty(track, 'scrollWidth', { value: 400 });
    track.scrollBy = vi.fn() as typeof track.scrollBy;
    const on = arrow(m.drawn_row_on({ title: TITLE }));
    const back = arrow(m.drawn_row_back({ title: TITLE }));
    // At the start: Back says it is off, does nothing, and can still be reached.
    expect(back.getAttribute('aria-disabled')).toBe('true');
    back.click();
    expect(track.scrollBy).not.toHaveBeenCalled();

    on.focus();
    on.click();
    expect(track.scrollBy).toHaveBeenCalledTimes(1);
    track.scrollLeft = 200;
    track.dispatchEvent(new Event('scroll'));
    flushSync();
    expect(on.getAttribute('aria-disabled')).toBe('true');
    expect(on.disabled).toBe(false);
    expect(document.activeElement).toBe(on);
    on.click();
    expect(track.scrollBy).toHaveBeenCalledTimes(1);
    expect(back.getAttribute('aria-disabled')).toBe('false');
  });

  it.each([
    ['nobody has moved starts at its first card', false, 0],
    ['somebody has moved stays where they left it', true, 276],
  ])('that %s, when cards come in before it', (_which, moved, at) => {
    draw(['c', 'd']);
    const track = document.querySelector('.row__r') as HTMLElement;
    // Without a word from them it is the browser, holding on to card c.
    track.scrollLeft = 276;
    if (moved) track.dispatchEvent(new Event('scroll'));
    items = ['a', 'b', 'c', 'd'];
    flushSync();
    expect(track.scrollLeft).toBe(at);
  });
});

describe('a row, come Back to', () => {
  const steps = new HistorySteps();
  beforeEach(() => {
    vi.stubGlobal('navigation', steps);
    // A card is 100 wide here, wherever it stands in its row.
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(
      function (this: HTMLElement) {
        return (
          20 + 100 * [...(this.parentElement?.children ?? [])].indexOf(this)
        );
      }
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  const track = () => document.querySelector('.row__r') as HTMLElement;
  /** Pushed along by them, then left for another page. */
  function pushAndLeave(to: number) {
    draw(['a', 'b', 'c', 'd']);
    track().scrollLeft = to;
    track().dispatchEvent(new Event('scroll'));
    steps.go('/library');
    if (component) unmount(component);
    component = null;
  }

  it('stands as far along as they left it', () => {
    steps.go('/');
    pushAndLeave(230);
    steps.back();
    draw(['a', 'b', 'c', 'd']);
    expect(track().scrollLeft).toBe(230);
    // Its arrows know it: Back has somewhere to go.
    expect(
      arrow(m.drawn_row_back({ title: TITLE })).getAttribute('aria-disabled')
    ).toBe('false');
  });

  it('goes to the card it stood at, once that is here, and wherever it is now', () => {
    steps.go('/');
    pushAndLeave(230);
    steps.back();
    draw(['a', 'b']);
    expect(track().scrollLeft).toBe(0);
    items = ['new', 'a', 'b', 'c', 'd'];
    flushSync();
    expect(track().scrollLeft).toBe(330);
    // Once: what they do after it is theirs.
    track().scrollLeft = 100;
    track().dispatchEvent(new Event('scroll'));
    items = ['newer', 'new', 'a', 'b', 'c', 'd'];
    flushSync();
    expect(track().scrollLeft).toBe(100);
  });

  it('begins at its first card on a page come to anew', () => {
    steps.go('/');
    pushAndLeave(230);
    steps.go('/');
    draw(['a', 'b', 'c', 'd']);
    expect(track().scrollLeft).toBe(0);
  });
});
