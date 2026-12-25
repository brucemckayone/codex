// @vitest-environment node

/**
 * The tab of the five pages, as the server sends it: where a space draws them
 * itself it ends in the space's name, and everywhere else it is, letter for
 * letter, what it was.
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

const THEIRS = {
  SignIn: Stub,
  Join: Stub,
  Forgotten: Stub,
  Fresh: Stub,
  Check: Stub,
};
const PAGES = [
  ['login', 'Sign In | Codex', 'Sign In | MARROW'],
  ['register', 'Create Account | Codex', 'Create Account | MARROW'],
  [
    'forgot-password',
    'Forgot your password? | Codex',
    'Forgot your password? | MARROW',
  ],
  ['reset-password', 'Reset Password', 'Reset Password | MARROW'],
  ['verify-email', 'Email Verification | Codex', 'Email Verification | MARROW'],
] as const;
const routes = import.meta.glob<{ default: Component<never> }>(
  '../*/+page.svelte',
  // Read before a test begins: the first one is slow, and is no part of it.
  { eager: true }
);

function tab(page: string, joining: unknown): string {
  const { default: Page } =
    routes[`../${page}/+page.svelte`] ?? expect.fail(page);
  const { head } = render(Page, {
    props: {
      data: {
        joining,
        branding: { name: 'MARROW' },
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
  it.each(PAGES)('of %s', (page, before, drawn) => {
    // A space with no look of its own has a name too, and it is not said.
    expect(tab(page, null)).toBe(before);
    expect(tab(page, THEIRS)).toBe(drawn);
  });
});
