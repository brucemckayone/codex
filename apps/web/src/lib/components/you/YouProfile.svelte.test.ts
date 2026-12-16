/**
 * The profile and the password on You (Codex-4mxee.10.7), with their remote
 * forms replaced by the faithful fake (`fake-remote-form`): what each form
 * sends, and what it says when the save is refused.
 *
 * The enhance callback is handed the payload as an OBJECT (kit 2.55: "Remote
 * form functions no longer get passed a FormData object"), so a component that
 * reads it with `data.get(...)` throws on Save: these tests press Save.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import type { FakeRemoteForm } from '$tests/utils/fake-remote-form.svelte';

const nav = vi.hoisted(() => ({ invalidateAll: vi.fn() }));
vi.mock('$app/navigation', () => nav);
vi.mock('$app/state', () => ({
  page: { url: new URL('http://of-blood-and-bones.lvh.me:3000/you') },
}));

const toasts = vi.hoisted(() => ({
  add: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
vi.mock('$lib/components/ui/Toast', () => ({ toast: toasts }));

vi.mock('$lib/remote/you-profile.remote', async () => {
  const { createFakeRemoteForm } = await import(
    '$tests/utils/fake-remote-form.svelte'
  );
  return {
    saveYourProfile: createFakeRemoteForm(),
    changeYourPassword: createFakeRemoteForm(),
  };
});
vi.mock('$lib/remote/auth.remote', async () => {
  const { createFakeRemoteForm } = await import(
    '$tests/utils/fake-remote-form.svelte'
  );
  return { forgotPasswordForm: createFakeRemoteForm() };
});

const forms = (await import('$lib/remote/you-profile.remote')) as unknown as {
  saveYourProfile: FakeRemoteForm;
  changeYourPassword: FakeRemoteForm;
};
const YouProfile = (await import('./YouProfile.svelte')).default;
const YouAccount = (await import('./YouAccount.svelte')).default;

const USER = { name: 'Sam Viewer', email: 'viewer@test.com' };

const settle = async () => {
  for (let i = 0; i < 6; i++) {
    await Promise.resolve();
    flushSync();
  }
};
const button = (words: RegExp) =>
  [...document.body.querySelectorAll('button')].find((b) =>
    words.test((b.textContent ?? '').trim())
  ) ?? null;
async function press(words: RegExp) {
  const b = button(words);
  expect(b, `a button saying ${words}`).not.toBeNull();
  b?.click();
  await settle();
}
function type(selector: string, value: string) {
  const input = document.body.querySelector<HTMLInputElement>(selector);
  expect(input, selector).not.toBeNull();
  if (!input) return;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

let component: ReturnType<typeof mount> | null = null;
beforeEach(() => {
  forms.saveYourProfile.__reset();
  forms.changeYourPassword.__reset();
  nav.invalidateAll.mockReset();
  for (const fn of Object.values(toasts)) fn.mockReset();
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

describe('YouProfile: Save', () => {
  function show() {
    component = mount(YouProfile, {
      target: document.body,
      props: { user: USER, orgName: 'MARROW' },
    });
    flushSync();
  }

  it('sends the name as typed, then reads the layout again', async () => {
    forms.saveYourProfile.__reset({
      respond: () => ({ result: { ok: true } }),
    });
    show();
    await press(/^Edit your profile$/);
    type('input[name="name"]', 'Sam Rivers');
    await press(/^Save$/);

    expect(forms.saveYourProfile.submissions).toHaveLength(1);
    expect(forms.saveYourProfile.submissions[0]?.name).toBe('Sam Rivers');
    expect(toasts.success).toHaveBeenCalledTimes(1);
    expect(nav.invalidateAll).toHaveBeenCalledTimes(1);
    expect(button(/^Edit your profile$/)).not.toBeNull();
  });

  it('a refused save says so and keeps what was typed', async () => {
    forms.saveYourProfile.__reset({
      respond: () => ({ result: { ok: false } }),
    });
    show();
    await press(/^Edit your profile$/);
    type('input[name="name"]', 'Sam Rivers');
    await press(/^Save$/);

    expect(document.body.textContent).toContain('We could not save that.');
    expect(
      document.body.querySelector<HTMLInputElement>('input[name="name"]')?.value
    ).toBe('Sam Rivers');
    expect(nav.invalidateAll).not.toHaveBeenCalled();
  });

  it('an empty name is not sent', async () => {
    show();
    await press(/^Edit your profile$/);
    type('input[name="name"]', '   ');
    await press(/^Save$/);
    expect(forms.saveYourProfile.submissions).toHaveLength(0);
  });
});

describe('YouAccount: change your password', () => {
  function show() {
    component = mount(YouAccount, {
      target: document.body,
      props: { user: USER, labelledby: 'acct' },
    });
    flushSync();
  }
  const NEW = 'input[name="_newPassword"]';
  const NOW = 'input[name="_currentPassword"]';

  it('a new password under the minimum is not sent, and says so', async () => {
    show();
    await press(/^Change$/);
    type(NOW, 'Test1234!');
    type(NEW, 'short');
    await press(/^Change password$/);
    expect(forms.changeYourPassword.submissions).toHaveLength(0);
    expect(document.body.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('a wrong current password is said as such', async () => {
    forms.changeYourPassword.__reset({
      respond: () => ({ result: { ok: false, why: 'wrong' } }),
    });
    show();
    await press(/^Change$/);
    type(NOW, 'not-it-1234');
    type(NEW, 'a-new-password-1');
    await press(/^Change password$/);
    expect(forms.changeYourPassword.submissions).toHaveLength(1);
    expect(document.body.textContent).toContain(
      'That is not your password now.'
    );
  });
});
