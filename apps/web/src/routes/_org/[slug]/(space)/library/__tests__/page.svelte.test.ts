/**
 * Your library, one page (Codex-4mxee.7.2), mounted for real.
 *
 * The parts in H's order with History last, Not here yet for the empty
 * ones, a part's own page, and a failed read that keeps its place (never
 * "Not here yet").
 *
 * And the rule the page has carried since Codex-2hxff.60: a purchase or a
 * portal paused by an open payment dispute is dimmed and says "Paused:
 * payment dispute" (`getLibraryDisputeState`, `getEnrolledCourseAccessState`),
 * and still opens its page, which explains the pause.
 *
 * `$app/*` and the stores are mocked; each live query hands the page its
 * rows directly, by the store it reads.
 */

import type { SavedItem } from '@codex/access';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { LibraryItem } from '$lib/collections';
import type { EnrolledCourseSummary } from '$lib/journeys/types';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const { live, at, clearHistory } = vi.hoisted(() => ({
  live: { items: [] as unknown[], saved: [] as unknown[] },
  at: { url: 'http://studio-alpha.lvh.me:3000/library' },
  clearHistory: vi.fn(async (_orgId: string) => true),
}));

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return new URL(at.url);
    },
  },
}));
vi.mock('$lib/collections', () => ({
  clearHistory,
  libraryCollection: {},
  loadLibraryFromServer: vi.fn(async () => true),
  useLiveQuery: (
    query: (q: {
      from: (source: Record<string, unknown>) => unknown;
    }) => unknown
  ) => {
    let store = '';
    query({
      from: (source) => {
        store = Object.keys(source)[0] ?? '';
        return {};
      },
    });
    return {
      get data() {
        return store === 'saved' ? live.saved : live.items;
      },
    };
  },
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: {},
  loadSavedFromServer: vi.fn(async () => true),
}));
// The store is read on mount here, as on a first visit (Codex-4mxee.10.10:
// a move reads it only when it cannot be trusted yet).
vi.mock('$lib/collections/library', () => ({
  libraryNeedsRead: () => true,
  onLibraryRead: () => {},
}));
// Your portals and the topics come from the org's sets: the frame's, here.
vi.mock('$lib/org-copy/org-copy.svelte', () => ({
  orgCopy: {
    sets: () => null,
    has: () => false,
    take: () => {},
    refresh: async () => true,
  },
}));

import LibraryPage from '../+page.svelte';

const ORG = { id: 'org-1', name: 'Studio Alpha', slug: 'studio-alpha' };
const DISPUTED_AT = '2026-10-20T09:00:00.000Z';

function makeItem(
  id: string,
  title: string,
  overrides: Partial<LibraryItem> = {}
): LibraryItem {
  return {
    content: {
      id,
      slug: id,
      title,
      description: '',
      thumbnailUrl: null,
      contentType: 'video',
      durationSeconds: 600,
      organizationId: ORG.id,
      organizationSlug: ORG.slug,
    },
    accessType: 'purchased',
    purchase: {
      purchasedAt: '2026-10-02T10:00:00.000Z',
      priceCents: 1200,
      disputedAt: null,
    },
    progress: null,
    journeys: [],
    ...overrides,
  } as LibraryItem;
}

const inProgress = {
  positionSeconds: 120,
  durationSeconds: 600,
  completed: false,
  percentComplete: 20,
  updatedAt: '2026-10-21T10:00:00.000Z',
  practiceCompletedAt: null,
  dismissedAt: null,
};

const finished = {
  ...inProgress,
  positionSeconds: 600,
  completed: true,
  percentComplete: 100,
};

function makeCourse(
  slug: string,
  title: string,
  disputeHold: EnrolledCourseSummary['disputeHold']
): EnrolledCourseSummary {
  return {
    course: {
      id: `course-${slug}`,
      slug,
      title,
      organizationSlug: ORG.slug,
      kicker: null,
      lede: null,
      guideName: null,
      coverImageUrl: null,
    },
    enrollment: {
      courseId: `course-${slug}`,
      enrolledAt: '2026-09-01T09:00:00.000Z',
      lastActivityAt: null,
      completedAt: null,
    },
    enrollmentSource: 'course_purchase',
    progress: {
      done: 2,
      total: 8,
      percent: 25,
      status: 'in-progress',
      lastCompletedAt: null,
      nextPracticeSlug: 'grounding',
      nextPracticeTitle: 'Grounding Practice',
    },
    disputeHold,
  };
}

let component: ReturnType<typeof mount> | null = null;

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  live.items = [];
  live.saved = [];
  at.url = 'http://studio-alpha.lvh.me:3000/library';
  clearHistory.mockReset();
  clearHistory.mockResolvedValue(true);
});

