/**
 * Signing in and joining, drawn: each page whole, in every answer the server
 * has for it. The water is a picture and is not here: every one of these
 * works without it. What the actions do is tested beside them
 * (`routes/(auth)/__tests__`).
 */
import { type ComponentProps, tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const { here, navigating, goto, navigations, submitted } = vi.hoisted(() => ({
  here: {
    url: new URL('http://of-blood-and-bones.lvh.me:3000/login'),
    route: { id: '/(auth)/login' },
    status: 200,
    form: null as unknown,
    data: {} as unknown,
  },
  goto: vi.fn(async () => {}),
  /** A page is on its way, unless a test says that none is. */
  navigating: { to: {} as object | null },
  navigations: [] as ((move: unknown) => unknown)[],
  submitted: { by: null as null | ((sent: unknown) => unknown) },
}));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({ page: here, navigating }));
vi.mock('$app/navigation', async () =>
  (await import('$tests/utils/kit')).navigation({
    goto,
    onNavigate: (run: (move: unknown) => unknown) => navigations.push(run),
  })
);
vi.mock('$app/forms', () => ({
  enhance: (_: HTMLFormElement, submit: (sent: unknown) => unknown) => {
    submitted.by = submit;
  },
}));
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
vi.mock('../land/after-paint', () => ({ oncePainted: () => () => {} }));
vi.mock('../move/while-it-stands', () => ({ drawMoves: () => () => {} }));

import * as remote from '$lib/remote/auth.remote';
import type {
  FakeRemoteForm,
  FakeRemoteFormOptions,
} from '$tests/utils/fake-remote-form.svelte';
import Page from './__fixtures__/InShell.test.svelte';

const forms = remote as unknown as Record<
  'forgotPasswordForm' | 'resetPasswordForm' | 'resendVerificationEmailForm',
  FakeRemoteForm
>;
const answers = (
  which: keyof typeof forms,
  respond: FakeRemoteFormOptions['respond']
) => forms[which].__reset({ respond });

const ORG = { id: 'o', slug: 'of-blood-and-bones', name: 'MARROW' };
let shown: ReturnType<typeof mount> | null = null;
let root: HTMLElement;
async function show(
  which: ComponentProps<typeof Page>['which'],
  props: Record<string, unknown> = {}
) {
  here.data = props.data ?? {};
  root = document.createElement('div');
  document.body.appendChild(root);
  shown = mount(Page, { target: root, props: { org: ORG, which, props } });
  flushSync();
  await tick();
  flushSync();
}
beforeEach(() => {
  here.status = 200;
  here.url = new URL('http://of-blood-and-bones.lvh.me:3000/login');
  navigations.length = 0;
  submitted.by = null;
  goto.mockClear();
  for (const form of Object.values(forms)) {
    form.__reset({ respond: () => ({ result: { success: true } }) });
  }
});
function leave() {
  if (shown) unmount(shown);
  shown = null;
  root?.remove();
}
afterEach(() => {
  leave();
  vi.useRealTimers();
});

const one = <T extends HTMLElement>(query: string) =>
  root.querySelector<T>(query);
const words = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const field = (name: string) => one<HTMLInputElement>(`input[name="${name}"]`);
const write = (name: string, value: string) => {
  const input = field(name);
  if (input) input.value = value;
  input?.dispatchEvent(new Event('input', { bubbles: true }));
};
async function send() {
  one('form')?.dispatchEvent(
    new Event('submit', { bubbles: true, cancelable: true })
  );
  await vi.waitFor(() =>
    expect(Object.values(forms).every((form) => form.pending === 0)).toBe(true)
  );
  await tick();
  flushSync();
}
/** “Go straight in”. */
const way = () => one<HTMLAnchorElement>('.jn-on a');
const ground = () => one('.org-layout')?.dataset.joining;
const SIGN_IN = { data: { redirect: null }, form: null };

