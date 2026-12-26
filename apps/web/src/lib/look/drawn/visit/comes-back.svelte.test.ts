/**
 * The visitors' bar goes with the page and comes back over it as they scroll
 * up: today they have the places beside them, or under their thumb, all the time.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

type Move = { type: string; from: { url: URL } | null; to: { url: URL } };
const kit = vi.hoisted(() => ({
  url: new URL('http://marrow.test/explore'),
  landed: [] as ((move: unknown) => void)[],
}));
vi.mock('$app/state', () => ({
  page: kit,
  navigating: { to: null },
}));
vi.mock('$app/navigation', async (original) => ({
  ...(await original<object>()),
  afterNavigate: (then: (move: unknown) => void) => {
    kit.landed.push(then);
  },
}));
vi.mock('../move/while-it-stands', () => ({ drawMoves: () => () => {} }));

import Start from './Start.svelte';

let shown: ReturnType<typeof mount> | null = null;
const at = (y: number) =>
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
function bar(): HTMLElement {
  const el = document.querySelector<HTMLElement>('.vb');
  if (!el) throw new Error('no bar');
  return el;
}
const isBack = () => bar().hasAttribute('data-lifted');
const gone = () => Number(bar().style.getPropertyValue('--p'));
function scroll(...places: number[]) {
  for (const y of places) {
    at(y);
    window.dispatchEvent(new Event('scroll'));
  }
  flushSync();
}
function land(type: string, from: string | null, to: string) {
  const url = (path: string) => ({ url: new URL(path, kit.url) });
  const move: Move = { type, from: from ? url(from) : null, to: url(to) };
  for (const then of kit.landed) then(move);
  flushSync();
}
function start(path = '/explore', y = 0) {
  kit.url = new URL(path, kit.url);
  at(y);
  shown = mount(Start, {
    target: document.body,
    props: {
      org: { id: 'org', name: 'MARROW' },
      user: null,
      menuOpen: false,
      onMenuChange: () => {},
    },
  });
  flushSync();
  land('enter', null, path);
}

beforeEach(() => {
  kit.landed = [];
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    value: 9000,
  });
  // Nothing settles by itself while it is looked at.
  vi.useFakeTimers();
});
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  document.body.innerHTML = '';
  document.body.removeAttribute('data-melt-scroll-lock');
  document.documentElement.removeAttribute('data-search-open');
  at(0);
  vi.useRealTimers();
});

describe('the visitors’ bar', () => {
  it('goes with the page, and comes back over it as they go up', () => {
    start();
    scroll(40, 90, 1200);
    expect(isBack()).toBe(false);
    scroll(1100);
    expect(isBack()).toBe(true);
    expect(gone()).toBe(0);
    scroll(1400);
    expect(isBack()).toBe(false);
  });

  it('has nothing behind it at the very top, also after it came back', () => {
    start();
    expect(isBack()).toBe(false);
    scroll(1200, 600);
    expect(isBack()).toBe(true);
    scroll(0);
    expect(isBack()).toBe(false);
    expect(gone()).toBe(0);
  });

  it('let go near the top it stays with the page', () => {
    start();
    scroll(30);
    vi.advanceTimersByTime(2000);
    flushSync();
    expect(isBack()).toBe(false);
  });

  it('does not come over a page opened in its middle until they go up', () => {
    start('/explore', 2000);
    expect(isBack()).toBe(false);
    scroll(2010);
    expect(isBack()).toBe(false);
    scroll(1900);
    expect(isBack()).toBe(true);
  });

  it('is there on another page, and a choice on this one leaves it as it was', () => {
    start();
    scroll(1200);
    land('link', '/explore', '/explore?type=video');
    expect(isBack()).toBe(false);
    land('popstate', '/content/moon', '/explore');
    expect(isBack()).toBe(true);
  });

  it.each([
    ['a sheet or the Menu', document.body, 'data-melt-scroll-lock'],
    ['Search', document.documentElement, 'data-search-open'],
  ])('neither comes nor goes behind %s', (_, holder, mark) => {
    start();
    scroll(1200);
    holder.setAttribute(mark, '');
    // An iPhone says 0 while a sheet holds its page.
    scroll(0);
    expect(gone()).toBe(1);
    holder.removeAttribute(mark);
    scroll(1200);
    expect(isBack()).toBe(false);
  });

  it('stays with the page on the lake, which is one screen', () => {
    start('/login');
    scroll(400, 100);
    expect(isBack()).toBe(false);
  });
});
