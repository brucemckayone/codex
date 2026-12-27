/**
 * "One light" while it is open, with its real driver and a stand-in for the
 * paint. There is no layout here, so a plain one stands in for it: every
 * element is a line under the one before it, and an element is as tall as all
 * that is in it. What is asked is the story (day, dark, morning) for every
 * portal, and that nothing is left behind.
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
import { askFor } from '../__fixtures__/ask';
import { play } from '../__fixtures__/canvas';
import { watcher } from '../__fixtures__/watcher';
import { MARROW } from '../brand';
import type { DrawnPageProps } from '../props';
import { lightColours } from './colours';
import Light from './Light.svelte';
import type { Seen } from './view';

const paint = vi.hoisted(() => ({
  /** All that was painted with. */
  drawn: [] as unknown[],
  asked: new Set<string>(),
  sizes: [] as [number, number, number][],
  gone: 0,
}));
vi.mock('./ground', () => ({
  makeGround: () => ({
    size: (...size: [number, number, number]) => paint.sizes.push(size),
    picture: (src: string) => paint.asked.add(src),
    known: (src: string) =>
      paint.asked.has(src)
        ? { width: 1600, height: 900, lo: 0, range: 1, even: 1, since: 0 }
        : null,
    draw: (seen: unknown) => paint.drawn.push(structuredClone(seen)),
    destroy: () => paint.gone++,
  }),
}));

const STATES = Object.keys(PORTALS) as PortalState[];
const LINE = 24;
const HIGH = 800;
/** The turn is held for so long. */
const HELD = 2160;
let asked: FrameRequestCallback[] = [];
let still = false;
let top = 0;
let width = 1440;
let clock = 0;
let page: ReturnType<typeof mount> | null = null;

const root = () => document.querySelector<HTMLElement>('.dp-light');
let laid = { key: '', at: new Map<Element, readonly [number, number]>() };
/** Where every element is on the page: from, and how tall. */
function layout() {
  const own = root();
  const all = own ? [...own.querySelectorAll('*')] : [];
  const key = `${all.length} ${own?.querySelectorAll('details[open]').length}`;
  if (key === laid.key && all.every((el) => laid.at.has(el))) return laid.at;
  const at = new Map<Element, readonly [number, number]>();
  let y = 0;
  const walk = (el: Element): void => {
    const from = y;
    if (el.matches('.sky')) y += HELD;
    else y += el.matches('section, .lone') ? HIGH : LINE;
    for (const child of el.children) walk(child);
    at.set(el, [from, y - from]);
  };
  if (own) walk(own);
  laid = { key, at };
  return at;
}
function box(this: Element): DOMRect {
  const [y, high] = layout().get(this) ?? [0, LINE];
  return new DOMRect(60, y - top, this === root() ? width : 300, high);
}
// A page is walked here from its top to its end, frame by frame: a second or two, and many times that on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

