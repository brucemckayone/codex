/**
 * Your library in the drawn look, over the module both looks share
 * (`$lib/library/library-page.svelte`): each answer a read can have, a part by
 * itself, looking through it, and what a line can do. The rules are tested
 * where they are made (`../library/shelf.test.ts`, `$lib/library/parts.test.ts`).
 */
import type { SavedItem } from '@codex/access';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LibraryItem } from '$lib/collections';
import type { EnrolledCourseSummary } from '$lib/journeys/types';
import type { Piece } from '$lib/kinds/filters';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const calls = vi.hoisted(() => ({
  moved: [] as ((nav: unknown) => void)[],
  goto: vi.fn(),
  clearHistory: vi.fn(async (_org: string) => true),
  library: vi.fn(async () => true),
  needs: vi.fn(() => true),
  lacks: vi.fn(() => false),
  sent: vi.fn(async () => {}),
  saved: vi.fn(async () => true),
  save: vi.fn(),
  unsave: vi.fn(),
  toast: vi.fn(),
}));

const HOME = 'http://of-blood-and-bones.lvh.me:3000/library';
const live = $state({
  items: [] as LibraryItem[],
  saved: [] as SavedItem[],
  url: HOME,
});

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/navigation', () => ({
  goto: calls.goto,
  afterNavigate: (fn: (nav: unknown) => void) => calls.moved.push(fn),
}));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return new URL(live.url);
    },
    state: {},
  },
}));
vi.mock('$lib/collections', () => ({
  clearHistory: calls.clearHistory,
  libraryCollection: {},
  loadLibraryFromServer: calls.library,
  removeFromContinue: vi.fn(),
  markFinished: vi.fn(),
  useLiveQuery: (
    query: (q: { from: (s: Record<string, unknown>) => unknown }) => unknown
  ) => {
    let of = '';
    query({
      from: (source) => {
        of = Object.keys(source)[0] ?? '';
        return {};
      },
    });
    return {
      get data() {
        return of === 'saved' ? live.saved : live.items;
      },
    };
  },
}));
vi.mock('$lib/collections/library', () => ({
  libraryNeedsRead: calls.needs,
  // What a card's menu asks of where they are in a piece (`parts/place`).
  libraryCollection: { state: new Map() },
  onLibraryRead: () => {},
}));
vi.mock('$lib/collections/progress', async (real) => ({
  ...(await real<typeof import('$lib/collections/progress')>()),
  libraryLacksAPlay: calls.lacks,
  syncProgressToServer: calls.sent,
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: { state: new Map() },
  loadSavedFromServer: calls.saved,
  savePiece: calls.save,
  unsavePiece: calls.unsave,
}));
vi.mock('$lib/org-copy/org-copy.svelte', () => ({
  orgCopy: {
    sets: () => null,
    has: () => false,
    take: () => {},
    refresh: async () => true,
  },
}));
vi.mock('$lib/components/ui/Toast', () => ({
  toast: {
    success: calls.toast,
    error: calls.toast,
    add: () => ({ id: 't' }),
    dismiss: () => {},
  },
}));

import { barTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
import Library from './Library.svelte';

const ORG = { id: 'org-1', name: 'MARROW', slug: 'of-blood-and-bones' };
const day = (n: number) =>
  `2026-12-${String(n).padStart(2, '0')}T10:00:00.000Z`;
const PLAYED = {
  positionSeconds: 120,
  durationSeconds: 600,
  completed: false,
  percentComplete: 20,
  updatedAt: day(20),
  practiceCompletedAt: null,
  dismissedAt: null,
};
const DONE = { ...PLAYED, completed: true, percentComplete: 100 };
type Over = Omit<Partial<LibraryItem>, 'content'> & {
  content?: Partial<LibraryItem['content']>;
};
const item = (id: string, { content, ...over }: Over = {}): LibraryItem =>
  ({
    content: {
      id,
      slug: id,
      title: `Piece ${id}`,
      description: '',
      thumbnailUrl: null,
      contentType: 'video',
      durationSeconds: 600,
      organizationId: ORG.id,
      organizationSlug: ORG.slug,
      categorySlugs: [],
      publishedAt: day(1),
      ...content,
    },
    accessType: 'free',
    purchase: null,
    progress: PLAYED,
    journeys: [],
    ...over,
  }) as LibraryItem;
const saved = (id: string, at = 5): SavedItem => ({
  savedAt: day(at),
  content: item(id).content,
});
const finished = (id: string, at: number, over: Over = {}) =>
  item(id, { progress: { ...DONE, updatedAt: day(at) }, ...over });
const portal = (
  slug: string,
  over: Partial<EnrolledCourseSummary> = {}
): EnrolledCourseSummary =>
  ({
    course: {
      id: `course-${slug}`,
      slug,
      title: `Portal ${slug}`,
      organizationSlug: ORG.slug,
      kicker: null,
      lede: null,
      guideName: null,
      coverImageUrl: null,
    },
    enrollment: {
      courseId: `course-${slug}`,
      enrolledAt: day(1),
      lastActivityAt: day(9),
      completedAt: null,
    },
    enrollmentSource: 'course_purchase',
    progress: {
      done: 2,
      total: 4,
      percent: 50,
      status: 'in-progress',
      lastCompletedAt: null,
      nextPracticeSlug: null,
      nextPracticeTitle: null,
    },
    disputeHold: null,
    ...over,
  }) as EnrolledCourseSummary;
const piece = (id: string, over: Partial<Piece> = {}): Piece => ({
  id,
  slug: id,
  title: `Piece ${id}`,
  contentType: 'video',
  thumbnail: null,
  durationSeconds: 600,
  publishedAt: day(1),
  featured: false,
  categorySlugs: [],
  creator: { id: 'c', name: null },
  isFree: true,
  ...over,
});

let shown: ReturnType<typeof mount> | null = null;
beforeEach(() => {
  calls.moved.length = 0;
  for (const fn of [calls.library, calls.saved, calls.clearHistory])
    fn.mockResolvedValue(true);
  calls.needs.mockReturnValue(true);
  calls.lacks.mockReturnValue(false);
  calls.sent.mockResolvedValue(undefined);
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: media.includes('min-width: 64rem'),
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  document.body.innerHTML = '';
  Object.assign(live, { items: [], saved: [], url: HOME });
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

type Courses = { ok: true; value: EnrolledCourseSummary[] } | { ok: false };
interface Held {
  courses?: Courses;
  pieces?: Piece[];
  stages?: { id: string; stages?: { done: number; total: number }[] }[];
  standing?: unknown;
}
function draw({
  courses = { ok: true, value: [] },
  pieces,
  stages = [],
  standing,
}: Held = {}) {
  const kinds = pieces && {
    video: { ok: true, pieces, total: pieces.length, capped: false },
  };
  shown = mount(Library, {
    target: document.body,
    props: {
      data: {
        org: ORG,
        user: { id: 'u', name: 'Sam' },
        yourPortals: Promise.resolve(stages),
        sets: {
          orgId: ORG.id,
          at: 1,
          catalogue: {
            topics: { ok: true, value: [{ slug: 'ritual', name: 'Ritual' }] },
            kinds,
          },
          standing: standing ?? {
            ok: true,
            value: { team: false, tierId: null, following: true, bought: [] },
          },
          activity: { courses },
        },
        setsLater: null,
      },
    } as never,
  });
  flushSync();
}
/** The stores have been read. */
const settle = async () => {
  await vi.waitFor(() => expect(calls.saved).toHaveBeenCalled());
  for (let i = 0; i < 6; i++) await tick();
  flushSync();
};
async function open(held?: Held, at = '') {
  live.url = `${HOME}${at}`;
  draw(held);
  await settle();
}
const one = <T extends HTMLElement>(selector: string) =>
  document.querySelector<T>(selector);
const every = (selector: string) => [
  ...document.querySelectorAll<HTMLElement>(selector),
];
const partsShown = () =>
  every('[data-library-part]').map((el) => el.dataset.libraryPart);
const titles = (root = '') =>
  every(`${root} .it__l`).map((el) => el.textContent);
const text = (selector: string) =>
  one(selector)?.textContent?.replace(/\s+/g, ' ').trim();
const press = async (el: Element | null | undefined) => {
  if (!el) throw new Error('nothing to press');
  (el as HTMLElement).click();
  await tick();
  flushSync();
};
const button = (words: string) =>
  every('button').find((el) => el.textContent?.includes(words));

describe('the whole library', () => {
  it('has a part for each thing that is theirs, and says what is not here yet', async () => {
    live.items = [
      item('begun'),
      finished('done', 18),
      item('kept', {
        progress: null,
        accessType: 'purchased',
        purchase: { purchasedAt: day(2), priceCents: 900, disputedAt: null },
      }),
    ];
    await open({ courses: { ok: true, value: [portal('deep')] } });
    expect(partsShown()).toEqual(['progress', 'portals', 'bought', 'finished']);
    expect(text('.lib__not')).toBe('Not here yet: Saved.');
    expect(one<HTMLAnchorElement>('.lib__not a')?.getAttribute('href')).toBe(
      '/library?part=saved'
    );
    // History has nothing Finished has not said: only the way into it is here.
    expect(every('.lib__find a').map((a) => a.textContent)).toContain(
      'History 1'
    );
    expect(
      barTools()?.jumps.map((jump) => `${jump.label} ${jump.count}`)
    ).toEqual([
      'All 4',
      'Carry on 1',
      'Portals 1',
      'Yours to keep 1',
      'Finished 1',
      'History 1',
    ]);
    expect(barTools()?.current).toBe('everything');
  });

  it('shows the first few of a part, and the way to all of them', async () => {
    live.items = Array.from({ length: 8 }, (_, i) => item(`p${i}`));
    await open();
    expect(titles('[data-library-part="progress"]')).toHaveLength(6);
    const all = one<HTMLAnchorElement>(
      '[data-library-part="progress"] .lib__h a'
    );
    expect(all?.textContent).toBe('See all eight in Carry on');
    expect(all?.getAttribute('href')).toBe('/library?part=progress');
  });

  it('a portal has a ring for each stage, or one where they are not known', async () => {
    await open({
      courses: { ok: true, value: [portal('deep'), portal('grief')] },
      stages: [
        {
          id: 'course-deep',
          stages: [
            { done: 1, total: 1 },
            { done: 1, total: 3 },
          ],
        },
        { id: 'course-grief' },
      ],
    });
    const [deep, grief] = every('[data-library-part="portals"] .it');
    expect(deep?.querySelectorAll('.pr-ring')).toHaveLength(2);
    expect(grief?.querySelectorAll('.pr-ring')).toHaveLength(1);
    expect(deep?.querySelector('a')?.getAttribute('href')).toBe(
      '/journeys/deep/dashboard'
    );
    expect(deep?.textContent).toContain('2 of 4 practices');
  });
});

describe('a portal that is not open to them now', () => {
  const line = () => one('[data-library-part="portals"] .it');

  it('says how it is had, and leads to its own page, where nothing holds it', async () => {
    await open({
      courses: {
        ok: true,
        value: [
          portal('deep', { open: false, disputeHold: null, priceCents: 4900 }),
        ],
      },
    });
    expect(line()?.textContent).toContain(
      '2 of 4 practices. Closed for now. £49 to keep'
    );
    expect(line()?.querySelector('a')?.getAttribute('href')).toBe(
      '/journeys/deep'
    );
  });

  it('offers nothing where why it is closed was not said', async () => {
    await open({
      courses: {
        ok: true,
        value: [
          // As a copy from before the server said so.
          portal('deep', {
            open: false,
            disputeHold: undefined,
            priceCents: 4900,
          }),
        ],
      },
    });
    expect(line()?.textContent).toContain(
      `2 of 4 practices. ${m.drawn_portals_closed()}`
    );
    expect(line()?.textContent).not.toContain('£');
    expect(line()?.querySelector('a')).toBeNull();
  });

  it('claims nothing where that was not said', async () => {
    await open({ courses: { ok: true, value: [portal('deep')] } });
    expect(line()?.textContent).not.toContain('Closed');
  });

  it('held by a payment question, says that and not that it is closed', async () => {
    await open({
      courses: {
        ok: true,
        value: [
          portal('deep', {
            open: false,
            disputeHold: 'purchase_dispute',
            priceCents: 4900,
          }),
        ],
      },
    });
    expect(line()?.textContent).toContain(m.drawn_held());
    expect(line()?.textContent).not.toContain('Closed');
    expect(line()?.textContent).not.toContain('£');
    expect(line()?.querySelector('a')).toBeNull();
  });
});

describe('three answers for each read', () => {
  it('still being read, each part has its bones and the tree counts nothing', () => {
    calls.library.mockReturnValue(new Promise(() => {}));
    calls.saved.mockReturnValue(new Promise(() => {}));
    draw();
    expect(every('.dr-wait.lib__part').length).toBeGreaterThan(2);
    expect(one('.tr')?.dataset.rings).toBeUndefined();
    expect(one('.lib__none')).toBeNull();
    // Their portals are read already and are none: still nothing is said to be
    // missing while the rest is on its way.
    expect(one('.lib__not')).toBeNull();
  });

  it('a first play still on its way is waited for, and only then is the library read', async () => {
    let heard = () => {};
    calls.lacks.mockReturnValue(true);
    calls.sent.mockReturnValue(
      new Promise<void>((resolve) => {
        heard = resolve;
      })
    );
    calls.needs.mockReturnValue(false);
    draw();
    await settle();
    expect(calls.library).not.toHaveBeenCalled();
    expect(one('.lib__none')).toBeNull();
    calls.library.mockImplementation(async () => {
      live.items = [finished('first', 18)];
      return true;
    });
    heard();
    await vi.waitFor(() => expect(calls.library).toHaveBeenCalledTimes(1));
    await settle();
    expect(partsShown()).toContain('finished');
  });

  it('held on this device, it is drawn at once', () => {
    calls.library.mockReturnValue(new Promise(() => {}));
    live.items = [item('begun')];
    draw();
    expect(titles('[data-library-part="progress"]')).toEqual(['Piece begun']);
  });

  it('the library not read: it says so, counts nothing, and is asked for again', async () => {
    calls.library.mockResolvedValue(false);
    live.saved = [saved('kept')];
    await open();
    expect(text('.lib__say')).toBe(m.drawn_library_tree_unread());
    expect(one('.tr')?.dataset.rings).toBeUndefined();
    expect(one('.dr-quiet')?.textContent).toContain(m.drawn_library_failed());
    expect(one('.lib__not')?.textContent ?? '').not.toContain('Carry on');
    expect(partsShown()).toEqual(['saved']);
    // "All" has no number while there is a part nobody could count.
    expect(barTools()?.jumps.map((jump) => jump.count)).toEqual([undefined, 1]);
    calls.library.mockImplementation(async () => {
      live.items = [finished('done', 18)];
      return true;
    });
    await press(one('.dr-quiet a'));
    await settle();
    expect(calls.library).toHaveBeenCalledTimes(2);
    expect(one('.dr-quiet')).toBeNull();
    expect(one('.tr')?.dataset.rings).toBe('1');
  });

  it('their portals not read is said by name, and never as none', async () => {
    live.items = [item('begun')];
    await open({ courses: { ok: false } });
    expect(text('.dr-quiet')).toContain('Your portals');
    expect(text('.lib__not')).not.toContain('Your portals');
    await press(one('.dr-quiet a'));
    expect(calls.goto).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ invalidateAll: true })
    );
  });

  it('a part not read says so on its own page, and not that it is empty', async () => {
    calls.saved.mockResolvedValue(false);
    await open({}, '?part=saved');
    expect(text('.dr-quiet')).toContain('Saved');
    expect(one('.lib__none')).toBeNull();
  });
});

