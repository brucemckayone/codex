/**
 * A new password on today's page: once it is set, the way on is to sign in on
 * the same address, whichever space's it is. The drawn page's own test holds
 * the same (`lib/look/drawn/joining/joining.svelte.test.ts`).
 */
import { tick } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/state', () => ({
  page: {
    url: new URL('http://marrow.lvh.me:3000/reset-password?token=abc'),
    route: { id: '/(auth)/reset-password' },
  },
  navigating: { to: null },
}));
vi.mock('$lib/remote/auth.remote', async () => {
  const { createFakeRemoteForm } = await import(
    '$tests/utils/fake-remote-form.svelte'
  );
  return { resetPasswordForm: createFakeRemoteForm() };
});

import Page from '../reset-password/+page.svelte';

let shown: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  document.body.innerHTML = '';
});

it('leads to signing in, on the address it was set on', async () => {
  shown = mount(Page, {
    target: document.body,
    props: { data: { branding: null, joining: null } } as never,
  });
  flushSync();
  const token = document.querySelector<HTMLInputElement>('input[name="token"]');
  expect(token?.value).toBe('abc');

  document
    .querySelector('form')
    ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await tick();
  await vi.waitFor(() => {
    flushSync();
    const on = document.querySelector('.auth-footer a');
    expect(on?.getAttribute('href')).toBe('/login');
  });
});