beforeEach(() => {
  // What every drawn page stands in (`SalesPage.svelte`).
  document.body.className = 'dp';
  asked = [];
  still = false;
  top = 0;
  width = 1440;
  clock = 1000;
  Object.assign(paint, { drawn: [], asked: new Set(), sizes: [], gone: 0 });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) =>
    asked.push(frame)
  );
  vi.stubGlobal('cancelAnimationFrame', () => {
    asked = [];
  });
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') ? still : width < 700,
    addEventListener() {},
  }));
  vi.stubGlobal('ResizeObserver', watcher());
  vi.stubGlobal('scrollBy', (by: ScrollToOptions) => {
    top += by.top ?? 0;
    dispatchEvent(new Event('scroll'));
  });
  vi.stubGlobal('getComputedStyle', () => ({
    fontSize: '20px',
    lineHeight: '20px',
    paddingTop: '2px',
    paddingLeft: '66px',
  }));
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: new Promise(() => {}) },
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(box);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.matches('.probe') ? HIGH : (layout().get(this)?.[1] ?? HIGH);
    }
  );
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(300);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(
    () => width
  );
  Range.prototype.getClientRects = function () {
    const at = this.startContainer;
    return [
      box.call(at instanceof Element ? at : document.body),
    ] as unknown as DOMRectList;
  };
});
afterEach(() => {
  if (page) unmount(page);
  page = null;
  history.replaceState(null, '', '/');
  vi.useRealTimers();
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
  page = mount(Light, { target: document.body, props });
  flushSync();
  return props;
}
/** Lets every frame come that is asked for at once. What goes on by itself is not waited for. */
function settle(): void {
  for (let count = 0; asked.length && count < 900; count++) {
    const now = asked;
    asked = [];
    clock += 40;
    for (const frame of now) frame(clock);
  }
  expect(asked).toHaveLength(0);
  flushSync();
}
/** Lets every frame come that is asked for, now or in a moment, until none is. */
function rest(): number {
  let count = 0;
  for (; count < 3000; count++) {
    if (!asked.length) {
      if (!vi.getTimerCount()) break;
      clock += 28;
      vi.advanceTimersByTime(28);
    }
    const now = asked;
    asked = [];
    clock += 16;
    for (const frame of now) frame(clock);
  }
  expect(asked).toHaveLength(0);
  flushSync();
  return count;
}
function scrollTo(y: number): void {
  top = y;
  dispatchEvent(new Event('scroll'));
  settle();
}
const by = (query: string) => {
  const el = root()?.querySelector<HTMLElement>(query);
  if (!el) throw new Error(`There is no ${query}`);
  return el;
};
const topOf = (query: string) => layout().get(by(query))?.[0] ?? 0;
const last = () => paint.drawn[paint.drawn.length - 1] as Seen;
/** Where a number is none, in what was painted with. */
function noNumber(value: unknown, path = ''): string[] {
  if (typeof value === 'number') return Number.isFinite(value) ? [] : [path];
  if (value === undefined) return [path];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, own]) =>
    noNumber(own, `${path}.${key}`)
  );
}
const broken = () => [
  ...new Set(paint.drawn.flatMap((one) => noNumber(one))),
  ...[...document.querySelectorAll('[style]')]
    .map((el) => el.getAttribute('style') ?? '')
    .filter((text) => /NaN|undefined|Infinity/.test(text)),
];
const portalOf = (n: number): SalesInput => ({
  ...PORTALS.many,
  stages: Array.from({ length: n }, (_, i) => ({
    ...PORTALS.many.stages[i % PORTALS.many.stages.length],
    id: `s${i}`,
    sortOrder: i,
  })),
});
const EMPTY_STAGE: SalesInput = {
  ...PORTALS.full,
  stages: PORTALS.full.stages.map((stage) => ({
    ...stage,
    description: null,
    gloss: null,
    practices: [],
  })),
};

describe.each([1440, 390])('on a page %i wide', (wide) => {
  it.each<[string, SalesInput]>([
    ...STATES.map((state): [string, SalesInput] => [state, PORTALS[state]]),
    ...[1, 2, 3, 5, 9, 12].map((n): [string, SalesInput] => [
      `${n} stages`,
      portalOf(n),
    ]),
    ['stages with nothing in them', EMPTY_STAGE],
  ])('goes from day through the dark to morning: %s', (_, input) => {
    width = wide;
    open(input);
    if (!input.stages.length) {
      expect(root()?.hasAttribute('data-run')).toBe(false);
      expect(paint.drawn).toEqual([]);
      return;
    }
    settle();
    expect(root()?.hasAttribute('data-run')).toBe(true);
    // At the top the day reaches past the middle of the screen, and no morning is there.
    const middle = ({ sky }: Seen) => HIGH / 2 + (sky.fall * width) / 2;
    expect(last().sky.day).toBeGreaterThan(middle(last()));
    expect(last().lit[1]).toBe(0);
    // At the lowest point there is neither.
    scrollTo(topOf('.low') + (by('.low').matches('.soon') ? HIGH / 2 : 0));
    expect(last().lit).toEqual([0, 0]);
    expect(last().sky.chill).toBe(1);
    // And at the end it is morning, all over.
    const { length } = paint.drawn;
    for (let y = top; y < topOf('.below'); y += 300) scrollTo(y);
    scrollTo(topOf('.below'));
    expect(last().sky.morn).toBeLessThan(0);
    expect(paint.drawn.length).toBeGreaterThan(length);
    for (const seen of paint.drawn as Seen[]) {
      expect(seen.pictures.length).toBeLessThan(3);
      expect(seen.own.length).toBeLessThan(3);
    }
    expect(broken()).toEqual([]);
  });
});

