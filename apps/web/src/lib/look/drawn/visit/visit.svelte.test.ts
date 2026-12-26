/** What stands round a public page: the ways there are, and the way in. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const kit = vi.hoisted(() => ({
  url: new URL('http://marrow.test/content/bone-song?from=home'),
}));
vi.mock('$app/state', () => ({ page: kit }));
vi.mock('../move/while-it-stands', () => ({ drawMoves: () => () => {} }));
const join = vi.hoisted(() => ({ joinSpace: vi.fn(async () => true) }));
vi.mock('$lib/piece/join', () => join);
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('$lib/components/ui/Toast', () => ({ toast }));

import End from './End.svelte';
import Start from './Start.svelte';

const SAM = { id: 'sam', name: 'Sam' } as never;
const BACK = 'redirect=%2Fcontent%2Fbone-song%3Ffrom%3Dhome';
let shown: ReturnType<typeof mount>[] = [];
const onMenuChange = vi.fn();
function start(over: object = {}) {
  shown.push(
    mount(Start, {
      target: document.body.appendChild(document.createElement('div')),
      props: {
        org: { id: 'org', name: 'MARROW' },
        user: null,
        menuOpen: false,
        onMenuChange,
        ...over,
      },
    })
  );
  flushSync();
}
const links = (within: string) =>
  [...document.querySelectorAll(`${within} a`)].map((a) => [
    a.textContent?.trim(),
    a.getAttribute('href'),
  ]);

beforeEach(() => {
  vi.clearAllMocks();
  kit.url = new URL('http://marrow.test/content/bone-song?from=home');
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => {
  for (const one of shown) unmount(one);
  shown = [];
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('the bar', () => {
  it('has the few ways there are, and brings a stranger back here once they are in', () => {
    start();
    expect(links('.vb nav')).toEqual([
      ['Explore', '/explore'],
      ['Portals', '/explore#portals'],
      ['Membership', '/pricing'],
      ['Sign in', `/login?${BACK}`],
      ['Join free', `/register?${BACK}`],
    ]);
  });

  it('says nothing of a membership where the space sells none', () => {
    start({ membership: false });
    expect(links('.vb nav').map(([, href]) => href)).not.toContain('/pricing');
  });

  it('marks the place they are in, and never a part of a page', () => {
    kit.url = new URL('http://marrow.test/explore');
    start();
    const at = [...document.querySelectorAll('.vb [aria-current]')];
    expect(at.map((a) => a.textContent?.trim())).toEqual(['Explore']);
  });
});

describe('somebody signed in who has not joined', () => {
  const button = () => {
    const el = document.querySelector<HTMLButtonElement>('.vb button.dr-btn');
    if (!el) throw new Error('no way to join');
    return el;
  };

  it('joins here in one press, and is not asked to sign in', async () => {
    start({ user: SAM });
    expect(links('.vb nav').map(([words]) => words)).not.toContain('Sign in');
    button().click();
    button().click();
    await vi.waitFor(() =>
      expect(join.joinSpace.mock.calls).toEqual([['org']])
    );
  });

  it('is told when it did not get through, and can press again', async () => {
    join.joinSpace.mockResolvedValueOnce(false);
    start({ user: SAM });
    button().click();
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(m.offline_could_not_reach())
    );
    flushSync();
    expect(button().getAttribute('aria-disabled')).toBe('false');
  });
});

it('the Menu has the same ways with what each is, and shuts as one is pressed', () => {
  start({ menuOpen: true });
  const menu = links('.dr-menu');
  expect(menu.map(([, href]) => href)).toEqual(
    links('.vb nav').map(([, href]) => href)
  );
  expect(menu[0]?.[0]).toContain(m.drawn_menu_explore());
  const first = document.querySelector<HTMLElement>('.dr-menu nav a');
  first?.addEventListener('click', (event) => event.preventDefault());
  first?.click();
  expect(onMenuChange).toHaveBeenCalledWith(false);
});

it('the foot has them once more, with the platform’s own pages', () => {
  shown.push(mount(End, { target: document.body, props: { signedIn: true } }));
  flushSync();
  expect(links('.vf').map(([words]) => words)).toEqual([
    'Explore',
    'Portals',
    'Membership',
    'About',
    'Terms',
    'Privacy',
  ]);
});
