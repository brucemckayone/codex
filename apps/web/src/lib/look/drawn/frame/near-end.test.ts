// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nearEnd } from './near-end';

let seen: (entries: { isIntersecting: boolean }[]) => void;
const observe = vi.fn();
const disconnect = vi.fn();
beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(see: typeof seen) {
        seen = see;
      }
      observe = observe;
      disconnect = disconnect;
    }
  );
  document.body.innerHTML = '<div class="org-layout"><i></i></div>';
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
const layout = () => document.querySelector('.org-layout') as HTMLElement;
const mark = () => document.querySelector('i') as HTMLElement;

describe('the land at the end of a page', () => {
  it('is asked for only once its end is near, and then for good', () => {
    nearEnd(mark());
    seen([{ isIntersecting: false }]);
    expect(layout().hasAttribute('data-near')).toBe(false);
    seen([{ isIntersecting: true }]);
    expect(layout().hasAttribute('data-near')).toBe(true);
    expect(disconnect).toHaveBeenCalledTimes(1);
    // The next page's frame has nothing left to watch.
    nearEnd(mark());
    expect(observe).toHaveBeenCalledTimes(1);
  });

  it('is watched no longer when the frame goes', () => {
    nearEnd(mark())?.();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
