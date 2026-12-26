/**
 * Out of the Menu by a link: its step is taken back before the page they
 * chose goes on top, so no Back does nothing, and a part of the page they are
 * on is gone to once the Menu holds that page no longer.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const kit = vi.hoisted(() => ({
  page: { state: {} as { frame?: string } },
  told: [] as string[],
}));
vi.mock('$app/state', () => ({ page: kit.page }));
vi.mock('$app/navigation', () => ({
  goto: vi.fn((href: string, how: { replaceState: boolean }) => {
    kit.told.push(
      `goes to ${new URL(href).pathname}${new URL(href).hash}${how.replaceState ? ', in its place' : ''}`
    );
  }),
}));

import { outOfMenu } from './out-of-menu';

/** What the browser does with a press nobody took. */
let followed: boolean;
let left: boolean;
function press(href: string, init: MouseEventInit = {}, shut = () => {}) {
  const link = document.createElement('a');
  link.href = href;
  document.body.appendChild(link);
  link.addEventListener(
    'click',
    (event) => {
      left = outOfMenu(event, {
        shut: () => {
          kit.told.push('shuts');
          shut();
        },
        onleave: () => kit.told.push('leaves its step'),
      });
    },
    true
  );
  link.addEventListener('click', (event) => {
    followed = !event.defaultPrevented;
    event.preventDefault();
  });
  link.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true, ...init })
  );
}
/** The browser has gone back: the Menu's step is off. */
function wentBack() {
  kit.page.state = {};
  dispatchEvent(new PopStateEvent('popstate'));
}

beforeEach(() => {
  vi.useFakeTimers();
  kit.told.length = 0;
  kit.page.state = { frame: 'you' };
  history.replaceState(null, '', '/explore');
});
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('a link in the Menu', () => {
  it('goes on top of the page they are on, once the Menu’s step is off', () => {
    press('/library');
    expect(followed).toBe(false);
    expect(left).toBe(true);
    expect(kit.told).toEqual(['shuts']);
    wentBack();
    expect(kit.told).toEqual(['shuts', 'goes to /library']);
    // Heard once: neither a later Back nor the clock takes them there again.
    wentBack();
    vi.runAllTimers();
    expect(kit.told).toEqual(['shuts', 'goes to /library']);
  });

  it('that is a part of this page is gone to with the page let go', () => {
    press('/explore#portals');
    wentBack();
    expect(kit.told).toEqual(['shuts', 'goes to /explore#portals']);
  });

  it('to where they are already adds no page to come back from', () => {
    press('/explore');
    wentBack();
    expect(kit.told).toEqual(['shuts', 'goes to /explore, in its place']);
  });

  it('takes them there from a browser that never says it went back', () => {
    press('/library');
    vi.advanceTimersByTime(1599);
    expect(kit.told).toEqual(['shuts']);
    vi.advanceTimersByTime(1);
    expect(kit.told).toEqual(['shuts', 'goes to /library']);
    wentBack();
    expect(kit.told).toHaveLength(2);
  });

  it('waits for a browser that is slow to go back, and goes once', () => {
    press('/library');
    vi.advanceTimersByTime(900);
    expect(kit.told).toEqual(['shuts']);
    wentBack();
    vi.runAllTimers();
    expect(kit.told).toEqual(['shuts', 'goes to /library']);
  });

  it('waits for no Back where the Menu is no step', async () => {
    kit.page.state = {};
    press('/library');
    await vi.advanceTimersByTimeAsync(0);
    expect(kit.told).toEqual(['shuts', 'goes to /library']);
  });

  it('of another site is the browser’s, and the step is only left', () => {
    press('https://elsewhere.test/account');
    expect(followed).toBe(true);
    expect(kit.told).toEqual(['leaves its step', 'shuts']);
  });

  it('for another tab leaves everything as it is', () => {
    for (const init of [
      { metaKey: true },
      { ctrlKey: true },
      { shiftKey: true },
      { button: 1 },
    ]) {
      press('/library', init);
      expect(left).toBe(false);
      expect(followed).toBe(true);
    }
    vi.runAllTimers();
    expect(kit.told).toEqual([]);
  });
});
