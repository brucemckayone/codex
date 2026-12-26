/**
 * What they typed as an email in one of the sign-in pages stands in the next,
 * in this tab and no further, until they are in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/navigation', () => ({
  afterNavigate: vi.fn(),
  beforeNavigate: vi.fn(),
  goto: vi.fn(async () => {}),
  invalidateAll: vi.fn(),
  onNavigate: vi.fn(),
  pushState: vi.fn(),
  replaceState: vi.fn(),
}));
const here = vi.hoisted(() => ({
  url: new URL('http://of-blood-and-bones.lvh.me:3000/login'),
  route: { id: '/(auth)/login' },
  status: 200,
  form: null,
  data: {},
}));
vi.mock('$app/state', () => ({ page: here, navigating: { to: null } }));
const sent = vi.hoisted(() => ({
  by: null as null | ((form: unknown) => unknown),
}));
vi.mock('$app/forms', () => ({
  enhance: (_: HTMLFormElement, submit: (form: unknown) => unknown) => {
    sent.by = submit;
  },
}));
vi.mock('$lib/remote/auth.remote', () => ({
  forgotPasswordForm: {},
  resetPasswordForm: {},
  resendVerificationEmailForm: {},
}));
vi.mock('../land/after-paint', () => ({ oncePainted: () => () => {} }));
vi.mock('../move/while-it-stands', () => ({ drawMoves: () => () => {} }));

import InShell from './__fixtures__/InShell.test.svelte';
import Field from './Field.svelte';

const TYPED = 'somebody@example.test';
let shown: ReturnType<typeof mount> | null = null;
function page(props: Record<string, unknown> = {}) {
  shown = mount(Field, {
    target: document.body,
    props: { id: 'f', name: 'f', label: 'F', type: 'email', ...props } as never,
  });
  flushSync();
  return document.querySelector('input') as HTMLInputElement;
}
function leave() {
  if (shown) unmount(shown);
  shown = null;
  document.body.innerHTML = '';
}
function type(field: HTMLInputElement, words: string) {
  field.value = words;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}
beforeEach(() => sessionStorage.clear());
afterEach(() => {
  leave();
  vi.restoreAllMocks();
});

describe('an email typed on one of these pages', () => {
  it('stands in the next', () => {
    type(page(), TYPED);
    leave();
    expect(page().value).toBe(TYPED);
  });

  it('never takes the place of what the page itself has', () => {
    type(page(), TYPED);
    leave();
    expect(page({ value: 'other@example.test' }).value).toBe(
      'other@example.test'
    );
  });

  it('is gone once it was taken out again', () => {
    const field = page();
    type(field, TYPED);
    type(field, '');
    leave();
    expect(page().value).toBe('');
    expect(sessionStorage.length).toBe(0);
  });

  it('is there for a refusal, and gone as they are let in', async () => {
    shown = mount(InShell, {
      target: document.body,
      props: {
        org: { id: 'o', slug: 'here', name: 'MARROW' },
        which: 'SignIn',
        props: { data: { redirect: null }, form: null },
      } as never,
    });
    flushSync();
    const field = document.querySelector<HTMLInputElement>('#email');
    type(field as HTMLInputElement, TYPED);
    const answered = async (result: object) => {
      const answer = sent.by?.({ cancel: vi.fn() }) as (
        what: unknown
      ) => Promise<void>;
      await answer({ result, update: vi.fn(async () => {}) });
    };
    await answered({ type: 'failure', status: 401, data: {} });
    expect(Object.values({ ...sessionStorage })).toContain(TYPED);
    await answered({ type: 'redirect', status: 303, location: '/' });
    expect(Object.values({ ...sessionStorage })).not.toContain(TYPED);
  });

  it('is in this tab’s store and in no address', () => {
    type(page(), TYPED);
    expect(JSON.stringify({ ...localStorage })).not.toContain(TYPED);
    expect(location.href).not.toContain(encodeURIComponent(TYPED));
    expect(document.cookie).not.toContain(TYPED);
  });

  it('is not kept, and nothing breaks, where the browser refuses its store', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('no', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('no', 'SecurityError');
    });
    expect(() => type(page(), TYPED)).not.toThrow();
  });
});

it('keeps nothing of a password, nor of a name', () => {
  type(page({ type: 'password' }), 'a secret one');
  leave();
  type(page({ type: 'text' }), 'Sam');
  leave();
  expect(sessionStorage.length).toBe(0);
});
