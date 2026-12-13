/**
 * The phone's top bar, for someone inside (prototype H, kit/app.css
 * `.ap-bar`): the org's name leads to For you, and You opens the You sheet
 * (the More sheet's links moved there from the dock, Codex-4mxee.4.4).
 */

import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import FrameTopBar from './FrameTopBar.svelte';

let component: ReturnType<typeof mount> | null = null;
const onYouClick = vi.fn();

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  vi.clearAllMocks();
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
    props: { org: ORG, user: user as never, onYouClick },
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

  test('You opens the You sheet, and shows the initial with no picture', () => {
    mountBar(USER);
    const you = document.querySelector<HTMLButtonElement>(
      'button[aria-label="You"]'
    );
    expect(you).not.toBeNull();
    expect(you?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(you?.textContent?.trim()).toBe('A');
    you?.click();
    expect(onYouClick).toHaveBeenCalledTimes(1);
  });

  test('no You without someone signed in', () => {
    mountBar(null);
    expect(document.querySelector('button[aria-label="You"]')).toBeNull();
  });
});
