/**
 * The drawn inside of a portal, as somebody meets it: each of its reads has
 * three answers, any practice can be done and taken back, and what closes is
 * told once. How it is walked is the walk's own test
 * (`$lib/portals/inside/walk.svelte.test.ts`).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { untrack } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaybackProgress } from '$lib/collections';
import { takeMoves } from '$lib/motion/own-moves';
import type {
  InsideAbout,
  InsidePracticePart,
  InsideRead,
} from '$lib/portals/inside/types';
import type { WalkOpened } from '$lib/portals/inside/walk.svelte';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import { dashboardWith } from '../portal/__fixtures__/dashboard';

/** What this browser holds, and which step of history it is on. */
let rows = $state<Partial<PlaybackProgress>[]>([]);
const kit = $state<{
  state: { insideAt?: string };
  url: URL;
  data: { org: { name: string } };
}>({
  state: {},
  data: { org: { name: 'MARROW' } },
  url: new URL('http://space.test/journeys/bone-deep/dashboard'),
});
const player = $state({
  piece: null as { id: string } | null,
  started: false,
  paused: true,
  time: 0,
  duration: 0,
  toggle: vi.fn(),
  start: vi.fn(),
  close: vi.fn(),
});

const nav = vi.hoisted(() => ({
  goto: vi.fn(async () => {}),
  pushState: vi.fn(),
  replaceState: vi.fn(),
}));
vi.mock('$app/environment', () => ({ browser: true, dev: false }));
vi.mock('$app/navigation', () => ({ afterNavigate: () => {}, ...nav }));
vi.mock('$app/state', () => ({
  get page() {
    return kit;
  },
  navigating: { to: null },
}));
vi.mock('$lib/collections', () => ({
  learnPlace: vi.fn(),
  loadCourseCompletionsFromServer: vi.fn(),
  // The store itself: there from the start, and nothing follows it.
  progressCollection: {
    get state() {
      return new Map(
        untrack(() => rows).map((row) => [row.contentId, row] as const)
      );
    },
  },
  // As the real one is: empty while a component is made, and until its effect.
  useLiveQuery: () => {
    let held = $state.raw<typeof rows>([]);
    $effect(() => {
      held = rows;
    });
    return {
      get data() {
        return held;
      },
    };
  },
}));
vi.mock('$lib/components/player/global-player.svelte', () => ({
  get player() {
    return player;
  },
  hasPlayerHost: () => true,
}));
/** Nothing is fetched in a test: the share drawer's stylesheet is taken as there. */
vi.mock('../../sheet-is-here', () => ({ sheetIsHere: (url: string) => url }));
vi.mock('../player/Stage.svelte', () => ({
  default: () => {},
}));
const reading = vi.hoisted(() => ({
  keep: vi.fn((_words: HTMLElement, _id: string, _seconds: number) => () => {}),
}));
vi.mock('$lib/piece/reading', async (load) => ({
  ...(await load<typeof import('$lib/piece/reading')>()),
  keepReadingPlace: reading.keep,
}));
/** Where a read's place goes, asked only by the real `keepReadingPlace`. */
const store = vi.hoisted(() => ({
  write: vi.fn((_id: string, _seconds: number) => {}),
}));
vi.mock('$lib/collections/progress', () => ({
  updateLocalProgress: store.write,
}));
vi.mock('$lib/components/membership/PayLine.svelte', () => ({
  default: () => {},
}));
// Less motion, here too: Svelte asks the browser once, before any test does.
vi.mock('svelte/motion', async (load) => ({
  ...(await load<typeof import('svelte/motion')>()),
  prefersReducedMotion: { current: true },
}));
const toast = vi.hoisted(() => ({ add: vi.fn(), error: vi.fn() }));
vi.mock('$lib/components/ui/Toast', () => ({ toast }));
/** What this browser holds of the space already. */
const held = vi.hoisted(() => ({ portals: null as null | object[] }));
vi.mock('$lib/org-copy/org-copy.svelte', () => ({
  orgCopy: {
    sets: () =>
      held.portals && {
        catalogue: { portals: { ok: true, value: held.portals } },
      },
  },
}));
const readPracticeInside = vi.hoisted(() => vi.fn());
vi.mock('$lib/remote/inside.remote', () => ({ readPracticeInside }));
const entry = vi.hoisted(() => ({
  goIn: vi.fn(async (): Promise<unknown> => null),
  tickOff: vi.fn(async () => []),
  takeBack: vi.fn(async (): Promise<(() => Promise<boolean>) | null> => null),
}));
vi.mock('$lib/portals/inside/entry', () => entry);

const { default: Portal } = await import('./Portal.svelte');

