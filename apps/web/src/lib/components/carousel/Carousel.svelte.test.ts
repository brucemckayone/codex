/**
 * The Carousel reads its track's scroll sizes once the track is laid out, not
 * as it mounts (Codex-4mxee.10.18 step 9): read in onMount, the read forced
 * the layout of the page around every carousel as it was drawn. A
 * ResizeObserver's first call comes after the frame's layout, so the same read
 * there forces nothing. jsdom lays nothing out, so the observer is a stand-in
 * the test calls, and the sizes are given.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Harness from './__fixtures__/CarouselHarness.test.svelte';

let laidOut: (() => void) | null = null;
const sizes: Record<string, PropertyDescriptor | undefined> = {};
let reads = 0;

beforeEach(() => {
  laidOut = null;
  reads = 0;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        laidOut = callback;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  // The track's sizes as a laid-out row: 900 wide, 300 shown, at its start.
  const given: Record<string, number> = {
    scrollWidth: 900,
    clientWidth: 300,
    scrollLeft: 0,
  };
  for (const [name, value] of Object.entries(given)) {
    sizes[name] = Object.getOwnPropertyDescriptor(Element.prototype, name);
    Object.defineProperty(Element.prototype, name, {
      configurable: true,
      get() {
        if (name === 'scrollWidth') reads++;
        return value;
      },
    });
  }
});

afterEach(() => {
  for (const [name, descriptor] of Object.entries(sizes)) {
    if (descriptor) Object.defineProperty(Element.prototype, name, descriptor);
    else Reflect.deleteProperty(Element.prototype, name);
  }
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it("reads the track's scroll sizes after its layout, never as it mounts", () => {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const app = mount(Harness, { target });
  flushSync();
  expect(reads).toBe(0);

  laidOut?.();
  flushSync();
  expect(reads).toBe(1);
  // At the start of a row wider than its window: only the right arrow.
  expect(
    target.querySelector('.carousel__arrow--left')?.hasAttribute('hidden')
  ).toBe(true);
  expect(
    target.querySelector('.carousel__arrow--right')?.hasAttribute('hidden')
  ).toBe(false);
  unmount(app);
});