function mountPage(
  items: LibraryItem[],
  portals: { ok: true; value: EnrolledCourseSummary[] } | { ok: false } = {
    ok: true,
    value: [],
  },
  saved: SavedItem[] = []
) {
  live.items = items;
  live.saved = saved;
  component = mount(LibraryPage, {
    target: document.body,
    props: {
      data: {
        org: ORG,
        user: { id: 'user-1', name: 'Ellie Smith' },
        sets: {
          orgId: ORG.id,
          at: 1,
          catalogue: { topics: { ok: true, value: [] } },
          activity: { courses: portals },
        },
        setsLater: null,
      },
    } as never,
  });
  flushSync();
}

const row = (key: string) =>
  document.querySelector<HTMLAnchorElement>(`[data-library-row="${key}"]`);
const partsShown = () =>
  [...document.querySelectorAll<HTMLElement>('[data-library-part]')].map(
    (s) => s.dataset.libraryPart
  );

describe('Your library: one page, a part for each', () => {
  test('the parts in order with History last, and the empty ones under Not here yet', async () => {
    mountPage(
      [
        makeItem('kettlebell', 'Kettlebell Foundations', {
          accessType: 'subscription',
          purchase: null,
          progress: inProgress,
        }),
        makeItem('breathwork', 'Breathwork for Deep Sleep'),
        makeItem('mobility', 'Mobility Flow', {
          accessType: 'subscription',
          purchase: null,
          progress: finished,
        }),
      ],
      { ok: true, value: [makeCourse('descent', 'The Descent', null)] }
    );
    // Finished (part 10.6) holds the finished Mobility Flow, before History.
    await vi.waitFor(() =>
      expect(partsShown()).toEqual([
        'progress',
        'portals',
        'bought',
        'finished',
        'history',
      ])
    );
    expect(document.querySelector('.lb-notyet')?.textContent).toContain(
      m.yl_part_saved()
    );
    expect(document.querySelector('.lb-line')?.textContent).toBe(
      '1 in progress, 1 portal, 1 bought, 1 finished.'
    );
    // Its kind is said to a screen reader, its time left to everyone.
    expect(row('piece:kettlebell')?.textContent).toContain(
      m.search_kind_one_video()
    );
    expect(row('piece:kettlebell')?.textContent).toContain(
      m.library_time_remaining({ time: '8 min' })
    );
  });

  test("a part's own page, with the way back", async () => {
    at.url = 'http://studio-alpha.lvh.me:3000/library?part=history';
    mountPage([
      makeItem('mobility', 'Mobility Flow', {
        accessType: 'subscription',
        purchase: null,
        progress: finished,
      }),
    ]);
    await vi.waitFor(() => expect(row('piece:mobility')).not.toBeNull());
    expect(document.querySelector('h1')?.textContent).toBe(m.yl_part_history());
    expect(document.querySelector('.lb-back a')?.getAttribute('href')).toBe(
      '/library'
    );
    // H's way back: a chevron before the words, which stay its name.
    const back = document.querySelector('.lb-back a');
    expect(back?.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(back?.textContent?.trim()).toBe(m.yl_title());
  });

  test('a failed read of your portals says so, and never reads as "Not here yet"', async () => {
    mountPage([makeItem('breathwork', 'Breathwork for Deep Sleep')], {
      ok: false,
    });
    await vi.waitFor(() => expect(partsShown()).toEqual(['bought']));
    expect(document.querySelector('.lb-failed')?.textContent).toContain(
      m.yl_failed({ parts: m.yl_part_portals() })
    );
    expect(document.querySelector('.lb-notyet')?.textContent).not.toContain(
      m.yl_part_portals()
    );
  });
});

describe('Your library: a purchase paused by a payment dispute', () => {
  test('its row is dimmed and says it is paused; it still opens its page', async () => {
    mountPage([
      makeItem('breathwork', 'Breathwork for Deep Sleep', {
        purchase: {
          purchasedAt: '2026-10-02T10:00:00.000Z',
          priceCents: 1200,
          disputedAt: DISPUTED_AT,
        },
      }),
      makeItem('kettlebell', 'Kettlebell Foundations'),
    ]);
    await vi.waitFor(() => expect(row('piece:breathwork')).not.toBeNull());

    const paused = row('piece:breathwork');
    expect(paused?.hasAttribute('data-paused')).toBe(true);
    expect(paused?.textContent).toContain(m.access_paused_dispute_label());
    expect(paused?.getAttribute('href')).toBe('/content/breathwork');

    const plain = row('piece:kettlebell');
    expect(plain?.hasAttribute('data-paused')).toBe(false);
    expect(plain?.textContent).not.toContain(m.access_paused_dispute_label());
  });

  test('in progress too', async () => {
    mountPage([
      makeItem('breathwork', 'Breathwork for Deep Sleep', {
        purchase: {
          purchasedAt: '2026-10-02T10:00:00.000Z',
          priceCents: 1200,
          disputedAt: DISPUTED_AT,
        },
        progress: inProgress,
      }),
    ]);
    await vi.waitFor(() => expect(row('piece:breathwork')).not.toBeNull());
    const rows = document.querySelectorAll(
      '[data-library-row="piece:breathwork"]'
    );
    expect(rows.length).toBe(2); // In progress, and Bought
    for (const each of rows)
      expect(each.textContent).toContain(m.access_paused_dispute_label());
  });

  test('a subscription item is never read as paused here', async () => {
    mountPage([
      makeItem('mobility', 'Mobility Flow: Hips', {
        accessType: 'subscription',
        purchase: null,
        progress: inProgress,
      }),
    ]);
    await vi.waitFor(() => expect(row('piece:mobility')).not.toBeNull());
    expect(row('piece:mobility')?.hasAttribute('data-paused')).toBe(false);
  });
});

describe('Your library: a portal paused by a payment dispute', () => {
  test.each([
    'purchase_dispute',
    'subscription_dispute',
  ] as const)('a %s dims its row and says so; it still opens its dashboard', async (hold) => {
    mountPage([], {
      ok: true,
      value: [
        makeCourse('rootwork', 'Rootwork', hold),
        makeCourse('descent', 'The Descent', null),
      ],
    });
    await vi.waitFor(() =>
      expect(row('portal:course-rootwork')).not.toBeNull()
    );

    const paused = row('portal:course-rootwork');
    expect(paused?.hasAttribute('data-paused')).toBe(true);
    expect(paused?.textContent).toContain(m.access_paused_dispute_label());
    expect(paused?.getAttribute('href')).toBe('/journeys/rootwork/dashboard');

    const plain = row('portal:course-descent');
    expect(plain?.hasAttribute('data-paused')).toBe(false);
    expect(plain?.textContent).toContain(
      m.for_you_portal_practices({ done: '2', total: '8' })
    );
    expect(plain?.getAttribute('href')).toBe('/journeys/descent/dashboard');
  });
});

// Codex-4mxee.7.2: H's foot of the History page; it does not ask first.
describe('Your library: Clear your history', () => {
  const clearButton = () =>
    document.querySelector<HTMLButtonElement>('[data-library-clear-history]');
  const finishedPiece = () =>
    makeItem('mobility', 'Mobility Flow', {
      accessType: 'subscription',
      purchase: null,
      progress: finished,
    });

  test("sits at the foot of History's own page and clears this org's history", async () => {
    at.url = 'http://studio-alpha.lvh.me:3000/library?part=history';
    mountPage([finishedPiece()]);
    await vi.waitFor(() => expect(clearButton()).not.toBeNull());
    expect(clearButton()?.textContent).toBe(m.yl_clear_history());

    clearButton()?.click();

    await vi.waitFor(() => expect(clearHistory).toHaveBeenCalledWith(ORG.id));
    // The button goes with the rows: the page's heading holds the focus.
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(document.querySelector('h1'))
    );
  });

  test('the heading takes the focus as the rows go, before the clear answers', async () => {
    let answer: (ok: boolean) => void = () => {};
    clearHistory.mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          answer = resolve;
        })
    );
    at.url = 'http://studio-alpha.lvh.me:3000/library?part=history';
    mountPage([finishedPiece()]);
    await vi.waitFor(() => expect(clearButton()).not.toBeNull());

    clearButton()?.click();

    // Still writing: the pressed button is going, and focus never falls to the body.
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(document.querySelector('h1'))
    );
    answer(true);
  });

  test('a refused clear says so, and the button stays to try again', async () => {
    clearHistory.mockResolvedValue(false);
    at.url = 'http://studio-alpha.lvh.me:3000/library?part=history';
    mountPage([finishedPiece()]);
    await vi.waitFor(() => expect(clearButton()).not.toBeNull());

    clearButton()?.click();

    await vi.waitFor(() =>
      expect(document.querySelector('[role="status"]')?.textContent).toBe(
        m.yl_clear_history_failed()
      )
    );
    expect(clearButton()?.disabled).toBe(false);
  });

  test('is only on History: never on the whole library or another part', async () => {
    mountPage([
      finishedPiece(),
      makeItem('breathwork', 'Breathwork for Deep Sleep'),
    ]);
    await vi.waitFor(() => expect(partsShown()).toContain('history'));
    expect(clearButton()).toBeNull();

    unmount(component);
    at.url = 'http://studio-alpha.lvh.me:3000/library?part=bought';
    mountPage([
      finishedPiece(),
      makeItem('breathwork', 'Breathwork for Deep Sleep'),
    ]);
    await vi.waitFor(() => expect(row('piece:breathwork')).not.toBeNull());
    expect(clearButton()).toBeNull();
  });
});
