/**
 * "Between" while it is open, with its real driver and a stand-in for the
 * paint. There is no layout here: a piece of writing is as wide and as tall as
 * its kind usually is. What is asked is that every piece can be reached and
 * read, in any portal and any window, and that nothing is left behind.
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
import { play } from '../__fixtures__/canvas';
import { MARROW } from '../brand';
import type { DrawnPageProps } from '../props';
import Between from './Between.svelte';
import { betweenColours } from './colours';
import type { Frame, Painted } from './view';

const paint = vi.hoisted(() => ({
  /** One frame in forty, for the test that paints them for real. */
  drawn: [] as [unknown, unknown][],
  frames: 0,
  asked: new Set<string>(),
  sizes: [] as [number, number, number][],
  gone: 0,
}));
vi.mock('./ground', () => ({
  makeGround: () => ({
    size: (...size: [number, number, number]) => paint.sizes.push(size),
    picture: (src: string, come: () => void) => {
      if (paint.asked.has(src)) return;
      paint.asked.add(src);
      come();
    },
    since: (src: string) => (paint.asked.has(src) ? 0 : null),
    draw: (all: unknown, frame: unknown) => {
      if (paint.frames++ % 40 === 0)
        paint.drawn.push([structuredClone(all), frame]);
    },
    destroy: () => paint.gone++,
  }),
}));

const STATES = Object.keys(PORTALS) as PortalState[];
/** Walked with every frame of the way. The others are asked for their places only: thousands of frames less. */
const MOVING: readonly PortalState[] = ['full', 'long'];
const WINDOWS = [
  [1440, 900],
  [390, 844],
] as const;
let asked: FrameRequestCallback[] = [];
let still = false;
let top = 0;
let [width, high]: readonly [number, number] = WINDOWS[0];
let clock = 0;
/** How tall the ways to pay are: as they are, and at each step closer. */
let waysHigh: readonly number[] = [];
let page: ReturnType<typeof mount> | null = null;

const root = () => document.querySelector<HTMLElement>('.dp-between');
const narrow = () => width < 900;
const all = (query: string) => [
  ...(root()?.querySelectorAll<HTMLElement>(query) ?? []),
];
const by = (query: string) => {
  const [el] = all(query);
  if (!el) throw new Error(`There is no ${query}`);
  return el;
};
/** As wide and as tall as a piece of its kind usually is: in a wide window a share of it, on a phone all of it. */
function sizeOf(el: Element): readonly [number, number] {
  const tall = narrow();
  const share = (wide: number, y: number): readonly [number, number] => [
    (tall ? 0.89 : wide) * width,
    y,
  ];
  if (el.matches('.org, .in')) return [80, 44];
  if (el.matches('.offer, .line')) return share(0.3, 80);
  if (el.matches('.facts, .all')) return [tall ? 200 : 0.18 * width, 52];
  if (el.matches('.ways'))
    return share(0.43, waysHigh[Number(root()?.dataset.tight ?? 0)]);
  if (el.matches('.faq')) return share(0.43, 380);
  if (el.matches('.words, .voice')) return share(0.33, 240);
  if (el.matches('.after')) return share(0.71, 300);
  if (el.matches('.pr')) return share(0.2, 90);
  return share(0.26, 100);
}
/** As tall as its parts, which the driver has made as tall as the way through them. */
const long = () =>
  all('section').reduce(
    (sum, { style }) => sum + (Number.parseFloat(style.height) || high),
    0
  );

