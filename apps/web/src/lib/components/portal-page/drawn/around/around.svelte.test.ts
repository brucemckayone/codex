/**
 * "It grows around you" while it is open, with its real driver and a stand-in
 * for the paint. There is no layout here, so a plain one stands in for it:
 * every element is a line under the one before. What is asked is that every
 * portal can be walked from its top to its end, that the words shown are those
 * of the stop you are at, and that nothing is left behind.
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
import { pageFiles, saidIn } from '../__fixtures__/sheets';
import { watcher } from '../__fixtures__/watcher';
import { MARROW } from '../brand';
import type { DrawnPageProps } from '../props';
import Around from './Around.svelte';
import { aroundColours } from './colours';
import type { Sun, World } from './light';
import type { Photograph } from './view';

interface Drawn {
  world: World;
  sun: Sun;
  photograph: Photograph | null;
}
const paint = vi.hoisted(() => ({
  last: null as unknown,
  all: [] as unknown[],
  sizes: [] as [number, number, number, number][],
  /** Where a number was none, in anything that was painted with. */
  bad: new Set<string>(),
  asked: [] as string[],
  gone: 0,
}));
vi.mock('./ground', () => ({
  makeGround: () => ({
    size: (...size: [number, number, number, number]) => paint.sizes.push(size),
    picture: (src: string) => paint.asked.push(src),
    draw: (world: unknown, sun: unknown, photograph: unknown) => {
      paint.last = { world, sun, photograph };
      paint.all.push(structuredClone(paint.last));
      for (const path of noNumber(paint.last)) paint.bad.add(path);
    },
    destroy: () => paint.gone++,
  }),
}));

const STATES = Object.keys(PORTALS) as PortalState[];
const LINE = 26;
const HIGH = 800;
let asked: FrameRequestCallback[] = [];
let still = false;
let top = 0;
let clock = 0;
let width = 1440;
let page: ReturnType<typeof mount> | null = null;

/** Every element inside a stop is a line under the one before it. */
const lines = new WeakMap<Element, { key: string; at: Map<Element, number> }>();
function linesIn(own: Element): Map<Element, number> {
  const all = [...own.querySelectorAll('*')];
  const key = `${all.length} ${own.querySelectorAll('details[open]').length}`;
  const had = lines.get(own);
  if (had?.key === key) return had.at;
  const seen = all.filter(
    (el) => el.matches('details, summary') || !el.closest('details:not([open])')
  );
  const at = new Map(seen.map((el, i) => [el, i]));
  lines.set(own, { key, at });
  return at;
}
function box(this: Element): DOMRect {
  if (this.matches('.dp-around')) return new DOMRect(0, -top, width, 9000);
  if (this.matches('.hold')) return new DOMRect(0, 0, width, HIGH);
  const own = this.closest('.in');
  // Before it is held, one stop stands under another.
  if (!own && this.matches('[data-stop]'))
    return new DOMRect(
      0,
      stops().indexOf(this as HTMLElement) * HIGH - top,
      width,
      HIGH
    );
  if (!own || own === this) return new DOMRect(0, 120, width, 400);
  const at = linesIn(own).get(this) ?? 0;
  const moved = Number(
    /,(-?[\d.]+)px/.exec(own.getAttribute('style') ?? '')?.[1]
  );
  return new DOMRect(width / 2 - 150, 120 + LINE * at + (moved || 0), 300, 20);
}
// A page is walked here from its top to its end, frame by frame: a second or two, and many times that on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

