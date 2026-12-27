/**
 * Search as the look draws it, used as somebody uses it. What it shares with
 * every other space's (opening, the focus, the keys, Back) is tested once with
 * today's screen; here that this one keeps to it, and what is its own: finding
 * in what the browser holds, the words in the address, and what it says when
 * nothing answers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Piece } from '$lib/kinds/filters';
import type { OrgCatalogue } from '$lib/org-copy/sets';
import type { SearchRead, SearchStart } from '$lib/server/search';
import type { TopicPortal } from '$lib/topics/page';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const app = vi.hoisted(() => ({
  page: {
    url: new URL('http://localhost:3000/'),
    state: {},
    data: { user: null as { name: string } | null },
  },
  landed: [] as ((navigation: { type: string }) => void)[],
  start: vi.fn(),
  search: vi.fn(),
  catalogue: undefined as unknown,
  words: null as { lines: object; portals: Record<string, string[]> } | null,
  asking: false,
  askWords: vi.fn(),
  /** What this browser's rows hold of what they have begun and finished. */
  rows: [] as object[],
}));

vi.mock('$app/state', () => ({
  page: app.page,
  navigating: { to: null },
}));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$app/navigation', async () =>
  (await import('$tests/utils/kit')).navigation({
    afterNavigate: (fn: (navigation: { type: string }) => void) => {
      app.landed.push(fn);
    },
  })
);
vi.mock('$lib/remote/search.remote', () => ({
  getSearchStart: app.start,
  searchOrg: app.search,
}));
vi.mock('$lib/org-copy/org-copy.svelte', () => ({
  orgCopy: { sets: () => ({ catalogue: app.catalogue }) },
}));
vi.mock('$lib/collections', () => ({
  progressCollection: { state: new Map() },
  libraryCollection: { state: new Map() },
  useLiveQuery: (_: unknown, __: unknown, given: { ssrData: unknown[] }) => ({
    data: app.rows.length > 0 ? app.rows : given.ssrData,
  }),
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: { state: new Map() },
  savePiece: vi.fn(),
  unsavePiece: vi.fn(),
  loadSavedFromServer: vi.fn(async () => false),
}));
vi.mock('$lib/org-copy/words.svelte', () => ({
  orgWords: {
    of: () => app.words,
    asking: () => app.asking,
    ask: app.askWords,
  },
}));
vi.mock('$lib/components/player/global-player.svelte', () => ({
  player: { upNext: false, piece: null, queue: [] },
}));
vi.mock('$lib/observability', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('$lib/components/ui/Skeleton/arrive', () => ({
  part: (_root: Element, _late: boolean, write: () => void) => write(),
}));

import Harness from '$lib/components/search/__fixtures__/SearchScreenHarness.test.svelte';
import Search from './Search.svelte';
import VisitorSearch from './VisitorSearch.svelte';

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
  creator: { id: 'lu', name: 'Luzura Peralta' },
  isFree: true,
  ...over,
});
const bone: TopicPortal = {
  pageId: 'bone',
  title: 'Bone Deep',
  slug: 'bone',
  kicker: null,
  tagline: 'Down to what holds you',
  courseId: 'course-bone',
  courseSlug: 'bone',
  priceCents: 2000,
  stageCount: 3,
  practiceCount: 8,
  featured: false,
  coverImageUrl: null,
  categorySlugs: ['healing'],
};
const kind = (...pieces: Piece[]) => ({
  ok: true as const,
  pieces,
  total: pieces.length,
  capped: false,
});
const topic = (slug: string, name: string, leadIn: string | null = null) => ({
  id: slug,
  slug,
  name,
  leadIn,
  description: `What ${name} is.`,
  coverImageUrl: null,
  contentCount: 2,
});
const held = (): OrgCatalogue =>
  ({
    topics: {
      ok: true,
      value: [
        topic('breathwork', 'Breathwork', 'To settle'),
        topic('healing', 'Healing', 'To mend'),
        topic('ceremony', 'Ceremony', 'To mark'),
      ],
    },
    kinds: {
      video: kind(
        piece('copal', 'Copal and Smoke', { categorySlugs: ['ceremony'] }),
        piece('smoke-two', 'Smoke Bath', { categorySlugs: ['healing'] }),
        piece('held', 'Held', { categorySlugs: ['healing'] })
      ),
      audio: kind(
        piece('ocean', 'Ocean Breath', {
          contentType: 'audio',
          categorySlugs: ['breathwork'],
        }),
        piece('smoke-low', 'Low Smoke', {
          contentType: 'audio',
          categorySlugs: ['ceremony'],
        })
      ),
      written: kind(),
    },
    portals: { ok: true, value: [bone] },
  }) as unknown as OrgCatalogue;

