/**
 * Going in with the water there: what it is told, in what order, and how long
 * the next page is held. The water itself is a stand-in that answers when a
 * rise or an opening would be over; how it looks is seen in a browser.
 */
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const { here, navigating, navigations, submitted, told, calm } = vi.hoisted(
  () => ({
    here: {
      url: new URL('http://of-blood-and-bones.lvh.me:3000/login'),
      route: { id: '/(auth)/login' },
      status: 200,
      form: null,
      data: {},
    },
    /** A page is on its way, unless a test says that none is. */
    navigating: { to: {} as object | null },
    navigations: [] as ((move: unknown) => unknown)[],
    submitted: { by: null as null | ((sent: unknown) => unknown) },
    told: [] as string[],
    calm: { asked: false },
  })
);
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({ page: here, navigating }));
vi.mock('$app/navigation', () => ({
  goto: vi.fn(),
  afterNavigate: vi.fn(),
  onNavigate: (run: (move: unknown) => unknown) => navigations.push(run),
}));
vi.mock('$app/forms', () => ({
  enhance: (_: HTMLFormElement, submit: (sent: unknown) => unknown) => {
    submitted.by = submit;
  },
}));
vi.mock('$lib/motion/view-transition', () => ({
  reducedMotion: () => calm.asked,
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
vi.mock('../land/after-paint', () => ({
  oncePainted: (begin: (gone: AbortSignal) => unknown) => {
    void begin(new AbortController().signal);
    return () => {};
  },
}));
vi.mock('../move/while-it-stands', () => ({ drawMoves: () => () => {} }));
vi.mock('./lake', () => ({
  startLake: (_: HTMLElement, ondrawn: () => void) => {
    const say =
      (what: string) =>
      (...with_: unknown[]) => {
        told.push(
          [what, ...with_.filter((v) => typeof v === 'number')].join(' ')
        );
      };
    const takes = (what: string) => (ms: number) =>
      new Promise<void>((done) => {
        told.push(what);
        setTimeout(done, ms);
      });
    queueMicrotask(ondrawn);
    return {
      hush: say('hush'),
      words: say('words'),
      light: () => {},
      cover: () => {},
      at: () => {},
      typed: () => {},
      touched: () => {},
      back: say('back'),
      wake: () => {},
      stop: () => {},
      rise: takes('rise'),
      open: takes('open'),
    };
  },
}));

import { ownMoves, takeMoves } from '$lib/motion/own-moves';
import Page from './__fixtures__/InShell.test.svelte';

let shown: ReturnType<typeof mount> | null = null;
let root: HTMLElement;
const ground = () =>
  root.querySelector<HTMLElement>('.org-layout')?.dataset.joining;

const way = () => root.querySelector<HTMLAnchorElement>('.jn-on a');

/** On a slow line: the next page is here. */
let arrives = () => {};

/** Signs in: the answer is on its way, and what the next page waits for. */
async function goIn({ slow = false } = {}) {
  const answer = submitted.by?.({ cancel: vi.fn() }) as (
    r: unknown
  ) => Promise<void>;
  const through = vi.fn();
  const arrive = () =>
    void Promise.resolve(navigations[0]?.({ type: 'goto' })).then(through);
  if (slow) arrives = arrive;
  await answer({
    result: { type: 'redirect', status: 303, location: '/content/moon' },
    update: async () => {
      if (!slow) arrive();
    },
  });
  return through;
}
async function pass(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
  flushSync();
}

beforeEach(async () => {
  navigations.length = 0;
  told.length = 0;
  calm.asked = false;
  root = document.createElement('div');
  document.body.appendChild(root);
  shown = mount(Page, {
    target: root,
    props: {
      org: { id: 'o', slug: 'of-blood-and-bones', name: 'MARROW' } as never,
      which: 'SignIn',
      props: { data: { redirect: null }, form: null },
    },
  });
  flushSync();
  // The water is read in a turn of its own.
  await vi.waitFor(
    () => expect(root.querySelector('[data-lake]')).not.toBeNull(),
    // Read for the first time on a busy machine, it takes more than a second.
    { timeout: 20_000 }
  );
  await tick();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  told.length = 0;
});
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  root.remove();
  vi.useRealTimers();
});

describe('going in, with the sun', () => {
  it('the words leave, the sun rises, they are told, and only then is the page let through', async () => {
    const through = await goIn();
    flushSync();
    expect(ground()).toBe('turning');
    await pass(300);
    await pass(1330);
    expect(ground()).toBe('day');
    expect(way()?.getAttribute('href')).toBe('/content/moon');
    expect(through).not.toHaveBeenCalled();
    await pass(1400);
    expect(through).toHaveBeenCalledOnce();
    expect(told.filter((what) => what !== 'words')).toEqual([
      'hush 0',
      'rise',
      'hush 1',
      'hush 0',
      'open',
    ]);
  });

  it('as the light opens it is still day, and it is “You are in” that leaves, not the form come back', async () => {
    const layout = () => root.querySelector('.org-layout');
    await goIn();
    await pass(300);
    await pass(1330);
    expect(layout()?.hasAttribute('data-opens')).toBe(false);
    const said = root
      .querySelector('.jn-on')
      ?.parentElement?.querySelector(':scope > .jn h1');
    expect(said).toBeTruthy();
    await pass(700);
    expect(told).toContain('open');
    expect(layout()?.hasAttribute('data-opens')).toBe(true);
    expect(ground()).toBe('day');
    expect(said?.isConnected).toBe(true);
    expect(root.querySelector('form')?.closest('[hidden]')).not.toBeNull();
  });

  it('the way on is in their hands from the press until the page is there', async () => {
    expect(way()).toBeNull();
    const through = await goIn();
    flushSync();
    const first = way();
    expect(document.activeElement).toBe(first);
    for (const ms of [300, 1330, 700]) {
      await pass(ms);
      expect(document.activeElement).toBe(first);
      expect(first?.closest('.jn, [hidden]')).toBeNull();
    }
    expect(through).not.toHaveBeenCalled();
  });

  it('pressed, the page is let through at once, and if it is not here the wait is said', async () => {
    const through = await goIn();
    flushSync();
    way()?.click();
    await pass(0);
    expect(through).toHaveBeenCalledOnce();
    expect(root.querySelector('.org-layout > div[hidden]')).toBeNull();
  });

  it('while there are no words the water is told of none', async () => {
    await goIn();
    flushSync();
    await pass(1000);
    expect(told).toEqual(['hush 0', 'rise']);
  });

  it('on a slow line “You are in” stands until the page is there, and only then does the light open', async () => {
    const through = await goIn({ slow: true });
    await pass(300);
    await pass(1330);
    await pass(9000);
    expect(ground()).toBe('day');
    expect(told).not.toContain('open');
    // The wait is said, as any is, and the way on is still in their hands.
    expect(root.querySelector('.org-layout > div[hidden]')).toBeNull();
    expect(document.activeElement).toBe(way());
    arrives();
    await pass(0);
    expect(told).toContain('open');
    await pass(800);
    expect(through).toHaveBeenCalledOnce();
  });

  it('takes three seconds and no more, however slow the water is', async () => {
    const through = await goIn();
    await pass(3000);
    expect(through).toHaveBeenCalledOnce();
  });

  it('neither bar tells of the wait while the sun does, and nothing else pictures the move', async () => {
    const holder = () =>
      root.querySelector<HTMLElement>('.org-layout > div[hidden]');
    expect(holder()).toBeNull();
    await goIn();
    flushSync();
    expect(holder()).not.toBeNull();
    expect(ownMoves()?.({} as never)).toEqual({});
    await pass(3100);
    // It is up, and the page is still not here: now the wait is said.
    expect(holder()).toBeNull();
  });

  it('takes the move back from whoever asked for the moves while the sun came up', async () => {
    await goIn({ slow: true });
    // The look's own, read after they were in.
    const later = takeMoves(() => null);
    arrives();
    expect(ownMoves()?.({} as never)).toEqual({});
    if (shown) unmount(shown);
    shown = null;
    later();
    expect(ownMoves()).toBeNull();
  });

  it('with less movement they are let through at once', async () => {
    calm.asked = true;
    const through = await goIn();
    await pass(0);
    expect(through).toHaveBeenCalledOnce();
    expect(told).not.toContain('rise');
    expect(ground()).toBe('night');
  });
});
