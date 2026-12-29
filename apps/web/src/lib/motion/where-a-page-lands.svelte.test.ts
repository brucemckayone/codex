/** Where a page lands: at its top as it is drawn, or where they were, and never against somebody who moves. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from '$tests/utils/component-test-utils.svelte';

const kit = vi.hoisted(() => ({ leave: (_: unknown) => {} }));
vi.mock('$app/navigation', async () =>
  (await import('$tests/utils/kit')).navigation({
    onNavigate: (told: (move: unknown) => void) => {
      kit.leave = told;
    },
  })
);
const { landsInItsPlace, untilItIsThere } = await import(
  './where-a-page-lands.svelte'
);

const root = document.documentElement;
const at = (path: string) => new URL(path, 'http://marrow.lvh.me:3000');
/** The page in the window: how tall it is, and how far down they are. */
let tall = 0;
let y = 0;
const HIGH = 800;
const went: number[] = [];
let grown: (() => void) | null = null;
/** What is watched. Only that can tell that it has grown. */
const watched = new Set<Element>();
/** The app's own frame of a page (`app.html`, a layout): `<body>` and the layout never grow. */
const FRAME =
  '<div style="display: contents"><div class="org-layout"><main></main><footer></footer></div></div>';
let url = $state.raw(at('/'));
let stop = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  [tall, y, grown] = [5000, 0, null];
  went.length = 0;
  url = at('/');
  document.body.innerHTML = FRAME;
  watched.clear();
  root.style.scrollBehavior = '';
  vi.spyOn(root, 'scrollHeight', 'get').mockImplementation(() => tall);
  vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => y);
  vi.stubGlobal('scrollTo', ({ top, behavior }: ScrollToOptions) => {
    // Eased, somebody would see it move.
    expect(behavior).toBe('instant');
    y = Math.min(top ?? 0, tall - HIGH);
    went.push(y);
  });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(told: () => void) {
        grown = told;
      }
      observe(part: Element) {
        watched.add(part);
      }
      disconnect() {
        watched.clear();
        grown = null;
      }
    }
  );
  stop = $effect.root(() => landsInItsPlace(() => url));
  flushSync();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const grow = (to: number) => {
  tall = to;
  // It is `<main>` that grows, and nobody hears of it who watches another.
  const main = document.querySelector('main');
  if (main && watched.has(main)) grown?.();
};
/** A link on the page is pressed: the press, as Kit hands it on. */
function press(says: Record<string, string> = {}, around = false): Event {
  const box = document.createElement('p');
  const link = document.createElement('a');
  link.innerHTML = '<b>there</b>';
  for (const [name, value] of Object.entries(says))
    (around ? box : link).setAttribute(name, value);
  box.appendChild(link);
  document.body.appendChild(box);
  let event = new Event('none');
  addEventListener(
    'click',
    (click) => {
      event = click;
    },
    { once: true }
  );
  link.firstElementChild?.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true })
  );
  return event;
}
/** The next page is in, and then it is drawn. */
function goes(path: string, move: object, before = () => {}) {
  kit.leave({ to: { url: at(path), scroll: null }, ...move });
  expect(went).toEqual([]);
  before();
  url = at(path);
  flushSync();
}
const back = (path: string, place: number | null) =>
  goes(path, {
    type: 'popstate',
    to: { url: at(path), scroll: place === null ? null : { x: 0, y: place } },
  });

describe('a new page', () => {
  it('is at its top as it is drawn, and the old one is left where it is until then', () => {
    y = 2300;
    goes('/library', { type: 'link', event: press() }, () =>
      expect(y).toBe(2300)
    );
    expect(went).toEqual([0]);
  });

  it('is asked for once: what the page does after that is its own', () => {
    goes('/library', { type: 'link', event: press() });
    url = at('/library?part=saved');
    flushSync();
    expect(went).toEqual([0]);
    expect(grown).toBeNull();
  });

  it.each([
    ['the link says that it stays', '', false],
    ['what stands round the link says so', 'true', true],
  ])('stays where they are when %s', (_, value, around) => {
    y = 1200;
    const event = press({ 'data-sveltekit-noscroll': value }, around);
    goes('/films', { type: 'link', event });
    expect(went).toEqual([]);
  });

  it('goes by what the link said as it was pressed: the press may change it', () => {
    const event = press({ 'data-sveltekit-noscroll': '' });
    for (const link of document.querySelectorAll('a'))
      link.removeAttribute('data-sveltekit-noscroll');
    goes('/films', { type: 'link', event });
    expect(went).toEqual([]);
  });

  it.each([
    ['a part of it', '/pricing#price', 'link'],
    ['a `goto`, which may have asked to stay', '/library', 'goto'],
    ['a form', '/library', 'form'],
  ])('is Kit’s to place for %s', (_, path, type) => {
    goes(path, { type, event: type === 'link' ? press() : undefined });
    expect(went).toEqual([]);
  });
});

