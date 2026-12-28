/**
 * The drawn Menu: what it says of a membership, and that a place pressed in it
 * goes through `./out-of-menu`, whose own test says what that does with the
 * Menu's step in the history. How it looks, and the keyboard
 * staying in it, are the shared Dialog's and are checked in a browser.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const held = vi.hoisted(() => ({ subscriptions: [] as unknown[] }));
const goto = vi.hoisted(() => vi.fn());
vi.mock('$app/navigation', () => ({ goto }));
vi.mock('$app/state', () => ({
  page: {
    url: new URL('http://of-blood-and-bones.lvh.me:3000/portals'),
    state: {},
  },
  navigating: { to: null },
}));
vi.mock('$lib/collections', () => ({
  subscriptionCollection: {},
  useLiveQuery: () => ({ data: held.subscriptions }),
}));

import Menu from './Menu.svelte';

let component: ReturnType<typeof mount> | null = null;
let wide = false;

beforeEach(() => {
  held.subscriptions = [];
  wide = false;
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: query.includes('min-width: 64rem') && wide,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList
  );
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

async function draw(props: Record<string, unknown> = {}) {
  const calls: string[] = [];
  component = mount(Menu, {
    target: document.body,
    props: {
      id: 'menu',
      org: { id: 'org', name: 'MARROW' },
      open: true,
      onOpenChange: (open: boolean) => calls.push(open ? 'open' : 'shut'),
      onleave: () => calls.push('leave'),
      ...props,
    } as never,
  });
  for (let i = 0; i < 4; i++) {
    await Promise.resolve();
    flushSync();
  }
  return calls;
}
const link = (href: string) =>
  document.querySelector<HTMLAnchorElement>(`.dr-menu a[href="${href}"]`);
const says = (href: string) => link(href)?.textContent ?? '';

const TIERS = [
  { name: 'Inner Circle', priceMonthly: 2500 },
  { name: 'Kindred', priceMonthly: 900 },
];
const plans = Promise.resolve({ tiers: TIERS });

describe('the places', () => {
  it('are all there, with the one they are at marked', async () => {
    await draw();
    const hrefs = [...document.querySelectorAll('.dr-menu li a')].map((a) =>
      a.getAttribute('href')
    );
    expect(hrefs).toEqual([
      '/',
      '/explore',
      '/portals',
      '/library',
      '/membership',
      '/you',
    ]);
    expect(
      [...document.querySelectorAll('.dr-menu [aria-current="page"]')].map(
        (a) => a.getAttribute('href')
      )
    ).toEqual(['/portals']);
  });

  it('go on top in the history, never in the Menu’s place: it shuts, and they go', async () => {
    const calls = await draw();
    const library = link('/library');
    expect(library?.hasAttribute('data-sveltekit-replacestate')).toBe(false);
    library?.click();
    // Shut as by its Close, which takes its step back: it is not "left".
    expect(calls).toEqual(['shut']);
    await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce());
    expect(new URL(goto.mock.calls[0][0]).pathname).toBe('/library');
  });
});

describe('the Studio', () => {
  it('has the last line, for whoever has one', async () => {
    await draw({ user: { name: 'Sam', email: 'sam@x.test', role: 'creator' } });
    const last = [...document.querySelectorAll('.dr-menu li a')].at(-1);
    expect(last?.getAttribute('href')).toBe('/studio');
    expect(last?.textContent).toContain(m.nav_studio());
  });

  it('is not mentioned to anybody else', async () => {
    await draw({
      user: { name: 'Sam', email: 'sam@x.test', role: 'customer' },
    });
    expect(link('/studio')).toBeNull();
  });
});

describe('Membership', () => {
  it('says what the cheapest one costs, to somebody without one', async () => {
    await draw({ plans });
    expect(says('/membership')).toContain('Kindred');
    expect(says('/membership')).not.toContain('Inner Circle');
  });

  it('says their own, once they have one', async () => {
    held.subscriptions = [
      {
        organizationId: 'other',
        status: 'active',
        tier: { name: 'Elsewhere' },
      },
      {
        organizationId: 'org',
        status: 'active',
        tier: { name: 'Inner Circle' },
      },
    ];
    await draw({ plans });
    expect(says('/membership')).toContain('Inner Circle');
    expect(says('/membership')).not.toContain('Kindred');
  });

  // Paused, it opens nothing: not theirs as if it ran, and not sold to them again.
  it('neither names one that is paused nor says what another costs', async () => {
    held.subscriptions = [
      {
        organizationId: 'org',
        status: 'paused',
        tier: { name: 'Inner Circle' },
      },
    ];
    await draw({ plans });
    expect(says('/membership')).toContain(m.drawn_menu_membership());
    expect(says('/membership')).not.toContain('Inner Circle');
    expect(says('/membership')).not.toContain('Kindred');
  });

  it('says first that a payment did not go through', async () => {
    held.subscriptions = [
      { organizationId: 'org', tier: { name: 'Inner Circle' } },
    ];
    await draw({ plans, due: true });
    expect(says('/membership')).toContain(m.drawn_due());
  });

  it('is not there where the space sells none', async () => {
    await draw({ membership: false });
    expect(link('/membership')).toBeNull();
  });

  it('is there all the same for a portal’s plan whose payment is held: the Menu’s own dot leads to it', async () => {
    await draw({ membership: false, due: true });
    expect(says('/membership')).toContain(m.drawn_due());
  });
});

it('covers the whole screen, so it has no line down its side', async () => {
  await draw();
  const sheet = document.querySelector<HTMLElement>('[role="dialog"]');
  expect(sheet?.hasAttribute('data-edgeless')).toBe(true);
  expect(sheet?.style.maxWidth).toBe('100vw');
});

it('shuts when the screen becomes wide enough for the panel', async () => {
  wide = true;
  expect(await draw()).toEqual(['shut']);
});
