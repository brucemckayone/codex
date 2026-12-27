/**
 * @vitest-environment jsdom
 *
 * On a phone a card's picture goes from the card into the sheet that rises,
 * lets go when it is not wanted, and leaves nothing behind. Where things stand
 * is written on them (`data-box`). How it looks is seen in a browser.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { peekState } from '$lib/piece/peek-state.svelte';
import { intoSheet } from './into-sheet';

const less = vi.hoisted(() => ({ movement: false }));
vi.mock('$lib/motion/view-transition', () => ({
  reducedMotion: () => less.movement,
}));

interface Ran {
  el: Element;
  frames: Keyframe[];
  finish: () => void;
}
let ran: Ran[] = [];
let laidOut: (() => void)[] = [];
let stop = () => {};
const HIGH = 500;
const root = document.documentElement;

beforeEach(() => {
  ran = [];
  laidOut = [];
  less.movement = false;
  vi.stubGlobal('innerWidth', 390);
  vi.stubGlobal('innerHeight', 800);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(then: () => void) {
        laidOut.push(then);
      }
      observe() {}
      disconnect() {}
    }
  );
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const [x, y, w, h] = (this.getAttribute('data-box') ?? '0 0 0 0')
        .split(' ')
        .map(Number);
      return new DOMRect(x, y, w, h);
    }
  );
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(
    9
  );
  Element.prototype.animate = function (this: Element, frames) {
    let finish = () => {};
    const finished = new Promise<void>((done) => {
      finish = done;
    });
    ran.push({ el: this, frames: frames as Keyframe[], finish });
    return { finished } as unknown as Animation;
  };
  document.body.innerHTML = `<div class="org-layout">
    <article><span class="ink-edge" data-travels="picture:piece/one" data-box="20 100 260 160"><img src="/one.webp" alt=""></span>
    <a href="/content/one" data-peek>One</a></article></div>`;
  stop = intoSheet();
});
afterEach(() => {
  stop();
  peekState.open = null;
  root.removeAttribute('data-peek-open');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const settled = () => new Promise((done) => setTimeout(done));
const layer = () => document.querySelector('.dr-landing');
const sheet = () =>
  document.querySelector<HTMLElement>('[data-piece-peek]') as HTMLElement;
/** The sheet is there, still below the screen, with the card's picture at its top. */
async function press() {
  const from = document.querySelector<HTMLElement>('article a');
  peekState.open = {
    href: '/content/one',
    data: null,
    from,
    card: { image: '/one.webp', title: 'One' },
  };
  document
    .querySelector('.org-layout')
    ?.insertAdjacentHTML(
      'beforeend',
      `<div data-piece-peek data-snap="closed" data-box="0 800 390 800" style="--pc-peek: ${HIGH}px"><div class="in"><div class="piece-peek-wait__pic" data-box="0 800 390 220"><img src="/one.webp" alt=""></div></div></div>`
    );
  root.setAttribute('data-peek-open', '');
  await settled();
}
/** Its page has come in, with its picture there or somewhere else. */
async function pageComes(box: string | null) {
  const inside = sheet().querySelector('.in') as HTMLElement;
  inside.innerHTML = box
    ? `<div data-travels="picture:piece/one" data-box="${box}"></div>`
    : '<h1>One</h1>';
  await settled();
  for (const then of laidOut) then();
}

it('goes from the card to where the sheet will have it, before the sheet is up', async () => {
  await press();
  const [flight] = ran;
  expect(flight.el.querySelector('img')?.getAttribute('src')).toContain('one');
  // The layer stands 300 down, where the sheet will. The two have one middle,
  // and what is over is cut away.
  const [begins, lands] = flight.frames;
  expect(begins.transform).toBe('translate(20.00px,-193.33px) scale(0.6667)');
  expect(lands.transform).toBe('translate(0.00px,0.00px) scale(1.0000)');
  expect((flight.el as HTMLElement).style.width).toBe('390px');
  // The sheet's own waits for it, and is there as it lands.
  expect(sheet().hasAttribute('data-landing')).toBe(true);
  flight.finish();
  await settled();
  expect(sheet().hasAttribute('data-landing')).toBe(false);
  ran[1].finish();
  await settled();
  expect(layer()).toBeNull();
});

it('goes along when the sheet will stand higher', async () => {
  await press();
  sheet().style.setProperty('--pc-peek', '560px');
  await settled();
  expect((layer() as HTMLElement).style.getPropertyValue('--pc-peek')).toBe(
    '560px'
  );
  expect(ran).toHaveLength(1);
});

it('goes on when the page that comes has its picture there', async () => {
  await press();
  await pageComes('0 802 390 220');
  expect(sheet().hasAttribute('data-landing')).toBe(true);
});

it.each([
  ['has it somewhere else', '0 1100 390 220'],
  ['has none', null],
])('lets go when the page that comes %s', async (_which, box) => {
  await press();
  await pageComes(box);
  expect(sheet().hasAttribute('data-landing')).toBe(false);
});

it('lets go as the sheet is touched, pulled up or put away', async () => {
  await press();
  sheet().dispatchEvent(new Event('pointerdown'));
  expect(sheet().hasAttribute('data-landing')).toBe(false);

  root.removeAttribute('data-peek-open');
  sheet().remove();
  await press();
  sheet().dataset.snap = 'full';
  await settled();
  expect(sheet().hasAttribute('data-landing')).toBe(false);

  root.removeAttribute('data-peek-open');
  await settled();
  expect(layer()).toBeNull();
});

it('is not drawn with less movement, nor from a card that is not in sight', async () => {
  less.movement = true;
  await press();
  expect(layer()).toBeNull();

  less.movement = false;
  root.removeAttribute('data-peek-open');
  sheet().remove();
  document
    .querySelector('article .ink-edge')
    ?.setAttribute('data-box', '20 -900 260 160');
  await press();
  expect(layer()).toBeNull();
  expect(ran).toHaveLength(0);
});