vi.setConfig({ testTimeout: 60_000 });
beforeEach(() => {
  asked = [];
  still = false;
  top = 0;
  [width, high] = WINDOWS[0];
  waysHigh = [380, 380, 380, 380];
  clock = 1000;
  Object.assign(paint, {
    drawn: [],
    frames: 0,
    asked: new Set(),
    sizes: [],
    gone: 0,
  });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) =>
    asked.push(frame)
  );
  vi.stubGlobal('cancelAnimationFrame', () => {
    asked = [];
  });
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') ? still : narrow(),
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly tell: () => void) {}
      observe() {
        this.tell();
      }
      disconnect() {}
    }
  );
  vi.stubGlobal('scrollBy', (by: ScrollToOptions) => {
    top += by.top ?? 0;
    dispatchEvent(new Event('scroll'));
  });
  vi.stubGlobal('getComputedStyle', () => ({ fontSize: '20px' }));
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: new Promise(() => {}) },
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, -top, width, high)
  );
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(
    () => width
  );
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(
    function (this: HTMLElement) {
      return sizeOf(this)[0];
    }
  );
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      if (this === root()) return long();
      return this.matches('.probe, .view') ? high : sizeOf(this)[1];
    }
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

function open(input: SalesInput): DrawnPageProps {
  const props: DrawnPageProps = $state({
    doc: portalDocumentOf(input),
    brand: MARROW,
    signedIn: false,
    links: { home: '/', signIn: '/', you: '/', portals: '/', checkout: '/c' },
    guideImage: null,
    film: null,
  });
  page = mount(Between, { target: document.body, props });
  flushSync();
  return props;
}
/** Lets every frame come that is asked for, until none is. The morning goes on for half a minute: 750 frames. */
function rest(): number {
  let count = 0;
  for (; asked.length || vi.getTimerCount(); count++) {
    // Said at the first stop, or a page that never rests takes minutes to fail.
    if (count > 1000) throw new Error(`Still moving at ${top} px`);
    const now = asked;
    asked = [];
    clock += 40;
    vi.advanceTimersByTime(40);
    for (const frame of now) frame(clock);
  }
  flushSync();
  return count;
}
function scrollTo(y: number): void {
  top = y;
  dispatchEvent(new Event('scroll'));
  rest();
}
/** The pieces that can be read now. */
const inSight = () =>
  all('.on[data-k]')
    .filter(
      ({ style, dataset }) =>
        !style.transform.includes('-300vw') &&
        dataset.wait === undefined &&
        dataset.rest === undefined
    )
    .map(({ dataset }) => dataset.k ?? '');
/** Everything the page has to say, by its key. */
const pieces = () =>
  all('.on[data-k]:not([data-rest])').map(({ dataset }) => dataset.k ?? '');
/** From the top to the end, a third of a screen at a time: all that could be read somewhere. */
function walk(): Set<string> {
  const seen = new Set<string>();
  const end = long() - high;
  for (let y = 0; y < end + high / 3; y += high / 3) {
    scrollTo(Math.min(y, end));
    for (const key of inSight()) seen.add(key);
  }
  return seen;
}

