/**
 * "Through" while it is open, with its real driver and a stand-in for the
 * paint. There is no layout here, so a plain one stands in for it: every room
 * is a wall and the way to the next, and the light comes after them. What is
 * asked is that every portal can be walked, that the words seen are those of
 * the room you are in, and that nothing is left behind.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PORTAL_WORLD_IDS } from '$lib/components/ui/PortalWorld/world-model';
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
import { play } from '../__fixtures__/canvas';
import { MARROW } from '../brand';
import type { DrawnPageProps } from '../props';
import Through from './Through.svelte';
import type { Seen, World } from './view';

const paint = vi.hoisted(() => ({
  drawn: [] as unknown[],
  worlds: [] as string[],
  sizes: [] as [number, number, number][],
  gone: 0,
}));
vi.mock('./ground', () => ({
  makeGround: (_: unknown, world: string) => {
    paint.worlds.push(world);
    return {
      size: (...size: [number, number, number]) => paint.sizes.push(size),
      draw: (seen: unknown) => paint.drawn.push(structuredClone(seen)),
      destroy: () => paint.gone++,
    };
  },
}));
// The cover's colours are read by a browser.
vi.mock('$lib/components/ui/PortalWorld/world-colours', () => ({
  coverLights: () => Promise.reject(new Error('It cannot be read here')),
}));

const STATES = Object.keys(PORTALS) as PortalState[];
const HIGH = 800;
/** Each wall is this tall, and the way after it this long. */
const WALL = 1000;
const WAY = 1040;
let asked: FrameRequestCallback[] = [];
let still = false;
let top = 0;
let width = 1440;
let clock = 0;
let page: ReturnType<typeof mount> | null = null;

const root = () => document.querySelector<HTMLElement>('.dp-through');
const rooms = () => [...document.querySelectorAll<HTMLElement>('.room')];
/** Where a room begins: over the end of the one before it, once it is walked. */
const roomAt = (i: number) => i * (still ? WALL : WALL + WAY - HIGH);
function box(this: Element): DOMRect {
  const all = rooms();
  if (this === root()) return new DOMRect(0, -top, width, 9000);
  const own = all.findIndex((room) => room.contains(this));
  if (own >= 0) return new DOMRect(60, roomAt(own) - top, 300, WALL + WAY);
  const parts = [...document.querySelectorAll('.day [data-part]')];
  const part = parts.findIndex((el) => el.contains(this));
  return new DOMRect(
    60,
    roomAt(all.length) + 900 * Math.max(0, part) - top,
    300,
    800
  );
}
// A page is walked here from its top to its end, frame by frame: a second or two, and many times that on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

