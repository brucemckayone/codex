/** The size somebody has given their text: watched in one place for every drawing that needs it. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushSync } from '$tests/utils/component-test-utils.svelte';

type Tell = (entries: { contentRect: { width: number } }[]) => void;
let tell: Tell[] = [];
beforeEach(() => {
  tell = [];
  vi.resetModules();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(then: Tell) {
        tell.push(then);
      }
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

it('is known from one thing a rem wide, however many ask, and follows a change', async () => {
  const { textSize, watchTextSize } = await import('./text-size.svelte');
  const asked = vi.spyOn(window, 'getComputedStyle');
  for (let i = 0; i < 3; i++) watchTextSize();
  expect(document.querySelectorAll('i[aria-hidden]')).toHaveLength(1);
  expect(tell).toHaveLength(1);
  expect(textSize()).toBe(1);
  const wide = (width: number) => {
    tell[0]?.([{ contentRect: { width } }]);
    flushSync();
    return textSize();
  };
  expect(wide(32)).toBe(2);
  // Smaller than ordinary asks for no less room.
  expect(wide(12)).toBe(1);
  expect(asked).not.toHaveBeenCalled();
});
