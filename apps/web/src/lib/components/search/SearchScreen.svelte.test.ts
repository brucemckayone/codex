/**
 * The search screen as somebody uses it: how it opens and closes, what it
 * says before and after you type, the keys, and how Back finds it again. The
 * rules it draws from are `$lib/search/screen`'s and tested there; the host
 * that reads its code is tested beside this.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Piece } from '$lib/kinds/filters';
import type { JourneyCardView } from '$lib/page-builder';
import type { SearchRead, SearchStart } from '$lib/server/search';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const app = vi.hoisted(() => ({
  page: { url: new URL('http://bones.lvh.me:3000/'), state: {} },
  landed: null as ((navigation: { type: string }) => void) | null,
  start: vi.fn(),
  search: vi.fn(),
  wide: true,
}));

vi.mock('$app/state', () => ({ page: app.page }));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$app/navigation', () => ({
  afterNavigate: (fn: (navigation: { type: string }) => void) => {
    app.landed = fn;
  },
  goto: vi.fn(),
  replaceState: vi.fn(),
}));
vi.mock('$lib/remote/search.remote', () => ({
  getSearchStart: app.start,
  searchOrg: app.search,
}));
vi.mock('$lib/observability', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('$lib/components/ui/Skeleton/arrive', () => ({
  part: (_root: Element, _late: boolean, write: () => void) => write(),
}));

import Harness from './__fixtures__/SearchScreenHarness.test.svelte';
import SearchScreen from './SearchScreen.svelte';

const piece = (
  id: string,
  title: string,
  over: Partial<Piece> = {}
): Piece => ({
  id,
  title,
  slug: id,
  contentType: 'video',
  thumbnail: null,
  durationSeconds: 600,
  publishedAt: '2026-12-01T00:00:00.000Z',
  featured: false,
  categorySlugs: [],
  organizationSlug: 'bones',
  creator: { id: 'ada', name: 'Ada Okafor' },
  isFree: true,
  ...over,
});
const portal = (id: string, title: string): JourneyCardView => ({
  pageId: id,
  title,
  slug: id,
  kicker: null,
  tagline: null,
  courseId: `course-${id}`,
  courseSlug: id,
  priceCents: 2000,
  stageCount: 3,
  practiceCount: 8,
  featured: false,
  coverImageUrl: null,
});

const start = (over: Partial<SearchStart> = {}): SearchStart => ({
  names: [
    { slug: 'healing', name: 'Healing' },
    { slug: 'ceremony', name: 'Ceremony' },
  ],
  kinds: { ok: true, value: { video: 3, audio: 2, written: 1, portal: 1 } },
  topics: {
    ok: true,
    value: [
      { slug: 'healing', name: 'Healing', coverImageUrl: null, count: 4 },
      { slug: 'ceremony', name: 'Ceremony', coverImageUrl: null, count: 2 },
    ],
  },
  makers: {
    ok: true,
    value: [
      { id: 'ada', name: 'Ada Okafor', count: 5 },
      { id: 'bo', name: 'Bo Lind', count: 1 },
    ],
  },
  popular: { ok: true, value: [] },
  access: {
    ok: true,
    value: { team: false, tierId: null, following: true, bought: [] },
  },
  yours: [],
  who: null,
  ask: null,
  ...over,
});
const read = (
  q: string,
  pieces: Piece[],
  portals: JourneyCardView[] = []
): SearchRead => ({
  q,
  pieces: pieces.map((found) => ({ piece: found, description: null })),
  portals,
});

/** A remote query: awaited, and asked again by its own `refresh`. */
const answers = <T>(value: T) =>
  Object.assign(Promise.resolve(value), { refresh: () => Promise.resolve() });
const fails = () => {
  const failed = Promise.reject(new Error('down'));
  failed.catch(() => {});
  return Object.assign(failed, { refresh: () => Promise.resolve() });
};

let mounted: ReturnType<typeof mount> | null = null;
let harness: { step: (next: boolean) => void };
const onleave = vi.fn();

function draw() {
  mounted = mount(Harness, {
    target: document.body,
    props: { Screen: SearchScreen, onleave },
  });
  harness = mounted as unknown as typeof harness;
  flushSync();
}
const one = <E extends HTMLElement>(selector: string) =>
  document.querySelector<E>(selector);
