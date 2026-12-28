/**
 * Sign-out lands here with `?logout=1`, at the address they signed out of: the
 * platform's, or a space's own. The page then clears everything of theirs that
 * this address still holds, whatever was kept again on the way.
 */
import type { ComponentProps } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STATE_OWNER_KEY,
  USER_SCOPED_LOCAL_KEYS,
} from '$lib/client/user-scoped-state';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const here = vi.hoisted(() => ({ url: new URL('https://space.test/login') }));
vi.mock('$app/environment', () => ({ browser: true, dev: false }));
vi.mock('$app/state', () => ({ page: here }));
vi.mock('$app/forms', () => ({ enhance: () => ({ destroy() {} }) }));

import Login from '../+page.svelte';

const THEIRS = [...USER_SCOPED_LOCAL_KEYS, STATE_OWNER_KEY];
const held = () => THEIRS.filter((key) => localStorage.getItem(key) !== null);

let shown: ReturnType<typeof mount> | null = null;
function open(address: string) {
  here.url = new URL(address);
  const props = {
    data: { user: null, redirect: null, branding: null, joining: null },
    form: null,
  } as unknown as ComponentProps<typeof Login>;
  shown = mount(Login, { target: document.body, props });
  flushSync();
}

beforeEach(() => {
  localStorage.clear();
  for (const key of THEIRS) localStorage.setItem(key, '{}');
});
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  document.body.innerHTML = '';
});

describe('the sign-in page after signing out', () => {
  it('leaves nothing of theirs at this address', () => {
    open('https://space.test/login?logout=1');

    expect(held()).toEqual([]);
  });

  it('opened any other way, it clears nothing: they may still be signed in', () => {
    open('https://space.test/login');

    expect(held()).toEqual(THEIRS);
  });
});