describe('nothing yet', () => {
  it('says what it is for, and has something to begin with', async () => {
    await open({
      pieces: [
        piece('a'),
        piece('paid', { isFree: false, isPurchasable: true, priceCents: 900 }),
        piece('held', { slug: 'held' }),
      ],
    });
    expect(text('.lib__none h2')).toBe(m.drawn_library_empty());
    expect(one('.lib__line')).toBeNull();
    // What is open to them; a careful picture last.
    expect(titles()).toEqual(['Piece a', 'Piece held']);
    expect(barTools()?.jumps).toEqual([]);
  });

  it('asks for nothing when the pieces are not here', async () => {
    await open();
    expect(text('.lib__none a')).toBe(m.drawn_library_open());
    expect(titles()).toEqual([]);
  });

  it('one part by itself says how things get there', async () => {
    live.items = [item('begun')];
    await open({}, '?part=saved');
    expect(text('.lib__none h2')).toBe(m.yl_none_saved());
    expect(
      every('.lib__find a[aria-current]').map((a) => a.textContent)
    ).toEqual(['Saved 0']);
  });
});

describe('a part by itself', () => {
  it('has all of it, 24 at a time', async () => {
    live.items = Array.from({ length: 40 }, (_, i) => item(`p${i}`));
    await open({}, '?part=progress');
    expect(titles()).toHaveLength(24);
    await press(button('Show 16 more'));
    expect(titles()).toHaveLength(40);
    expect(one('.fl-m')).toBeNull();
  });

  it('stands under a stretch of time, in its own order', async () => {
    const ago = (days: number) =>
      new Date(Date.now() - days * 86_400_000).toISOString();
    live.items = [1, 9, 40].map((days) =>
      item(`d${days}`, { progress: { ...DONE, updatedAt: ago(days) } })
    );
    await open({}, '?part=finished');
    expect(every('.fl-un').map((h) => h.textContent)).toEqual([
      m.yl_when_week(),
      m.yl_when_last_week(),
      m.yl_when_earlier(),
    ]);
    expect(every('h4.it__t')).toHaveLength(3);
  });

  it('moving to another part takes its place in history; opening one from the whole is a step', async () => {
    live.items = [item('begun'), finished('done', 18)];
    await open();
    expect(
      one('.lib__find a[href="/library?part=finished"]')?.hasAttribute(
        'data-sveltekit-replacestate'
      )
    ).toBe(false);
    if (shown) unmount(shown);
    await open({}, '?part=progress');
    expect(
      one('.lib__find a[href="/library?part=finished"]')?.hasAttribute(
        'data-sveltekit-replacestate'
      )
    ).toBe(true);
    expect(barTools()?.jumps.every((jump) => jump.replace)).toBe(true);
  });
});

