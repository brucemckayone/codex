/**
 * The walk through a portal, the rules both looks of its inside keep: what is
 * done and next, what is asked for and how often, what is written down and
 * when, and where Back goes.
 */
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaybackProgress } from '$lib/collections';
import type { CourseDashboardData } from '$lib/journeys/types';
import { mount, unmount } from '$tests/utils/component-test-utils.svelte';
import type { InsidePracticePart, InsideRead } from './types';
import type { Walk, WalkEvents, WalkOpened, WalkWays } from './walk.svelte';

type Read = InsideRead<InsidePracticePart>;
type Piece = { id: string } | null;

const STILL = {
  piece: null as Piece,
  started: false,
  paused: true,
  time: 0,
  duration: 0,
};
/** What this browser holds, and what its one player is doing. */
let rows = $state<Partial<PlaybackProgress>[]>([]);
const player = $state({ ...STILL });

/** The step of history they stand on, as Kit says it. */
const kit = $state<{ state: { insideAt?: string } }>({ state: {} });

const nav = vi.hoisted(() => ({
  arrived: null as ((at: { from: { url: URL } | null }) => void) | null,
  goto: vi.fn(),
  pushState: vi.fn(),
  replaceState: vi.fn(),
}));
vi.mock('$app/environment', () => ({ browser: true, dev: false }));
vi.mock('$app/navigation', () => ({
  afterNavigate: (fn: typeof nav.arrived) => {
    nav.arrived = fn;
  },
  goto: nav.goto,
  pushState: nav.pushState,
  replaceState: nav.replaceState,
}));
vi.mock('$app/state', () => ({
  get page() {
    return kit;
  },
}));
const store = vi.hoisted(() => ({
  learnPlace: vi.fn(),
  loadCourseCompletionsFromServer: vi.fn(),
}));
vi.mock('$lib/collections', () => ({
  ...store,
  progressCollection: {},
  useLiveQuery: () => ({
    get data() {
      return rows;
    },
  }),
}));
vi.mock('$lib/components/player/global-player.svelte', () => ({
  get player() {
    return player;
  },
}));
const readPracticeInside = vi.hoisted(() => vi.fn());
vi.mock('$lib/remote/inside.remote', () => ({ readPracticeInside }));
const entry = vi.hoisted(() => ({
  goIn: vi.fn(async (): Promise<unknown> => null),
  tickOff: vi.fn(async () => []),
  takeBack: vi.fn(async (): Promise<(() => Promise<boolean>) | null> => null),
}));
vi.mock('./entry', () => entry);

const { default: WalkHarness } = await import(
  './__fixtures__/WalkHarness.test.svelte'
);

// ── A portal of four practices, in two stages: the first is done ──
const LENGTH = 600;
const practice = (id: string, sortOrder: number) => ({
  contentId: id,
  slug: `${id}-slug`,
  title: id,
  contentType: 'audio' as const,
  durationSeconds: LENGTH,
  readingSeconds: null,
  thumbnailUrl: null,
  sortOrder,
});
const dashboardWith = (...done: string[]): CourseDashboardData => ({
  course: {
    id: 'c1',
    slug: 'bone-deep',
    title: 'Bone Deep',
    organizationSlug: 'space',
    lede: null,
  },
  enrollment: {
    courseId: 'c1',
    enrolledAt: '2026-12-01T00:00:00Z',
    lastActivityAt: '2026-12-10T12:00:00Z',
    completedAt: null,
  },
  stages: [
    {
      id: 's1',
      name: 'Arriving',
      gloss: '',
      sortOrder: 1,
      practices: [practice('a', 0), practice('b', 1)],
    },
    {
      id: 's2',
      name: 'Listening',
      gloss: '',
      sortOrder: 2,
      practices: [practice('c', 0), practice('d', 1)],
    },
  ],
  completions: done.map((contentId) => ({
    contentId,
    completedAt: '2026-12-10T00:00:00Z',
    source: 'manual' as const,
  })),
});
const DONE = '2026-12-10T00:00:00Z';
const isDone = (contentId: string) => ({
  contentId,
  practiceCompletedAt: DONE,
  positionSeconds: 0,
});
const partAt = (contentId: string, seconds: number, restarts = 0): Read => ({
  ok: true,
  value: {
    contentId,
    streamingUrl: null,
    waveformUrl: null,
    bodyHtml: null,
    bodyUnavailable: false,
    initialProgressSeconds: seconds,
    restarts,
  },
});
const never = new Promise<never>(() => {});

