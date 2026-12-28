/** Search in a visitor's bar: today's visitors have it on every page. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SEARCH_BUTTONS } from '$lib/components/search/search-open';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/state', () => ({
  page: { url: new URL('http://marrow.test/explore') },
  navigating: { to: null },
}));
vi.mock('../move/while-it-stands', () => ({ drawMoves: () => () => {} }));

import Start from './Start.svelte';

let shown: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  document.body.innerHTML = '';
});

describe('Search, in the Menu of a phone', () => {
  it('is the first thing in it, and takes its place', () => {
    const told: string[] = [];
    shown = mount(Start, {
      target: document.body,
      props: {
        org: { id: 'org', name: 'MARROW' },
        user: null,
        menuOpen: true,
        onMenuChange: (next) => told.push(next ? 'menu' : 'no menu'),
        onleave: () => told.push('leaving'),
        onSearch: () => told.push('search'),
      },
    });
    flushSync();
    const [first] = document.querySelectorAll<HTMLElement>(
      '.dr-menu nav li > *'
    );
    expect(first?.textContent).toContain('Search');
    expect(first?.matches(SEARCH_BUTTONS)).toBe(true);
    told.length = 0;
    first?.click();
    // Search first, so that it is given the Menu's own step; and nothing is
    // left, so no step of a Menu stands under it.
    expect(told).toEqual(['search', 'no menu']);
  });
});

describe('Search, in the bar', () => {
  it('has a name, and is one of the buttons the search screen grows out of', () => {
    const onSearch = vi.fn();
    shown = mount(Start, {
      target: document.body,
      props: {
        org: { id: 'org', name: 'MARROW' },
        user: null,
        menuOpen: false,
        onMenuChange: () => {},
        onSearch,
      },
    });
    flushSync();
    const button = document.querySelector<HTMLButtonElement>(
      '.vb > button[data-seek]'
    );
    expect(button?.getAttribute('aria-label')).toBe('Search');
    expect(button?.matches(SEARCH_BUTTONS)).toBe(true);
    button?.click();
    expect(onSearch).toHaveBeenCalledOnce();
  });

  it('in the Menu promises nothing of feelings: no topic is known there', () => {
    shown = mount(Start, {
      target: document.body,
      props: {
        org: { id: 'org', name: 'MARROW' },
        user: null,
        menuOpen: true,
        onMenuChange: () => {},
        onSearch: vi.fn(),
      },
    });
    flushSync();
    const said = document.querySelector('[data-seek="menu"]')?.textContent;
    expect(said).toContain('A word or a name');
    expect(said).not.toMatch(/feel/);
  });
});