describe.each(WINDOWS)('in a window of %i by %i', (w, h) => {
  beforeEach(() => {
    [width, high] = [w, h];
  });

  it.each(
    STATES
  )('shows all it has to say to somebody who reads on: %s', (state) => {
    still = !MOVING.includes(state);
    open(PORTALS[state]);
    if (!portalDocumentOf(PORTALS[state]).stages.length) {
      expect(root()?.hasAttribute('data-run')).toBe(false);
      return;
    }
    rest();
    const seen = walk();
    expect(pieces().filter((key) => !seen.has(key))).toEqual([]);
    expect(
      all('.on').filter(({ style }) =>
        /NaN|Infinity|undefined/.test(style.cssText)
      )
    ).toEqual([]);
  });

  it('comes to rest at each place, with nothing of the next one in sight', () => {
    open(PORTALS.full);
    rest();
    const [first, second] = all('#stage-1, #stage-2');
    expect(first && second).toBeTruthy();
    by('a[href="#stage-2"]').click();
    rest();
    expect(root()?.dataset.at).toBe('stage-2');
    expect(inSight().every((key) => key.startsWith('s1.'))).toBe(true);
    expect(document.activeElement?.id).toBe('stage-2');
  });

  it('comes to rest at the nearest place when somebody stops between two, and never moves the page', () => {
    open(PORTALS.full);
    rest();
    by('a[href="#stage-2"]').click();
    rest();
    const there = by('[data-k="s1.name"]').style.transform;
    const y = top;
    scrollTo(y + 0.1 * high);
    expect(top).toBe(y + 0.1 * high);
    expect(by('[data-k="s1.name"]').style.transform).toBe(there);
  });

  it('is square to the wall that is read, so the letters are sharp', () => {
    open(PORTALS.full);
    rest();
    by('a[href="#stage-1"]').click();
    rest();
    expect(
      by('[data-k^="s0."]:not(.shot):not([data-wait])').style.transform
    ).toMatch(/^translate3d\(-?[\d.]+px, -?[\d.]+px, 0/);
  });
});

it('sets the title out in pieces, and leaves the whole of it for a screen reader', () => {
  open(PORTALS.full);
  rest();
  const { title } = portalDocumentOf(PORTALS.full);
  expect(by('.full').textContent).toBe(title);
  expect(by('.cells').getAttribute('aria-hidden')).toBe('true');
  expect(
    all('.cells .t')
      .map((el) => el.textContent)
      .join(' ')
  ).toBe(title);
});

it('takes a link inside the page to its part, and the bar says where that is', () => {
  open(PORTALS.full);
  rest();
  by('a[href="#stage-1"]').click();
  rest();
  expect(by('.here').textContent).toContain(
    portalDocumentOf(PORTALS.full).stages[0].name
  );
  by('.bar a[href="#price"]').click();
  rest();
  expect(root()?.dataset.at).toBe('price');
  expect(inSight()).toEqual(expect.arrayContaining(['whole', 'ways']));
});

it('opens at the part its address names', () => {
  history.replaceState(null, '', '/#price');
  open(PORTALS.full);
  rest();
  expect(root()?.dataset.at).toBe('price');
});

it('never moves by itself with less motion, and is still at every place', () => {
  still = true;
  open(PORTALS.full);
  expect(rest()).toBeLessThan(4);
  const seen = walk();
  expect(pieces().filter((key) => !seen.has(key))).toEqual([]);
  scrollTo(0);
  expect(rest()).toBeLessThan(3);
});

it('shows the rest of a stage when it is asked for, and takes the reader there', () => {
  open(PORTALS.many);
  rest();
  const more = by('[data-more]');
  const stage = more.dataset.more;
  const hidden = all(`[data-k^="s${stage}."][data-rest]`).length;
  expect(hidden).toBeGreaterThan(0);
  more.click();
  flushSync();
  rest();
  expect(all(`[data-k^="s${stage}."][data-rest]`)).toHaveLength(0);
  expect(
    by(`[data-k="s${stage}.more"] button`).getAttribute('aria-expanded')
  ).toBe('true');
  expect(
    document.activeElement?.closest('.on')?.getAttribute('data-k')
  ).toMatch(new RegExp(`^s${stage}\\.`));
  expect(root()?.dataset.at).toBe(`stage-${Number(stage) + 1}`);
});

it('brings what the keyboard reaches to where it can be seen', () => {
  open(PORTALS.full);
  rest();
  const button = by('.ways [type=submit]');
  vi.spyOn(button, 'matches').mockReturnValue(true);
  button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  rest();
  expect(root()?.dataset.at).toBe('price');
});

it('goes on from where it was when the portal is read again', () => {
  const props = open(PORTALS.full);
  rest();
  by('a[href="#stage-2"]').click();
  rest();
  const before = by('[data-k="s1.name"]').style.transform;
  props.doc = portalDocumentOf(structuredClone(PORTALS.full));
  flushSync();
  rest();
  expect(root()?.dataset.at).toBe('stage-2');
  expect(by('[data-k="s1.name"]').style.transform).toBe(before);
});

it.each([
  ['as they are', [600, 1, 1, 1], undefined, 1, 1],
  ['closer', [900, 600, 1, 1], '1', 1, 1],
  ['with one explained', [900, 800, 600, 1], '2', 1, 1],
  ['smaller', [900, 800, 660, 600], '3', 0.86, 0.99],
  ['no smaller than can be read', [2e3, 2e3, 2e3, 2e3], '3', 0.85, 0.85],
])('sets the ways to pay so that they fit: %s', (_, tall, tight, least, most) => {
  waysHigh = tall;
  open(PORTALS.full);
  rest();
  expect(root()?.dataset.tight).toBe(tight);
  const size = Number(root()?.style.getPropertyValue('--tight') || 1);
  expect(size).toBeGreaterThanOrEqual(least);
  expect(size).toBeLessThanOrEqual(most);
});

it('is a page like any other in a window too low for it, and starts again when it is not', () => {
  [width, high] = [844, 390];
  open(PORTALS.full);
  rest();
  expect(root()?.hasAttribute('data-run')).toBe(false);
  expect(all('.on').filter(({ style }) => style.transform)).toEqual([]);
  expect(by('.for').textContent).not.toContain('\n');
  expect(paint.drawn).toEqual([]);
  [width, high] = WINDOWS[0];
  dispatchEvent(new Event('resize'));
  rest();
  expect(root()?.hasAttribute('data-run')).toBe(true);
  expect(inSight()).toContain('line');
  [width, high] = [844, 390];
  dispatchEvent(new Event('resize'));
  rest();
  expect(root()?.hasAttribute('data-run')).toBe(false);
  expect(all('.on').filter(({ style }) => style.transform)).toEqual([]);
  expect(by('.for').textContent).not.toContain('\n');
});

it('leaves its words as they were when the portal has no stages any more', () => {
  const props = open(PORTALS.full);
  rest();
  expect(by('.for').textContent).toContain('\n');
  // The words themselves are the same: only what was done to them has to go.
  props.doc = portalDocumentOf({ ...PORTALS.full, stages: [] });
  flushSync();
  expect(by('.for').textContent).not.toContain('\n');
  expect(root()?.hasAttribute('data-run')).toBe(false);
  expect(all('.cells .t')).toHaveLength(0);
  expect(paint.gone).toBe(1);
  expect(asked).toHaveLength(0);
  expect(all('.on').filter(({ style }) => style.transform)).toEqual([]);
  expect(root()?.textContent).not.toMatch(/\S\n\S/);
});

it.each([
  true,
  false,
])('is painted from its top to its end, WebGL %s', async (webgl) => {
  const { stages } = PORTALS.full;
  open({
    ...PORTALS.full,
    stages: stages.map((stage, i) => ({ ...stage, imageUrl: `/${i}.jpg` })),
  });
  rest();
  walk();
  const frames = paint.drawn as [Painted[], Frame][];
  expect(paint.asked.size).toBeGreaterThan(1);
  const { makeGround } =
    await vi.importActual<typeof import('./ground')>('./ground');
  const { makePlain } = await import('./plain');
  const colours = betweenColours(MARROW);
  const seen = await play(
    webgl,
    (canvas) =>
      webgl
        ? makeGround(canvas, colours)
        : makePlain(canvas, colours, () => {}),
    paint.asked,
    (view) => {
      view.size(...paint.sizes[0]);
      for (const [all, frame] of frames) view.draw(all, frame, () => 1);
    }
  );
  expect([...new Set(seen.faults)]).toEqual([]);
  // A hair between two slabs is as pale as they are.
  if (webgl) expect(Math.min(...(seen.empty as number[]))).toBeGreaterThan(0.8);
  expect(seen.strokes).toBeGreaterThan(2 * frames.length);
  expect(seen.photographs).toBeGreaterThan(1);
});
