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
import { askFor } from '../__fixtures__/ask';
import { play } from '../__fixtures__/canvas';
import { watcher } from '../__fixtures__/watcher';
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
/** How far apart they stand, where they stand under each other. */
const PIECE = 200;
let asked: FrameRequestCallback[] = [];
let still = false;
let top = 0;
let [width, high]: readonly [number, number] = WINDOWS[0];
let clock = 0;
/** How tall the ways to pay are: as they are (0), closer (1), with one explained (2); and by how much smaller they are set. */
let waysHigh: (step: number, size: number) => number = () => 380;
/** How tall what somebody said is: as it is, and at each step smaller. */
let voiceHigh: readonly number[] = [];
/** How many times the ways to pay were measured: once or more each time the page is read. */
let read = 0;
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
  if (el.matches('.ways')) {
    read++;
    const size = Number(root()?.style.getPropertyValue('--tight') || 1);
    return share(0.43, waysHigh(Number(root()?.dataset.tight ?? 0), size));
  }
  if (el.matches('.voice')) {
    const fit = root()?.style.getPropertyValue('--fit') ?? '';
    return share(0.33, voiceHigh[['', '0.9', '0.8'].indexOf(fit)]);
  }
  if (el.matches('.faq')) return share(0.43, 380);
  if (el.matches('.words')) return share(0.33, 240);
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
  // What every drawn page stands in (`SalesPage.svelte`).
  document.body.className = 'dp';
  asked = [];
  still = false;
  top = 0;
  [width, high] = WINDOWS[0];
  waysHigh = () => 380;
  voiceHigh = [240, 240, 240];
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
    watcher((tell) => tell())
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
    function (this: Element) {
      // As the page scrolls by itself, its pieces stand under each other.
      const plain = this !== root() && !root()?.hasAttribute('data-run');
      const i = plain ? all('.on[data-k]').indexOf(this as HTMLElement) : 0;
      return new DOMRect(0, Math.max(0, i) * PIECE - top, width, high);
    }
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
/** Lets every frame come that is asked for, until none is. The morning goes on for half a minute, with a wait before each of its frames: some 1,400 steps. */
function rest(): number {
  let count = 0;
  for (; asked.length || vi.getTimerCount(); count++) {
    // Said at the first stop, or a page that never rests takes minutes to fail.
    if (count > 2000) throw new Error(`Still moving at ${top} px`);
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

it('comes to a part the maker asks for, and leaves the keyboard where somebody types', () => {
  open(PORTALS.full);
  rest();
  // A part that has no stop of its own: it stands with something else.
  for (const [part, key] of [
    ['price', 'ways'],
    ['stage-2', 's1.name'],
    ['voices', 'voice.0'],
  ]) {
    expect(askFor(part)).toEqual({ went: true, types: true });
    rest();
    expect(inSight()).toContain(key);
  }
});

it('opens at the part its address names', () => {
  history.replaceState(null, '', '/#price');
  open(PORTALS.full);
  rest();
  expect(root()?.dataset.at).toBe('price');
});

it('draws the morning at half the pace once nothing else moves, and then rests', () => {
  open(PORTALS.full);
  rest();
  const { stages } = portalDocumentOf(PORTALS.full);
  top = 0;
  by(`a[href="#stage-${stages.length}"]`).click();
  let quick = 0;
  let slow = 0;
  while (asked.length || vi.getTimerCount()) {
    if (asked.length) quick++;
    else slow++;
    if (quick + slow > 4000) throw new Error('It never rests');
    const now = asked;
    asked = [];
    clock += 16;
    vi.advanceTimersByTime(16);
    for (const frame of now) frame(clock);
  }
  // It gets light for half a minute, and the stone has come up long before.
  expect(slow).toBeGreaterThan(quick / 2);
  expect(asked).toHaveLength(0);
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
  ['as they are', () => 600, undefined, 1, 1],
  ['closer', (step) => (step ? 600 : 900), '1', 1, 1],
  // Here they are compared: each says what it is for as long as all of them fit.
  [
    'a little smaller',
    (step, size) => (step ? 660 * size : 900),
    '1',
    0.86,
    0.99,
  ],
  [
    'with one explained',
    (step, size) => (step < 2 ? 900 * size : 600),
    '2',
    1,
    1,
  ],
  [
    'and that smaller',
    (step, size) => (step < 2 ? 900 : 660) * size,
    '2',
    0.86,
    0.99,
  ],
] as [
  string,
  typeof waysHigh,
  string | undefined,
  number,
  number,
][])('sets the ways to pay so that they fit: %s', (_, tall, tight, least, most) => {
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

function sizeTo(w: number, h: number): void {
  [width, high] = [w, h];
  dispatchEvent(new Event('resize'));
  rest();
}

it('keeps the reader where they were when the window is another size', () => {
  open(PORTALS.full);
  rest();
  by('a[href="#stage-2"]').click();
  rest();
  // On from where the stage begins, to what is in it.
  scrollTo(top + 0.9 * high);
  expect(root()?.dataset.at).toBe('stage-2');
  expect(inSight()).toContain('words');
  expect(inSight()).not.toContain('s1.name');
  for (const [w, h] of [
    [1920, 1080],
    [390, 844],
    [1440, 900],
  ]) {
    sizeTo(w, h);
    expect(root()?.dataset.at).toBe('stage-2');
    expect(inSight()).toContain('words');
  }
});

it('keeps the reader where they were when the window gets too low for it, and back', () => {
  open(PORTALS.full);
  rest();
  by('a[href="#stage-2"]').click();
  rest();
  sizeTo(844, 390);
  expect(root()?.hasAttribute('data-run')).toBe(false);
  const el = by('[data-k="s1.gloss"]');
  expect(el.getBoundingClientRect().top).toBeCloseTo(0.2 * innerHeight);
  sizeTo(1440, 900);
  expect(root()?.dataset.at).toBe('stage-2');
});

it('starts where somebody has read to already, whatever its address says', () => {
  history.replaceState(null, '', '/#price');
  [width, high] = [844, 390];
  open(PORTALS.full);
  rest();
  const i = all('.on[data-k]').indexOf(by('[data-k="s2.name"]'));
  top = i * PIECE - innerHeight / 2 + 1;
  sizeTo(1440, 900);
  expect(root()?.dataset.at).toBe('stage-3');
  // And the address is not asked again.
  by('a[href="#stage-1"]').click();
  rest();
  sizeTo(1300, 800);
  expect(root()?.dataset.at).toBe('stage-1');
});

it('leaves no word hidden that was kept back when the page was read again', () => {
  open(PORTALS.full);
  rest();
  // A little on from the opening: who it is for is kept back until they are there.
  scrollTo(0.3 * high);
  expect(by('.for').dataset.wait).toBe('');
  // They read on in the same moment as the window changes, before anything rests.
  [width, high] = [1300, 800];
  dispatchEvent(new Event('resize'));
  scrollTo(top + 0.6 * high);
  expect(inSight()).toContain('for');
});

it('reads nothing again when only a phone’s own bars have come or gone', () => {
  open(PORTALS.full);
  rest();
  read = 0;
  vi.stubGlobal('innerHeight', innerHeight + 60);
  dispatchEvent(new Event('resize'));
  rest();
  expect(read).toBe(0);
  sizeTo(1300, 800);
  expect(read).toBeGreaterThan(0);
});

it('leaves the letters of the title alone when they say the same: a finger may be on them', () => {
  const props = open(PORTALS.full);
  rest();
  const cells = all('.cells .t');
  expect(cells.length).toBeGreaterThan(1);
  props.doc = portalDocumentOf(structuredClone(PORTALS.full));
  flushSync();
  expect(all('.cells .t')).toEqual(cells);
  expect(all('.cells .t')[0]).toBe(cells[0]);
});

it('takes them to what the stage is about, when that is all there was to ask for', () => {
  const { stages } = PORTALS.many;
  open({
    ...PORTALS.many,
    stages: stages.map((stage) => ({
      ...stage,
      about: 'What this stage is about.',
      practices: stage.practices.slice(0, 2),
    })),
  });
  rest();
  const more = by('[data-more]');
  expect(more.textContent).toContain('More about this stage');
  const about = by(`[data-k="s${more.dataset.more}.about"]`);
  more.click();
  flushSync();
  rest();
  expect(document.activeElement).toBe(about);
  expect(inSight()).toContain(about.dataset.k);
  by(`[data-more="${more.dataset.more}"]`).click();
  flushSync();
  rest();
  expect(document.activeElement?.hasAttribute('data-more')).toBe(true);
});

it('sets the words smaller where they do not fit', () => {
  voiceHigh = [900, 700, 500];
  open(PORTALS.full);
  rest();
  expect(root()?.style.getPropertyValue('--fit')).toBe('0.8');
  expect(root()?.hasAttribute('data-run')).toBe(true);
});

it('explains only the chosen one before its letters are too small to be read', () => {
  // They are 17 px here, and never set under 16 while each of them is explained.
  vi.stubGlobal('getComputedStyle', () => ({ fontSize: '17px' }));
  waysHigh = (step, size) => (step < 2 ? 700 * size : 600);
  open(PORTALS.full);
  rest();
  expect(root()?.dataset.tight).toBe('2');
  expect(root()?.style.getPropertyValue('--tight')).toBe('');
});

it('goes on until the ways to pay fit, for not all of them gets smaller', () => {
  // The button and the words under it keep their size.
  waysHigh = (_, size) => 250 + 420 * size;
  open(PORTALS.full);
  rest();
  expect(root()?.hasAttribute('data-run')).toBe(true);
  expect(Number(root()?.style.getPropertyValue('--tight'))).toBeLessThan(0.95);
});

it.each([
  ['what somebody said', 2e3, 380],
  ['the ways to pay', 240, 2e3],
])('is a page like any other where a text has no room at any size: %s', (_, voice, ways) => {
  voiceHigh = Array(3).fill(voice);
  waysHigh = () => ways;
  open(PORTALS.full);
  rest();
  expect(root()?.hasAttribute('data-run')).toBe(false);
  expect(root()?.style.getPropertyValue('--fit')).toBe('');
  expect(all('.on').filter(({ style }) => style.transform)).toEqual([]);
});

it.each([
  ['stand under the last question', 1, true],
  ['stand by themselves where a shut answer would come down on them', 9, false],
])('has the last links clear of every answer: they %s', (_, times, together) => {
  const props = open(PORTALS.full);
  const [first] = props.doc.faq;
  props.doc = {
    ...props.doc,
    faq: [
      first,
      { ...first, a: 'It is still here when you are. '.repeat(times) },
    ],
  };
  flushSync();
  rest();
  scrollTo(long() - high);
  expect(all('.faq')).toHaveLength(1);
  expect(inSight()).toContain('end');
  expect(inSight().includes('faq.0')).toBe(together);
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
  if (webgl) {
    expect(Math.min(...(seen.empty as number[]))).toBeGreaterThan(0.8);
    // The shader divides by the stone's size: a shadow of one that has none is black specks along the slab's edge.
    const shaded = (seen.fours.get('u_hold') ?? []).filter(([, , k]) => k > 0);
    expect(shaded.length).toBeGreaterThan(0);
    expect(shaded.filter(([, size]) => !size)).toEqual([]);
  }
  expect(seen.strokes).toBeGreaterThan(2 * frames.length);
  expect(seen.photographs).toBeGreaterThan(1);
});