const all = (selector: string) => [
  ...document.querySelectorAll<HTMLElement>(selector),
];
const screen = () => one('[data-search-screen]') as HTMLElement;
const field = () =>
  one<HTMLInputElement>(
    '[data-search-screen] input[type=search]'
  ) as HTMLInputElement;
const says = () => screen().textContent?.replace(/\s+/g, ' ') ?? '';
const isOpen = () => one('output')?.textContent === 'open';
const button = (name: string | RegExp) =>
  all('[data-search-screen] button, [data-search-screen] a').find((el) => {
    const said = el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '';
    return typeof name === 'string' ? said === name : name.test(said);
  });
const press = (el: HTMLElement | null | undefined) => {
  if (!el) throw new Error('nothing to press');
  el.click();
  flushSync();
};
const key = (
  name: string,
  on: EventTarget = document.activeElement ?? document.body
) => {
  on.dispatchEvent(
    new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
  );
  flushSync();
};
/** What is due now, and what that starts. */
async function settle(ms = 0) {
  flushSync();
  await vi.advanceTimersByTimeAsync(ms);
  flushSync();
}
async function open() {
  press(one('.action-bar__search'));
  await settle();
}
async function type(words: string) {
  field().value = words;
  field().dispatchEvent(new Event('input', { bubbles: true }));
  await settle(250);
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  app.page.url = new URL('http://bones.lvh.me:3000/');
  app.landed = null;
  onleave.mockReset();
  app.start.mockReset().mockImplementation(() => answers(start()));
  app.search.mockReset().mockImplementation(() => answers(read('', [])));
  // jsdom lays nothing out: everything drawn has a box here.
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(
    () => [{}] as unknown as DOMRectList
  );
  Element.prototype.animate = vi.fn(() => {
    const animation = {
      onfinish: null as (() => void) | null,
      finished: Promise.resolve(),
    };
    queueMicrotask(() => animation.onfinish?.());
    return animation as unknown as Animation;
  });
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width: 64rem') ? app.wide : false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  }));
  app.wide = true;
});

afterEach(async () => {
  if (mounted) await unmount(mounted);
  mounted = null;
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('opening and closing', () => {
  it('opens over the page with the field ready, and goes back to its button', async () => {
    draw();
    expect(screen().hidden).toBe(true);
    await open();
    expect(screen().hidden).toBe(false);
    expect(document.activeElement).toBe(field());
    expect(document.documentElement.hasAttribute('data-search-open')).toBe(
      true
    );
    key('Escape');
    await settle();
    expect(isOpen()).toBe(false);
    expect(screen().hidden).toBe(true);
    expect(document.documentElement.hasAttribute('data-search-open')).toBe(
      false
    );
    expect(document.activeElement).toBe(one('.action-bar__search'));
  });

  it('opens on / and on Command and K, but not while somebody types in a field', async () => {
    draw();
    key('/', document.body);
    expect(isOpen()).toBe(true);
    key('Escape');
    await settle();
    const other = document.createElement('input');
    document.body.appendChild(other);
    other.focus();
    key('/', other);
    expect(isOpen()).toBe(false);
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'k',
        metaKey: true,
        cancelable: true,
      })
    );
    flushSync();
    expect(isOpen()).toBe(true);
  });

  it('starts where you were, and everywhere from the sidebar’s', async () => {
    app.page.url = new URL('http://bones.lvh.me:3000/topics/healing');
    draw();
    await open();
    expect(button(/^Healing, remove$/)).toBeTruthy();
    expect(app.start).toHaveBeenLastCalledWith({
      orgId: 'org-1',
      kind: null,
      topic: 'healing',
    });
    key('Escape');
    await settle();
    press(one('.rail-search-btn'));
    await settle();
    expect(button(/remove$/)).toBeUndefined();
    expect(says()).toContain('Searching all of Bones');
  });
});

