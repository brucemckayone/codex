import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const app = vi.hoisted(() => ({
  page: { state: {} as { frame?: string } },
  landed: null as ((navigation: { type: string }) => void) | null,
  up: false,
}));
vi.mock('$app/state', () => ({ page: app.page }));
vi.mock('$app/navigation', () => ({
  afterNavigate: (fn: (navigation: { type: string }) => void) => {
    app.landed = fn;
  },
  replaceState: (url: string, state: { frame?: string }) => {
    // As Kit does: refused until its router is up, which is after "enter".
    if (!app.up) throw new Error('before router is initialized');
    history.replaceState({ 'sveltekit:states': state }, '', url);
    app.page.state = state;
  },
}));

import Harness from './AtHarness.test.svelte';
import { soughtNow } from './at';

const at = (address: string) => history.replaceState(null, '', address);
const here = () => location.pathname + location.search + location.hash;
let mounted: ReturnType<typeof mount> | null = null;
function draw() {
  const open = vi.fn();
  mounted = mount(Harness, { target: document.body, props: { open } });
  flushSync();
  // Kit, as the first page is drawn: it says so, and then its router is up.
  app.landed?.({ type: 'enter' });
  app.up = true;
  return open;
}

beforeEach(() => {
  vi.useFakeTimers();
  at('/');
  soughtNow();
  app.page.state = {};
  app.up = false;
});
afterEach(async () => {
  if (mounted) await unmount(mounted);
  mounted = null;
  vi.useRealTimers();
});

describe('a page entered at the address of a search', () => {
  it('opens Search with it, and keeps an address of its own', () => {
    at('/explore?kind=video#search=smoke');
    const open = draw();
    vi.runAllTimers();
    expect(open).toHaveBeenCalledOnce();
    expect(here()).toBe('/explore?kind=video');
    expect(soughtNow()).toBe('#search=smoke');
    // Once: opened again from its button, it begins afresh.
    expect(soughtNow()).toBe('');
  });

  it('opens it after a move to such an address', () => {
    const open = draw();
    vi.runAllTimers();
    expect(open).not.toHaveBeenCalled();
    at('/watch#search=bone');
    app.landed?.({ type: 'link' });
    expect(open).toHaveBeenCalledOnce();
  });

  it('opens nothing at any other address, and leaves its mark alone', () => {
    at('/explore#comments');
    const open = draw();
    vi.runAllTimers();
    expect(open).not.toHaveBeenCalled();
    expect(location.hash).toBe('#comments');
  });

  it('loaded again with Search open, opens it on the step it is on', () => {
    const steps = history.length;
    for (const address of ['/explore#search=smoke', '/explore']) {
      history.replaceState(
        { 'sveltekit:states': { frame: 'search' } },
        '',
        address
      );
      app.page.state = {};
      const open = draw();
      vi.runAllTimers();
      expect(open).toHaveBeenCalledOnce();
      // Search's own step says so again: nothing more is put on top of it.
      expect(app.page.state).toEqual({ frame: 'search' });
      expect(here()).toBe(address);
      expect(soughtNow()).toBe(address.includes('#') ? '#search=smoke' : '');
      void unmount(mounted!);
      mounted = null;
    }
    expect(history.length).toBe(steps);
  });

  it('loaded again with its filter up, leaves that to go first', () => {
    history.replaceState(
      { 'sveltekit:states': { frame: 'search', raised: 1 } },
      '',
      '/explore'
    );
    const open = draw();
    vi.runAllTimers();
    expect(open).not.toHaveBeenCalled();
    expect(app.page.state).toEqual({});
  });

  it('is not for Back: the step it lands on opens what was open', () => {
    const open = draw();
    vi.runAllTimers();
    at('/explore#search=smoke');
    app.landed?.({ type: 'popstate' });
    expect(open).not.toHaveBeenCalled();
    app.page.state = { frame: 'search' };
    app.landed?.({ type: 'link' });
    expect(open).not.toHaveBeenCalled();
    expect(location.hash).toBe('#search=smoke');
  });
});
