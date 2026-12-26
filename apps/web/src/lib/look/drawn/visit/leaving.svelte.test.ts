/**
 * The Menu is a step in the history, so closing it goes Back. A way out of it
 * goes on instead: it says so first, or Back would take the new page away.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/state', () => ({
  page: { url: new URL('http://marrow.test/explore') },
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
  // Followed by nobody here: only what is said on the press counts.
  document.addEventListener('click', stay);
}
const stay = (event: Event) => event.preventDefault();
const press = (one: Element | null | undefined) => {
  told = [];
  (one as HTMLElement).click();
  return told;
};
const all = (within: string) => [...document.querySelectorAll(within)];

afterEach(() => {
  document.removeEventListener('click', stay);
  if (shown) unmount(shown);
  shown = null;
  document.body.innerHTML = '';
});

describe('leaving by the visitors’ Menu', () => {
  it('every link in it says so before it shuts, a stranger’s and somebody’s who is signed in', () => {
    for (const user of [null, { name: 'Sam', email: 'sam@example.com' }]) {
      open(user);
      const ways = all('.dr-menu a');
      expect(ways.length).toBeGreaterThan(3);
      for (const way of ways) {
        expect(press(way), way.textContent ?? '').toEqual(['leaving', 'shut']);
      }
      if (shown) unmount(shown);
      shown = null;
    }
  });

  it('closing it, and joining where they are, is not leaving', async () => {
    open({ name: 'Sam', email: 'sam@example.com' });
    expect(press(all('.dr-menu [data-shut]')[0])).toEqual(['shut']);
    press(all('.dr-menu__join button')[0]);
    await vi.waitFor(() => expect(told).toEqual(['shut']));
  });
});
