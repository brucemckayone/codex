/**
 * The visitors' Menu is a step in the history. A link in it takes that step
 * back and then goes (`../frame/out-of-menu`, whose own test says how); one
 * that leaves for another site says so first, so that nothing goes Back.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/state', () => ({
  page: { url: new URL('http://marrow.test/explore'), state: {} },
  navigating: { to: null },
}));
const goto = vi.hoisted(() => vi.fn());
vi.mock('$app/navigation', async (original) => ({
  ...(await original<typeof import('$app/navigation')>()),
  goto,
}));
vi.mock('../move/while-it-stands', () => ({ drawMoves: () => () => {} }));
const join = vi.hoisted(() => ({ joinSpace: vi.fn(async () => true) }));
vi.mock('$lib/piece/join', () => join);

import Start from './Start.svelte';

let shown: ReturnType<typeof mount> | null = null;
/** What the layout is told, in order. */
let told: string[] = [];
function open(user: object | null) {
  shown = mount(Start, {
    target: document.body,
    props: {
      org: { id: 'org', name: 'MARROW' },
      user: user as never,
      menuOpen: true,
      onMenuChange: (next) => told.push(next ? 'open' : 'shut'),
      onleave: () => told.push('leaving'),
    },
  });
  flushSync();
}
/** Where the browser itself would have gone. */
let followed: string[] = [];
const stay = (event: Event) => {
  const link = (event.target as Element).closest('a');
  if (link && !event.defaultPrevented) followed.push(link.href);
  event.preventDefault();
};
const press = (one: Element | null | undefined) => {
  told = [];
  (one as HTMLElement).click();
  return told;
};
const all = (within: string) => [
  ...document.querySelectorAll<HTMLAnchorElement>(within),
];

beforeEach(() => {
  followed = [];
  goto.mockReset();
  document.addEventListener('click', stay);
});
afterEach(() => {
  document.removeEventListener('click', stay);
  if (shown) unmount(shown);
  shown = null;
  document.body.innerHTML = '';
});

describe('leaving by the visitors’ Menu', () => {
  it('every link of the space in it shuts it, and then they go', async () => {
    open(null);
    const ways = all('.dr-menu a');
    // The places, signing in, and joining.
    expect(ways.length).toBeGreaterThan(4);
    for (const way of ways) {
      goto.mockClear();
      expect(press(way), way.textContent ?? '').toEqual(['shut']);
      await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce());
      expect(goto.mock.calls[0][0]).toBe(way.href);
    }
    expect(followed).toEqual([]);
  });

  it('what is theirs on another site is followed by the browser, and said to be left', () => {
    open({ name: 'Sam', email: 'sam@example.com' });
    const away = all('.dr-menu__own a');
    expect(away.length).toBeGreaterThan(1);
    for (const way of away) {
      expect(press(way), way.href).toEqual(['leaving', 'shut']);
    }
    expect(followed).toEqual(away.map(({ href }) => href));
    expect(goto).not.toHaveBeenCalled();
  });

  it('closing it, and joining where they are, is not leaving', async () => {
    open({ name: 'Sam', email: 'sam@example.com' });
    expect(press(all('.dr-menu [data-shut]')[0])).toEqual(['shut']);
    press(all('.dr-menu__join button')[0]);
    await vi.waitFor(() => expect(told).toEqual(['shut']));
  });
});