/** Six things: enough for the field and the filter. */
const SIX = () => [
  item('cacao', {
    content: { title: 'Ceremonial Cacao', categorySlugs: ['ritual'] },
  }),
  item('ocean', { content: { title: 'Ocean Breath', contentType: 'audio' } }),
  item('tuning', { content: { title: 'Tuning Fork', contentType: 'audio' } }),
  finished('sacred', 18, {
    content: {
      title: 'Sacred Calendar',
      contentType: 'written',
      categorySlugs: ['ritual'],
      durationSeconds: 0,
    },
  }),
  finished('bones', 17, { content: { title: 'Bones' } }),
  finished('lullaby', 16, {
    content: { title: 'Lullaby', contentType: 'audio' },
  }),
];

describe('looking through it', () => {
  it('has no field and no filter for fewer than six things', async () => {
    live.items = SIX().slice(0, 5);
    await open({}, '?kind=audio&q=ocean');
    expect(one('.fl-q input')).toBeNull();
    expect(one('[data-filters]')).toBeNull();
    expect(partsShown()).toEqual(['progress', 'finished']);
  });

  it('by a kind: one list, everything in it once, and each part says what is left in it', async () => {
    live.items = SIX();
    await open({}, '?kind=audio');
    expect(partsShown()).toEqual(['everything']);
    expect(text('.lib__h h2')).toBe('Three recordings');
    expect(titles()).toEqual(['Ocean Breath', 'Tuning Fork', 'Lullaby']);
    expect(
      every('.lib__find a, .lib__find .lib__0').map((a) => a.textContent)
    ).toEqual(['All', 'Carry on 2', 'Finished 1', 'History 1']);
    expect(every('.fl-w a').map((a) => a.getAttribute('href'))).toEqual([
      '/library',
    ]);
    expect(one('[data-filters]')?.getAttribute('aria-label')).toBe(
      m.yl_filters_on({ count: '1' })
    );
  });

  it('by words, at once, and the address follows', async () => {
    live.items = SIX();
    await open();
    const field = one<HTMLInputElement>('.fl-q input');
    if (!field) throw new Error('no field');
    field.value = 'rit';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    // "Ritual" is a topic of both.
    expect(titles()).toEqual(['Ceremonial Cacao', 'Sacred Calendar']);
    expect(calls.goto).not.toHaveBeenCalled();
    field.dispatchEvent(new Event('blur'));
    expect(calls.goto).toHaveBeenCalledWith(
      '/library?q=rit',
      expect.objectContaining({ replaceState: true, keepFocus: true })
    );
    // Its choices keep what was typed.
    expect(every('.lib__find a')[1]?.getAttribute('href')).toBe(
      '/library?part=progress&q=rit'
    );
  });

  it('nothing for it is said, with what to take off and somewhere further to look', async () => {
    live.items = SIX();
    await open({}, '?q=zebra&kind=audio');
    expect(text('.lib__h h2')).toBe(
      m.drawn_library_nothing_for({ words: 'zebra' })
    );
    expect(every('.fl-w a').map((a) => a.getAttribute('href'))).toEqual([
      '/library?kind=audio',
      '/library?q=zebra',
      '/library',
    ]);
    expect(one('.lib__far')?.dataset).toMatchObject({
      seek: 'panel',
      words: 'zebra',
    });
  });

  it('a part and a choice together, and the shortest first says which give no length', async () => {
    live.items = SIX();
    await open({}, '?part=finished&ord=short');
    expect(text('.lib__h h2')).toBe('Finished');
    expect(titles()).toEqual(['Bones', 'Lullaby', 'Sacred Calendar']);
    expect(every('.fl-un').map((h) => h.textContent)).toEqual([
      m.drawn_library_no_length(),
    ]);
  });

  it('the filter has a kind, a topic and an order, and each keeps the rest', async () => {
    live.items = SIX();
    await open({}, '?part=progress&kind=audio&q=c');
    await press(one('[data-filters]'));
    const groups = every('.fl__g').map(
      (g) => g.querySelector('h3')?.textContent
    );
    expect(groups).toEqual([m.drawn_filter_kind(), m.drawn_filter_order()]);
    const films = every('.fl__c').find((el) =>
      el.textContent?.startsWith('Films')
    );
    expect(films?.textContent).toBe('Films 1');
    // On, it is there to take off, though the words leave none of it.
    const recordings = every('.fl__c').find((el) =>
      el.textContent?.startsWith('Recordings')
    );
    expect(recordings?.textContent).toBe('Recordings 0');
    expect(recordings?.getAttribute('href')).toBe('/library?part=progress&q=c');
    const az = every('.fl__c').find((el) => el.textContent === m.yl_order_az());
    expect(az?.getAttribute('href')).toBe(
      '/library?part=progress&kind=audio&q=c&ord=az'
    );
    expect(az?.hasAttribute('data-sveltekit-replacestate')).toBe(true);
    // The part's own word for its own order.
    expect(
      every('.fl__c').some((el) => el.textContent === m.yl_order_progress())
    ).toBe(true);
  });
});

