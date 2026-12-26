/**
 * @vitest-environment jsdom
 *
 * Where something stands is asked once the page has been laid out, never while
 * it is still being put together.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onScrollFrame } from './on-scroll-frame';
import { onceLaidOut } from './once-laid-out';

let watching: Set<() => void>;
const layOut = () => {
  for (const then of [...watching]) then();
};
beforeEach(() => {
  watching = new Set();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly then: () => void) {}
      observe() {
        watching.add(this.then);
      }
      disconnect() {
        watching.delete(this.then);
      }
    }
  );
});
afterEach(() => vi.unstubAllGlobals());

it('calls back after the layout, and once', () => {
  const then = vi.fn();
  onceLaidOut(then);
  expect(then).not.toHaveBeenCalled();
  layOut();
  layOut();
  expect(then).toHaveBeenCalledOnce();
});

it('can be called off before', () => {
  const then = vi.fn();
  onceLaidOut(then)();
  layOut();
  expect(then).not.toHaveBeenCalled();
});

it('a reader of the scroll reads now, or waits for the layout when it is asked to', () => {
  const now = vi.fn();
  const later = vi.fn();
  const stops = [
    onScrollFrame(now),
    onScrollFrame(later, { laidOut: true }),
    onScrollFrame(later, { laidOut: true }),
  ];
  expect(now).toHaveBeenCalledOnce();
  expect(later).not.toHaveBeenCalled();
  stops[2]?.();
  layOut();
  expect(later).toHaveBeenCalledOnce();
  for (const stop of stops) stop();
});