beforeEach(() => {
  // What every drawn page stands in (`SalesPage.svelte`).
  document.body.className = 'dp';
  asked = [];
  still = false;
  top = 0;
  clock = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  width = 1440;
  Object.assign(paint, {
    last: null,
    all: [],
    sizes: [],
    bad: new Set(),
    asked: [],
    gone: 0,
  });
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
  vi.stubGlobal('ResizeObserver', watcher());
  vi.stubGlobal('scrollBy', (by: ScrollToOptions) => {
    top += by.top ?? 0;
    dispatchEvent(new Event('scroll'));
  });
  vi.stubGlobal('getComputedStyle', () => ({
    fontSize: '16px',
    getPropertyValue: (name: string) => (name === '--head' ? '4.2rem' : '5rem'),
  }));
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: new Promise(() => {}) },
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(box);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.matches('.in') ? LINE * linesIn(this).size : HIGH;
    }
  );
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(300);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(
    () => width
  );
  Range.prototype.getBoundingClientRect = function () {
    const at = this.startContainer;
    return box.call(at instanceof Element ? at : document.body);
  };
  Range.prototype.getClientRects = function () {
    const at = this.startContainer.parentElement;
    return [box.call(at ?? document.body)] as unknown as DOMRectList;
  };
});
afterEach(() => {
  if (page) unmount(page);
  page = null;
  history.replaceState(null, '', '/');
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
  page = mount(Around, { target: document.body, props });
  flushSync();
  return props;
}
/** Lets every frame come that is asked for, until none is. */
function rest(): number {
  let count = 0;
  for (; asked.length && count < 900; count++) {
    const now = asked;
    asked = [];
    clock += 40;
    for (const frame of now) frame(clock);
  }
  expect(asked).toHaveLength(0);
  flushSync();
  return count;
}
function scrollTo(y: number): number {
  top = y;
  dispatchEvent(new Event('scroll'));
  return rest();
}
const root = () => document.querySelector<HTMLElement>('.dp-around');
const stops = () => [
  ...document.querySelectorAll<HTMLElement>('.dp-around [data-stop]'),
];
const placeOf = (el: HTMLElement) => Number(el.dataset.at);
const shown = () => stops().filter((el) => el.hasAttribute('data-on'));
const last = () => structuredClone(paint.last) as Drawn;
/** Where a number is none, in what was painted with. */
function noNumber(value: unknown, path = ''): string[] {
  if (typeof value === 'number') return Number.isFinite(value) ? [] : [path];
  if (value instanceof Float32Array || value instanceof Float64Array)
    return value.every(Number.isFinite) ? [] : [path];
  if (!value || typeof value !== 'object')
    return value === undefined ? [path] : [];
  return Object.entries(value).flatMap(([key, own]) =>
    noNumber(own, `${path}.${key}`)
  );
}
/** That, and every one written on the page. */
const broken = () => [
  ...paint.bad,
  ...[...document.querySelectorAll('[style], [data-at]')]
    .map((el) => el.outerHTML.slice(0, el.outerHTML.indexOf('>')))
    .filter((text) => /NaN|undefined|Infinity/.test(text)),
];

const EMPTY_STAGE: SalesInput = {
  ...PORTALS.full,
  stages: PORTALS.full.stages.map((stage) => ({
    ...stage,
    description: null,
    practices: [],
  })),
};
const portalOf = (n: number): SalesInput => ({
  ...PORTALS.many,
  stages: Array.from({ length: n }, (_, i) => ({
    ...PORTALS.many.stages[i % PORTALS.many.stages.length],
    id: `s${i}`,
    sortOrder: i,
  })),
});

describe.each([1440, 390])('on a page %i wide', (wide) => {
  it.each<[string, SalesInput]>([
    ...STATES.map((state): [string, SalesInput] => [state, PORTALS[state]]),
    ...[1, 2, 3, 5, 9, 12].map((n): [string, SalesInput] => [
      `${n} stages`,
      portalOf(n),
    ]),
    ['stages with nothing in them', EMPTY_STAGE],
  ])('walks a portal from its top to its end: %s', (_, input) => {
    width = wide;
    open(input);
    if (!input.stages.length) {
      expect(root()?.hasAttribute('data-held')).toBe(false);
      expect(paint.last).toBeNull();
      return;
    }
    rest();
    expect(root()?.hasAttribute('data-held')).toBe(true);
    const all = stops();
    let was = -1;
    all.forEach((stop, i) => {
      const at = placeOf(stop);
      expect(at).toBeGreaterThan(was);
      // On the way there is one stop's words, or none: never two.
      for (const y of [was + (at - was) / 3, was + (at - was) / 2]) {
        if (!i) continue;
        scrollTo(y);
        expect(shown().length).toBeLessThan(2);
      }
      was = at;
      scrollTo(at);
      expect(shown()).toEqual([stop]);
    });
    expect(
      Number.parseFloat(root()?.style.getPropertyValue('--walk') ?? '')
    ).toBeGreaterThanOrEqual(was);
    expect(broken()).toEqual([]);
  });
});

it('draws nothing more once everything is where it belongs', () => {
  open(PORTALS.full);
  rest();
  dispatchEvent(new Event('scroll'));
  expect(rest()).toBeLessThan(3);
});

it('is at one stop or the next when less motion is asked for, never between', () => {
  still = true;
  open(PORTALS.full);
  rest();
  const [, , third, fourth] = stops().map(placeOf);
  scrollTo(third);
  const at = last();
  for (const share of [0.2, 0.4, 0.6, 0.8]) {
    expect(scrollTo(third + (fourth - third) * share)).toBeLessThan(3);
    expect(shown()).toHaveLength(1);
    if (share < 0.4) expect(last()).toEqual(at);
  }
  scrollTo(fourth);
  expect(last()).not.toEqual(at);
});

it('takes a link inside the page to its stop, and the keyboard with it', () => {
  open(PORTALS.full);
  rest();
  document.querySelector<HTMLElement>('.start a[href="#price"]')?.click();
  rest();
  expect(shown().map((el) => el.id)).toEqual(['price']);
  expect(document.activeElement?.id).toBe('price');
});

it('comes to a part the maker asks for, and leaves the keyboard where somebody types', () => {
  open(PORTALS.full);
  rest();
  expect(askFor('price')).toEqual({ went: true, types: true });
  rest();
  expect(shown().map((el) => el.id)).toEqual(['price']);
  askFor('stage-2');
  rest();
  expect(shown().map((el) => el.id)).toEqual(['stage-2']);
});

it('opens at the stop its address names', () => {
  history.replaceState(null, '', '/#price');
  open(PORTALS.full);
  rest();
  expect(shown().map((el) => el.id)).toEqual(['price']);
});

it('keeps the bar for where it is wanted, and says which stage you are in', () => {
  open(PORTALS.full);
  rest();
  const bar = document.querySelector('.bar');
  const by = (id: string) => document.getElementById(id) as HTMLElement;
  expect(bar?.hasAttribute('data-off')).toBe(true);
  scrollTo(placeOf(by('stage-2')));
  expect(bar?.hasAttribute('data-off')).toBe(false);
  expect(bar?.querySelectorAll('[aria-current=step]')).toHaveLength(1);
  expect(bar?.querySelector('[aria-current=step]')?.getAttribute('href')).toBe(
    '#stage-2'
  );
  scrollTo(placeOf(by('price')));
  expect(bar?.hasAttribute('data-off')).toBe(true);
});

it('opens the rest of a long stage in one press, and shuts it in the next', () => {
  open(PORTALS.many);
  rest();
  const more = document.querySelector('details');
  const own = more?.closest<HTMLElement>('[data-stop]');
  const summary = more?.querySelector('summary');
  if (!more || !own) throw new Error('No stage is long');
  scrollTo(placeOf(own));
  const walk = () => root()?.style.getPropertyValue('--walk');
  const before = walk();
  summary?.click();
  expect(more.open).toBe(true);
  rest();
  expect(shown()).toEqual([own]);
  expect(walk()).not.toBe(before);
  summary?.click();
  expect(more.open).toBe(false);
  rest();
  expect(walk()).toBe(before);
  expect(broken()).toEqual([]);
});

// The name at the end stood in the colour of small words once: the sheet said red, and the script had not heard of it.
it('gives every large word the colour the sheet has for it', () => {
  open(portalOf(5));
  rest();
  const sheet = pageFiles.find((one) => one.name === 'around')?.sheet ?? '';
  const large = saidIn(sheet)
    .filter(
      ({ property, value }) => property === 'color' && value === 'var(--words)'
    )
    .map(({ selector }) => selector)
    .join(', ');
  const on = [...document.querySelectorAll<HTMLElement>('.start *, .end *')];
  const coloured = on.filter((el) => el.style.color);
  const red = (document.querySelector('h1') as HTMLElement).style.color;
  expect(red).not.toBe('');
  expect(coloured.filter((el) => el.matches(large))).not.toHaveLength(0);
  for (const el of coloured)
    expect([el.className, el.style.color === red]).toEqual([
      el.className,
      el.matches(large),
    ]);
});

it('leaves the reader where they were when every stop before them is another length', () => {
  const props = open(portalOf(9));
  rest();
  const by = () => document.getElementById('stage-3') as HTMLElement;
  scrollTo(placeOf(by()));
  const before = top;
  // The window is lower now: a phone turned, or a bar that came.
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.matches('.in') ? LINE * linesIn(this).size : 0.75 * HIGH;
    }
  );
  props.doc = portalDocumentOf(portalOf(9));
  flushSync();
  rest();
  expect(top).toBeLessThan(before - 200);
  expect(Math.abs(top - placeOf(by()))).toBeLessThan(2);
  expect(shown()).toEqual([by()]);
});