describe('the tree', () => {
  it('has a ring for each finished thing, and a line pointed at inks its own', async () => {
    live.items = [finished('new', 20), finished('old', 10)];
    await open();
    expect(one('.tr')?.dataset.rings).toBe('2');
    expect(one('.tr')?.getAttribute('aria-label')).toBe(
      'Your tree, with two rings.'
    );
    expect(text('.lib__say')).toBe(
      'Your tree has two rings, one for each thing you have finished.'
    );
    const lit = one('.tr-lit');
    expect(lit?.classList.contains('on')).toBe(false);
    const [newest, oldest] = every('[data-library-part="finished"] .it');
    newest?.dispatchEvent(new PointerEvent('pointerenter'));
    flushSync();
    expect(lit?.classList.contains('on')).toBe(true);
    const outer = lit?.getAttribute('d');
    newest?.dispatchEvent(new PointerEvent('pointerleave'));
    oldest?.dispatchEvent(new PointerEvent('pointerenter'));
    flushSync();
    expect(lit?.getAttribute('d')).not.toBe(outer);
  });

  it('counts a practice that was ticked and never played', async () => {
    live.items = [
      item('read', { progress: null, practiceCompletedAt: day(20) }),
    ];
    await open();
    expect(one('.tr')?.dataset.rings).toBe('1');
    expect(text('.lib__say')).toBe(
      'Your tree has one ring. It is for Piece read.'
    );
    expect(titles('[data-library-part="finished"]')).toEqual(['Piece read']);
  });
});