it('draws nothing more once everything is where it belongs', () => {
  open(PORTALS.full);
  rest();
  dispatchEvent(new Event('scroll'));
  expect(rest()).toBeLessThan(3);
});

it('goes on getting light by itself for whoever stands still at the turn, and then rests', () => {
  open(PORTALS.full);
  rest();
  top = topOf('.rise') + 0.6 * HELD;
  dispatchEvent(new Event('scroll'));
  const before = paint.drawn.length;
  const count = rest();
  expect(count).toBeGreaterThan(200);
  const [first, end] = [paint.drawn[before] as Seen, last()];
  expect(end.sky.dawn).toBeGreaterThan(first.sky.dawn + 0.2);
});

it('has everything there at once when less motion is asked for', () => {
  still = true;
  open(PORTALS.full);
  rest();
  top = topOf('.rise') + 0.6 * HELD;
  dispatchEvent(new Event('scroll'));
  expect(rest()).toBeLessThan(3);
});

it('takes a link inside the page to its part, and the keyboard with it', () => {
  open(PORTALS.full);
  rest();
  by('.open a[href="#price"]').click();
  rest();
  expect(document.activeElement?.id).toBe('price');
  expect(top).toBe(topOf('#price'));
});

it('comes to a part the maker asks for, and leaves the keyboard where somebody types', () => {
  open(PORTALS.full);
  rest();
  expect(askFor('price')).toEqual({ went: true, types: true });
  rest();
  expect(top).toBe(topOf('#price'));
});

it('opens at the part its address names', () => {
  history.replaceState(null, '', '/#price');
  open(PORTALS.full);
  rest();
  expect(top).toBe(topOf('#price'));
});

it('keeps the bar for where it is wanted, and says which stage you are in', () => {
  open(PORTALS.full);
  rest();
  const off = () => by('.bar').hasAttribute('data-off');
  expect(off()).toBe(true);
  scrollTo(topOf('#stage-2'));
  expect(off()).toBe(false);
  expect(by('.bar [aria-current=step]').getAttribute('href')).toBe('#stage-2');
  expect(by('.full').textContent).toBe(
    by('.bar [aria-current=step]').textContent
  );
  scrollTo(topOf('#price'));
  expect(off()).toBe(true);
});

it('shuts the list of stages with Escape, or a press beside it', () => {
  open(PORTALS.full);
  rest();
  const list = by('.where') as HTMLDetailsElement;
  list.open = true;
  list.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
  );
  expect(list.open).toBe(false);
  expect(document.activeElement).toBe(by('.where summary'));
  list.open = true;
  by('.open').click();
  expect(list.open).toBe(false);
});

it('leaves no row of the overview faint when another stage is the lowest', () => {
  const props = open(portalOf(5));
  rest();
  const from = topOf('#whole');
  for (let y = from - HIGH; y < from + 2 * HIGH; y += 90) scrollTo(y);
  const deep = by('.plan .deep');
  // What waits is the whole of the lowest row, and the words of every other one.
  const wrong = () =>
    [
      ...document.querySelectorAll<HTMLElement>(
        '.plan .deep :is(.do, .count), .plan li:not(.deep) > a'
      ),
    ].filter((el) => el.style.opacity);
  expect(deep.querySelector('a')?.style.opacity).not.toBe('');
  expect(wrong()).toEqual([]);
  props.doc = portalDocumentOf(portalOf(9));
  flushSync();
  rest();
  expect(by('.plan .deep')).not.toBe(deep);
  expect(deep.isConnected).toBe(true);
  expect(wrong()).toEqual([]);
});