let page: ReturnType<typeof mount> | null = null;
function open(
  over: Partial<WalkOpened> = {},
  events?: WalkEvents,
  ways?: WalkWays
): Walk {
  let walk: Walk | undefined;
  page = mount(WalkHarness, {
    target: document.body,
    props: {
      course: { id: 'c1', slug: 'bone-deep', title: 'Bone Deep', lede: null },
      dashboard: dashboardWith('a'),
      view: { kind: 'practice', n: 1 },
      nextRead: never,
      viewRead: null,
      about: never,
      now: '2026-12-16T12:00:00Z',
      orgId: 'o1',
      backHref: '/',
      ...over,
      events,
      ways,
      give: (made: Walk) => {
        walk = made;
      },
    },
  });
  flushSync();
  if (!walk) throw new Error('no walk was made');
  return walk;
}
const leave = () => {
  if (page) unmount(page);
  page = null;
};
/** Everything that has answered has been heard. */
const settle = async () => {
  await new Promise((ok) => setTimeout(ok));
  flushSync();
};
const written = () => entry.tickOff.mock.calls.map((c) => c.slice(2));

beforeEach(() => {
  rows = [isDone('a')];
  Object.assign(player, STILL);
  kit.state = {};
  nav.arrived = null;
  vi.clearAllMocks();
  readPracticeInside.mockImplementation(() => never);
});
afterEach(() => {
  leave();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('what is done, and what is next', () => {
  it('takes this browser’s own list once it is there, not the load’s', () => {
    rows = [isDone('a'), isDone('b')];
    const walk = open();
    expect(walk.path.done).toBe(2);
    expect(walk.path.next?.contentId).toBe('c');
    // Taken back on this device since the load.
    rows = [];
    flushSync();
    expect(walk.path.next?.contentId).toBe('a');
  });

  it('gives the browser every practice of the portal and the time it was read', () => {
    open();
    expect(store.loadCourseCompletionsFromServer).toHaveBeenCalledWith(
      dashboardWith('a').completions,
      { of: ['a', 'b', 'c', 'd'], at: '2026-12-16T12:00:00Z' }
    );
  });

  it('goes in once it is on screen, once', () => {
    open();
    expect(entry.goIn).toHaveBeenCalledTimes(1);
    expect(entry.goIn).toHaveBeenCalledWith(dashboardWith('a'), 'o1');
  });

  it('says how far they are from the player while it plays, else where they left it', async () => {
    const walk = open({ nextRead: Promise.resolve(partAt('b', 300)) });
    await settle();
    expect(walk.part).toEqual({ n: 1, pct: 50 });
    // A stream that has not moved to its place yet does not lose it.
    Object.assign(player, { piece: { id: 'b' }, started: true, time: 0 });
    flushSync();
    expect(walk.part).toEqual({ n: 1, pct: 50 });
    player.time = 450;
    flushSync();
    expect(walk.part).toEqual({ n: 1, pct: 75 });
  });
});

describe('each practice’s part', () => {
  it('keeps the two the load brought, and tells the store where they were', async () => {
    const walk = open({
      view: { kind: 'practice', n: 3 },
      nextRead: Promise.resolve(partAt('b', 60)),
      viewRead: Promise.resolve(partAt('d', 120, 2)),
    });
    expect(walk.read).toBeNull();
    await settle();
    expect(walk.read).toEqual(partAt('d', 120, 2));
    expect(store.learnPlace).toHaveBeenCalledWith('d', {
      positionSeconds: 120,
      restarts: 2,
    });
    walk.go({ kind: 'practice', n: 1 });
    flushSync();
    expect(walk.read).toEqual(partAt('b', 60));
    expect(readPracticeInside).not.toHaveBeenCalled();
  });

  it('asks once for each it has not got, however often they come back to it', () => {
    const walk = open();
    walk.go({ kind: 'practice', n: 2 });
    walk.go({ kind: 'home' });
    walk.go({ kind: 'practice', n: 2 });
    expect(readPracticeInside).toHaveBeenCalledTimes(1);
    expect(readPracticeInside).toHaveBeenCalledWith({
      courseId: 'c1',
      practice: 'c-slug',
    });
  });

  it('is not read when the line drops, and is asked for again when they say', async () => {
    readPracticeInside.mockRejectedValueOnce(new Error('dropped'));
    const walk = open();
    walk.go({ kind: 'practice', n: 2 });
    await settle();
    expect(walk.read).toEqual({ ok: false });

    readPracticeInside.mockResolvedValueOnce(partAt('c', 0));
    walk.readAgain();
    flushSync();
    // On its way, not still failed.
    expect(walk.read).toBeNull();
    await settle();
    expect(walk.read).toEqual(partAt('c', 0));
  });

  it('a first answer that comes after a second was asked for is not used', async () => {
    let late: (read: Read) => void = () => {};
    readPracticeInside.mockReturnValueOnce(
      new Promise<Read>((ok) => {
        late = ok;
      })
    );
    const walk = open();
    walk.go({ kind: 'practice', n: 2 });
    readPracticeInside.mockResolvedValueOnce(partAt('c', 30));
    walk.readAgain();
    await settle();
    late({ ok: false });
    await settle();
    expect(walk.read).toEqual(partAt('c', 30));
  });
});

describe('how far they are in their next', () => {
  const NEXT = { nextRead: Promise.resolve(partAt('b', 60)) };

  it('is what the page was sent, where a look asks for nothing else', async () => {
    rows = [isDone('a'), { contentId: 'b', positionSeconds: 300 }];
    const walk = open(NEXT);
    await settle();
    expect(walk.part?.pct).toBe(10);
  });

  it('is this browser’s own place where a look asks for it and it is further on', async () => {
    rows = [isDone('a'), { contentId: 'b', positionSeconds: 300 }];
    const walk = open(NEXT, undefined, { ownPlace: true });
    await settle();
    expect(walk.part?.pct).toBe(50);
    // A read that is opened again stands at its top for a moment.
    rows = [isDone('a'), { contentId: 'b', positionSeconds: 0 }];
    flushSync();
    expect(walk.part?.pct).toBe(10);
  });
});

describe('Mark as done', () => {
  it('is for their next practice only', () => {
    const marked = vi.fn();
    const walk = open({}, { marked });
    walk.markDone(2);
    walk.markDone(0);
    flushSync();
    expect(walk.just).toBeNull();
    expect(marked).not.toHaveBeenCalled();
  });

  it('counts at once, and the page is told after the path has it', () => {
    const seen: (string | undefined)[] = [];
    const walk = open(
      {},
      { marked: () => seen.push(walk.path.next?.contentId) }
    );
    walk.markDone(1);
    flushSync();
    expect(walk.just).toEqual({ n: 1, fresh: true });
    expect(walk.path.done).toBe(2);
    expect(seen).toEqual(['c']);
    expect(entry.tickOff).not.toHaveBeenCalled();
  });

  it('an Undo before they leave it writes nothing, ever', () => {
    const unmarked = vi.fn();
    const walk = open({}, { unmarked });
    walk.markDone(1);
    walk.undo();
    flushSync();
    expect(walk.path.next?.contentId).toBe('b');
    expect(unmarked).toHaveBeenCalledWith(1);
    leave();
    expect(entry.tickOff).not.toHaveBeenCalled();
  });

  it('is not lost, nor written twice, when the page goes in the same breath', () => {
    const walk = open();
    walk.markDone(1);
    leave();
    expect(written()).toEqual([['b', 'manual']]);
  });

  const ways: [string, (walk: Walk) => void][] = [
    ['a move', (walk) => walk.go({ kind: 'home' })],
    ['Back', (walk) => walk.goBack()],
    [
      'another portal',
      (walk) => walk.toPortal('soft-belly', new MouseEvent('click')),
    ],
    ['the page closed', () => dispatchEvent(new Event('pagehide'))],
    [
      'the page hidden',
      () => {
        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
        document.dispatchEvent(new Event('visibilitychange'));
      },
    ],
    ['the page taken away', () => leave()],
  ];
  it.each(ways)('is written once as they leave: %s', (_way, go) => {
    const walk = open();
    walk.markDone(1);
    flushSync();
    go(walk);
    leave();
    expect(entry.tickOff).toHaveBeenCalledTimes(1);
    expect(entry.tickOff).toHaveBeenCalledWith(
      dashboardWith('a'),
      'o1',
      'b',
      'manual'
    );
  });

  it('is not written while the page is only shown again', () => {
    const walk = open();
    walk.markDone(1);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(entry.tickOff).not.toHaveBeenCalled();
  });

  it('marking the one after it writes the one before', () => {
    const walk = open();
    walk.markDone(1);
    flushSync();
    walk.markDone(2);
    flushSync();
    expect(written()).toEqual([['b', 'manual']]);
    expect(walk.just?.n).toBe(2);
  });

  it('is fresh for a moment, then stands', () => {
    vi.useFakeTimers();
    const walk = open();
    walk.markDone(1);
    flushSync();
    vi.advanceTimersByTime(1000);
    flushSync();
    expect(walk.just).toEqual({ n: 1, fresh: false });
  });
});

describe('played to its end', () => {
  const end = (id: string) => {
    Object.assign(player, {
      piece: { id },
      started: true,
      paused: true,
      time: LENGTH,
      duration: LENGTH,
    });
    flushSync();
  };

  it('is done when it is their next, and says it was played', () => {
    const walk = open();
    end('b');
    expect(walk.just?.n).toBe(1);
    walk.go({ kind: 'home' });
    expect(written()).toEqual([['b', 'auto']]);
  });

  it('is done once: an Undo is not answered by marking it again', () => {
    const walk = open();
    end('b');
    walk.undo();
    flushSync();
    player.time = LENGTH - 0.5;
    flushSync();
    expect(walk.just).toBeNull();
  });

  it('is not done when it is not their next, or not of this portal', () => {
    const walk = open();
    end('d');
    end('elsewhere');
    expect(walk.just).toBeNull();
  });

  it('is not done while it still plays, or stopped before the end', () => {
    const walk = open();
    Object.assign(player, {
      piece: { id: 'b' },
      started: true,
      paused: false,
      time: LENGTH,
      duration: LENGTH,
    });
    flushSync();
    Object.assign(player, { paused: true, time: LENGTH - 5 });
    flushSync();
    expect(walk.just).toBeNull();
  });
});

describe('Welcome back', () => {
  it('is said after days away, until something is marked done here', () => {
    const walk = open();
    expect(walk.back).toBe(6);
    walk.markDone(1);
    walk.undo();
    expect(walk.back).toBeNull();
  });
});

describe('what the page says about the portal', () => {
  it('has answered even when it was not read', async () => {
    const walk = open({ about: Promise.resolve({ ok: false }) });
    expect(walk.aboutSettled).toBe(false);
    await settle();
    expect(walk.aboutSettled).toBe(true);
    expect(walk.about).toBeNull();
  });
});

describe('moving, and Back', () => {
  it('keeps the address in step without a new step in history, then tells the page', () => {
    const moved = vi.fn();
    const walk = open({}, { moved });
    walk.go({ kind: 'practice', n: 2 });
    walk.go({ kind: 'home' });
    expect(nav.replaceState.mock.calls.map((c) => c[0])).toEqual([
      '/journeys/bone-deep/dashboard?at=c-slug',
      '/journeys/bone-deep/dashboard?at=home',
    ]);
    expect(moved).toHaveBeenCalledTimes(2);
    expect(walk.here).toBeNull();
  });

  it('tells the page before it moves, while it still stands where it was', () => {
    const seen: unknown[] = [];
    const walk = open(
      {},
      {
        leaving: (next, how) => seen.push([walk.hrefOf(walk.view), next, how]),
        moved: () => seen.push(walk.hrefOf(walk.view)),
      }
    );
    const event = new MouseEvent('click', { cancelable: true });
    const [was, home] = [walk.hrefOf(walk.view), walk.hrefOf({ kind: 'home' })];
    expect(was).not.toBe(home);
    walk.go({ kind: 'home' }, event);
    expect(seen).toEqual([
      [was, { kind: 'home' }, { back: false, event }],
      home,
    ]);
    // A press for a new tab moves nothing here.
    walk.go(
      { kind: 'practice', n: 2 },
      new MouseEvent('click', { metaKey: true })
    );
    expect(seen).toHaveLength(2);
  });

  it('leaves a press for a new tab to the browser', () => {
    const walk = open();
    const press = new MouseEvent('click', { metaKey: true, cancelable: true });
    walk.go({ kind: 'home' }, press);
    walk.goBack(press);
    walk.toPortal('soft-belly', press);
    expect(press.defaultPrevented).toBe(false);
    expect(walk.view).toEqual({ kind: 'practice', n: 1 });
    expect(nav.goto).not.toHaveBeenCalled();
  });

  it('Back is their own step back when they came from the app, else the way given', () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    const walk = open();
    walk.goBack();
    expect(nav.goto).toHaveBeenCalledWith('/');
    expect(back).not.toHaveBeenCalled();

    nav.arrived?.({ from: { url: new URL('/library', location.origin) } });
    walk.goBack();
    expect(back).toHaveBeenCalledTimes(1);
    expect(nav.goto).toHaveBeenCalledTimes(1);
  });

  it('another portal takes this one’s place in history', () => {
    const walk = open();
    walk.toPortal('soft-belly', new MouseEvent('click', { cancelable: true }));
    expect(nav.goto).toHaveBeenCalledWith('/journeys/soft-belly/dashboard', {
      replaceState: true,
    });
  });
});

describe('any order', () => {
  const ANY = { anyOrder: true };

  it('any practice can be marked done, and the page is given the path before', () => {
    const marked = vi.fn();
    const walk = open({}, { marked }, ANY);
    walk.markDone(3);
    flushSync();
    expect(walk.path.done).toBe(2);
    expect(walk.path.next?.contentId).toBe('b');
    expect(marked).toHaveBeenCalledWith(
      3,
      expect.objectContaining({ done: 1 })
    );
    // One that is done already is not marked twice.
    walk.markDone(0);
    expect(marked).toHaveBeenCalledTimes(1);
  });

  it('one played to its end is done wherever it is on the path', () => {
    const walk = open({}, {}, ANY);
    Object.assign(player, {
      piece: { id: 'd' },
      started: true,
      time: LENGTH,
      duration: LENGTH,
    });
    flushSync();
    expect(walk.just?.n).toBe(3);
  });

  it('one marked a moment ago is simply not marked: nothing is written', async () => {
    const walk = open({}, {}, ANY);
    walk.markDone(1);
    expect(await walk.markNotDone(1)).toBe(true);
    leave();
    expect(entry.tickOff).not.toHaveBeenCalled();
    expect(entry.takeBack).not.toHaveBeenCalled();
  });

  it('one done before is taken back through the server, and says when it was not', async () => {
    const walk = open({}, {}, ANY);
    entry.takeBack.mockResolvedValueOnce(async () => true);
    expect(await walk.markNotDone(0)).toBe(true);
    expect(entry.takeBack).toHaveBeenCalledWith(dashboardWith('a'), 'o1', 'a');
    expect(await walk.markNotDone(0)).toBe(false);
  });

  it('one taken back at its end is not ticked again by coming back to it, and is by playing it again', async () => {
    rows = [isDone('a'), isDone('b')];
    Object.assign(player, {
      piece: { id: 'b' },
      started: true,
      time: LENGTH,
      duration: LENGTH,
    });
    const walk = open({}, {}, ANY);
    entry.takeBack.mockResolvedValueOnce(async () => true);
    await walk.markNotDone(1);
    rows = [isDone('a')];
    flushSync();
    expect(walk.just).toBeNull();
    leave();

    const again = open({}, {}, ANY);
    expect(again.just).toBeNull();
    player.time = 10;
    flushSync();
    player.time = LENGTH;
    flushSync();
    expect(again.just?.n).toBe(1);
  });
});

describe('a step in history for each move', () => {
  const STEPS = { steps: true };
  /** The browser went to another step: Kit says which. */
  const step = (insideAt?: string) => {
    kit.state = insideAt ? { insideAt } : {};
    flushSync();
  };

  it('is made by a move, and not by a press on where they are', () => {
    const walk = open({}, {}, STEPS);
    walk.go({ kind: 'practice', n: 1 });
    expect(nav.pushState).not.toHaveBeenCalled();
    walk.go({ kind: 'home' });
    expect(nav.pushState).toHaveBeenCalledWith(
      '/journeys/bone-deep/dashboard?at=home',
      { insideAt: 'home' }
    );
    expect(nav.replaceState).not.toHaveBeenCalled();
  });

  it('is gone back to by the browser, down to the one it was opened at', () => {
    const moved = vi.fn();
    const walk = open({}, { moved }, STEPS);
    walk.go({ kind: 'practice', n: 2 });
    step('c-slug');
    walk.markDone(1);
    expect(moved).toHaveBeenCalledTimes(1);
    step();
    expect(walk.view).toEqual({ kind: 'practice', n: 1 });
    expect(moved).toHaveBeenLastCalledWith({ back: true });
    // It left the practice, so what was marked on it is written.
    expect(written()).toEqual([['b', 'manual']]);
  });

  it('tells the page before the browser’s own Back moves it', () => {
    const seen: unknown[] = [];
    const walk = open(
      {},
      {
        leaving: (next, how) => seen.push([walk.view, next, how]),
        moved: () => seen.push(walk.view),
      },
      STEPS
    );
    walk.go({ kind: 'home' });
    seen.length = 0;
    step();
    const begun = { kind: 'practice', n: 1 };
    expect(seen).toEqual([[{ kind: 'home' }, begun, { back: true }], begun]);
  });

  it('is not lost when Kit empties the state, as it does whenever a load runs again', () => {
    const moved = vi.fn();
    const walk = open({}, { moved }, STEPS);
    walk.go({ kind: 'practice', n: 2 });
    kit.state = { insideAt: 'c-slug' };
    history.replaceState(null, '', '?at=c-slug');
    flushSync();
    moved.mockClear();
    step();
    expect(walk.view).toEqual({ kind: 'practice', n: 2 });
    expect(moved).not.toHaveBeenCalled();
    // And Back from there is still a step.
    history.replaceState(null, '', '?at=home');
    step('home');
    expect(walk.view).toEqual({ kind: 'home' });
    history.replaceState(null, '', location.pathname);
  });

  it('is where they stand when they come back to the page, and its part is asked for', () => {
    kit.state = { insideAt: 'd-slug' };
    const walk = open({}, {}, STEPS);
    expect(walk.view).toEqual({ kind: 'practice', n: 3 });
    expect(readPracticeInside).toHaveBeenCalledWith({
      courseId: 'c1',
      practice: 'd-slug',
    });
  });
});

describe('finished somewhere else', () => {
  it('is told once going in has settled it, for this portal only', async () => {
    const finished = vi.fn();
    const settled = (courseId: string) => ({
      ok: true,
      enrolledAt: DONE,
      first: false,
      finished: [{ courseId, title: '', completedAt: DONE }],
    });
    entry.goIn.mockResolvedValueOnce(settled('another'));
    open({}, { finished });
    await settle();
    expect(finished).not.toHaveBeenCalled();
    leave();
    entry.goIn.mockResolvedValueOnce(settled('c1'));
    open({}, { finished });
    await settle();
    expect(finished).toHaveBeenCalledTimes(1);
  });
});