const start = (over: Partial<SearchStart> = {}): SearchStart =>
  ({
    names: [
      { slug: 'breathwork', name: 'Breathwork' },
      { slug: 'healing', name: 'Healing' },
      { slug: 'ceremony', name: 'Ceremony' },
    ],
    kinds: { ok: true, value: { video: 3, audio: 2, written: 0, portal: 1 } },
    topics: {
      ok: true,
      value: [
        { slug: 'healing', name: 'Healing', coverImageUrl: null, count: 3 },
        { slug: 'ceremony', name: 'Ceremony', coverImageUrl: null, count: 2 },
      ],
    },
    makers: {
      ok: true,
      value: [{ id: 'lu', name: 'Luzura Peralta', count: 6 }],
    },
    popular: { ok: true, value: [{ piece: piece('pop', 'Much Opened') }] },
    access: {
      ok: true,
      value: { team: false, tierId: null, following: true, bought: [] },
    },
    yours: [],
    who: null,
    ask: null,
    ...over,
  }) as SearchStart;
const TWO_MAKERS = {
  ok: true as const,
  value: [
    { id: 'lu', name: 'Luzura Peralta', count: 5 },
    { id: 'bo', name: 'Bo Lind', count: 1 },
  ],
};
const read = (
  q: string,
  found: { piece: Piece; description: string | null }[] = []
): SearchRead => ({ q, pieces: found, portals: [] });

const answers = <T>(value: T) =>
  Object.assign(Promise.resolve(value), { refresh: () => Promise.resolve() });
const fails = () => {
  const failed = Promise.reject(new Error('down'));
  failed.catch(() => {});
  return Object.assign(failed, { refresh: () => Promise.resolve() });
};
const never = () =>
  Object.assign(new Promise<never>(() => {}), {
    refresh: () => Promise.resolve(),
  });

let mounted: ReturnType<typeof mount> | null = null;
const onleave = vi.fn();
function draw(Screen: typeof Search = Search) {
  mounted = mount(Harness, {
    target: document.body,
    props: { Screen, onleave },
  });
  flushSync();
}
const step = (open: boolean) => {
  (mounted as unknown as { step: (next: boolean) => void }).step(open);
  flushSync();
};
const one = <E extends HTMLElement>(selector: string) =>
  document.querySelector<E>(selector);
const all = (selector: string) => [
  ...document.querySelectorAll<HTMLElement>(selector),
];
const screen = () => one('[data-search-screen]') as HTMLElement;
const field = () =>
  one<HTMLInputElement>('.sr input[type=search]') as HTMLInputElement;
const says = () => screen().textContent?.replace(/\s+/g, ' ') ?? '';
const isOpen = () => one('output')?.textContent === 'open';
const button = (name: string | RegExp) =>
  all('.sr button, .sr a').find((el) => {
    const said = (el.getAttribute('aria-label') ?? el.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    return typeof name === 'string' ? said === name : name.test(said);
  });
const press = (el: HTMLElement | null | undefined) => {
  if (!el) throw new Error('nothing to press');
  el.click();
  flushSync();
};
const key = (name: string) => {
  (document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
  );
  flushSync();
};
const found = () =>
  all('.sr a[data-sr-key]').map((a) => a.dataset.srKey?.split(':')[1]);
const ways = () => all('.sr [data-topic-way]').map((a) => a.dataset.topicWay);
async function settle(ms = 0) {
  flushSync();
  await vi.advanceTimersByTimeAsync(ms);
  flushSync();
}
async function open() {
  press(one('.action-bar__search'));
  await settle();
}
/** The column of choices, which stays open for a visit once it was opened. */
async function openFilters() {
  if (!one('.fl')) press(one('.sr [data-filters]'));
  await settle();
}
async function type(words: string, ms = 400) {
  field().value = words;
  field().dispatchEvent(new Event('input', { bubbles: true }));
  await settle(ms);
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  history.replaceState(null, '', '/');
  app.page.url = new URL('http://localhost:3000/');
  app.landed = [];
  app.catalogue = held();
  app.words = { lines: {}, portals: { bone: ['Night Breathing'] } };
  app.asking = false;
  app.rows = [];
  app.askWords.mockReset();
  onleave.mockReset();
  app.start.mockReset().mockImplementation(() => answers(start()));
  app.search.mockReset().mockImplementation(({ q }) => answers(read(q)));
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(
    () => [{}] as unknown as DOMRectList
  );
  Element.prototype.animate = vi.fn(() => {
    const animation = {
      onfinish: null as (() => void) | null,
      finished: Promise.resolve(),
      cancel() {},
      finish() {},
      play() {},
    };
    queueMicrotask(() => animation.onfinish?.());
    return animation as unknown as Animation;
  });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width: 64rem'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  }));
});

