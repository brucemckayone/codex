// @vitest-environment node

/**
 * The tab of the five pages, as the server sends it: at a space's own address
 * it ends in the space's name, whoever draws the page, and elsewhere in the
 * platform's.
 */
import type { Component } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/state', () => ({
  page: { url: new URL('http://of-blood-and-bones.lvh.me:3000/'), form: null },
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/forms', () => ({ enhance: () => {} }));
vi.mock('$lib/remote/auth.remote', async () => {
  const { createFakeRemoteForm } = await import(
    '$tests/utils/fake-remote-form.svelte'
  );
  return {
    forgotPasswordForm: createFakeRemoteForm(),
    resetPasswordForm: createFakeRemoteForm(),
    resendVerificationEmailForm: createFakeRemoteForm(),
  };
});

import Stub from '$lib/components/brand-studio/rail/StubField.test.svelte';
import { PLATFORM_NAME } from '$lib/utils/page-title';

const THEIRS = {
  SignIn: Stub,
  Join: Stub,
  Forgotten: Stub,
  Fresh: Stub,
  Check: Stub,
};
const PAGES = [
  ['login', 'Sign In'],
  ['register', 'Create Account'],
  ['forgot-password', 'Forgot your password?'],
  ['reset-password', 'Reset Password'],
  ['verify-email', 'Confirm your email'],
] as const;
const routes = import.meta.glob<{ default: Component<never> }>(
  '../*/+page.svelte',
  // Read before a test begins: the first one is slow, and is no part of it.
  { eager: true }
);

function tab(page: string, joining: unknown, name = 'MARROW'): string {
  const { default: Page } =
    routes[`../${page}/+page.svelte`] ?? expect.fail(page);
  const { head } = render(Page, {
    props: {
      data: {
        joining,
        branding: name ? { name } : null,
        redirect: null,
        status: 'pending',
        email: null,
      },
      form: null,
    } as never,
  });
  return /<title>(.*?)<\/title>/.exec(head)?.[1] ?? '';
}

describe('the tab', () => {
  it.each(PAGES)('of %s', (page, what) => {
    expect(tab(page, THEIRS)).toBe(`${what} | MARROW`);
    expect(tab(page, null)).toBe(`${what} | MARROW`);
    expect(tab(page, null, '')).toBe(`${what} | ${PLATFORM_NAME}`);
  });
});