describe('what a line can do', () => {
  it('Saved comes off in its line, which stays to be put back, and no longer counts', async () => {
    live.saved = [saved('b', 6), saved('a', 5)];
    await open();
    const keep = () =>
      every('[data-library-part="saved"] .lib__b') as HTMLElement[];
    expect(keep()[0]?.getAttribute('aria-pressed')).toBe('true');
    await press(keep()[0]);
    expect(calls.unsave).toHaveBeenCalledWith('b');
    live.saved = [saved('a', 5)];
    flushSync();
    expect(titles('[data-library-part="saved"]')).toEqual([
      'Piece b',
      'Piece a',
    ]);
    expect(keep()[0]?.getAttribute('aria-pressed')).toBe('false');
    expect(every('.lib__find a').map((a) => a.textContent)).toContain(
      'Saved 1'
    );
    await press(keep()[0]);
    expect(calls.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'b' })
    );
    // Saved again it is the newest, and stays where it stood.
    live.saved = [saved('b', 24), saved('a', 5)];
    flushSync();
    expect(titles('[data-library-part="saved"]')).toEqual([
      'Piece b',
      'Piece a',
    ]);
  });

  it('a saved piece that is not open says how it is had, where that is known', async () => {
    live.saved = [saved('paid')];
    await open({
      pieces: [
        piece('paid', { isFree: false, isPurchasable: true, priceCents: 900 }),
      ],
    });
    expect(text('[data-library-part="saved"] .it__m')).toContain('£9 to keep');
  });

  it('paused by a payment question it says so, and still opens its page', async () => {
    live.items = [
      item('held', {
        accessType: 'purchased',
        purchase: { purchasedAt: day(2), priceCents: 900, disputedAt: day(3) },
      }),
    ];
    await open();
    const line = one('[data-library-part="progress"] .it');
    expect(line?.textContent).toContain(m.drawn_held());
    expect(line?.querySelector('a')?.getAttribute('href')).toBe(
      '/content/held'
    );
  });

  it('a creator’s own words are words', async () => {
    live.items = [
      item('x', { content: { title: '<img src=x onerror=alert(1)>' } }),
    ];
    await open();
    expect(titles()).toEqual(['<img src=x onerror=alert(1)>']);
    expect(one('.it__w img')).toBeNull();
  });
});