afterEach(async () => {
  if (mounted) await unmount(mounted);
  mounted = null;
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('before anything is typed', () => {
  it('has the field ready, and the topics as ways in', async () => {
    draw();
    await open();
    expect(document.activeElement).toBe(field());
    expect(ways()).toEqual(['breathwork', 'healing', 'ceremony']);
    expect(says()).toContain('To settle');
  });

  it('calls nothing popular, for nothing counts what is opened', async () => {
    draw();
    await open();
    expect(says()).not.toMatch(/popular|Much Opened/i);
  });

  it('names who makes things only where there is more than one of them', async () => {
    draw();
    await open();
    expect(says()).not.toContain('Luzura');
    key('Escape');
    await settle();
    app.start.mockImplementation(() => answers(start({ makers: TWO_MAKERS })));
    await unmount(mounted as NonNullable<typeof mounted>);
    draw();
    await open();
    press(button(/^Bo Lind/));
    await settle(400);
    expect(location.hash).toBe('#search=&maker=bo');
  });

  it('says what a membership would open', async () => {
    app.start.mockImplementation(() =>
      answers(start({ ask: { kind: 'members', count: 7 } }))
    );
    draw();
    await open();
    expect(says()).toContain('7 more');
    expect(one('.sr a[href="/pricing"]')).toBeTruthy();
  });

  it('keeps what they looked for, one or all of it to be forgotten', async () => {
    draw();
    await open();
    for (const words of ['copal', 'ocean']) {
      await type(words);
      press(one('.sr a[data-sr-key]'));
    }
    await type('');
    expect(all('[data-sr-recent]').map((el) => el.textContent?.trim())).toEqual(
      ['ocean', 'copal']
    );
    press(button('Forget “ocean”'));
    await settle();
    expect(all('[data-sr-recent]')).toHaveLength(1);
    press(one('[data-sr-recent]'));
    await settle(400);
    expect(field().value).toBe('copal');
    await type('');
    press(button('Forget these'));
    expect(all('[data-sr-recent]')).toHaveLength(0);
  });

  it('asks how they feel only where a topic here answers to a feeling', async () => {
    draw();
    await open();
    expect(field().placeholder).toBe('A word, or how you feel');
    await unmount(mounted as NonNullable<typeof mounted>);
    const theirs = [
      topic('deep-dives', 'Deep Dives'),
      topic('ritual', 'Ritual'),
    ];
    app.catalogue = {
      ...held(),
      topics: { ok: true, value: theirs },
    } as OrgCatalogue;
    app.start.mockImplementation(() =>
      answers(start({ topics: { ok: true, value: [] } }))
    );
    draw();
    await open();
    expect(field().placeholder).toBe('A word or a name');
  });

  it('with nothing read yet has shapes, and with nothing read at all says so', async () => {
    app.catalogue = undefined;
    app.start.mockImplementation(never);
    draw();
    await open();
    expect(one('.sr [aria-hidden="true"] .skeleton')).toBeTruthy();
    await unmount(mounted as NonNullable<typeof mounted>);
    app.start.mockImplementation(fails);
    draw();
    await open();
    expect(says()).toContain('The topics could not be read just now.');
    app.start.mockImplementation(() => answers(start()));
    press(button('Try again'));
    await settle();
    expect(ways()).toEqual(['healing', 'ceremony']);
  });
});

describe('finding', () => {
  it('finds what the browser holds from the first letter, and asks the server from the third', async () => {
    draw();
    await open();
    await type('sm', 0);
    expect(found()).toEqual(
      expect.arrayContaining(['copal', 'smoke-two', 'smoke-low'])
    );
    await settle(400);
    expect(app.search).not.toHaveBeenCalled();
    await type('smo');
    expect(app.search).toHaveBeenCalledWith({ orgId: 'org-1', q: 'smo' });
  });

  it('adds what only the server finds, with the words that found it', async () => {
    app.search.mockImplementation(({ q }) =>
      answers(
        read(q, [
          {
            piece: piece('far', 'Candle Work'),
            description: 'A long evening with smoke and salt.',
          },
        ])
      )
    );
    draw();
    await open();
    await type('smoke');
    expect(found()).toContain('far');
    expect(found()).toContain('copal');
    const row = one('.sr a[data-sr-key="piece:far"]')?.closest('li');
    expect(row?.querySelector('mark')?.textContent).toBe('smoke');
  });

  it('keeps what it holds when the server does not answer, and says what is missing', async () => {
    app.search.mockImplementation(fails);
    draw();
    await open();
    await type('smoke');
    expect(found()).toContain('copal');
    expect(says()).toContain(
      'What is written about each piece could not be searched just now.'
    );
    app.search.mockImplementation(({ q }) => answers(read(q)));
    press(button('Try again'));
    await settle();
    expect(says()).not.toContain('could not be searched');
  });

  it('does not say nothing while the server is still to answer', async () => {
    app.search.mockImplementation(never);
    draw();
    await open();
    await type('zebra');
    expect(says()).not.toContain('Nothing for');
    expect(one('.sr [aria-hidden="true"] .skeleton')).toBeTruthy();
  });

  it('finds a portal by a practice in it, and says which', async () => {
    draw();
    expect(app.askWords).not.toHaveBeenCalled();
    await open();
    expect(app.askWords).toHaveBeenCalledOnce();
    await type('night');
    expect(found()).toEqual(['bone']);
    expect(says()).toContain('In it: Night Breathing');
    await type('bone');
    expect(says()).not.toContain('In it:');
  });

  it('never says that nothing has a name it has not been told yet', async () => {
    app.words = null;
    app.asking = true;
    draw();
    await open();
    await type('ni');
    expect(says()).not.toContain('Nothing');
    expect(one('.sr [aria-hidden="true"] .skeleton')).toBeTruthy();
    await unmount(mounted as NonNullable<typeof mounted>);
    // Asked, and not answered.
    app.asking = false;
    draw();
    await open();
    await type('ni');
    expect(says()).not.toContain('Nothing');
    expect(says()).toContain(
      'From three letters on, everything here is searched.'
    );
  });

  it('puts a topic that was typed first, before what is in it', async () => {
    draw();
    await open();
    await type('healing');
    expect(one('[data-lead] [data-topic-way]')?.dataset.topicWay).toBe(
      'healing'
    );
    expect(says()).toContain('What Healing is.');
    expect(ways()).toEqual(['healing']);
    expect(found()).toEqual(expect.arrayContaining(['held', 'bone']));
  });

  it('keeps a quiet picture small, the best match or not', async () => {
    draw();
    await open();
    await type('held');
    const best = one('.sr [data-sr-best]')?.closest('li');
    expect(best?.hasAttribute('data-small')).toBe(true);
    await type('copal');
    expect(
      one('.sr [data-sr-best]')?.closest('li')?.hasAttribute('data-small')
    ).toBe(false);
  });

  it('says that a slip was read as another word', async () => {
    draw();
    await open();
    await type('smokw');
    expect(says()).toContain('Nothing for “smokw”, so this is for “smoke”.');
    expect(found()).toContain('copal');
  });
});

describe('what is known of each', () => {
  const line = (id: string) =>
    one(`.sr a[data-sr-key="piece:${id}"]`)?.closest('li') as HTMLElement;
  const text = (id: string) => line(id).textContent?.replace(/\s+/g, ' ');
  const AT = '2026-12-25T08:00:00.000Z';
  const played = (contentId: string, over: object = {}) => ({
    contentId,
    positionSeconds: 150,
    durationSeconds: 600,
    completed: false,
    updatedAt: AT,
    practiceCompletedAt: null,
    dismissedAt: null,
    ...over,
  });

  it('says how far they are, and ticks what they have finished', async () => {
    app.rows = [
      played('copal'),
      played('smoke-two', { positionSeconds: 600, completed: true }),
    ];
    draw();
    await open();
    await type('smoke');
    const at = line('copal').querySelector('[role=progressbar]');
    expect(at?.getAttribute('aria-valuenow')).toBe('25');
    expect(text('copal')).not.toContain('Finished.');
    expect(text('smoke-two')).toContain('Finished.');
    expect(line('smoke-two').querySelector('[role=progressbar]')).toBeNull();
    expect(line('smoke-low').querySelector('[role=progressbar]')).toBeNull();
    expect(text('smoke-low')).not.toContain('Finished.');
  });

  it('has the little menu on a piece, and none on a portal', async () => {
    draw();
    await open();
    await type('smoke');
    expect(
      line('copal').querySelector('.it__b')?.getAttribute('aria-label')
    ).toContain('Copal and Smoke');
    await type('bone');
    const portal = one('.sr a[data-sr-key="portal:bone"]')?.closest('li');
    expect(portal).toBeTruthy();
    expect(portal?.querySelector('.it__b')).toBeNull();
  });

  it('opens the menu over Search, and Escape shuts the menu alone', async () => {
    draw();
    await open();
    await type('smoke');
    press(line('copal').querySelector<HTMLElement>('.it__b'));
    await settle(50);
    const menu = one('.cmenu[role=menu]');
    expect(menu?.textContent).toContain('About this film');
    menu?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    key('Escape');
    await settle(50);
    expect(
      line('copal').querySelector('.it__b')?.getAttribute('aria-expanded')
    ).toBe('false');
    expect(isOpen()).toBe(true);
    key('Escape');
    await settle(50);
    expect(isOpen()).toBe(false);
  });
});

describe('when nothing answers', () => {
  it('leads from a feeling to the nearest topic, and three things in it', async () => {
    draw();
    await open();
    await type('tired');
    expect(says()).toContain('Nothing for “tired”.');
    expect(says()).toContain('The nearest');
    expect(ways()).toEqual(['breathwork']);
    expect(found()).toEqual(['ocean']);
  });

  it('never says that a topic is for what they feel', async () => {
    draw();
    await open();
    await type('anxious');
    expect(ways()).toEqual(['breathwork']);
    // Said once, as what was typed: a way in is no remedy.
    const all = screen().innerText ?? screen().textContent ?? '';
    expect(all.match(/anxi/gi)).toHaveLength(
      one('.sr [role=status]')?.textContent?.includes('anxious') ? 2 : 1
    );
    expect(says()).toContain('Nothing for “anxious”.');
    expect(says()).toContain('The nearest');
  });

  it('offers the topics for a word that leads nowhere', async () => {
    draw();
    await open();
    await type('zebra');
    expect(says()).toContain('Nothing for “zebra”.');
    expect(says()).toContain('Try another word, or one of these.');
    expect(ways()).toHaveLength(3);
  });

  it('has nothing to choose among, so no filter: its button keeps its place', async () => {
    draw();
    await open();
    await openFilters();
    expect(one('.fl')).toBeTruthy();
    expect(one('.sr__top')?.hasAttribute('data-bare')).toBe(false);
    await type('zebra');
    expect(one('.fl')).toBeNull();
    expect(one('.sr__top')?.hasAttribute('data-bare')).toBe(true);
    await type('smoke');
    expect(one('.fl')).toBeTruthy();
  });

  it('says why two letters find less', async () => {
    draw();
    await open();
    await type('zq');
    expect(says()).toContain('Nothing here begins with “zq”.');
  });

  it('says that nothing was read, when it was not, and keeps the words', async () => {
    app.catalogue = undefined;
    app.search.mockImplementation(fails);
    draw();
    await open();
    await type('smoke');
    expect(one('.sr [role=alert]')?.textContent).toContain('didn’t answer');
    expect(says()).not.toContain('Nothing for');
    expect(field().value).toBe('smoke');
  });
});

describe('where it looks', () => {
  it('narrows by a link, says what is on, and takes it off', async () => {
    app.start.mockImplementation(never);
    draw();
    await open();
    await type('smoke');
    await openFilters();
    // By its name, though the server has not said it yet: the slug is no word.
    expect(one('.fl [data-g=topic]')?.textContent).toMatch(
      /Ceremony.*Healing|Healing.*Ceremony/s
    );
    const films = button(/^Films\s*\d/);
    expect(films?.getAttribute('href')).toBe('#search=smoke&kind=video');
    press(films);
    await settle(400);
    expect(location.hash).toBe('#search=smoke&kind=video');
    expect(found()).not.toContain('smoke-low');
    expect(says()).toContain('One more in all of Bones');
    // Said in the look's words, to somebody who only hears it as well.
    expect(one('.sr [role=status]')?.textContent).toBe(
      '2 results for “smoke” in Films'
    );
    press(button(/^Take off Films$/));
    await settle(400);
    expect(location.hash).toBe('#search=smoke');
    expect(found()).toContain('smoke-low');
  });

  it('is seen to change by a choice, and stands still while they type', async () => {
    // Each line stands under the one before it.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: Element) {
        const at = [...document.querySelectorAll('.sr li.it')].indexOf(this);
        return new DOMRect(0, at < 0 ? 0 : 20 + at * 60, 300, 50);
      }
    );
    const moved = () =>
      vi
        .mocked(Element.prototype.animate)
        .mock.contexts.filter((el) => (el as Element).matches('li.it, .fl-go'))
        .length;
    draw();
    await open();
    await type('smoke');
    await type('smok');
    expect(moved()).toBe(0);
    await openFilters();
    press(button(/^Recordings/));
    await settle();
    expect(all('.sr li.it').length).toBe(1);
    expect(moved()).toBeGreaterThan(0);
  });

  it('keeps the topics in one order when the server’s answer comes', async () => {
    const later = Promise.withResolvers<SearchStart>();
    app.start.mockImplementation(() =>
      Object.assign(later.promise, { refresh: () => Promise.resolve() })
    );
    draw();
    await open();
    await type('smoke');
    await openFilters();
    const order = () =>
      all('.fl [data-g=topic] .fl__c').map((el) =>
        el.textContent?.replace(/\W*\d+$/, '').trim()
      );
    const before = order();
    expect(before).toEqual(['Healing', 'Ceremony']);
    later.resolve(start({ names: [...start().names].reverse() }));
    await settle();
    expect(order()).toEqual(before);
  });

  it('shows what is elsewhere when there is nothing where it looks', async () => {
    app.page.url = new URL('http://localhost:3000/topics/breathwork');
    draw();
    await open();
    await type('copal');
    expect(says()).toContain('Nothing for “copal”.');
    expect(says()).toContain('In all of Bones there is one.');
    expect(found()).toEqual(['copal']);
  });

  it('starts everywhere from the panel’s Search', async () => {
    app.page.url = new URL('http://localhost:3000/topics/breathwork');
    draw();
    press(one('.rail-search-btn'));
    await settle();
    expect(button(/^Take off/)).toBeUndefined();
  });
});

