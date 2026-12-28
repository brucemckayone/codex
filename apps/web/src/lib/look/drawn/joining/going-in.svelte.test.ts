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

const { here, navigating, navigations, submitted, told, calm, sky } =
  vi.hoisted(() => ({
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
    /** For you's sky, once it is drawn: it asks for the sun that is brought. */
    sky: { asks: null as null | ((to: unknown) => Promise<void>) },
  }));
vi.mock('../sky/horizon', () => ({
  bringTheSun: (by: (to: unknown) => Promise<void>) => {
    sky.asks = by;
    return () => {
      sky.asks = null;
    };
  },
}));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({ page: here, navigating }));
vi.mock('$app/navigation', async () =>
  (await import('$tests/utils/kit')).navigation({
    onNavigate: (run: (move: unknown) => unknown) => navigations.push(run),
  })
);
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
      lift: () => {
        told.push('lift');
        const over = document.createElement('div');
        document.body.appendChild(over);
        return {
          over,
          meet: takes('meet'),
          open: takes('open over it'),
          drop: () => {
            told.push('drop');
            over.remove();
          },
        };
      },
    };
  },
}));

import { ownMoves, takeMoves } from '$lib/motion/own-moves';
import * as m from '$paraglide/messages';
import Page from './__fixtures__/InShell.test.svelte';

let shown: ReturnType<typeof mount> | null = null;
let root: HTMLElement;
const ground = () =>
  root.querySelector<HTMLElement>('.org-layout')?.dataset.joining;

const way = () => root.querySelector<HTMLAnchorElement>('.jn-on a');

/** On a slow line: the next page is here. */
let arrives = () => {};

/** Signs in: the answer is on its way, and what the next page waits for. */
async function goIn({
  slow = false,
  to = '/content/moon',
  complete = Promise.resolve(),
} = {}) {
  const answer = submitted.by?.({ cancel: vi.fn() }) as (
    r: unknown
  ) => Promise<void>;
  const through = vi.fn();
  const arrive = () =>
    void Promise.resolve(navigations[0]?.({ type: 'goto', complete })).then(
      through
    );
  if (slow) arrives = arrive;
  await answer({
    result: { type: 'redirect', status: 303, location: to },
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
  sky.asks = null;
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

  it('“Sign in” leaves the bar and the foot by day, and not while they can be seen to move', async () => {
    const offered = () =>
      ['.vb nav a', '.vf a'].map((where) =>
        [...root.querySelectorAll(where)].some(
          (a) => a.textContent?.trim() === m.drawn_visit_sign_in()
        )
      );
    await goIn({ slow: true });
    flushSync();
    // They fade as the sun begins to rise, with all that was in them.
    expect(ground()).toBe('turning');
    expect(offered()).toEqual([true, true]);
    await pass(300);
    await pass(1330);
    expect(ground()).toBe('day');
    expect(offered()).toEqual([false, false]);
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

describe('into For you, the sun goes along', () => {
  const steps = () => told.filter((what) => !/^(words|hush)/.test(what));
  /** For you stands, under the water. */
  const forYou = () => {
    const page = document.createElement('div');
    page.className = 'fy-sky';
    document.body.appendChild(page);
    return page;
  };
  let page: HTMLElement;
  beforeEach(async () => {
    page = forYou();
    // Read before the clock is stopped: on a busy machine it takes a while.
    vi.useRealTimers();
    await Promise.all([import('./carry'), import('../sky/horizon')]);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });
  afterEach(() => page.remove());

  /** Up to where the page is let in: the words have left. */
  async function letIn(ask: Parameters<typeof goIn>[0] = {}) {
    const through = await goIn({ to: '/', ...ask });
    await pass(300);
    await pass(1330);
    await pass(700);
    expect(through).not.toHaveBeenCalled();
    await pass(301);
    return through;
  }

  it('the page is let in under the water, and the view draws back once For you says where its sun is', async () => {
    const through = await letIn();
    expect(through).toHaveBeenCalledOnce();
    expect(steps()).toEqual(['rise', 'lift']);
    const met = vi.fn();
    void sky.asks?.({}).then(met);
    expect(steps()).toEqual(['rise', 'lift', 'meet']);
    await pass(702);
    expect(met).not.toHaveBeenCalled();
    await pass(240);
    // Only once nothing stands over it does its own day go on.
    expect(met).toHaveBeenCalledOnce();
    expect(steps()).toEqual(['rise', 'lift', 'meet', 'drop']);
    expect(sky.asks).toBeNull();
  });

  it('goes on after its own page has gone', async () => {
    await letIn();
    if (shown) unmount(shown);
    shown = null;
    void sky.asks?.({});
    await pass(1000);
    expect(steps()).toEqual(['rise', 'lift', 'meet', 'drop']);
  });

  it('a press ends it at once', async () => {
    await letIn();
    void sky.asks?.({});
    await pass(50);
    window.dispatchEvent(new Event('pointerdown'));
    await pass(121);
    expect(steps()).toEqual(['rise', 'lift', 'meet', 'drop']);
  });

  it('and so does a press before the page is drawn', async () => {
    await letIn({ complete: new Promise<void>(() => {}) });
    window.dispatchEvent(new Event('keydown'));
    await pass(121);
    expect(steps()).toEqual(['rise', 'lift', 'drop']);
  });

  it('with no sky to go to, the light opens onto the page', async () => {
    page.remove();
    await letIn();
    await pass(0);
    expect(steps()).toEqual(['rise', 'lift', 'open over it']);
    await pass(702 + 240);
    expect(steps()).toEqual(['rise', 'lift', 'open over it', 'drop']);
  });

  it('a sky that never asks is not waited for longer than a moment', async () => {
    await letIn();
    await pass(1400);
    expect(steps()).toEqual(['rise', 'lift']);
    await pass(100);
    expect(steps()).toEqual(['rise', 'lift', 'open over it']);
  });

  it('a page that never gets drawn does not leave them looking at a picture', async () => {
    await letIn({ complete: new Promise<void>(() => {}) });
    await pass(4900);
    expect(steps()).toEqual(['rise', 'lift']);
    await pass(100 + 240);
    expect(steps()).toEqual(['rise', 'lift', 'drop']);
  });

  it('when they went nowhere after all, nothing is left over the page', async () => {
    const complete = Promise.reject(new Error('aborted'));
    complete.catch(() => {});
    await letIn({ complete });
    expect(steps()).toEqual(['rise', 'lift', 'drop']);
  });

  it('pressed on the way, the page is let through and nothing goes along', async () => {
    const through = await goIn({ to: '/' });
    flushSync();
    way()?.click();
    await pass(0);
    expect(through).toHaveBeenCalledOnce();
    await pass(4000);
    expect(steps()).not.toContain('lift');
  });

  it('with less movement there is nothing to take along', async () => {
    calm.asked = true;
    const through = await goIn({ to: '/' });
    await pass(0);
    expect(through).toHaveBeenCalledOnce();
    expect(steps()).toEqual([]);
    expect(sky.asks).toBeNull();
  });
});
