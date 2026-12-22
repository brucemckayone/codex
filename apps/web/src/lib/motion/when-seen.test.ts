import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { whenSeen } from './when-seen';

/** jsdom has no layout, so the test says what is on screen. */
let onScreen: (el: Element) => void;
const observed = new Set<Element>();
const stopped = vi.fn();

beforeEach(() => {
  observed.clear();
  stopped.mockClear();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(tell: (entries: unknown[]) => void) {
        onScreen = (target) => {
          if (observed.has(target)) tell([{ target, isIntersecting: true }]);
        };
      }
      observe = (el: Element) => observed.add(el);
      unobserve = (el: Element) => observed.delete(el);
      disconnect = stopped;
    }
  );
  document.body.innerHTML =
    '<main><section class="sec" id="a"></section></main>';
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const main = () => document.querySelector('main') as HTMLElement;
const byId = (id: string) => document.getElementById(id) as HTMLElement;
const landed = () => new Promise((done) => setTimeout(done));

describe('whenSeen', () => {
  test('a section is seen once, when it comes on screen', () => {
    const see = vi.fn();
    whenSeen(main(), '.sec', see);
    expect(see).not.toHaveBeenCalled();
    onScreen(byId('a'));
    onScreen(byId('a'));
    expect(see).toHaveBeenCalledTimes(1);
    expect(see).toHaveBeenCalledWith(byId('a'));
  });

  test('a section that lands late, inside another element, is seen too', async () => {
    const see = vi.fn();
    const stop = whenSeen(main(), '.sec', see);
    main().insertAdjacentHTML('beforeend', '<div class="awaits"></div>');
    await landed();
    const wrapper = main().querySelector('.awaits') as HTMLElement;
    wrapper.innerHTML = '<section class="sec" id="late"></section>';
    await landed();
    onScreen(byId('late'));
    expect(see).toHaveBeenCalledWith(byId('late'));
    stop();
    expect(stopped).toHaveBeenCalled();
  });

  test('nothing is watched once it is stopped', async () => {
    const see = vi.fn();
    whenSeen(main(), '.sec', see)();
    main().insertAdjacentHTML(
      'beforeend',
      '<section class="sec" id="after"></section>'
    );
    await landed();
    expect(observed.has(byId('after'))).toBe(false);
  });
});