describe('the address', () => {
  it('holds the words once the typing rests, and lets go of them', async () => {
    draw();
    await open();
    await type('smoke', 300);
    expect(location.hash).toBe('');
    await settle(100);
    expect(location.hash).toBe('#search=smoke');
    press(button('Clear'));
    await settle(400);
    expect(location.hash).toBe('');
    expect(document.activeElement).toBe(field());
  });

  it('leaves the page’s own mark alone while nothing is sought', async () => {
    history.replaceState(null, '', '/#comments');
    draw();
    await open();
    await settle(400);
    expect(location.hash).toBe('#comments');
  });

  it('has the last words in it when a result is pressed at once', async () => {
    draw();
    await open();
    await type('smoke', 0);
    press(one('.sr a[data-sr-key]'));
    expect(location.hash).toBe('#search=smoke');
  });

  it('begins with the search in it, when no button was pressed', async () => {
    history.replaceState(null, '', '/#search=smoke&kind=audio');
    draw();
    step(true);
    await settle(400);
    expect(field().value).toBe('smoke');
    expect(found()).toEqual(['smoke-low']);
    expect(button('Take off Recordings')).toBeTruthy();
  });

  it('leaves a press for a new tab to the browser', async () => {
    draw();
    await open();
    await type('smoke');
    await openFilters();
    // The browser's own part, which jsdom has not: seen here, then stopped.
    const seen = vi.fn((event: Event) => {
      const taken = event.defaultPrevented;
      event.preventDefault();
      return taken;
    });
    window.addEventListener('click', seen, { once: true });
    button(/^Films\s*\d/)?.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        metaKey: true,
      })
    );
    await settle(400);
    expect(seen).toHaveReturnedWith(false);
    expect(location.hash).toBe('#search=smoke');
  });
});