it('leaves the reader where they were when the portal is told anew', () => {
  const props = open(portalOf(9));
  rest();
  const by = () => document.getElementById('stage-3') as HTMLElement;
  scrollTo(placeOf(by()));
  props.doc = portalDocumentOf(portalOf(5));
  flushSync();
  rest();
  expect(shown()).toEqual([by()]);
});

it('lays the last piece another way for another way to pay', () => {
  open(PORTALS.full);
  rest();
  scrollTo(placeOf(document.getElementById('price') as HTMLElement));
  const before = last();
  const once = document.querySelector<HTMLInputElement>(
    '.row:last-child input[name=offer]'
  );
  once?.click();
  flushSync();
  // It turns there: it does not jump.
  expect(rest()).toBeGreaterThan(3);
  expect(last()).not.toEqual(before);
  expect(document.querySelector('form')?.dataset.way).toBe('once');
});

it('asks for a photograph before you reach it, and for no other', () => {
  open({
    ...PORTALS.full,
    stages: PORTALS.full.stages.map((stage, i) => ({
      ...stage,
      imageUrl: `https://cdn.example/${i}/md.webp`,
    })),
  });
  rest();
  const pictures = stops().flatMap((el) => el.dataset.pic ?? []);
  expect(pictures.length).toBeGreaterThan(1);
  expect(new Set(paint.asked)).toEqual(new Set(pictures.slice(0, 1)));
});

