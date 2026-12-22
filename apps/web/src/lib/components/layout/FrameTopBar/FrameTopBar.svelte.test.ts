/**
 * The phone's top bar, for someone inside (prototype H, kit/app.css
 * `.ap-bar`): the org's name leads to For you, and You opens the You page
 * (Codex-4mxee.10.5; H's `data-go="you"`), marked when you are on it.
 */

import { afterEach, describe, expect, test, vi } from 'vitest';

let pathname = '/';
vi.mock('$app/state', () => ({
  get page() {
    return {
      get url() {
        return new URL(`http://org.lvh.me:3000${pathname}`);
      },
    };
  },
}));

import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import FrameTopBar from './FrameTopBar.svelte';

let component: ReturnType<typeof mount> | null = null;

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  pathname = '/';
});

const ORG = { name: 'Of Blood & Bones', logoUrl: null };
const USER = {
  id: 'u1',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  role: 'customer',
} as never;

function mountBar(user: unknown) {
  component = mount(FrameTopBar, {
    target: document.body,
    props: { org: ORG, user: user as never },
  });
  flushSync();
}

describe('FrameTopBar', () => {
  test("the org's name leads to For you", () => {
    mountBar(USER);
    const brand = document.querySelector<HTMLAnchorElement>('header a');
    expect(brand?.getAttribute('href')).toBe('/');
    expect(brand?.textContent?.trim()).toBe('Of Blood & Bones');
  });

  test('You opens the You page, and shows the initial with no picture', () => {
    mountBar(USER);
    const you = document.querySelector<HTMLAnchorElement>(
      'a[aria-label="You"]'
    );
    expect(you).not.toBeNull();
    expect(you?.getAttribute('href')).toBe('/you');
    expect(you?.hasAttribute('aria-haspopup')).toBe(false);
    expect(you?.getAttribute('aria-current')).toBeNull();
    expect(you?.textContent?.trim()).toBe('A');
  });

  test('You is marked as the page you are on there', () => {
    pathname = '/you';
    mountBar(USER);
    const you = document.querySelector<HTMLAnchorElement>(
      'a[aria-label="You"]'
    );
    expect(you?.getAttribute('aria-current')).toBe('page');
  });

  test('no You without someone signed in', () => {
    mountBar(null);
    expect(document.querySelector('[aria-label="You"]')).toBeNull();
  });
});