describe('sign in', () => {
  it('has its two fields by name, and sends them on to For you or back where they were', async () => {
    await show('SignIn', SIGN_IN);
    expect(words(one('h1'))).toBe(m.drawn_joining_in_h());
    expect(one<HTMLFormElement>('form')?.method).toBe('post');
    expect(field('email')?.autocomplete).toBe('username');
    expect(field('password')?.autocomplete).toBe('current-password');
    expect(field('redirect')?.value).toBe('/');
    leave();
    await show('SignIn', { ...SIGN_IN, data: { redirect: '/content/moon' } });
    expect(field('redirect')?.value).toBe('/content/moon');
    expect(one('.jn-turn a')?.getAttribute('href')).toBe(
      '/register?redirect=%2Fcontent%2Fmoon'
    );
  });

  it.each([
    [401, m.drawn_joining_no_pair()],
    [403, m.drawn_joining_not_confirmed()],
    [429, m.drawn_joining_many()],
    [500, m.drawn_joining_not_now()],
  ])('%i is said in the look’s own words, and what they typed stays', async (status, said) => {
    here.status = status;
    await show('SignIn', {
      ...SIGN_IN,
      form: { email: 'sam@example.com', error: 'Theirs, in English' },
    });
    expect(words(one('[role="alert"]'))).toContain(said);
    expect(root.textContent).not.toContain('Theirs, in English');
    expect(field('email')?.value).toBe('sam@example.com');
  });

  it('a wrong pair takes them to the password; a field with nothing in it says what it needs', async () => {
    here.status = 401;
    await show('SignIn', { ...SIGN_IN, form: { email: 'sam@example.com' } });
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(field('password'))
    );
    leave();
    here.status = 400;
    await show('SignIn', {
      ...SIGN_IN,
      form: { email: '', errors: { email: 'Invalid email address' } },
    });
    const email = field('email');
    expect(email?.getAttribute('aria-invalid')).toBe('true');
    expect(
      words(
        document.getElementById(email?.getAttribute('aria-describedby') ?? '')
      )
    ).toBe(m.drawn_joining_no_email());
    expect(one('[role="alert"]')).toBeNull();
    await vi.waitFor(() => expect(document.activeElement).toBe(email));
  });

  it('a line that drops says so over the form, and the page stays', async () => {
    await show('SignIn', SIGN_IN);
    const update = vi.fn();
    const answer = submitted.by?.({ cancel: vi.fn() }) as (
      r: unknown
    ) => Promise<void>;
    await answer({
      result: { type: 'error', error: new Error('gone') },
      update,
    });
    flushSync();
    expect(words(one('[role="alert"]'))).toBe(m.offline_could_not_reach());
    expect(update).not.toHaveBeenCalled();
  });

  it('the bar’s own way to sign in keeps where they came from, and says they are there', async () => {
    here.url = new URL('/login?redirect=%2Fcontent%2Fmoon', here.url);
    await show('SignIn', SIGN_IN);
    const way = [...root.querySelectorAll('.vb nav a')].find(
      (a) => words(a) === m.drawn_visit_sign_in()
    );
    expect(way?.getAttribute('href')).toBe('/login?redirect=%2Fcontent%2Fmoon');
    expect(way?.getAttribute('aria-current')).toBe('page');
    leave();
    here.url = new URL('/register', here.url);
    await show('Join', SIGN_IN);
    expect(
      [...root.querySelectorAll('.vf a')]
        .find((a) => words(a) === m.drawn_visit_sign_in())
        ?.getAttribute('href')
    ).toBe('/login?redirect=%2F');
  });

  it('the password can be shown, and hidden again', async () => {
    await show('SignIn', SIGN_IN);
    const see = one<HTMLButtonElement>('.jn-see');
    see?.click();
    flushSync();
    expect(field('password')?.type).toBe('text');
    expect(see?.getAttribute('aria-label')).toBe(
      m.drawn_joining_hide_password()
    );
    see?.click();
    flushSync();
    expect(field('password')?.type).toBe('password');
  });

  it('with no water, they go in as soon as the page is there', async () => {
    await show('SignIn', SIGN_IN);
    const answer = submitted.by?.({ cancel: vi.fn() }) as (
      r: unknown
    ) => Promise<void>;
    const update = vi.fn(async () => {});
    await answer({
      result: { type: 'redirect', status: 303, location: '/' },
      update,
    });
    expect(update).toHaveBeenCalledOnce();
    await navigations[0]?.({ type: 'goto' });
    expect(ground()).toBe('night');
  });
});