type Part = InsideRead<InsidePracticePart>;
const NEVER = new Promise<never>(() => {});
const part = (over: Partial<InsidePracticePart> = {}): Part => ({
  ok: true,
  value: {
    contentId: 'x',
    streamingUrl: null,
    waveformUrl: null,
    bodyHtml: null,
    bodyUnavailable: false,
    initialProgressSeconds: 0,
    ...over,
  },
});
const ABOUT: InsideAbout = {
  guide: 'Luzura Peralta',
  cover: null,
  world: null,
  byMembership: false,
  others: [],
};

let component: ReturnType<typeof mount> | null = null;
/** Opened with these done, at this practice (from 0) or at its home. */
async function open(
  done: string[],
  at: number | 'home' = 'home',
  over: Partial<WalkOpened> = {},
  /** What this browser has of the others. */
  begun: Partial<PlaybackProgress>[] = []
) {
  rows = [
    ...done.map((contentId) => ({
      contentId,
      practiceCompletedAt: '2026-12-10T00:00:00Z',
    })),
    ...begun,
  ];
  // The app's root is a box in the body, and a dialog stands beside it.
  component = mount(Portal, {
    target: document.body.appendChild(document.createElement('div')),
    props: {
      course: {
        id: 'course',
        slug: 'bone-deep',
        title: 'Bone Deep',
        lede: 'Slow work.',
      },
      dashboard: dashboardWith(...done),
      view: at === 'home' ? { kind: 'home' } : { kind: 'practice', n: at },
      nextRead: null,
      viewRead: null,
      about: Promise.resolve({ ok: true, value: ABOUT }),
      now: '2026-12-25T01:00:00Z',
      orgId: 'org',
      backHref: '/',
      ...over,
    },
  });
  await settle();
}
const leave = () => {
  if (component) unmount(component);
  component = null;
};
const settle = async () => {
  for (let i = 0; i < 3; i++) {
    flushSync();
    await new Promise((ok) => setTimeout(ok));
  }
  flushSync();
};
const words = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
const one = <T extends HTMLElement>(css: string) => {
  const el = document.querySelector<T>(css);
  if (!el) throw new Error(`no ${css}`);
  return el;
};
const press = async (el: HTMLElement) => {
  el.click();
  await settle();
};
const doneButton = () => one<HTMLButtonElement>('.pa-x');
const finish = () => document.querySelector<HTMLElement>('.mo');
/** What the panel that is open is called, as it is read aloud. */
const panelName = () => {
  const id = document
    .querySelector('[role="dialog"]')
    ?.getAttribute('aria-labelledby');
  return id ? words(document.getElementById(id)) : null;
};
/** The shared Dialog gives the focus back a moment after it has gone. */
const soon = () => new Promise((ok) => setTimeout(ok, 20));

