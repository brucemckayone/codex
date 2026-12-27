/**
 * "The gathering" while it is open, with its real drawing. There is no layout
 * here, so a few sizes stand in for it: what is asked is that every portal can
 * be drawn at all, in every state it can be in, and that nothing is left
 * behind.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PORTALS,
  type PortalState,
} from '$lib/portals/sales/__fixtures__/portals';
import type { SalesInput } from '$lib/portals/sales/chapters';
import { portalDocumentOf } from '$lib/portals/sales/document';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import { MARROW } from '../brand';
import type { DrawnPageProps } from '../props';
import Gathering from './Gathering.svelte';

const STATES = Object.keys(PORTALS) as PortalState[];
let asked: FrameRequestCallback[] = [];
let still = false;
let top = 0;
let width = 1440;
/** How far each part of the page begins below the one before it. */
let apart = 0;
let page: ReturnType<typeof mount> | null = null;

/** Every element is a block of this size, one unit of the drawing is one pixel, and the page can be scrolled. */
function box(this: Element): DOMRect {
  const high = this.matches('h1') ? (width < 760 ? 400 : 570) : 90;
  const part = this.closest('[data-part]');
  const before =
    part && apart
      ? [...document.querySelectorAll('[data-part]')].indexOf(part)
      : 0;
  const at = this.matches('.dp-gathering') ? -top : 400 + before * apart - top;
  return new DOMRect(60, at, 300, high);
}
// A page is walked here from its top to its end, frame by frame: a second or two, and many times that on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

