/**
 * The frame marks where a press is going, from the press, before the next
 * place has loaded (Codex-4mxee.10.18).
 */
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock(
  '$app/state',
  () => import('$lib/components/support/__fixtures__/app-state.mock.svelte')
);

import {
  setNavigating,
  setPage,
} from '$lib/components/support/__fixtures__/app-state.mock.svelte';
import { leadsTo, markedUrl, pressedUrl } from './marked-url';

afterEach(() => setNavigating(null));

describe('markedUrl', () => {
  test('is where the person is while no press is in flight', () => {
    setPage('/watch');
    expect(pressedUrl()).toBeNull();
    expect(markedUrl().pathname).toBe('/watch');
  });

  test('is where the press is going while it loads', () => {
    setPage('/watch');
    setNavigating('/listen');
    expect(markedUrl().pathname).toBe('/listen');
  });
});

describe('leadsTo', () => {
  const at = new URL('http://lvh.me:3000/library?tab=saved');

  test('matches a link by its path and its query', () => {
    expect(leadsTo('/library?tab=saved', at)).toBe(true);
    expect(leadsTo('/library?tab=history', at)).toBe(false);
    expect(leadsTo('/library', at)).toBe(false);
    expect(leadsTo('/watch', new URL('http://lvh.me:3000/watch'))).toBe(true);
  });
});