it('stands as it did when the portal has no stages any more', () => {
  const props = open(PORTALS.full);
  rest();
  scrollTo(placeOf(stops()[4]));
  props.doc = portalDocumentOf(PORTALS.empty);
  flushSync();
  expect(root()?.hasAttribute('data-held')).toBe(false);
  expect(paint.gone).toBe(1);
  expect(asked).toHaveLength(0);
  const left = [...document.querySelectorAll<HTMLElement>('.in, .in *')].filter(
    (el) => el.style.color || el.style.top || el.style.transform
  );
  expect(left).toEqual([]);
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
  rest();
  for (let y = 0; y < HIGH * 22; y += 300) scrollTo(y);
  const frames = paint.all as Drawn[];
  expect(paint.asked.length).toBeGreaterThan(1);
  const { makeGround } =
    await vi.importActual<typeof import('./ground')>('./ground');
  const { makePlain } = await import('./plain');
  const seen = await play(
    webgl,
    (canvas) => (webgl ? makeGround : makePlain)(canvas, aroundColours(MARROW)),
    paint.asked,
    (view) => {
      view.size(...paint.sizes[0]);
      for (const { world, sun, photograph } of frames)
        view.draw(world, sun, photograph);
    }
  );
  expect([...new Set(seen.faults)]).toEqual([]);
  expect(seen.strokes).toBeGreaterThan(2 * frames.length - 1);
  expect(seen.photographs).toBeGreaterThan(1);
});