describe('the keys, and Back', () => {
  it('opens the best on Enter, and moves with the arrows', async () => {
    draw();
    await open();
    await type('copal');
    const opened = vi.fn((event: Event) => event.preventDefault());
    one('.sr a[data-sr-best]')?.addEventListener('click', opened);
    one<HTMLFormElement>('.sr form')?.requestSubmit();
    expect(opened).toHaveBeenCalledOnce();
    field().focus();
    key('ArrowDown');
    expect((document.activeElement as HTMLElement).dataset.srKey).toBe(
      'piece:copal'
    );
    key('ArrowUp');
    expect(document.activeElement).toBe(field());
  });

  it('closes on Escape, but the filter first', async () => {
    draw();
    await open();
    await type('smoke');
    await openFilters();
    one('.fl a')?.focus();
    key('Escape');
    expect(isOpen()).toBe(true);
    expect(one('.fl')).toBeNull();
    key('Escape');
    await settle();
    expect(isOpen()).toBe(false);
  });

  it('is as it was after Back from something it opened', async () => {
    draw();
    await open();
    await type('smoke');
    press(one('.sr a[data-sr-key="piece:smoke-low"]'));
    for (const landed of app.landed) landed({ type: 'link' });
    flushSync();
    await settle();
    expect(isOpen()).toBe(false);
    expect(onleave).toHaveBeenCalled();
    step(true);
    await settle(400);
    expect(field().value).toBe('smoke');
    expect((document.activeElement as HTMLElement).dataset.srKey).toBe(
      'piece:smoke-low'
    );
  });
});