beforeEach(() => {
  // Less motion: what a move ends as, at once.
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal('scrollTo', vi.fn());
  kit.state = {};
  held.portals = null;
  Object.assign(player, {
    piece: null,
    started: false,
    paused: true,
    time: 0,
    duration: 0,
  });
  vi.clearAllMocks();
  readPracticeInside.mockImplementation(() => NEVER);
  // The page's own step, whatever the one before this left.
  history.pushState({ 'sveltekit:states': {} }, '');
  nav.pushState.mockImplementation((_url: string, state: object) => {
    kit.state = state;
    history.pushState({ 'sveltekit:states': state }, '');
  });
});
// The browser's Back, as Kit hears it.
addEventListener('popstate', (event) => {
  // One a test sends itself has said already where they are.
  if (event.isTrusted) kit.state = history.state?.['sveltekit:states'] ?? {};
});
afterEach(() => {
  leave();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('its moves', () => {
  it('are asked of the look while the old view stands, and land once the new one does', async () => {
    // Motion is wanted here: with less of it nothing is asked for.
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const seen: unknown[] = [];
    const title = () => words(document.querySelector('h1'));
    const stop = takeMoves(({ type, to, event }) => {
      seen.push([type, to?.url.search, title(), !!event]);
      return { land: () => seen.push(title()) };
    });
    await open(['read']);
    await press(one('.pw-p[data-n="2"] a'));
    expect(seen).toEqual([['link', '?at=film', 'Bone Deep', true], 'The film']);

    // The browser's Back: the old view is left from where it stood.
    seen.length = 0;
    vi.stubGlobal('scrollY', 300);
    dispatchEvent(new PopStateEvent('popstate'));
    vi.stubGlobal('scrollY', 0);
    kit.state = {};
    await settle();
    expect(seen).toEqual([
      ['popstate', '?at=home', 'The film', false],
      'Bone Deep',
    ]);
    expect(scrollTo).toHaveBeenCalledWith({ top: 300, behavior: 'instant' });
    stop();
  });
});

describe('Share this portal, from inside it', () => {
  const button = () =>
    [...document.querySelectorAll<HTMLButtonElement>('.pt-w button')].find(
      (el) => words(el) === 'Share this portal'
    );
  const drawer = () => document.querySelector('[role="dialog"]');
  async function share() {
    button()?.click();
    await vi.waitFor(
      () => expect(drawer()?.querySelector('.shr__w')).toBeTruthy(),
      // Read for the first time on a busy machine.
      { timeout: 20_000 }
    );
  }
  const text = () => {
    const whatsapp = drawer()?.querySelector<HTMLAnchorElement>('.shr__w a');
    return new URL(whatsapp?.href ?? '').searchParams.get('text');
  };

  it('sends the page that sells it, and says what it takes of somebody who is not in it', async () => {
    held.portals = [
      {
        pageId: 'page',
        courseId: 'course',
        // The page that sells it can have another address than the portal.
        slug: 'bone-deep-year',
        title: 'Bone Deep',
        tagline: 'A slow year. In four stages.',
        priceCents: 4900,
        includedInTierIds: ['soul'],
        coverImageUrl: 'http://cdn.test/bone.webp',
      },
    ];
    await open(['read']);
    await share();
    expect(text()).toBe(
      'Bone Deep, on MARROW\nhttp://space.test/journeys/bone-deep-year'
    );
    expect(words(drawer()?.querySelector('.shr__n'))).toBe(
      'Anybody can open its page. The portal comes with membership, or is £49 to keep.'
    );
    expect(words(drawer()?.querySelector('figure'))).toContain('A slow year.');
  });

  it('says nothing of a price it has not read', async () => {
    await open(['read']);
    await share();
    expect(text()).toBe(
      'Bone Deep, on MARROW\nhttp://space.test/journeys/bone-deep'
    );
    expect(words(drawer()?.querySelector('.shr__n'))).toBe(
      'Anybody can open its page.'
    );
  });

  it('is not there once the space no longer offers it: it has no page then', async () => {
    held.portals = [{ courseId: 'other' }];
    await open(['read']);
    expect(button()).toBeUndefined();
  });
});

describe('its home', () => {
  it('leads with the one practice to do now, and names every other in its stage', async () => {
    await open(['read']);
    expect(words(one('.pt-n'))).toBe(
      'Next, in Arriving 2The film Film, 20 min Start practice'
    );
    expect(
      [...document.querySelectorAll('.pw-p')].map((row) => words(row))
    ).toEqual([
      '1 The read Read, 5 min. Done',
      '2 The film Film, 20 min. Next',
      '3 The sound Recording, 20 min',
      '4 The last Read, 5 min',
    ]);
    // The rings are the same path, as links that a keyboard need not walk twice.
    expect(
      [...document.querySelectorAll('.pt-rings a.pr-bead')].map((dot) => [
        dot.getAttribute('data-s'),
        dot.getAttribute('tabindex'),
      ])
    ).toEqual([
      ['done', '-1'],
      ['next', '-1'],
      ['later', '-1'],
      ['later', '-1'],
    ]);
  });

  it('stands whole while what is said about the portal is on its way, or was not read', async () => {
    await open(['read'], 'home', { about: NEVER });
    expect(words(one('h1'))).toBe('Bone Deep');
    expect(document.querySelector('.pt-g')).toBeNull();
    leave();
    await open(['read'], 'home', { about: Promise.resolve({ ok: false }) });
    expect(document.querySelectorAll('.pw-p')).toHaveLength(4);
    leave();
    await open(['read']);
    expect(words(one('.pt-g'))).toBe('Guided by Luzura Peralta');
  });

  it('has the line and the picture of its card from the start, so nothing moves when the rest comes', async () => {
    const engraving = { paper: '/p.avif', dark: '/d.avif', inks: '' };
    held.portals = [
      { courseId: 'other', kicker: 'Not this one' },
      { courseId: 'course', kicker: 'A slow year', coverEngraving: engraving },
    ];
    let come: (read: InsideRead<InsideAbout>) => void = () => {};
    const about = new Promise<InsideRead<InsideAbout>>((ok) => {
      come = ok;
    });
    await open(['read'], 'home', { about });
    const line = one('.pt-k');
    expect(words(line)).toBe('A slow year');
    expect(document.querySelector('.pt-e')).not.toBeNull();
    come({ ok: true, value: { ...ABOUT, kicker: 'A slow year', engraving } });
    await settle();
    // The same line, not another in its place.
    expect(one('.pt-k')).toBe(line);
    expect(words(one('.pt-g'))).toBe('Guided by Luzura Peralta');
  });

  it('keeps room for that line when nothing is held, until it is known to have none', async () => {
    await open(['read'], 'home', { about: NEVER });
    expect(one('.pt-k .skeleton')).not.toBeNull();
    leave();
    await open(['read'], 'home', { about: Promise.resolve({ ok: false }) });
    expect(document.querySelector('.pt-k')).toBeNull();
  });

  it('starts a film in the press itself, then opens it', async () => {
    await open(['read']);
    await press(one('.pt-n .dr-btn'));
    expect(player.start).toHaveBeenCalledTimes(1);
    expect(nav.pushState).toHaveBeenCalledWith(
      '/journeys/bone-deep/dashboard?at=film',
      { insideAt: 'film' }
    );
    expect(words(one('h1'))).toBe('The film');
  });

  it('finished, says so and shows the way to the others', async () => {
    await open(['read', 'film', 'sound', 'last']);
    expect(words(one('.pt-n'))).toContain('You have done all four practices.');
    expect(one('.pt-n .dr-btn').getAttribute('href')).toBe('/portals');
    // Told when it happened, and not again by coming back to it.
    expect(finish()).toBeNull();
    await press(one('.pt-n .mo__q'));
    expect(words(finish()?.querySelector('h2'))).toBe(
      'Bone Deep.All the way round.'
    );
  });

  it('finished once and added to since, it says there is more, not that they are behind', async () => {
    const dashboard = dashboardWith('read', 'film', 'sound');
    dashboard.enrollment.completedAt = '2026-12-11T00:00:00Z';
    await open(['read', 'film', 'sound'], 'home', { dashboard });
    expect(words(one('.pt-more'))).toBe(m.drawn_inside_more_now());
  });

  it('with nothing in it yet, says so and draws no rings', async () => {
    await open([], 'home', { dashboard: { ...dashboardWith(), stages: [] } });
    expect(words(one('p.pt-n'))).toBe(m.drawn_inside_empty());
    expect(document.querySelector('.pt-rings')).toBeNull();
    expect(finish()).toBeNull();
  });

  it('a finger is told which one a dot is first, and opens it with a second press', async () => {
    await open(['read']);
    const dot = () => {
      const el = document.querySelectorAll('.pt-rings a.pr-bead .hit')[2];
      if (!el) throw new Error('no dot');
      return el;
    };
    const tap = async () => {
      for (const name of ['pointerdown', 'pointerup']) {
        dot().dispatchEvent(
          new PointerEvent(name, {
            bubbles: true,
            pointerType: 'touch',
            pointerId: 1,
          })
        );
      }
      dot().dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true })
      );
      await settle();
    };
    await tap();
    expect(nav.pushState).not.toHaveBeenCalled();
    expect(words(one('.pt-n'))).toContain('Still to come, in Listening');
    expect(document.querySelector('.pr-pick')).not.toBeNull();
    await tap();
    expect(words(one('h1'))).toBe('The sound');
  });
});

