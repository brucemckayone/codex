/**
 * You, drawn: what is said when part of it was not read, its two forms (what
 * they send, and that a refusal or a dropped line keeps what was typed), and
 * its settings. The words of what they have are `../you/have.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reducedMotion } from '$lib/motion/view-transition';
import type { PlaceSets } from '$lib/org-copy/place-sets';
import type { YouPageData, YouPlace } from '$lib/you/place';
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
const leaving = vi.hoisted(() => ({
  signOut: vi.fn(),
  SIGN_OUT_ACTION: '/logout',
}));
vi.mock('$lib/auth/sign-out', () => leaving);
vi.mock('$lib/utils/shrink-photo', () => ({
  shrinkPhotoInput: async (input: HTMLInputElement) => input.files?.[0],
}));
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

const { saveYourProfile, changeYourPassword } = (await import(
  '$lib/remote/you-profile.remote'
)) as unknown as Record<
  'saveYourProfile' | 'changeYourPassword',
  FakeRemoteForm
>;
const { forgotPasswordForm } = (await import(
  '$lib/remote/auth.remote'
)) as unknown as { forgotPasswordForm: FakeRemoteForm };
const You = (await import('./You.svelte')).default;

const PLACE: YouPlace = {
  following: true,
  freeCount: 25,
  owned: 0,
  cheapestCents: 900,
  member: true,
  standing: 'renews',
  endsOn: null,
  team: false,
  fromMonthlyCents: 1500,
};
const SETS = { now: () => undefined } as unknown as PlaceSets;
const SAM = { name: 'Sam Viewer', email: 'viewer@test.com' };

let component: ReturnType<typeof mount> | null = null;
const root = document.body;
function show(over: Record<string, unknown> = {}) {
  component = mount(You, {
    target: root,
    props: {
      data: { place: { ok: true, value: PLACE } } as YouPageData,
      sets: SETS,
      user: SAM,
      orgName: 'MARROW',
      ownIcon: true,
      ...over,
    },
  });
  flushSync();
}
const settle = async () => {
  for (let i = 0; i < 8; i++) {
    await Promise.resolve();
    flushSync();
  }
};
const said = () => root.textContent ?? '';
const pressable = (words: RegExp) =>
  [...root.querySelectorAll<HTMLElement>('button, a, summary')].find((el) =>
    words.test((el.textContent ?? '').trim())
  );
async function press(words: RegExp) {
  const el = pressable(words);
  expect(el, `something to press that says ${words}`).toBeDefined();
  el?.click();
  await settle();
}
const field = (name: string) => {
  const input = root.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  if (!input) throw new Error(`no field ${name}`);
  return input;
};
function type(name: string, value: string) {
  const input = field(name);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}
async function pressEscape(name: string) {
  field(name).dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
  );
  await settle();
}

beforeEach(() => {
  for (const form of [saveYourProfile, changeYourPassword, forgotPasswordForm])
    form.__reset({ respond: () => ({ result: { ok: true } }) });
  for (const fn of [
    nav.invalidateAll,
    leaving.signOut,
    ...Object.values(toasts),
  ])
    fn.mockReset();
  vi.stubGlobal('requestAnimationFrame', (then: () => void) => {
    then();
    return 0;
  });
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  root.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('what they have here', () => {
  it('not read: that part says so and can be asked again, and the rest stands', () => {
    show({ data: { place: { ok: false } } });
    expect(said()).toContain('What you have here could not be read just now.');
    expect(pressable(/^Try again$/)).toBeDefined();
    expect(said()).not.toContain('You are not a member');
    expect(said()).toContain('viewer@test.com');
    expect(pressable(/^Sign out/)).toBeDefined();
  });

  it('read: one line for each, a tick or an open ring', () => {
    show();
    const rows = [...root.querySelectorAll('.yu__have > li')];
    expect(rows).toHaveLength(3);
    expect(root.querySelectorAll('.yu__have .yu__o')).toHaveLength(1);
  });

  it('a name is words, whatever is in it', () => {
    show({ user: { ...SAM, name: '<b>Sam</b>' } });
    expect(root.querySelector('h1')?.textContent).toBe('<b>Sam</b>');
  });
});

describe('name and picture', () => {
  it('the mark stands where there is no picture, and where it does not load', () => {
    show({ user: { ...SAM, image: 'https://cdn.test/a/md.webp' } });
    const picture = root.querySelector('.yu__pic');
    expect(picture).not.toBeNull();
    picture?.dispatchEvent(new Event('error'));
    flushSync();
    expect(root.querySelector('.yu__pic')).toBeNull();
    expect(root.querySelector('.yu__mark image')).not.toBeNull();
  });

  it.each([
    'animationend',
    'animationcancel',
  ])('the mark is drawn in once: after %s it stands by itself', (over) => {
    show();
    const svg = root.querySelector('.yu__mark svg');
    expect(svg?.querySelector('mask')).not.toBeNull();
    svg
      ?.querySelector('path')
      ?.dispatchEvent(new Event(over, { bubbles: true }));
    flushSync();
    expect(svg?.querySelector('mask')).toBeNull();
    expect(svg?.querySelector('image')?.hasAttribute('mask')).toBe(false);
  });

  it('sends the name, says so, and the frame reads it again', async () => {
    show();
    await press(/^Edit name and picture$/);
    type('name', 'Sam Rivers');
    await press(/^Save$/);
    expect(saveYourProfile.submissions.map((s) => s.name)).toEqual([
      'Sam Rivers',
    ]);
    expect(nav.invalidateAll).toHaveBeenCalledTimes(1);
    expect(toasts.success).toHaveBeenCalledTimes(1);
    expect(pressable(/^Edit name and picture$/)).toBeDefined();
  });

  it.each([
    ['refused', () => ({ result: { ok: false } })],
    [
      'never sent: the line dropped',
      () => {
        throw new Error('offline');
      },
    ],
  ])('%s: the page and what was typed stay', async (_, respond) => {
    saveYourProfile.__reset({ respond });
    show();
    await press(/^Edit name and picture$/);
    type('name', 'Sam Rivers');
    await press(/^Save$/);
    expect(saveYourProfile.errorPages).toBe(0);
    expect(said()).toContain('We could not save that.');
    expect(field('name').value).toBe('Sam Rivers');
    expect(field('name').getAttribute('aria-invalid')).toBe('true');
    expect(nav.invalidateAll).not.toHaveBeenCalled();
  });

  it('an empty name is not sent, and says so', async () => {
    show();
    await press(/^Edit name and picture$/);
    type('name', '  ');
    await press(/^Save$/);
    expect(saveYourProfile.submissions).toHaveLength(0);
    expect(said()).toContain('Your name cannot be empty.');
    // Nothing is on its way: it can be mended and saved.
    type('name', 'Sam');
    await press(/^Save$/);
    expect(saveYourProfile.submissions.map((s) => s.name)).toEqual(['Sam']);
  });

  it('Escape puts the form away, and nothing is sent', async () => {
    show();
    await press(/^Edit name and picture$/);
    await pressEscape('name');
    expect(root.querySelector('input[name="name"]')).toBeNull();
    expect(saveYourProfile.submissions).toHaveLength(0);
  });

  async function pick(opens: boolean) {
    vi.stubGlobal(
      'createImageBitmap',
      opens
        ? async () => ({ close: () => {} })
        : async () => {
            throw new Error('not a picture');
          }
    );
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: () => 'blob:mine',
        revokeObjectURL: () => {},
      })
    );
    show();
    await press(/^Edit name and picture$/);
    const input = field('avatar');
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'me.jpg', { type: 'image/jpeg' })],
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  it('a picture that opens is shown before it is saved, and can be taken off', async () => {
    await pick(true);
    await vi.waitFor(() => {
      flushSync();
      expect(root.querySelector('img[src="blob:mine"]')).not.toBeNull();
    });
    await press(/^Remove$/);
    expect(root.querySelector('.yu__pic')).toBeNull();
    expect(toasts.add.mock.calls[0]?.[0].title).toContain('The mark shows');
    expect(field('removeAvatar').checked).toBe(true);
  });

  it('a file that is no picture is not taken, and says so', async () => {
    await pick(false);
    await vi.waitFor(() => {
      flushSync();
      expect(said()).toContain('That file did not open as a picture');
    });
    expect(root.querySelector('.yu__pic')).toBeNull();
    // It is the picture that was refused, not the name.
    expect(field('name').hasAttribute('aria-invalid')).toBe(false);
  });
});

describe('the password', () => {
  const NOW = '_currentPassword';
  const NEW = '_newPassword';
  async function fill(now: string, next: string) {
    show();
    await press(/^Password/);
    type(NOW, now);
    type(NEW, next);
    await press(/^Change password$/);
  }

  it.each([
    ['', 'a-new-password', 'Write the password you have now.'],
    ['Test1234!', 'short', 'at least 8 characters.'],
  ])('%j and %j are not sent', async (now, next, words) => {
    await fill(now, next);
    expect(changeYourPassword.submissions).toHaveLength(0);
    expect(root.querySelector('.yu__err:not(:empty)')?.textContent).toContain(
      words
    );
    // Nothing is on its way: it can be mended and sent.
    type(NOW, 'Test1234!');
    type(NEW, 'a-new-password');
    await press(/^Change password$/);
    expect(changeYourPassword.submissions).toHaveLength(1);
  });

  it('is sent with the others signed out, closes, and says it is done', async () => {
    await fill('Test1234!', 'a-new-password');
    expect(changeYourPassword.submissions).toHaveLength(1);
    expect(changeYourPassword.submissions[0]).toMatchObject({
      [NOW]: 'Test1234!',
      [NEW]: 'a-new-password',
    });
    // A box that is not ticked sends nothing at all.
    expect(changeYourPassword.submissions[0]).toHaveProperty('signOutOthers');
    expect(root.querySelector(`input[name="${NEW}"]`)).toBeNull();
    expect(toasts.success).toHaveBeenCalledTimes(1);
  });

  it('that is wrong says so, on its own field', async () => {
    changeYourPassword.__reset({
      respond: () => ({ result: { ok: false, why: 'wrong' } }),
    });
    await fill('not-it-1234', 'a-new-password');
    expect(said()).toContain('That is not your password now.');
    expect(field(NOW).getAttribute('aria-invalid')).toBe('true');
    expect(field(NEW).hasAttribute('aria-invalid')).toBe(false);
  });

  it('on a dropped line keeps the page and what was typed', async () => {
    changeYourPassword.__reset({
      respond: () => {
        throw new Error('offline');
      },
    });
    await fill('Test1234!', 'a-new-password');
    expect(changeYourPassword.errorPages).toBe(0);
    expect(said()).toContain('We could not change your password.');
    expect(field(NEW).value).toBe('a-new-password');
  });

  it('can be shown, and Escape puts it away', async () => {
    show();
    await press(/^Password/);
    expect(field(NOW).type).toBe('password');
    await press(/^Show the passwords$/);
    expect([field(NOW).type, field(NEW).type]).toEqual(['text', 'text']);
    await pressEscape(NOW);
    expect(root.querySelector(`input[name="${NOW}"]`)).toBeNull();
  });

  it('forgotten: the link goes to the address they sign in with', async () => {
    show();
    await press(/^Password/);
    await press(/^Email me a link/);
    expect(forgotPasswordForm.submissions).toEqual([
      { email: 'viewer@test.com' },
    ]);
    expect(toasts.info).toHaveBeenCalledTimes(1);
  });
});

describe('settings', () => {
  it('dark is a switch: the whole row turns it, there and back', async () => {
    show();
    const toggle = root.querySelector('[role="switch"]');
    expect(toggle?.getAttribute('aria-checked')).toBe('false');
    await press(/^Dark/);
    expect(toggle?.getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.dataset.theme).toBe('dark');
    await press(/^Dark/);
    expect(toggle?.getAttribute('aria-checked')).toBe('false');
  });

  it('less movement is another: everything that moves asks for it, and it is kept', async () => {
    show();
    const toggle = [...root.querySelectorAll('[role="switch"]')][1];
    expect(toggle?.getAttribute('aria-checked')).toBe('false');
    expect(reducedMotion()).toBe(false);
    await press(/^Less movement/);
    expect(toggle?.getAttribute('aria-checked')).toBe('true');
    expect(reducedMotion()).toBe(true);
    expect(document.cookie).toContain('motion=less');
    await press(/^Less movement/);
    expect(toggle?.getAttribute('aria-checked')).toBe('false');
    expect(reducedMotion()).toBe(false);
    expect(document.cookie).not.toContain('motion=less');
  });

  it('says it brings its own icon only when it does', () => {
    show({ ownIcon: false });
    expect(said()).toContain('Add MARROW to your phone');
    expect(said()).not.toContain('own icon');
  });

  it('the studio is there for the team, and for nobody else', () => {
    show();
    expect(pressable(/^Studio/)).toBeUndefined();
    if (component) unmount(component);
    show({ user: { ...SAM, role: 'creator' } });
    expect(pressable(/^Studio/)?.getAttribute('href')).toBe('/studio');
  });

  it('signs out by the one way there is', async () => {
    show();
    const sent: Event[] = [];
    addEventListener('submit', (event) => sent.push(event), { once: true });
    await press(/^Sign out/);
    expect(leaving.signOut).toHaveBeenCalledTimes(1);
    // The page's own form does not go as well.
    expect(sent.map((event) => event.defaultPrevented)).toEqual([true]);
  });

  it('is a form the browser can send by itself, before a line of ours runs', () => {
    show();
    const button = pressable(/^Sign out/) as HTMLButtonElement;
    expect(button.type).toBe('submit');
    expect(button.form?.method).toBe('post');
    expect(button.form?.getAttribute('action')).toBe('/logout');
  });
});