beforeEach(() => {
  asked = [];
  still = false;
  top = 0;
  width = 1440;
  apart = 0;
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) =>
    asked.push(frame)
  );
  vi.stubGlobal('cancelAnimationFrame', () => {
    asked = [];
  });
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') ? still : width < 760,
    addEventListener() {},
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  vi.stubGlobal('scrollBy', vi.fn());
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: new Promise(() => {}) },
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(box);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(90);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(300);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(
    () => width
  );
  // Nothing can be painted here, only drawn.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
});
afterEach(() => {
  if (page) unmount(page);
  page = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function open(input: SalesInput): DrawnPageProps {
  const props: DrawnPageProps = $state({
    doc: portalDocumentOf(input),
    brand: MARROW,
    signedIn: false,
    links: { home: '/', signIn: '/', you: '/', portals: '/', checkout: '/c' },
    guideImage: null,
    film: null,
  });
  page = mount(Gathering, { target: document.body, props });
  flushSync();
  return props;
}
/** Lets every frame come that is asked for, until none is. */
function rest(): number {
  let count = 0;
  for (; asked.length && count < 900; count++) {
    const now = asked;
    asked = [];
    for (const frame of now) frame(performance.now());
  }
  expect(asked).toHaveLength(0);
  return count;
}
const root = () => document.querySelector<HTMLElement>('.dp-gathering');
const paths = () =>
  [...document.querySelectorAll('.art g path')].map(
    (path) => path.getAttribute('d') ?? ''
  );
/** What could not be worked out. A line with no beginning is one: it is simply not seen. */
const broken = () => [
  ...paths().filter((path) => !/^M-?\d/.test(path)),
  ...[
    ...paths(),
    ...[...document.querySelectorAll('.art [offset], .art [x1]')].map(
      (el) => el.outerHTML
    ),
    ...[...document.querySelectorAll('[style]')].map(
      (el) => el.getAttribute('style') ?? ''
    ),
  ].filter((text) => /NaN|undefined|Infinity/.test(text)),
];
/** Where each block of words was put. */
const places = () =>
  [
    ...document.querySelectorAll<HTMLElement>(
      '.whole, .band, .stage, .low, .fall, .head, .say, .pr'
    ),
  ].map((el) => {
    const { top, left, width, height } = el.style;
    return [el.className, top, left, width, height].join(' ');
  });

const EMPTY_STAGE: SalesInput = {
  ...PORTALS.full,
  stages: PORTALS.full.stages.map((stage) => ({ ...stage, practices: [] })),
};
const LENGTHS = [1, 2, 3, 5, 9, 12].map((n): [string, SalesInput] => [
  `${n} stages`,
  {
    ...PORTALS.many,
    stages: Array.from({ length: n }, (_, i) => ({
      ...PORTALS.many.stages[i % PORTALS.many.stages.length],
      id: `s${i}`,
      sortOrder: i,
    })),
  },
]);

describe.each([1440, 390])('on a page %i wide', (wide) => {
  it.each<[string, SalesInput]>([
    ...STATES.map((state): [string, SalesInput] => [state, PORTALS[state]]),
    ...LENGTHS,
    ['stages with nothing in them', EMPTY_STAGE],
  ])('draws a portal from its top to its end: %s', (_, input) => {
    width = wide;
    open(input);
    const { length } = input.stages;
    expect(root()?.hasAttribute('data-placed')).toBe(length > 0);
    for (const y of [0, 300, 900, 4000]) {
      top = y;
      dispatchEvent(new Event('scroll'));
      rest();
      expect(broken()).toEqual([]);
    }
    if (length) expect(paths().length).toBeGreaterThan(length);
    else expect(paths()).toEqual([]);
  });
});

it('draws nothing more once everything is where it belongs', () => {
  open(PORTALS.full);
  rest();
  dispatchEvent(new Event('scroll'));
  expect(rest()).toBeLessThan(3);
});

it('has everything there at once when less motion is asked for', () => {
  still = true;
  open(PORTALS.full);
  const before = paths();
  top = 2000;
  dispatchEvent(new Event('scroll'));
  expect(rest()).toBeLessThan(3);
  expect(paths()).toEqual(before);
});

it('has the bar in the colours of the night while it is night, with less motion too', () => {
  apart = 1600;
  const down = () => {
    open(PORTALS.full);
    const bar = document.querySelector('.dock');
    const seen: boolean[] = [];
    for (top = 0; top < 14_000; top += 400) {
      dispatchEvent(new Event('scroll'));
      rest();
      seen.push(!!bar?.classList.contains('night'));
    }
    if (page) unmount(page);
    page = null;
    top = 0;
    return seen;
  };
  const moving = down();
  still = true;
  const calm = down();
  expect(moving.filter(Boolean).length).toBeGreaterThan(2);
  // Only at the turn itself may they differ: there the light is on its way, or there already.
  const differ = calm.filter((night, i) => night !== moving[i]);
  expect(differ.length).toBeLessThan(3);
});

it('places a stage that is told anew as if it had never been anything else', () => {
  const portal = Object.fromEntries(LENGTHS);
  const props = open(portal['9 stages']);
  rest();
  props.doc = portalDocumentOf(portal['5 stages']);
  flushSync();
  rest();
  const told = places();
  if (page) unmount(page);
  open(portal['5 stages']);
  rest();
  expect(told).toEqual(places());
  expect(told.length).toBeGreaterThan(10);
});

it('takes its drawing away when the portal has no stages any more', () => {
  const props = open(PORTALS.many);
  rest();
  expect(paths().length).toBeGreaterThan(0);
  expect(document.querySelectorAll('#start .over').length).toBeGreaterThan(1);
  props.doc = portalDocumentOf(PORTALS.empty);
  flushSync();
  expect(root()?.hasAttribute('data-placed')).toBe(false);
  expect(
    document.querySelectorAll('.over, [id^="gathering-over"]')
  ).toHaveLength(0);
  expect(paths()).toEqual([]);
  expect(asked).toHaveLength(0);
});

it('opens the rest of a long stage in one press, and shuts it in the next', () => {
  open(PORTALS.many);
  rest();
  const more = document.querySelector('details');
  const summary = more?.querySelector('summary');
  expect(more?.open).toBe(false);
  summary?.click();
  expect(more?.open).toBe(true);
  rest();
  expect(broken()).toEqual([]);
  summary?.click();
  expect(more?.open).toBe(false);
});
