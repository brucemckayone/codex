/**
 * The bar measures itself once the page has been laid out. Asked in the middle
 * of a new page, where something stands makes the browser style all of it once
 * more: on a slow phone a tenth of a second of a move to For you.
 */
import { createRawSnippet } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/navigation', () => ({ afterNavigate: () => {} }));

import Bar from './Bar.svelte';
import type { Part } from './parts';

let asked = 0;
let laidOut: (() => void)[] = [];
let shown: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  asked = 0;
  laidOut = [];
  for (const [name, says] of [
    ['scrollWidth', 900],
    ['clientWidth', 300],
    ['offsetLeft', 40],
    ['offsetWidth', 80],
  ] as const)
    vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(() => {
      asked += 1;
      return says;
    });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(then: () => void) {
        laidOut.push(then);
      }
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const part = (key: string, current: boolean): Part => ({
  does: 'go',
  key,
  href: `/${key}`,
  label: key,
  current,
  apart: false,
  replace: false,
});

it('asks where nothing stands until the page is laid out, and then knows that the row goes on', () => {
  shown = mount(Bar, {
    target: document.body,
    props: {
      foot: document.body,
      parts: [part('watch', false), part('listen', true)],
      label: 'Kinds',
      row: false,
      song: false,
      slot: createRawSnippet(() => ({ render: () => '<i></i>' })),
    },
  });
  flushSync();
  const row = document.querySelector('.dr-act__parts');
  expect(asked).toBe(0);
  expect(row?.hasAttribute('data-on')).toBe(false);
  for (const then of laidOut) then();
  flushSync();
  expect(asked).toBeGreaterThan(0);
  expect(row?.hasAttribute('data-on')).toBe(true);
});
