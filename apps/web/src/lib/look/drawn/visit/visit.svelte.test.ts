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
  state: {},
}));
// What a link in the Menu goes to is `leaving.svelte.test.ts`'s.
vi.mock('$app/navigation', async (original) => ({
  ...(await original<typeof import('$app/navigation')>()),
  goto: vi.fn(),
}));
vi.mock('$app/state', () => ({
  page: kit,
  navigating: { to: null },
}));
vi.mock('../move/while-it-stands', () => ({ drawMoves: () => () => {} }));
const join = vi.hoisted(() => ({ joinSpace: vi.fn(async () => true) }));
vi.mock('$lib/piece/join', () => join);
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('$lib/components/ui/Toast', () => ({ toast }));

const out = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock('$lib/auth/sign-out', () => out);

import End from './End.svelte';
import { doors } from './places';
import Start from './Start.svelte';

const SAM = { id: 'sam', name: 'Sam', email: 'sam@here.test' } as never;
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
afterEach(async () => {
  for (const one of shown) unmount(one);
  shown = [];
  document.body.innerHTML = '';
  // What watches the page hears of this a moment later, and asks `matchMedia`.
  await new Promise((heard) => setTimeout(heard));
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

describe('what is theirs in every space', () => {
  const wide = () =>
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  const MINE = [
    ['Account', 'http://lvh.me/account'],
    ['Library', 'http://lvh.me/library'],
  ];
  beforeEach(() => {
    kit.url = new URL('http://marrow.lvh.me/explore');
  });

  it('their name stands where signing in was, and opens their account and the way out', async () => {
    wide();
    start({ user: SAM });
    // With no script yet it leads to their account.
    expect(links('.vb nav')).toContainEqual(['Sam', MINE[0]?.[1]]);
    const name = await vi.waitFor(
      () => {
        flushSync();
        const el = document.querySelector<HTMLElement>('.vb button.vb-me');
        if (!el) throw new Error('its menu is not here');
        return el;
      },
      { timeout: 20_000 }
    );
    name.click();
    await vi.waitFor(() => {
      flushSync();
      expect(links('.cmenu')).toEqual(MINE);
    });
    // Which of two accounts it is, to the eye and in the menu's own name.
    const opened = document.querySelector('.cmenu');
    expect(opened?.querySelector('.vb-who')?.textContent).toBe('sam@here.test');
    expect(opened?.getAttribute('aria-label')).toBe('Sam, sam@here.test');
    const last = [
      ...document.querySelectorAll<HTMLElement>('.cmenu [role="menuitem"]'),
    ].at(-1);
    expect(last?.textContent?.trim()).toBe(m.you_sign_out());
    last?.click();
    expect(out.signOut).toHaveBeenCalledOnce();
  });

  it('on a phone the Menu says it, and nothing more is read for it', () => {
    start({ user: { ...(SAM as object), role: 'creator' }, menuOpen: true });
    expect(links('.dr-menu__own')).toEqual([...MINE, ['Studio', '/studio']]);
    expect(document.querySelector('.dr-menu__own .vb-who')?.textContent).toBe(
      'Samsam@here.test'
    );
    const buttons = [
      ...document.querySelectorAll<HTMLElement>('.dr-menu__own button'),
    ];
    expect(buttons.at(-1)?.textContent?.trim()).toBe(m.you_sign_out());
    buttons.at(-1)?.click();
    expect(out.signOut).toHaveBeenCalledOnce();
    expect(document.querySelector('.vb button.vb-me')).toBeNull();
  });

  it('a stranger has the light alone, in the bar and in the Menu', () => {
    wide();
    start({ menuOpen: true });
    expect(document.querySelector('.vb nav .vb-t')).not.toBeNull();
    expect(document.querySelectorAll('.dr-menu__own button')).toHaveLength(1);
    expect(links('.dr-menu__own')).toEqual([]);
    expect(document.querySelector('.vb-me')).toBeNull();
  });
});

it('the Menu has the same ways with what each is, and shuts as one is pressed', () => {
  start({ menuOpen: true });
  const menu = links('.dr-menu');
  // And the people who make things here, which the bar has no room for.
  expect(
    menu.map(([, href]) => href).filter((href) => href !== '/creators')
  ).toEqual(links('.vb nav').map(([, href]) => href));
  expect(menu[3]?.[0]).toBe(
    `${m.sidebar_creators()}${m.drawn_menu_creators()}`
  );
  expect(menu[0]?.[0]).toContain(m.drawn_menu_explore());
  document.querySelector<HTMLElement>('.dr-menu nav a')?.click();
  expect(onMenuChange).toHaveBeenCalledWith(false);
});

it('the foot has them once more, with the platform’s own pages', () => {
  shown.push(mount(End, { target: document.body, props: { signedIn: true } }));
  flushSync();
  expect(links('.vf').map(([words]) => words)).toEqual([
    'Explore',
    'Portals',
    'Membership',
    'Creators',
    'About',
    'Terms',
    'Privacy',
  ]);
  expect(links('.vf')).toContainEqual(['Creators', '/creators']);
  // Whose the platform is, and whose the rights: today's foot, word for word.
  expect(document.querySelector('.vf p')?.textContent).toBe(
    `Powered by Revelations© ${new Date().getFullYear()} Revelations. All rights reserved.`
  );
});

describe('a plan that stands in the address', () => {
  const back = (href: string) =>
    new URL(href, 'https://x.test').searchParams.get('redirect');

  it('is not brought back to by the bar: nobody there asked to buy it', () => {
    const { signIn, join } = doors(
      new URL('https://x.test/pricing?tierId=t1&billingInterval=year&for=p1')
    );
    expect(back(signIn)).toBe('/pricing?for=p1');
    expect(back(join)).toBe('/pricing?for=p1');
    expect(back(doors(new URL('https://x.test/pricing?tierId=t1')).join)).toBe(
      '/pricing'
    );
  });

  it('is kept for somebody who pressed it and was sent to sign in', () => {
    const pressed = '/pricing?tierId=t1&billingInterval=year';
    const { join } = doors(
      new URL(`https://x.test/login?redirect=${encodeURIComponent(pressed)}`)
    );
    expect(back(join)).toBe(pressed);
  });

  it('changes nothing else of an address', () => {
    expect(back(doors(new URL('https://x.test/explore?q=a+b%20c')).join)).toBe(
      '/explore?q=a+b%20c'
    );
  });
});