describe('for somebody who has not joined', () => {
  const visiting = (over: Partial<SearchStart> = {}) =>
    app.start.mockImplementation(() =>
      answers(
        start({
          access: {
            ok: true,
            value: { team: false, tierId: null, following: false, bought: [] },
          },
          ...over,
        })
      )
    );
  const row = (id: string) =>
    one(`.sr a[data-sr-key="${id}"]`)
      ?.closest('li')
      ?.textContent?.replace(/\s+/g, ' ');

  it('says what each costs them, and what is free once they join', async () => {
    visiting();
    app.catalogue = held();
    (app.catalogue as OrgCatalogue).kinds!.video = kind(
      piece('copal', 'Copal and Smoke', {
        isFree: false,
        isFollowerGated: true,
      } as Partial<Piece>),
      piece('dear', 'Dear Smoke', {
        isFree: false,
        priceCents: 999,
      } as Partial<Piece>)
    ) as never;
    draw(VisitorSearch);
    await open();
    await type('smoke');
    expect(row('piece:copal')).toContain('Free once you join');
    expect(row('piece:dear')).toContain('£9.99');
    await type('bone');
    expect(row('portal:bone')).toContain('£20');
  });

  it('is the same for a stranger, of whom the server knows nothing', async () => {
    visiting({ access: { ok: false }, who: null, ask: null });
    app.catalogue = held();
    (app.catalogue as OrgCatalogue).kinds!.video = kind(
      piece('copal', 'Copal and Smoke', {
        isFree: false,
        isFollowerGated: true,
      } as Partial<Piece>),
      piece('dear', 'Dear Smoke', {
        isFree: false,
        priceCents: 999,
      } as Partial<Piece>)
    ) as never;
    draw(VisitorSearch);
    await open();
    await type('smoke');
    expect(row('piece:copal')).toContain('Free once you join');
    expect(row('piece:dear')).toContain('£9.99');
    await type('bone');
    expect(row('portal:bone')).toContain('£20');
  });

  it('has no menu, and says nothing of how far', async () => {
    visiting();
    app.rows = [
      {
        contentId: 'copal',
        positionSeconds: 150,
        durationSeconds: 600,
        completed: false,
        updatedAt: '2026-12-25T08:00:00.000Z',
        practiceCompletedAt: null,
        dismissedAt: null,
      },
    ];
    draw(VisitorSearch);
    await open();
    await type('smoke');
    expect(row('piece:copal')).toBeTruthy();
    expect(one('.sr .it__b')).toBeNull();
    expect(one('.sr [role=progressbar]')).toBeNull();
  });

  it('asks the server as a visitor, and a member as a member', async () => {
    visiting({ ask: { kind: 'members', count: 2 } });
    draw(VisitorSearch);
    await open();
    expect(app.start).toHaveBeenLastCalledWith(
      expect.objectContaining({ visitor: true })
    );
    expect(one('.sr__ask')?.textContent).toContain('2 more');
    expect(one('.sr__ask a')?.getAttribute('href')).toBe('/pricing');
    await unmount(mounted!);
    draw();
    await open();
    expect(app.start.mock.lastCall?.[0]).not.toHaveProperty('visitor');
  });

  it('chooses what is free by the same rule, in the same words', async () => {
    visiting({ who: ['open', 'buy'] });
    const some = held();
    some.kinds!.video = kind(
      piece('copal', 'Copal and Smoke', {
        isFree: false,
        isFollowerGated: true,
      } as Partial<Piece>),
      piece('dear', 'Dear Smoke', {
        isFree: false,
        priceCents: 999,
      } as Partial<Piece>)
    ) as never;
    app.catalogue = some;
    draw(VisitorSearch);
    await open();
    await type('smoke');
    await openFilters();
    expect(
      all('.fl [data-g=who] .fl__c').map((el) =>
        el.textContent?.replace(/\s+/g, ' ').trim()
      )
    ).toEqual(['Free 2', 'To keep 1']);
    expect(one('.fl [data-g=yours]')).toBeNull();
  });

  it('covers the whole window: it has no panel beside it', async () => {
    visiting();
    draw(VisitorSearch);
    await open();
    expect(screen().getAttribute('aria-modal')).toBe('true');
    key('Escape');
    await settle();
    expect(isOpen()).toBe(false);
  });

  it('with nothing in this browser says no more than it knows, and asks from three letters', async () => {
    visiting();
    app.catalogue = undefined;
    app.search.mockImplementation(({ q }) =>
      answers(read(q, [{ piece: piece('far', 'Smoke'), description: null }]))
    );
    draw(VisitorSearch);
    await open();
    expect(ways()).toEqual(['healing', 'ceremony']);
    await type('sm');
    expect(says()).not.toContain('Nothing');
    expect(app.search).not.toHaveBeenCalled();
    await type('smo');
    expect(found()).toEqual(['far']);
  });
});

describe('Back, on a phone', () => {
  const phone = () =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      onchange: null,
      dispatchEvent: () => false,
    }));
  const sheet = () =>
    all('[role="dialog"]').filter((el) => !el.matches('[data-search-screen]'));

  it('(so that the next two mean something) its own Close puts the filter away', async () => {
    phone();
    draw();
    await open();
    await type('smoke');
    press(one('.sr [data-filters]'));
    await settle(600);
    expect(sheet()).toHaveLength(1);
    press(sheet()[0]?.querySelector('button'));
    await settle(1000);
    expect(sheet()).toHaveLength(0);
    expect(isOpen()).toBe(true);
  });

  it.each([
    ['a member', Search],
    ['a visitor', VisitorSearch as typeof Search],
  ])('with the filter up, for %s: nothing is left over the page', async (_who, Screen) => {
    phone();
    draw(Screen);
    await open();
    await type('smoke');
    press(one('.sr [data-filters]'));
    await settle(600);
    expect(sheet()).toHaveLength(1);
    // Back: the layout follows the step of the history. Kit calls this a
    // shallow step, so `afterNavigate` is not called.
    step(false);
    await settle(1000);
    expect(isOpen()).toBe(false);
    expect(sheet()).toHaveLength(0);
  });
});