describe('a practice’s own part', () => {
  it('waits as its own shape, then is itself', async () => {
    let come: (read: Part) => void = () => {};
    const viewRead = new Promise<Part>((ok) => {
      come = ok;
    });
    await open(['film'], 3, { viewRead });
    expect(document.querySelector('.pa-wait')).not.toBeNull();
    come(part({ bodyHtml: '<p>Lie down.</p>' }));
    await settle();
    expect(words(document.querySelector('.dr-read'))).toBe('Lie down.');
  });

  it('has a stage of its own: a recording never stands where the film before it stood', async () => {
    // The player knows a stage by its element, and a film and a recording each bring one.
    readPracticeInside.mockImplementation(async () =>
      part({ streamingUrl: '/sound.m3u8' })
    );
    await open(['read'], 1, {
      viewRead: Promise.resolve(part({ streamingUrl: '/film.m3u8' })),
    });
    const film = one('.pa-play');
    await press(one('.pa-o'));
    await press(one('.pa-dr [data-n="3"] a'));
    await soon();
    expect(words(one('.pa-k'))).toContain('Recording');
    expect(one('.pa-play')).not.toBe(film);
    expect(film.isConnected).toBe(false);
  });

  it('waits as one line when no length is known of it: it may well not be ready', async () => {
    const dashboard = dashboardWith();
    for (const stage of dashboard.stages) {
      for (const practice of stage.practices) practice.durationSeconds = null;
    }
    await open([], 1, { dashboard });
    expect(document.querySelector('.pa-wait')).toBeNull();
    expect(one('.pa-st .dr-quiet .skeleton')).not.toBeNull();
  });

  it('not read, says so and asks again for that part alone', async () => {
    await open(['film'], 3, { viewRead: Promise.resolve({ ok: false }) });
    expect(words(one('.pa-st .dr-quiet'))).toContain(
      m.drawn_inside_failed_read()
    );
    readPracticeInside.mockResolvedValueOnce(
      part({ bodyHtml: '<p>Here.</p>' })
    );
    await press(one('.pa-st .dr-quiet a'));
    expect(words(document.querySelector('.dr-read'))).toBe('Here.');
  });

  it('with nothing in it, says that and offers nothing that would not help', async () => {
    await open(['film'], 3, { viewRead: Promise.resolve(part()) });
    expect(words(one('.pa-st'))).toBe(m.drawn_inside_no_words());
    leave();
    await open(['film'], 2, { viewRead: Promise.resolve(part()) });
    expect(words(one('.pa-st'))).toBe(m.drawn_inside_not_ready_recording());
    // It can still be done, or nobody could go on.
    expect(doneButton().disabled).toBe(false);
  });

  it.each([
    [1, 'team', m.drawn_inside_team_film()],
    [2, 'team', m.drawn_inside_team_recording()],
    [3, 'team', m.drawn_inside_team_read()],
    [1, 'notReady', m.drawn_inside_not_ready_film()],
    [2, 'notReady', m.drawn_inside_not_ready_recording()],
  ] as const)('shut (%i, %s), says why, does not ask again, and can be done', async (at, shut, say) => {
    const viewRead = Promise.resolve(part({ shut }));
    // The first practice is done, so the one at 1 is their next.
    await open(['read'], at, { viewRead, nextRead: viewRead });
    expect(words(one('.pa-st'))).toBe(say);
    expect(document.querySelector('.pa-st a, .pa-st button')).toBeNull();
    expect(doneButton().disabled).toBe(false);
  });
});

