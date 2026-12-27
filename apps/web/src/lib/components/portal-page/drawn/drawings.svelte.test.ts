/**
 * Touch and the gathering with their real drawing, on a canvas that takes
 * everything (`__fixtures__/canvas.ts`): from top to end, with the graphics
 * card and without. What it looks like is asked in a browser; here, that it
 * is painted at all, with its photographs, and with no broken number. The
 * other pages ask the same in their own tests, where they have a layout.
 */
import type { Component } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PORTALS } from '$lib/portals/sales/__fixtures__/portals';
import { portalDocumentOf } from '$lib/portals/sales/document';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import { askFor } from './__fixtures__/ask';
import { bringCanvas, type Painted } from './__fixtures__/canvas';
import { watcher } from './__fixtures__/watcher';
import { MARROW } from './brand';
import Gathering from './gathering/Gathering.svelte';
import type { DrawnPageProps } from './props';
import Touch from './touch/Touch.svelte';

/** Whether it paints with the graphics card. The gathering draws lines, and only its photographs on a canvas. */
const PAGES: [string, Component<DrawnPageProps>, boolean][] = [
  ['touch', Touch, true],
  ['gathering', Gathering, false],
];
/** Each part of a page is this tall. */
const PART = 1300;
let asked: FrameRequestCallback[] = [];
let top = 0;
let width = 1440;
let clock = 0;
let page: ReturnType<typeof mount> | null = null;

const root = () => document.querySelector('.dp');
const parts = () => [...document.querySelectorAll('.dp [data-part]')];
/** One part under the other; what is in a part begins a little lower than what is before it. */
function box(this: Element): DOMRect {
  if (this === root())
    return new DOMRect(0, -top, width, PART * parts().length);
  const part = this.closest('[data-part]');
  const at = part ? parts().indexOf(part) * PART : 0;
  if (this === part) return new DOMRect(0, at - top, width, PART);
  const place = part ? [...part.querySelectorAll('*')].indexOf(this) : 0;
  return new DOMRect(60, at + 40 + 9 * place - top, 300, 80);
}
beforeEach(() => {
  // What every drawn page stands in (`SalesPage.svelte`).
  document.body.className = 'dp';
  asked = [];
  top = 0;
  clock = 1000;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) =>
    asked.push(frame)
  );
  vi.stubGlobal('cancelAnimationFrame', () => {
    asked = [];
  });
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: /max-width/.test(query) && width < 700,
    addEventListener() {},
  }));
  vi.stubGlobal('ResizeObserver', watcher());
  vi.stubGlobal('innerHeight', 844);
  // jsdom says nothing for a size that no sheet has set.
  vi.stubGlobal('getComputedStyle', () => ({
    fontSize: '16px',
    lineHeight: '20px',
    getPropertyValue: () => '',
  }));
  vi.stubGlobal('scrollBy', (by: ScrollToOptions) => {
    top += by.top ?? 0;
  });
  vi.stubGlobal('scrollTo', (to: ScrollToOptions) => {
    top = to.top ?? 0;
  });
  // A fade is over as soon as anybody waits for it.
  vi.spyOn(Element.prototype, 'animate').mockImplementation(
    () =>
      ({
        cancel() {},
        set onfinish(over: () => void) {
          over();
        },
      }) as unknown as Animation
  );
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    get: () => top,
  });
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve(), load: async () => [] },
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(box);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return Math.round(this.getBoundingClientRect().height);
    }
  );
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(300);
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(
    () => PART * parts().length
  );
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(
    () => width
  );
  Range.prototype.getClientRects = () =>
    [new DOMRect(60, 100 - top, 300, 40)] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () =>
    new DOMRect(60, 100 - top, 300, 40);
});
afterEach(() => {
  if (page) unmount(page);
  page = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function open(Page: Component<DrawnPageProps>): void {
  const doc = portalDocumentOf(PORTALS.full);
  const props: DrawnPageProps = {
    doc: {
      ...doc,
      stages: doc.stages.map((stage, i) => ({ ...stage, image: `/${i}.jpg` })),
    },
    brand: MARROW,
    signedIn: false,
    links: { home: '/', signIn: '/', you: '/', portals: '/', checkout: '/c' },
    guideImage: '/guide.jpg',
    film: null,
  };
  page = mount(Page, { target: document.body, props });
  flushSync();
}
/** Lets the next frames come, and whatever was waited for between them. */
async function on(frames: number): Promise<void> {
  for (let i = 0; i < frames; i++) {
    const now = asked;
    asked = [];
    clock += 40;
    for (const frame of now) frame(clock);
    vi.advanceTimersByTime(40);
    for (let k = 0; k < 6; k++) await Promise.resolve();
  }
}
async function walk(seen: Painted): Promise<Painted> {
  await on(30);
  const end = PART * parts().length - innerHeight;
  // It is a page of many parts, or nothing below is walked at all.
  expect(end).toBeGreaterThan(5 * PART);
  for (let y = 0; y <= end; y += 420) {
    top = y;
    dispatchEvent(new Event('scroll'));
    await on(5);
  }
  return seen;
}

describe.each(PAGES)('%s', (_, Page, card) => {
  it.each(
    [1440, 390].flatMap((wide) =>
      (card ? [true, false] : [false]).map((webgl) => ({ wide, webgl }))
    )
  )('is painted from its top to its end, $wide wide, WebGL $webgl', async ({
    wide,
    webgl,
  }) => {
    width = wide;
    const seen = bringCanvas({ webgl });
    open(Page);
    await walk(seen);
    expect(document.querySelectorAll('.dp [data-painted]')).toHaveLength(1);
    expect([...new Set(seen.faults)]).toEqual([]);
    expect(seen.strokes).toBeGreaterThan(20);
    // Without the card, touch draws its tree and leaves the stages' photographs out.
    expect(seen.photographs).toBeGreaterThan(card && !webgl ? 0 : 1);
  });

  it('comes to a part the maker asks for, and leaves the keyboard where somebody types', async () => {
    width = 1440;
    bringCanvas({ webgl: card });
    open(Page);
    await on(30);
    const at = (part: string) =>
      parts().findIndex((el) => el.getAttribute('data-part') === part) * PART;
    for (const part of ['guide', 'stage-1']) {
      expect(askFor(part)).toEqual({ went: true, types: true });
      await on(20);
      expect(Math.abs(top - at(part))).toBeLessThan(PART / 2);
    }
  });
});