describe('join', () => {
  it('asks for the password once, says its rule, and keeps the page they came from', async () => {
    await show('Join', { data: { redirect: '/content/moon' }, form: null });
    expect(root.querySelectorAll('input[type="password"]')).toHaveLength(1);
    expect(root.textContent).toContain(m.drawn_joining_rule());
    expect(field('redirect')?.value).toBe('/content/moon');
    expect(one('.jn-turn a')?.getAttribute('href')).toBe(
      '/login?redirect=%2Fcontent%2Fmoon'
    );
  });

  it('refused, it never says that somebody is here already', async () => {
    const said = [];
    for (const status of [409, 422, 400]) {
      here.status = status;
      await show('Join', {
        data: { redirect: null },
        form: {
          name: 'Sam',
          email: 'sam@example.com',
          error: 'User already exists. Use another email.',
        },
      });
      said.push(words(one('[role="alert"]')));
      expect(field('name')?.value).toBe('Sam');
      leave();
    }
    expect(new Set(said).size).toBe(1);
    expect(said[0]).toContain(m.drawn_joining_refused());
    expect(said[0]).not.toMatch(/exist/i);
  });
});

describe('check your email, and the link in it', () => {
  const email = 'sam@example.com';
  it('says where it went, and can send it again without asking for it', async () => {
    await show('Check', {
      data: { status: 'pending', email, redirect: '/content/moon' },
    });
    expect(words(one('.jn-lead'))).toBe(m.drawn_joining_check_join({ email }));
    expect(field('email')?.type).toBe('hidden');
    expect(field('redirect')?.value).toBe('/content/moon');
  });

  it('sent again, it says so for every address alike', async () => {
    await show('Check', {
      data: { status: 'pending', email, redirect: '/content/moon' },
    });
    await send();
    expect(forms.resendVerificationEmailForm.submissions).toEqual([
      { email, redirect: '/content/moon' },
    ]);
    expect(words(one('.jn-sent'))).toBe(m.drawn_joining_sent_again());
  });

  it('a line that drops says so there, and it can be sent again', async () => {
    answers('resendVerificationEmailForm', () => {
      throw new Error('gone');
    });
    await show('Check', { data: { status: 'pending', email, redirect: null } });
    await send();
    expect(words(one('[role="alert"]'))).toBe(m.offline_could_not_reach());
    expect(forms.resendVerificationEmailForm.errorPages).toBe(0);
    expect(one('form')).not.toBeNull();
  });

  it('with no address known it asks for one', async () => {
    await show('Check', {
      data: { status: 'pending', email: null, redirect: null },
    });
    expect(words(one('.jn-lead'))).toBe(m.drawn_joining_check_join_plain());
    expect(field('email')?.type).toBe('email');
  });

  it.each([
    ['expired', m.drawn_joining_old_h()],
    ['failed', m.drawn_joining_later_h()],
  ])('a link that is %s says which it was', async (why, said) => {
    await show('Check', {
      data: { status: 'error', why, email, redirect: null },
    });
    expect(words(one('h1'))).toBe(said);
    expect(field('email')?.value).toBe(email);
  });

  it('opened again by somebody signed out, it is confirmed, and they sign in', async () => {
    await show('Check', {
      data: {
        status: 'success',
        next: '/login',
        signedIn: false,
        followed: null,
      },
    });
    expect(words(one('h1'))).toBe(m.drawn_joining_confirmed_h());
    expect(one('.jn-acts a')?.getAttribute('href')).toBe('/login');
    expect(goto).not.toHaveBeenCalled();
  });

  it('opened the first time, the next page is asked for at once and held until they have read it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await show('Check', {
      data: {
        status: 'success',
        next: '/content/moon',
        signedIn: true,
        followed: true,
      },
    });
    expect(goto).toHaveBeenCalledExactlyOnceWith('/content/moon', {
      invalidateAll: true,
    });
    expect(words(one('.jn-lead'))).toBe(m.drawn_you_follow({ org: 'MARROW' }));
    const through = vi.fn();
    void Promise.resolve(navigations[0]?.({ type: 'goto' })).then(through);
    await vi.advanceTimersByTimeAsync(2400);
    expect(ground()).toBe('night');
    // The water never came: it is day all the same.
    await vi.advanceTimersByTimeAsync(200);
    flushSync();
    expect(ground()).toBe('day');
    expect(through).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000);
    expect(through).toHaveBeenCalledOnce();
  });

  it('the way on is there from the first moment, in their hands, and says where they are', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await show('Check', {
      data: {
        status: 'success',
        next: '/content/moon',
        signedIn: true,
        followed: true,
      },
    });
    // Nothing has begun: the water is still being read.
    expect(ground()).toBe('night');
    expect(way()?.getAttribute('href')).toBe('/content/moon');
    expect(document.activeElement).toBe(way());
    expect(words(way())).toBe(m.drawn_joining_straight());
    const more = way()?.getAttribute('aria-describedby') ?? '';
    expect(words(document.getElementById(more))).toBe(
      m.drawn_joining_arrived_h()
    );
    // It is not one of the words that fade, and nothing takes it from them.
    expect(way()?.closest('.jn, [hidden], [inert], [aria-hidden]')).toBeNull();
    await vi.advanceTimersByTimeAsync(2600);
    flushSync();
    expect(ground()).toBe('day');
    expect(document.activeElement).toBe(way());
  });

  it('nobody who still has to sign in is shown a way on', async () => {
    for (const data of [
      { status: 'success', next: '/login', signedIn: false, followed: null },
      { status: 'pending', email, redirect: null },
    ]) {
      await show('Check', { data });
      expect(way()).toBeNull();
      leave();
    }
  });

  /** Who offers signing in or joining, round the page itself. */
  async function offers() {
    one<HTMLButtonElement>('.vb .dr-burger')?.click();
    flushSync();
    await tick();
    const has = (where: string, word: string) =>
      [...document.querySelectorAll(`${where} a`)].some((a) =>
        words(a).startsWith(word)
      );
    expect(has('.dr-menu', m.sidebar_explore()), 'the Menu is open').toBe(true);
    return {
      bar: has('.vb nav', m.drawn_visit_sign_in()),
      menu: has('.dr-menu', m.drawn_visit_sign_in()),
      foot: has('.vf', m.drawn_visit_sign_in()),
      join: has('.dr-menu', m.drawn_visit_join()),
    };
  }

  it('told that they are in, nothing round it offers signing in or joining', async () => {
    await show('Check', {
      data: { status: 'success', next: '/', signedIn: true, followed: true },
    });
    expect(await offers()).toEqual({
      bar: false,
      menu: false,
      foot: false,
      join: false,
    });
  });

  it.each([
    ['too old', { status: 'error', why: 'expired', email, redirect: null }],
    ['not answered', { status: 'error', why: 'failed', email, redirect: null }],
    [
      'opened again, signed out',
      { status: 'success', next: '/login', signedIn: false, followed: null },
    ],
  ])('a link %s: they still need to sign in, and can', async (_, data) => {
    await show('Check', { data });
    expect(await offers()).toEqual({
      bar: true,
      menu: true,
      foot: true,
      join: true,
    });
  });

  it('“Go straight in” lets the next page through, and Back is never held', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const data = {
      status: 'success',
      next: '/',
      signedIn: true,
      followed: false,
    };
    await show('Check', { data });
    expect(words(one('.jn-lead'))).toBe(
      m.drawn_joining_arrived_not({ org: 'MARROW' })
    );
    const through = vi.fn();
    void Promise.resolve(navigations[0]?.({ type: 'goto' })).then(through);
    way()?.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(through).toHaveBeenCalledOnce();
    leave();
    navigations.length = 0;
    await show('Check', { data });
    const back = vi.fn();
    void Promise.resolve(navigations[0]?.({ type: 'popstate' })).then(back);
    await vi.advanceTimersByTimeAsync(0);
    expect(back).toHaveBeenCalledOnce();
  });
});