describe('what a practice is about', () => {
  const ABOUT_IT = {
    description: 'A slow rite, for the end of a day.',
    topics: [
      { name: 'Healing', slug: 'healing' },
      { name: 'Sound & Vibration', slug: 'sound-vibration' },
    ],
  };
  const inOrder = (a: Element | null, b: Element | null) =>
    !!a &&
    !!b &&
    !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

  it('has its topics as links beside its kind, and its own words under what plays', async () => {
    await open(['read'], 2, {
      viewRead: Promise.resolve(part({ ...ABOUT_IT, streamingUrl: '/s.m3u8' })),
    });
    expect(words(one('.pa-k'))).toBe(
      'Recording, 20 min. In Healing, Sound & Vibration.'
    );
    expect(
      [...document.querySelectorAll('.pa-k a')].map((a) =>
        a.getAttribute('href')
      )
    ).toEqual(['/topics/healing', '/topics/sound-vibration']);
    expect(words(one('.pa-d'))).toBe(ABOUT_IT.description);
    expect(inOrder(one('.pa-st'), one('.pa-d'))).toBe(true);
  });

  it('says what a read is about before the read', async () => {
    await open(['film'], 3, {
      viewRead: Promise.resolve(
        part({ ...ABOUT_IT, bodyHtml: '<p>Lie down.</p>' })
      ),
    });
    expect(inOrder(one('.pa-d'), one('.pa-st'))).toBe(true);
  });

  it('keeps the place of its words over a read while they are on their way', async () => {
    await open(['film'], 3, { viewRead: NEVER });
    expect(document.querySelector('.pa-d .skeleton')).not.toBeNull();
    expect(words(one('.pa-k'))).toBe('Read, 5 min');
  });

  it.each([
    ['one with neither', part({ description: null, topics: [] })],
    ['an older answer', part()],
    ['one that was not read', { ok: false } as Part],
  ])('leaves no gap for %s', async (_which, answer) => {
    await open(['film'], 3, { viewRead: Promise.resolve(answer) });
    expect(words(one('.pa-k'))).toBe('Read, 5 min');
    expect(document.querySelector('.pa-k a')).toBeNull();
    expect(document.querySelector('.pa-d')).toBeNull();
  });
});