describe('Back', () => {
  it('is where they were, as the page is drawn', () => {
    back('/explore', 1603);
    expect(went).toEqual([1603]);
  });

  it('gets there when the page has grown to it, and is not asked again', () => {
    tall = 1726;
    back('/content/prayer', 1588);
    expect(y).toBe(926);
    grow(2104);
    expect(y).toBe(1304);
    grow(2432);
    expect(y).toBe(1588);
    const asked = went.length;
    grow(2600);
    expect(went).toHaveLength(asked);
  });

  it('listens to the page itself and not to the body, which stays as high as the window', () => {
    back('/explore', 1603);
    expect([...watched]).toContain(document.querySelector('main'));
    expect([...watched]).not.toContain(document.body);
  });

  it('listens to the next page when that brings a layout of its own', () => {
    tall = 1726;
    back('/login', 1588);
    document.body.innerHTML = FRAME;
    // The one that went is heard as it goes.
    grown?.();
    grow(2432);
    expect(y).toBe(1588);
  });

  it('is there again when the page gives way for a moment', () => {
    back('/pricing', 4000);
    // The browser itself takes them up with the foot of the page.
    y = 3600;
    grow(4400);
    grow(5000);
    expect(y).toBe(4000);
  });

  it('is there when something came in over it, and the browser went along with that', () => {
    tall = 2000;
    back('/above', 1700);
    y = 2100;
    grow(2900);
    expect(y).toBe(1700);
  });

  it.each([
    'touchstart',
    'wheel',
    'keydown',
    'pointerdown',
  ])('leaves them alone from their first %s', (name) => {
    tall = 1726;
    back('/content/prayer', 1588);
    dispatchEvent(new Event(name));
    y = 300;
    grow(2432);
    expect(y).toBe(300);
    expect(grown).toBeNull();
  });

  it('and when the bar at the side is dragged, which says nothing', () => {
    tall = 1726;
    back('/content/prayer', 1588);
    // Its own scroll is heard too, and is no one's.
    dispatchEvent(new Event('scroll'));
    expect(grown).not.toBeNull();
    y = 300;
    dispatchEvent(new Event('scroll'));
    expect(grown).toBeNull();
  });

  it('ends after two seconds, and at the next move', () => {
    tall = 1726;
    back('/content/prayer', 1588);
    vi.advanceTimersByTime(1999);
    expect(grown).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(grown).toBeNull();

    untilItIsThere({ x: 0, y: 1588 })();
    expect(grown).toBeNull();
    went.length = 0;
    back('/content/prayer', 1588);
    expect(grown).not.toBeNull();
    kit.leave({ type: 'goto', to: { url: at('/you'), scroll: null } });
    expect(grown).toBeNull();
  });

  it('to a page whose place nobody kept is Kit’s', () => {
    back('/explore', null);
    expect(went).toEqual([]);
  });
});

describe('the root', () => {
  it('does not glide from a move until the next press: nobody chose the link that is under the pointer now', () => {
    goes('/journeys/stillness', { type: 'link', event: press() });
    expect(root.style.scrollBehavior).toBe('auto');
    // The page growing under it, or a pointer that only lies there, is no press.
    dispatchEvent(new Event('pointermove'));
    dispatchEvent(new Event('scroll'));
    expect(root.style.scrollBehavior).toBe('auto');
    dispatchEvent(new Event('pointerdown'));
    expect(root.style.scrollBehavior).toBe('');
  });

  it('glides again for the keyboard, and one move after another leaves nothing behind', () => {
    goes('/one', { type: 'link', event: press() });
    went.length = 0;
    goes('/two', { type: 'link', event: press() });
    dispatchEvent(new Event('keydown'));
    expect(root.style.scrollBehavior).toBe('');
    dispatchEvent(new Event('keydown'));
    expect(root.style.scrollBehavior).toBe('');
  });
});