describe('clearing History', () => {
  const start = async () => {
    live.items = [finished('done', 18)];
    await open({}, '?part=history');
    await press(button(m.yl_clear_history()));
  };

  it('asks first, and Keep it changes nothing', async () => {
    await start();
    expect(calls.clearHistory).not.toHaveBeenCalled();
    expect(text('.lib__clear p')).toBe(m.drawn_library_clear_sure());
    expect(document.activeElement?.textContent).toBe(
      m.drawn_library_clear_yes()
    );
    await press(button(m.drawn_library_clear_no()));
    expect(calls.clearHistory).not.toHaveBeenCalled();
    expect(button(m.yl_clear_history())).toBeDefined();
  });

  it('cleared, the list is empty and the tree keeps its ring', async () => {
    await start();
    calls.clearHistory.mockImplementation(async () => {
      live.items = [finished('done', 18, { historyClearedAt: day(25) })];
      return true;
    });
    await press(button(m.drawn_library_clear_yes()));
    await settle();
    expect(calls.clearHistory).toHaveBeenCalledWith(ORG.id);
    expect(text('.lib__none h2')).toBe(m.drawn_library_none_history());
    expect(one('.tr')?.dataset.rings).toBe('1');
    expect(calls.toast).toHaveBeenCalledWith(m.drawn_library_cleared());
  });

  it('refused, it says so and nothing has gone', async () => {
    await start();
    calls.clearHistory.mockResolvedValue(false);
    await press(button(m.drawn_library_clear_yes()));
    await settle();
    expect(text('.lib__clear [role="status"]')).toBe(
      m.yl_clear_history_failed()
    );
    expect(titles()).toEqual(['Piece done']);
    expect(calls.toast).not.toHaveBeenCalled();
  });
});