describe('a read in a portal', () => {
  /** The last practice is a read of five minutes, with a picture. */
  const withPicture = (...done: string[]) => {
    const dashboard = dashboardWith(...done);
    const last = dashboard.stages[2]?.practices[0];
    if (last) last.thumbnailUrl = 'https://pictures.test/last/lg.webp';
    return dashboard;
  };
  const text = (initialProgressSeconds = 0) =>
    part({ bodyHtml: '<h1>One</h1><p>Lie down.</p>', initialProgressSeconds });
  const lastScroll = () => vi.mocked(scrollTo).mock.lastCall?.[0];
  afterEach(() => {
    leave();
    reading.keep.mockReset();
    store.write.mockReset();
  });
  /** Somewhere down the page, or nowhere yet. */
  const went = () =>
    vi
      .mocked(scrollTo)
      .mock.calls.some(([to]) => ((to as ScrollToOptions).top ?? 0) > 0);

  it('is the read of a piece’s own page: its picture, and the line in the margin', async () => {
    await open(['film'], 3, {
      dashboard: withPicture('film'),
      viewRead: Promise.resolve(text()),
    });
    expect(one<HTMLImageElement>('.rd__p img').src).toContain('last');
    expect(one('.rd__m').getAttribute('aria-hidden')).toBe('true');
    // The page has its title already.
    expect(words(one('.rd h2'))).toBe('One');
  });

  it('has no ring round all its words, which are no stop of the keyboard', async () => {
    const css = readFileSync(
      resolve(import.meta.dirname, '../styles/portal.css'),
      'utf8'
    );
    await open(['film'], 3, { viewRead: Promise.resolve(text()) });
    expect(one('.pa .dr-read').getAttribute('tabindex')).toBe('-1');
    expect(css).toMatch(/\.pa \.dr-read:focus-visible\{outline:none\}/);
  });

  it('keeps its place, for as long as it is open and not done', async () => {
    const letGo = vi.fn();
    reading.keep.mockReturnValue(letGo);
    await open(['film'], 3, { viewRead: Promise.resolve(text()) });
    expect(reading.keep.mock.calls).toEqual([[one('.dr-read'), 'last', 300]]);
    await press(doneButton());
    expect(letGo).toHaveBeenCalledTimes(1);
    expect(reading.keep).toHaveBeenCalledTimes(1);
  });

  it('is kept once, however often its place is saved', async () => {
    const letGo = vi.fn();
    reading.keep.mockReturnValue(letGo);
    await open(['film'], 0, { nextRead: Promise.resolve(text()) });
    for (const at of [160, 170, 180]) {
      rows = [
        ...rows.filter((row) => row.contentId !== 'read'),
        { contentId: 'read', positionSeconds: at },
      ];
      await settle();
    }
    expect(reading.keep).toHaveBeenCalledTimes(1);
    expect(letGo).not.toHaveBeenCalled();
  });

  it('writes its place as it opens and as it goes, and is still between', async () => {
    const real =
      await vi.importActual<typeof import('$lib/piece/reading')>(
        '$lib/piece/reading'
      );
    reading.keep.mockImplementation(real.keepReadingPlace);
    // As the store does: what is written comes back as a new row. Ten times
    // at most: one save that causes the next would never end here.
    store.write.mockImplementation((contentId, positionSeconds) => {
      if (store.write.mock.calls.length > 10) return;
      const others = untrack(() =>
        rows.filter((row) => row.contentId !== contentId)
      );
      rows = [...others, { contentId, positionSeconds }];
    });
    await open(['film'], 0, { nextRead: Promise.resolve(text()) });
    await soon();
    expect(store.write).toHaveBeenCalledTimes(1);
    leave();
    expect(store.write).toHaveBeenCalledTimes(2);
  });

  it('says over it where they came in, and not each step on from there', async () => {
    await open(['film'], 0, { nextRead: Promise.resolve(text(150)) });
    expect(words(one('.pa-k'))).toBe('Read, 5 min. 3 min left');
    rows = [...rows, { contentId: 'read', positionSeconds: 240 }];
    await settle();
    expect(words(one('.pa-k'))).toBe('Read, 5 min. 3 min left');
    // The path beside it goes on with them.
    expect(words(one('.pw-p[data-n="1"] .pw-m'))).toContain('1 min left');
  });

  it('waits with its picture’s place kept, and none where it has no picture', async () => {
    await open(['film'], 3, {
      dashboard: withPicture('film'),
      viewRead: NEVER,
    });
    expect(document.querySelector('.rd__p.skeleton')).not.toBeNull();
    leave();
    await open(['film'], 3, { viewRead: NEVER });
    expect(document.querySelector('.rd__p')).toBeNull();
    expect(document.querySelector('.pa-wait')).not.toBeNull();
  });

  it('that is done already is only read again', async () => {
    await open(['last'], 3, { viewRead: Promise.resolve(text()) });
    expect(reading.keep).not.toHaveBeenCalled();
  });

  const readOn = () => document.querySelector<HTMLElement>('.pa-on');

  it('opens where they were in it, where its words are here as they come', async () => {
    await open(['film'], 'home', { nextRead: Promise.resolve(text(150)) });
    await press(one('.pw-p[data-n="1"] a'));
    expect(went()).toBe(true);
    expect(readOn()).toBeNull();
  });

  it('opens where they left it, out of it and in again', async () => {
    await open(['film'], 0, { nextRead: Promise.resolve(text()) });
    await press(one('.pa-t'));
    // The server was told nothing yet: this browser alone has it.
    rows = [...rows, { contentId: 'read', positionSeconds: 150 }];
    await settle();
    vi.mocked(scrollTo).mockClear();
    await press(one('.pw-p[data-n="1"] a'));
    expect(lastScroll()).toEqual({ top: 0.5, behavior: 'instant' });
    expect(readOn()).toBeNull();
  });

  it.each([
    ['this browser', 240, 150, 0.8],
    ['the server', 60, 150, 0.5],
    ['the server, where nothing is held here', null, 150, 0.5],
    ['this browser, where the server has nothing', 150, 0, 0.5],
  ])('goes to the furthest there is: %s', async (_whose, here, told, far) => {
    await open(
      ['film'],
      3,
      { viewRead: Promise.resolve(text(told)) },
      here === null ? [] : [{ contentId: 'last', positionSeconds: here }]
    );
    await press(one('.pa-on'));
    expect(lastScroll()).toMatchObject({ top: far });
  });

  it.each([
    ['press', () => press(one('.pa-on'))],
    [
      'go down it by themselves',
      async () => {
        vi.stubGlobal('scrollY', 300);
        dispatchEvent(new Event('scroll'));
        await settle();
      },
    ],
  ])('keeps the place they had until they %s', async (_how, goes) => {
    const begun = [{ contentId: 'last', positionSeconds: 150 }];
    await open(['film'], 3, { viewRead: Promise.resolve(text()) }, begun);
    // A new page is put to its top: that is nobody going anywhere.
    dispatchEvent(new Event('scroll'));
    await settle();
    expect(reading.keep).not.toHaveBeenCalled();
    await goes();
    expect(reading.keep).toHaveBeenCalledTimes(1);
  });

  it('whose words come later never moves the page: it is a press', async () => {
    await open(['film'], 3, { viewRead: Promise.resolve(text(150)) });
    await soon();
    expect(went()).toBe(false);
    expect(words(readOn())).toBe('Read on');
    await press(one('.pa-on'));
    expect(went()).toBe(true);
    expect(document.activeElement).toBe(one('.dr-read'));
    // Nothing above what they read goes away as they finish it.
    await press(doneButton());
    expect(readOn()).not.toBeNull();
  });

  it.each([
    ['one they have not begun', 0, ['film']],
    ['one they have only looked into', 9, ['film']],
    ['one that is done', 150, ['last']],
  ])('leaves %s at its top', async (_which, seconds, done) => {
    await open(done, 3, { viewRead: Promise.resolve(text(seconds)) });
    await soon();
    expect(went()).toBe(false);
    expect(readOn()).toBeNull();
  });

  it('comes back, by the browser, to where the page was left', async () => {
    readPracticeInside.mockResolvedValue(text(150));
    await open(['film'], 'home');
    await press(one('.pw-p[data-n="4"] a'));
    await press(one<HTMLElement>('.pa-t'));
    vi.mocked(scrollTo).mockClear();
    kit.state = { insideAt: 'last' };
    dispatchEvent(new PopStateEvent('popstate'));
    await settle();
    await soon();
    expect(lastScroll()).toEqual({ top: 0, behavior: 'instant' });
  });
});

