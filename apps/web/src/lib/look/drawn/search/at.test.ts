import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const app = vi.hoisted(() => ({
  page: { state: {} as { frame?: string } },
  landed: null as ((navigation: { type: string }) => void) | null,
}));
vi.mock('$app/state', () => ({ page: app.page }));
vi.mock('$app/navigation', () => ({
  afterNavigate: (fn: (navigation: { type: string }) => void) => {
    app.landed = fn;
  },
  replaceState: (url: string) => history.replaceState(null, '', url),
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
  return open;
}

beforeEach(() => {
  vi.useFakeTimers();
  at('/');
  soughtNow();
  app.page.state = {};
});
afterEach(async () => {
  if (mounted) await unmount(mounted);
  mounted = null;
  vi.useRealTimers();
});

describe('a page entered at the address of a search', () => {
  it('opens Search with it, and keeps an address of its own', () => {
    at('/explore?kind=video#search=smoke');
    // Drawn after Kit has said that the page was entered: nobody tells it.
    const open = draw();
    vi.runAllTimers();
    expect(open).toHaveBeenCalledOnce();
    expect(here()).toBe('/explore?kind=video');
    expect(soughtNow()).toBe('#search=smoke');
    // Once: opened again from its button, it begins afresh.
    expect(soughtNow()).toBe('');
  });

  it('opens it once, when it is told as well', () => {
    at('/explore#search=smoke');
    const open = draw();
    app.landed?.({ type: 'enter' });
    vi.runAllTimers();
    expect(open).toHaveBeenCalledOnce();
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
