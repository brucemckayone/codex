/**
 * A page of a space that failed. A space with a look draws it, with what came
 * with the look; every other space has today's, as it was. What it says goes
 * by the status, and the load's own message is never shown in the look.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const state = vi.hoisted(() => ({
  page: {
    status: 404,
    error: { message: 'Course not found' } as { message: string } | null,
    url: new URL('http://of-blood-and-bones.lvh.me:3000/content/gone?from=x'),
    params: { slug: 'of-blood-and-bones' } as Record<string, string>,
    data: {} as Record<string, unknown>,
  },
  /** What the screen does once a move has ended here. */
  arrived: [] as ((move: { type: string }) => void)[],
}));
vi.mock('$app/state', () => ({ page: state.page }));
vi.mock('$app/navigation', () => ({
  afterNavigate: (then: (move: { type: string }) => void) =>
    state.arrived.push(then),
}));
vi.mock('$app/environment', () => ({ browser: true }));

import Lost from '$lib/look/drawn/parts/Lost.svelte';
import SpaceError from './SpaceError.svelte';

let component: ReturnType<typeof mount> | null = null;
let connected = true;
Object.defineProperty(navigator, 'onLine', {
  configurable: true,
  get: () => connected,
});

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  connected = true;
  state.arrived = [];
  state.page.params = { slug: 'of-blood-and-bones' };
});

function open(status: number, data: Record<string, unknown> = {}) {
  state.page.status = status;
  state.page.data = {
    org: { name: 'Of Blood and Bones' },
    user: null,
    look: { fonts: '', sheets: [], Lost },
    ...data,
  };
  component = mount(SpaceError, { target: document.body });
  flushSync();
}
const clean = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const title = () => clean(document.querySelector('h1'));
const links = () =>
  [...document.querySelectorAll('a')].map((a) => [
    clean(a),
    a.getAttribute('href'),
  ]);
const HOME = ['Go to Of Blood and Bones', '/'];
const HERE = '/content/gone?from=x';
const SAM = { user: { id: 'u1' } };

describe('a page that failed, in a space with a look', () => {
  test.each([
    404, 410, 400,
  ])('%i: nothing is here, and the way to the space', (status) => {
    open(status);
    expect(title()).toBe('There is nothing here.');
    expect(document.title).toBe('There is nothing here. | Of Blood and Bones');
    expect(links()).toEqual([HOME]);
    expect(clean(document.body)).not.toContain('Course not found');
  });

  test.each([
    401, 403,
  ])('%i, signed out: sign in, and come back here', (status) => {
    open(status);
    expect(title()).toBe('Sign in to see this.');
    expect(links()[0]).toEqual([
      'Sign in',
      `/login?redirect=${encodeURIComponent(HERE)}`,
    ]);
  });

  test('403, signed in: it is not open to them, and nobody asks them to sign in', () => {
    open(403, SAM);
    expect(title()).toBe('This is not open to you.');
    expect(links()).toEqual([HOME]);
  });

  test.each([
    [503, 'This could not be read just now.'],
    [500, 'Something broke.'],
  ])('%i: %s Try again is this same page, read whole', (status, say) => {
    open(status);
    expect(title()).toBe(say);
    const again = document.querySelector('a');
    expect(again?.getAttribute('href')).toBe(HERE);
    expect(again?.hasAttribute('data-sveltekit-reload')).toBe(true);
    expect(links()[1]).toEqual(HOME);
  });

  test('no connection: it says so, and a press with none still leaves this page standing', () => {
    connected = false;
    open(500);
    expect(title()).toBe('The line is down.');
    expect(links()).toEqual([]);
    document.querySelector('button')?.click();
    flushSync();
    expect(clean(document.body)).toContain('Still not connected.');
  });

  test('an answer that came is the answer, connected or not', () => {
    connected = false;
    open(404);
    expect(title()).toBe('There is nothing here.');
  });
});

it('a portal that is not there, to a visitor: its own page has the typeface alone, and the frame it brought for this is drawn', () => {
  open(404, { look: { fonts: '', lost: { fonts: '', sheets: [], Lost } } });
  expect(title()).toBe('There is nothing here.');
  expect(document.title).toBe('There is nothing here. | Of Blood and Bones');
  expect(links()).toEqual([HOME]);
});

describe('everywhere else', () => {
  test.each([
    ['no look', { look: null }],
    [
      'a look of a page that is the whole window by itself',
      { look: { fonts: '' } },
    ],
  ])("%s: today's page, with its own words", (_, data) => {
    open(404, data);
    expect(clean(document.querySelector('.org-error-page h2'))).toBe(
      m.org_error_not_found()
    );
    expect(document.querySelector('.ow')).toBeNull();
    expect(document.title).toMatch(/ \| Of Blood and Bones$/);
  });
});

// The server's hook leads an old address of a portal on, and only a whole load
// comes by there.
describe('a portal that is not at this address', () => {
  const reload = vi.fn();
  beforeEach(() => {
    reload.mockReset();
    vi.stubGlobal('location', { ...location, reload });
  });
  afterEach(() => vi.unstubAllGlobals());

  function come(type: string, status = 404, params = { journeySlug: 'old' }) {
    state.page.params = { slug: 'of-blood-and-bones', ...params };
    open(status);
    for (const then of state.arrived) then({ type });
  }

  test.each([
    'link',
    'goto',
    'popstate',
  ])('reached by a move inside the app (%s), is loaded whole', (type) => {
    come(type);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test('is never loaded a second time: a whole load is not a move inside the app', () => {
    come('enter');
    expect(reload).not.toHaveBeenCalled();
  });

  test('is left alone with no connection', () => {
    connected = false;
    come('link');
    expect(reload).not.toHaveBeenCalled();
  });

  test('no other page, and no other failure, is loaded again', () => {
    come('link', 404, {} as { journeySlug: string });
    if (component) unmount(component);
    come('link', 500);
    if (component) unmount(component);
    come('link', 403);
    expect(reload).not.toHaveBeenCalled();
  });
});