describe('done, and not done', () => {
  it('one in the middle of the path: the button says it, and the way on becomes the button', async () => {
    await open([], 2);
    expect(doneButton().getAttribute('aria-pressed')).toBe('false');
    await press(doneButton());
    // Its stage has no other, so it closed.
    await press(one('.mo .mo__q'));
    expect(doneButton().getAttribute('aria-pressed')).toBe('true');
    const on = one('.pa-v [data-on]');
    expect(on.hasAttribute('data-main')).toBe(true);
    expect(words(on.querySelector('small'))).toBe('Next, in Staying');
    expect(words(on.querySelector('b'))).toBe('The last');
  });

  it('what plays stops when they say it is done', async () => {
    Object.assign(player, {
      piece: { id: 'film' },
      started: true,
      paused: false,
    });
    await open([], 1);
    await press(doneButton());
    expect(player.toggle).toHaveBeenCalledTimes(1);
  });

  it('pressed again it is not done, and it says when the server would not', async () => {
    await open(['read'], 0);
    await press(doneButton());
    expect(toast.error).toHaveBeenCalledWith(m.drawn_inside_not_taken());
    entry.takeBack.mockResolvedValueOnce(async () => true);
    await press(doneButton());
    expect(toast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: m.drawn_inside_not_done() })
    );
  });

  it('the last one still to do leads home when nothing else is left, and claims nothing', async () => {
    await open(['read', 'film', 'sound'], 3);
    expect(words(one('.pa-v [data-on]'))).toBe('The portal Back to Bone Deep');
  });
});