it('holds back what the last stage says while the light is behind it, and never in its own place', () => {
  width = 390;
  open(PORTALS.full);
  rest();
  const from = topOf('.rise');
  const said = () => Number(by('[data-beat="0"]').style.opacity);
  const coming: number[] = [];
  for (let y = from - HIGH; y < from; y += 40) {
    scrollTo(y);
    coming.push(said());
  }
  expect(Math.min(...coming)).toBe(0);
  scrollTo(from + 0.05 * HELD);
  expect(said()).toBe(1);
});

/** What a range over one of these holds is as wide as this. */
function widened(which: (el: Element) => boolean, wide: number) {
  const rects = Range.prototype.getClientRects;
  Range.prototype.getClientRects = function () {
    const all = [...rects.call(this)];
    const at = this.startContainer;
    if (at instanceof Element && which(at))
      for (const one of all) one.width = wide;
    return all as unknown as DOMRectList;
  };
}

it.each([
  'closed',
  'offSale',
] as const)('keeps the dark clear of the words where the way in would be: %s', (state) => {
  width = 390;
  open(PORTALS[state]);
  rest();
  const before = last().sky.day;
  if (page) unmount(page);
  // A sentence that reaches further than any other word of the opening.
  widened((el) => el.matches('.yet'), 900);
  open(PORTALS[state]);
  rest();
  expect(last().sky.day).toBeGreaterThan(before + 100);
});

it('says it in its own place however long it is, light behind it or not', () => {
  width = 390;
  // Lines that reach far past the edge of the morning, wherever that is.
  widened((el) => !!el.closest('.beat'), 3000);
  open(PORTALS.full);
  rest();
  const from = topOf('.rise');
  scrollTo(from - 0.3 * HIGH);
  expect(Number(by('[data-beat="0"]').style.opacity)).toBe(0);
  scrollTo(from + 0.05 * HELD);
  expect(Number(by('[data-beat="0"]').style.opacity)).toBe(1);
});

it('waits by its letters, and not by what holds them, which is as wide as the screen', () => {
  width = 390;
  widened((el) => el.matches('.beat'), 3000);
  open(PORTALS.full);
  rest();
  scrollTo(topOf('.rise') - 20);
  expect(Number(by('[data-beat="0"]').style.opacity)).toBe(1);
});

it('stands as it did when the portal has no stages any more', () => {
  const props = open(PORTALS.full);
  rest();
  scrollTo(topOf('.low'));
  props.doc = portalDocumentOf(PORTALS.empty);
  flushSync();
  expect(root()?.hasAttribute('data-run')).toBe(false);
  expect(paint.gone).toBe(1);
  expect(asked).toHaveLength(0);
});

it.each([
  [1440, true],
  [1440, false],
  [390, true],
  [390, false],
])('is painted from its top to its end, %i wide, WebGL %s', async (wide, webgl) => {
  width = wide;
  const { stages } = PORTALS.full;
  open({
    ...PORTALS.full,
    stages: stages.map((stage, i) => ({ ...stage, imageUrl: `/${i}.jpg` })),
  });
  for (let y = 0; y < HIGH * 16; y += 300) scrollTo(y);
  const frames = paint.drawn as Seen[];
  expect(paint.asked.size).toBeGreaterThan(1);
  const { makeGround } =
    await vi.importActual<typeof import('./ground')>('./ground');
  const { makePlain } = await import('./plain');
  const seen = await play(
    webgl,
    (canvas) => (webgl ? makeGround : makePlain)(canvas, lightColours(MARROW)),
    paint.asked,
    (view) => {
      view.size(...paint.sizes[0]);
      for (const frame of frames) view.draw(frame);
    }
  );
  expect([...new Set(seen.faults)]).toEqual([]);
  expect(seen.strokes).toBeGreaterThan(2 * frames.length - 1);
  expect(seen.photographs).toBeGreaterThan(1);
});
