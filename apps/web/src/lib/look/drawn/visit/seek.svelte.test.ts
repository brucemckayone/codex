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
}));
vi.mock('../move/while-it-stands', () => ({ drawMoves: () => () => {} }));

import Start from './Start.svelte';

let shown: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  document.body.innerHTML = '';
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
});