describe('a stage closes', () => {
  it('is told over everything, with the way on under the hand', async () => {
    await open(['read'], 1);
    await press(doneButton());
    expect(panelName()).toBe('Arriving, finished');
    expect(words(finish()?.querySelector('.mo__w'))).toBe(
      'Arriving, all the way round. Next is Listening. What Listening is. Go on to Listening Stay here'
    );
    await soon();
    // In it. Which of its buttons is a browser's to say: nothing has a size here.
    expect(one('[role="dialog"]').contains(document.activeElement)).toBe(true);
    await press(one('.mo .dr-btn'));
    expect(finish()).toBeNull();
    expect(words(one('h1'))).toBe('The sound');
  });

  it.each([
    ['its button', () => press(one('.mo .mo__q'))],
    [
      'Escape',
      async () => {
        one('.mo .dr-btn').dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
        );
        await settle();
      },
    ],
  ])('%s stays where they were, on what they had pressed', async (_, leaveIt) => {
    await open(['read'], 1);
    doneButton().focus();
    await press(doneButton());
    await leaveIt();
    await soon();
    expect(finish()).toBeNull();
    expect(words(one('h1'))).toBe('The film');
    expect(document.activeElement).toBe(doneButton());
  });

  it('while its stage has another to do, only the practice is said to be done', async () => {
    await open([], 0);
    await press(doneButton());
    await vi.waitFor(() =>
      expect(words(document.querySelector('[role="status"].hid'))).toBe(
        'Done: The read. Next is The film.'
      )
    );
    expect(finish()).toBeNull();
  });

  it('the last of all is the portal finished, and leads up to the others', async () => {
    await open(['read', 'film', 'sound'], 3);
    await press(doneButton());
    expect(panelName()).toBe('Bone Deep, finished');
    await press(one('.mo .dr-btn'));
    expect(nav.goto).toHaveBeenCalledWith('/portals');
    // It stands over the page until the next one is there.
    expect(finish()).not.toBeNull();
  });

  it('with no line the day draws back, and the way up can be pressed again', async () => {
    let comes: () => void = () => {};
    nav.goto.mockClear();
    nav.goto.mockReturnValueOnce(
      new Promise<void>((_, no) => {
        comes = () => no(new Error('no line'));
      })
    );
    await open(['read', 'film', 'sound'], 3);
    await press(doneButton());
    await press(one('.mo .dr-btn'));
    expect(one('.mo__sun').hidden).toBe(false);
    comes();
    await settle();
    expect(one('.mo__sun').hidden).toBe(true);
    await press(one('.mo .dr-btn'));
    expect(nav.goto).toHaveBeenCalledTimes(2);
  });

  it('finished somewhere else is told here, once going in has settled it', async () => {
    entry.goIn.mockResolvedValueOnce({
      ok: true,
      enrolledAt: '',
      first: false,
      finished: [{ courseId: 'course', title: '', completedAt: '' }],
    });
    await open(['read', 'film', 'sound', 'last']);
    expect(panelName()).toBe('Bone Deep, finished');
  });
});

describe('the path beside a practice', () => {
  const drawer = () => document.querySelector<HTMLElement>('.pa-dr');

  it('marks where they are, and is a drawer on a phone', async () => {
    await open(['read'], 1);
    await press(one('.pa-o'));
    expect(panelName()).toBe(m.drawn_inside_path());
    const lists = document.querySelectorAll('.pw');
    expect(lists).toHaveLength(2);
    for (const list of lists) {
      expect(words(list.querySelector('[aria-current="page"] b'))).toBe(
        'The film'
      );
    }
  });

  it('goes there in one press, and the focus goes with them', async () => {
    await open(['read'], 1);
    await press(one('.pa-o'));
    await press(one('.pa-dr [data-n="4"] a'));
    await soon();
    expect(drawer()).toBeNull();
    expect(words(one('h1'))).toBe('The last');
    expect(document.activeElement).toBe(one('h1'));
  });

  it('no link in it is followed as well: Kit listens on <html>, and it is told in time', async () => {
    const told: boolean[] = [];
    const kitHears = (event: Event) => told.push(event.defaultPrevented);
    document.documentElement.addEventListener('click', kitHears);
    await open(['read'], 1);
    for (const link of [
      '[aria-current="page"]',
      '[data-n="4"] a',
      '.pa-dr__h a',
    ]) {
      await press(one('.pa-o'));
      told.length = 0;
      await press(one(`.pa-dr ${link}`));
      expect(told, link).toEqual([true]);
      if (!document.querySelector('.pa-o')) break;
    }
    document.documentElement.removeEventListener('click', kitHears);
  });

  it('the one they are at, pressed there, puts it away', async () => {
    await open(['read'], 1);
    await press(one('.pa-o'));
    await press(one('.pa-dr [aria-current="page"]'));
    await soon();
    expect(drawer()).toBeNull();
    // The drawer's own step, and no step to where they are already.
    expect(nav.pushState.mock.calls).toEqual([['', { raised: 1 }]]);
    expect(document.activeElement).toBe(one('.pa-o'));
  });
});