describe('before anything is typed', () => {
  it('shows the topics, the makers and what a membership would open', async () => {
    app.start.mockImplementation(() =>
      answers(start({ ask: { kind: 'members', count: 7 } }))
    );
    draw();
    await open();
    expect(
      all('[data-search-screen] a[href^="/topics/"]').map((a) =>
        a.getAttribute('href')
      )
    ).toEqual(['/topics/healing', '/topics/ceremony']);
    expect(says()).toContain('Made by');
    expect(button(/Bo Lind/)).toBeTruthy();
    expect(says()).toContain('Members can play 7 more pieces.');
    expect(one('[data-search-screen] a[href="/pricing"]')).toBeTruthy();
  });

  it('says that it was not read, and reads it again', async () => {
    app.start.mockImplementation(fails);
    draw();
    await open();
    expect(says()).toContain('This part didn’t load.');
    app.start.mockImplementation(() => answers(start()));
    press(button('Try again'));
    await settle();
    expect(says()).not.toContain('This part didn’t load.');
    expect(one('[data-search-screen] a[href="/topics/healing"]')).toBeTruthy();
  });

  it('keeps what was looked for in this browser, one or all to be forgotten', async () => {
    app.search.mockImplementation(() =>
      answers(read('smoke', [piece('a', 'Smoke')]))
    );
    draw();
    await open();
    await type('smoke');
    press(one('[data-search-screen] a[data-sr-key]'));
    app.landed?.({ type: 'link' });
    await settle();
    press(one('.action-bar__search'));
    await settle();
    expect(field().value).toBe('');
    expect(says()).toContain('Recent searches');
    press(button(/^smoke$/));
    await settle();
    expect(field().value).toBe('smoke');
    press(button('Clear the words'));
    await settle();
    press(button('Remove smoke from recent searches'));
    await settle();
    expect(says()).not.toContain('Recent searches');
    expect(localStorage.getItem('codex-search-recent')).toBeNull();
  });
});

describe('as you type', () => {
  it('asks once the typing rests, from three letters on', async () => {
    draw();
    await open();
    await type('sm');
    expect(app.search).not.toHaveBeenCalled();
    expect(says()).toContain('Type 3 letters or more to search.');
    field().value = 'smo';
    field().dispatchEvent(new Event('input', { bubbles: true }));
    await settle(100);
    await type('smoke');
    expect(app.search).toHaveBeenCalledTimes(1);
    expect(app.search).toHaveBeenCalledWith({ orgId: 'org-1', q: 'smoke' });
  });

  it('puts the best first, then each kind, and marks what matched', async () => {
    app.search.mockImplementation(() =>
      answers(
        read(
          'smoke',
          [
            piece('a', 'Smoke and copal'),
            piece('b', 'Working with smoke', { contentType: 'audio' }),
          ],
          [portal('p', 'The smoke path')]
        )
      )
    );
    draw();
    await open();
    await type('smoke');
    expect(says()).toContain('3 results for “smoke” in all of Bones');
    expect(
      all('[data-search-screen] a[data-sr-key]').map((a) =>
        a.getAttribute('data-sr-key')
      )
    ).toHaveLength(3);
    expect(
      all('[data-search-screen] mark').map((mark) => mark.textContent)
    ).toContain('Smoke');
    expect(
      all('[data-search-screen] h2').map((h) =>
        h.textContent?.replace(/\s+/g, ' ').trim()
      )
    ).toEqual(['Best match', 'Portals 1', 'Recordings 1']);
  });

  it('says that the search did not answer, never that there is nothing', async () => {
    app.search.mockImplementation(fails);
    draw();
    await open();
    await type('smoke');
    expect(one('[role="alert"]')?.textContent).toContain(
      'Search didn’t answer'
    );
    expect(says()).not.toContain('Nothing matches');
    app.search.mockImplementation(() =>
      answers(read('smoke', [piece('a', 'Smoke')]))
    );
    press(button('Try again'));
    await settle();
    expect(one('[role="alert"]')).toBeNull();
    expect(one('[data-search-screen] a[data-sr-key]')).toBeTruthy();
  });

  it('says that nothing matches, and offers the topics', async () => {
    draw();
    await open();
    await type('zebra');
    expect(says()).toContain('Nothing matches “zebra”.');
    expect(one('[data-search-screen] a[href="/topics/healing"]')).toBeTruthy();
  });

  it('counts what lies outside where it looks, and goes there', async () => {
    app.page.url = new URL('http://bones.lvh.me:3000/listen');
    app.search.mockImplementation(() =>
      answers(
        read('smoke', [
          piece('a', 'Smoke', { contentType: 'audio' }),
          piece('b', 'Smoke again'),
        ])
      )
    );
    draw();
    await open();
    await type('smoke');
    expect(all('[data-search-screen] a[data-sr-key]')).toHaveLength(2);
    expect(says()).toContain('One more in the rest of Bones');
    press(
      all('[data-search-screen] button').findLast((el) =>
        /Search all of Bones/.test(el.textContent ?? '')
      )
    );
    await settle();
    expect(says()).not.toContain('in the rest of Bones');
    expect(button(/remove$/)).toBeUndefined();
  });

  it('shows all of one kind at a press', async () => {
    app.search.mockImplementation(() =>
      answers(
        read(
          'smoke',
          Array.from({ length: 9 }, (_, i) => piece(`v${i}`, `Smoke ${i}`))
        )
      )
    );
    draw();
    await open();
    await type('smoke');
    const before = all('[data-search-screen] a[data-sr-key]').length;
    press(button(/^See all/));
    await settle();
    expect(all('[data-search-screen] a[data-sr-key]').length).toBeGreaterThan(
      before
    );
    expect(all('[data-search-screen] a[data-sr-key]')).toHaveLength(9);
  });
});