describe('with no line, once they are in', () => {
  afterEach(() => {
    navigating.to = {};
  });

  it('“Go straight in” goes again, for the page that never came', async () => {
    const data = {
      status: 'success',
      next: '/',
      signedIn: true,
      followed: false,
    };
    await show('Check', { data });
    /** Whether the link was left to go by itself. */
    const goes = () => {
      const press = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
      });
      let prevented = false;
      const seen = (event: Event) => {
        prevented = event.defaultPrevented;
        event.preventDefault();
      };
      window.addEventListener('click', seen, { once: true });
      way()?.dispatchEvent(press);
      return !prevented;
    };
    expect(goes()).toBe(false);
    navigating.to = null;
    expect(goes()).toBe(true);
  });
});

describe('a new password', () => {
  it('a link with nothing in it is no use, and has another sent', async () => {
    await show('Fresh');
    expect(words(one('h1'))).toBe(m.drawn_joining_old_h());
    expect(one('.jn-acts a')?.getAttribute('href')).toBe('/forgot-password');
  });

  it('posts the link’s own word and one password, which can be shown', async () => {
    here.url = new URL('/reset-password?token=abc', here.url);
    await show('Fresh');
    const fresh = field('_password');
    expect(fresh?.autocomplete).toBe('new-password');
    if (fresh) fresh.value = 'a-new-one-1';
    const form = one('form') as HTMLFormElement;
    expect([...new FormData(form)]).toEqual([
      ['token', 'abc'],
      ['_password', 'a-new-one-1'],
    ]);
    (one('.jn-see') as HTMLButtonElement).click();
    flushSync();
    expect(fresh?.type).toBe('text');
  });

  it('says what a password needs, where one was refused', async () => {
    answers('resetPasswordForm', () => ({
      result: undefined,
      issues: { _password: [{ message: 'At least 8' }] },
    }));
    here.url = new URL('/reset-password?token=abc', here.url);
    await show('Fresh');
    await send();
    expect(field('_password')?.getAttribute('aria-invalid')).toBe('true');
    expect(words(document.getElementById('_password-under'))).toBe(
      m.drawn_joining_rule()
    );
  });

  it('a link that is too old has another sent; any other refusal keeps the form', async () => {
    here.url = new URL('/reset-password?token=abc', here.url);
    for (const [error, title] of [
      ['Invalid token', m.drawn_joining_old_h()],
      ['Reset failed', m.drawn_joining_fresh_h()],
    ]) {
      answers('resetPasswordForm', () => ({
        result: { success: false, error },
      }));
      await show('Fresh');
      await send();
      expect(words(one('h1'))).toBe(title);
      expect(words(one('[role="alert"]'))).not.toContain(error);
      leave();
    }
  });

  it('is set, and then they sign in with it', async () => {
    here.url = new URL('/reset-password?token=abc', here.url);
    await show('Fresh');
    await send();
    expect(words(one('h1'))).toBe(m.drawn_joining_set_h());
    expect(one('.jn-acts a')?.getAttribute('href')).toBe('/login');
  });
});

describe('forgotten', () => {
  it('asks for the address', async () => {
    await show('Forgotten');
    expect(words(one('h1'))).toBe(m.drawn_joining_forgotten());
    expect(field('email')).not.toBeNull();
  });

  it('has one answer for every address, says it back, and can be asked again', async () => {
    await show('Forgotten');
    write('email', 'sam@example.com');
    await send();
    expect(words(one('h1'))).toBe(m.drawn_joining_check_h());
    expect(words(one('.jn-lead'))).toBe(
      m.drawn_joining_check_forgotten({ email: 'sam@example.com' })
    );
    one<HTMLButtonElement>('.jn-acts button')?.click();
    flushSync();
    expect(field('email')?.value).toBe('sam@example.com');
  });

  it('an address that is none is said under its field', async () => {
    answers('forgotPasswordForm', () => ({
      result: undefined,
      issues: { email: [{ message: 'Please enter a valid email address' }] },
    }));
    await show('Forgotten');
    write('email', 'sam');
    await send();
    expect(words(document.getElementById('email-under'))).toBe(
      m.drawn_joining_no_email()
    );
    expect(field('email')?.value).toBe('sam');
  });
});