beforeEach(() => {
  asked = [];
  still = false;
  top = 0;
  width = 1440;
  clock = 1000;
  Object.assign(paint, { drawn: [], worlds: [], sizes: [], gone: 0 });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) =>
    asked.push(frame)
  );
  vi.stubGlobal('cancelAnimationFrame', () => {
    asked = [];
  });
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') && still,
    addEventListener() {},
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  vi.stubGlobal('fetch', () => Promise.reject(new Error('Nothing to fetch')));
  vi.stubGlobal('scrollBy', (by: ScrollToOptions) => {
    top += by.top ?? 0;
    dispatchEvent(new Event('scroll'));
  });
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: new Promise(() => {}) },
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(box);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      if (this.matches('.wall')) return WALL;
      return this.matches('.walk') ? WAY : HIGH;
    }
  );
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(
    () => width
  );
});
afterEach(() => {
  if (page) unmount(page);
  page = null;
  history.replaceState(null, '', '/');
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function open(input: SalesInput, world: World | null = null): DrawnPageProps {
  const props: DrawnPageProps = $state({
    doc: portalDocumentOf(input),
    brand: MARROW,
    signedIn: false,
    links: { home: '/', signIn: '/', you: '/', portals: '/', checkout: '/c' },
    guideImage: null,
    film: null,
    world,
  });
  page = mount(Through, { target: document.body, props });
  flushSync();
  // A list that is open from the start says so a moment later.
  vi.advanceTimersByTime(0);
  return props;
}
/** Lets every frame come that is asked for at once. What goes on by itself waits, and is not asked about. */
function settle(): number {
  let count = 0;
  for (; asked.length && count < 2000; count++) {
    const now = asked;
    asked = [];
    clock += 16;
    for (const frame of now) frame(clock);
  }
  expect(asked).toHaveLength(0);
  flushSync();
  return count;
}
function scrollTo(y: number): number {
  top = y;
  dispatchEvent(new Event('scroll'));
  return settle();
}
const last = () => paint.drawn[paint.drawn.length - 1] as Seen;
const walls = () =>
  rooms().map((room) => room.firstElementChild as HTMLElement);
/** The rooms whose words can be seen. */
const told = () =>
  walls().flatMap((wall, i) =>
    wall.style.visibility === 'visible' && wall.style.opacity === '1' ? i : []
  );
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

describe.each([1440, 390])('on a page %i wide', (wide) => {
  it.each<[string, SalesInput]>([
    ...STATES.map((state): [string, SalesInput] => [state, PORTALS[state]]),
    ...[1, 2, 3, 9, 20].map((n): [string, SalesInput] => [
      `${n} stages`,
      portalOf(n),
    ]),
  ])('walks through every room and out into the light: %s', (_, input) => {
    width = wide;
    open(input);
    const n = input.stages.length;
    if (!n) {
      expect(root()?.hasAttribute('data-walk')).toBe(false);
      expect(paint.drawn).toEqual([]);
      return;
    }
    settle();
    expect(rooms()).toHaveLength(n + 1);
    for (let i = 0; i <= n; i++) {
      scrollTo(roomAt(i));
      expect(last().cam).toBeCloseTo(i, 6);
      expect(told()).toEqual([i]);
      // Its last words, and halfway to the next, where nobody's are.
      scrollTo(roomAt(i) + WALL - HIGH);
      expect(told()).toEqual([i]);
      scrollTo(roomAt(i) + WALL - HIGH + WAY / 2);
      expect(told()).toEqual([]);
    }
    expect(root()?.hasAttribute('data-out')).toBe(false);
    scrollTo(roomAt(n + 1) + 400);
    expect(root()?.hasAttribute('data-out')).toBe(true);
    expect(last().rooms.wall).toHaveLength(n + 1);
    expect(last().rooms.glow).toHaveLength(n + 2);
    expect(broken()).toEqual([]);
  });
});

it('draws nothing by itself out in the light, or when less motion is asked for', () => {
  open(PORTALS.full);
  settle();
  // In the rooms the water goes on.
  expect(vi.getTimerCount()).toBe(1);
  scrollTo(roomAt(rooms().length) + 400);
  expect(vi.getTimerCount()).toBe(0);
  if (page) unmount(page);
  still = true;
  top = 0;
  open(PORTALS.full);
  settle();
  expect(vi.getTimerCount()).toBe(0);
});

it('goes from one room to the next at once when less motion is asked for', () => {
  still = true;
  open(PORTALS.full);
  settle();
  expect(root()?.hasAttribute('data-walk')).toBe(false);
  for (let y = 0; y < roomAt(3); y += 170) {
    expect(scrollTo(y)).toBeLessThan(3);
    expect(Number.isInteger(last().cam)).toBe(true);
  }
  // Every wall stands in the page, with its words on it.
  expect(walls().filter((wall) => wall.style.visibility)).toEqual([]);
});

it('has the weather the creator chose, and water when they chose none', () => {
  open(PORTALS.full, 'night');
  if (page) unmount(page);
  open(PORTALS.full);
  expect(paint.worlds).toEqual(['night', 'water']);
});

describe("a stage's picture", () => {
  /** Which of them are seen, by the stage they belong to. */
  const seen = () =>
    [...document.querySelectorAll<HTMLElement>('.seen')].flatMap((el, i) =>
      el.style.visibility === 'visible' && Number(el.style.opacity) > 0.5
        ? i
        : []
    );
  /** Opens a portal whose stages all have a picture, and lets those near you come wherever you are. */
  async function hung(at: number) {
    const own = async () => {
      settle();
      for (let i = 0; i < 20; i++) await Promise.resolve();
      settle();
    };
    vi.stubGlobal('fetch', async () => ({ ok: true, blob: async () => null }));
    vi.stubGlobal('createImageBitmap', async () => ({
      width: 800,
      height: 600,
      close() {},
    }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const props = open(PORTALS.full);
    props.doc = {
      ...props.doc,
      stages: props.doc.stages.map((stage) => ({ ...stage, image: '/a.jpg' })),
    };
    flushSync();
    await own();
    scrollTo(roomAt(at));
    await own();
  }

  // Each hung one doorway too early once: the first was never seen beside its words, and the last doorway was empty.
  it.each([
    false,
    true,
  ])('hangs in the doorway beside its own words, less motion %s', async (calm) => {
    still = calm;
    for (let i = 1; i <= PORTALS.full.stages.length; i++) {
      await hung(i);
      expect(seen()).toEqual([i - 1]);
      if (page) unmount(page);
      page = null;
    }
  });

  it('leaves every doorway open while you stand before the first', async () => {
    await hung(0);
    expect(seen()).toEqual([]);
  });
});

it('walks in by itself for whoever asks, and stops when they scroll', () => {
  open(PORTALS.full);
  settle();
  document.querySelector<HTMLElement>('.walk-in')?.click();
  expect(settle()).toBeGreaterThan(200);
  expect(top).toBeCloseTo(roomAt(1), 3);
  expect(document.activeElement?.id).toBe('stage-1');
  scrollTo(0);
  document.querySelector<HTMLElement>('.walk-in')?.click();
  dispatchEvent(new Event('wheel'));
  settle();
  expect(top).toBeLessThan(roomAt(1) / 2);
});

it('takes a link inside the page to its room, and the keyboard with it', () => {
  open(PORTALS.full);
  settle();
  document.querySelector<HTMLElement>('.where a[href="#stage-2"]')?.click();
  settle();
  expect(top).toBe(roomAt(2));
  expect(document.activeElement?.id).toBe('stage-2');
});

it('opens in the room its address names', () => {
  history.replaceState(null, '', '/#stage-2');
  open(PORTALS.full);
  settle();
  expect(top).toBe(roomAt(2));
  expect(told()).toEqual([2]);
});

it('keeps the bar for where it is wanted, and says which room you are in', () => {
  open(PORTALS.full);
  settle();
  const bar = document.querySelector('.bar');
  expect(bar?.hasAttribute('data-off')).toBe(true);
  scrollTo(roomAt(2));
  expect(bar?.hasAttribute('data-off')).toBe(false);
  expect(bar?.hasAttribute('data-day')).toBe(false);
  expect(bar?.querySelector('[aria-current=step]')?.getAttribute('href')).toBe(
    '#stage-2'
  );
  const price = document.getElementById('price') as HTMLElement;
  scrollTo(price.getBoundingClientRect().top + top);
  expect(bar?.hasAttribute('data-off')).toBe(true);
  expect(bar?.hasAttribute('data-day')).toBe(true);
});

it('stands as it did when the portal has no stages any more', () => {
  const props = open(PORTALS.full);
  settle();
  scrollTo(roomAt(2));
  props.doc = portalDocumentOf(PORTALS.empty);
  flushSync();
  expect(root()?.hasAttribute('data-walk')).toBe(false);
  expect(paint.gone).toBe(1);
  expect(asked).toHaveLength(0);
  expect(vi.getTimerCount()).toBe(0);
  expect(document.querySelectorAll('.seen')).toHaveLength(0);
  expect(walls().filter((wall) => wall.getAttribute('style'))).toEqual([]);
});

// Its pictures hang in the page, and are asked about above.
it.each([
  [1440, true],
  [1440, false],
  [390, true],
  [390, false],
])('is painted from its top to its end in every weather, %i wide, WebGL %s', async (wide, webgl) => {
  width = wide;
  open(PORTALS.full);
  for (let y = 0; y < roomAt(rooms().length); y += 200) scrollTo(y);
  const frames = paint.drawn as Seen[];
  expect(frames.length).toBeGreaterThan(10);
  const { makeGround } =
    await vi.importActual<typeof import('./ground')>('./ground');
  const { makePlain } = await import('./plain');
  for (const world of PORTAL_WORLD_IDS) {
    const seen = await play(
      webgl,
      (canvas) => (webgl ? makeGround : makePlain)(canvas, world),
      [],
      (view) => {
        view.size(...paint.sizes[0]);
        for (const frame of frames) view.draw(frame);
      }
    );
    expect([...new Set(seen.faults)]).toEqual([]);
    expect(seen.strokes).toBeGreaterThan(2 * frames.length - 1);
  }
});