describe('the keyboard', () => {
  const found = async () => {
    app.search.mockImplementation(() =>
      answers(read('smoke', [piece('a', 'Smoke'), piece('b', 'Smoke again')]))
    );
    draw();
    await open();
    await type('smoke');
  };

  it('moves down into the results, and up out of them to the words', async () => {
    await found();
    const rows = all('[data-search-screen] .sr__body [data-sr-nav]');
    key('ArrowDown');
    expect(document.activeElement).toBe(rows[0]);
    key('ArrowDown');
    expect(document.activeElement).toBe(rows[1]);
    key('ArrowUp');
    key('ArrowUp');
    expect(document.activeElement).toBe(field());
    rows[0]?.focus();
    key('q');
    expect(document.activeElement).toBe(field());
  });

  it('opens the best match on Enter at a computer', async () => {
    await found();
    const opened = vi.fn((event: Event) => event.preventDefault());
    document.addEventListener('click', opened);
    const send = () => {
      one('[data-search-screen] form')?.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      );
      flushSync();
    };
    send();
    expect(opened).toHaveBeenCalledTimes(1);
    expect(
      (opened.mock.calls[0]?.[0].target as HTMLElement).closest('a')?.dataset
        .srKey
    ).toContain('a');
    document.removeEventListener('click', opened);
  });
});

describe('the keyboard of a phone', () => {
  it('is put away on Enter, and the results stay', async () => {
    app.wide = false;
    app.search.mockImplementation(() =>
      answers(read('smoke', [piece('a', 'Smoke')]))
    );
    draw();
    await open();
    await type('smoke');
    const opened = vi.fn((event: Event) => event.preventDefault());
    document.addEventListener('click', opened);
    one('[data-search-screen] form')?.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );
    flushSync();
    expect(opened).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(field());
    expect(one('[data-search-screen] a[data-sr-key]')).toBeTruthy();
    document.removeEventListener('click', opened);
  });
});

describe('Back', () => {
  it('finds the search as it was, on the result that was opened', async () => {
    app.search.mockImplementation(() =>
      answers(read('smoke', [piece('a', 'Smoke'), piece('b', 'Smoke again')]))
    );
    draw();
    await open();
    await type('smoke');
    const second = all('[data-search-screen] a[data-sr-key]')[1] as HTMLElement;
    second.addEventListener('click', (event) => event.preventDefault());
    press(second);
    app.landed?.({ type: 'link' });
    await settle();
    expect(onleave).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
    // Longer than a press is remembered: Back is not one.
    await settle(2000);
    harness.step(true);
    await settle(250);
    expect(field().value).toBe('smoke');
    expect((document.activeElement as HTMLElement).dataset.srKey).toBe(
      second.dataset.srKey
    );
  });

  it('starts afresh from its button', async () => {
    draw();
    await open();
    await type('smoke');
    key('Escape');
    await settle(2000);
    await open();
    expect(field().value).toBe('');
  });

  it('goes with the page when a place in the sidebar is pressed, and is there on Back', async () => {
    draw();
    await open();
    await type('smoke');
    app.landed?.({ type: 'link' });
    await settle(2000);
    expect(isOpen()).toBe(false);
    harness.step(true);
    await settle();
    expect(field().value).toBe('smoke');
  });
});
