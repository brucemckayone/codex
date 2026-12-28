/**
 * What the org layout stands round a page, with a look and without one. The
 * layout itself is mounted, with a marker for each of its parts, so this says
 * which of them are there, not how they look.
 */
import { PLATFORM_NAME } from '@codex/constants';
import { LOOK_KEY } from '@codex/validation/pure';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createRawSnippet,
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const here = vi.hoisted(() => ({
  page: {
    url: new URL('http://of-blood-and-bones.lvh.me:3000/'),
    route: { id: null as string | null },
    state: {},
    data: {},
    error: null as { message: string } | null,
  },
  navigating: { to: null },
}));
/** A part that only says it is there, and what it was given. */
const parts = vi.hoisted(() => {
  const given: Record<string, Record<string, unknown>> = {};
  const part = (name: string) => (anchor: Comment, props: object) => {
    const el = document.createElement('i');
    el.dataset.part = name;
    given[name] = props as Record<string, unknown>;
    anchor.parentNode?.insertBefore(el, anchor);
  };
  return { given, part };
});

vi.mock('$app/state', () => here);
vi.mock('$app/navigation', () => ({
  afterNavigate: () => {},
  beforeNavigate: () => {},
  onNavigate: () => {},
  invalidate: vi.fn(),
  pushState: vi.fn((_: string, state: object) => {
    here.page.state = state;
  }),
  replaceState: vi.fn(),
  goto: vi.fn(),
}));
vi.mock('$lib/collections', () => ({
  subscriptionCollection: undefined,
  loadSubscriptionFromServer: vi.fn(),
  invalidateCollection: vi.fn(),
}));
// Read by the frame once somebody signed in is there.
vi.mock('$lib/collections/progress-sync', () => ({
  initProgressSync: vi.fn(),
  cleanupProgressSync: vi.fn(),
  forceSync: vi.fn(),
}));
vi.mock('$lib/org-copy/org-copy.svelte', () => ({
  orgCopy: { take: vi.fn(), has: () => false, refresh: vi.fn() },
}));
vi.mock('$lib/remote/org.remote', () => ({
  getFollowingStatus: () => Promise.resolve(false),
}));
vi.mock('$lib/remote/org-sets.remote', () => ({
  readOrgVersionsNow: () => Promise.resolve({}),
}));
vi.mock('$lib/components/layout/SidebarRail', () => ({
  SidebarRail: parts.part('SidebarRail'),
}));
vi.mock('$lib/components/layout/FrameTopBar', () => ({
  FrameTopBar: parts.part('FrameTopBar'),
}));
vi.mock('$lib/components/layout/ActionBar', () => ({
  ActionBar: parts.part('ActionBar'),
}));
vi.mock('$lib/components/layout/MobileNav', () => ({
  MobileBottomNav: parts.part('MobileBottomNav'),
  MobileBottomSheet: parts.part('MobileBottomSheet'),
}));
vi.mock('$lib/components/layout/DockBanner', () => ({
  DockBannerHost: parts.part('DockBannerHost'),
}));
vi.mock('$lib/components/player/GlobalPlayer.svelte', () => ({
  default: parts.part('GlobalPlayer'),
}));
vi.mock('$lib/components/piece/PieceHoldHost.svelte', () => ({
  default: parts.part('PieceHoldHost'),
}));
vi.mock('$lib/components/piece/PiecePeekHost.svelte', () => ({
  default: parts.part('PiecePeekHost'),
}));
vi.mock('$lib/components/search/CommandPaletteSearch.svelte', () => ({
  default: parts.part('CommandPaletteSearch'),
}));
vi.mock('$lib/components/search/SearchScreenHost.svelte', () => ({
  default: parts.part('SearchScreenHost'),
}));
vi.mock('$lib/components/ui/ShaderHero', () => ({
  ShaderHero: parts.part('ShaderHero'),
}));
vi.mock('$lib/components/ui/Feedback/NavigationProgress', () => ({
  NavigationProgress: parts.part('NavigationProgress'),
}));
vi.mock('$lib/components/subscription/HealthBanner.svelte', () => ({
  default: parts.part('HealthBanner'),
}));

import { pushState } from '$app/navigation';
import {
  type PlayablePiece,
  player,
} from '$lib/components/player/global-player.svelte';
import { takeMoves } from '$lib/motion/own-moves';
import Layout from '../+layout.svelte';

const FOR_YOU = '/_org/[slug]/(space)';
const PIECE = '/_org/[slug]/(space)/content/[contentSlug]';
const SALES = '/_org/[slug]/(space)/journeys/[journeySlug]';
const INSIDE_OF_ONE = `${SALES}/dashboard`;
/** The same sales page, as the portal maker shows it beside its creator. */
const SALES_PREVIEW = '/_org/[slug]/(space)/brand-preview/portal';
const PATHS: Record<string, string> = {
  [FOR_YOU]: '/',
  [PIECE]: '/content/breath',
  [SALES]: '/journeys/source',
  [INSIDE_OF_ONE]: '/journeys/source/dashboard',
  [SALES_PREVIEW]: '/brand-preview/portal',
};

const DRAWN = {
  fonts: 'https://fonts.example/drawn',
  sheets: ['/look.css'],
  landOf: () => undefined,
  Start: parts.part('look.Start'),
  End: parts.part('look.End'),
  searchMotion: { open: vi.fn(), close: vi.fn() },
};
/** What a visitor gets on a page drawn for them: the typeface alone. */
const TYPEFACE = { fonts: DRAWN.fonts };

let component: ReturnType<typeof mount> | null = null;
/** What the layout was given, to give it something else as a move does. */
let given: { data: Record<string, unknown> };
beforeEach(() => {
  for (const name of Object.keys(parts.given)) delete parts.given[name];
});
afterEach(async () => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  here.page.error = null;
  here.page.state = {};
  // What the frame reads after it is drawn: one still coming when the file
  // ends fails the run, with every test in it passed.
  await vi.dynamicImportSettled();
});

interface At {
  route: string;
  inside?: boolean;
  look?: object | null;
  /** The org's saved brand asks for a moving background. */
  shader?: boolean;
  /** The space has the look, whether or not this page is drawn in it. */
  has?: boolean;
}
function stand({
  route,
  inside = true,
  look = null,
  shader = false,
  has = false,
}: At) {
  here.page.route.id = route;
  here.page.url = new URL(
    PATHS[route],
    'http://of-blood-and-bones.lvh.me:3000'
  );
  const props = $state({
    data: {
      org: {
        id: 'org',
        slug: 'of-blood-and-bones',
        name: 'MARROW',
        brandFineTune: {
          tokenOverrides:
            shader || has
              ? JSON.stringify({
                  ...(shader && { 'shader-preset': 'flow' }),
                  ...(has && { [LOOK_KEY]: 'drawn' }),
                })
              : null,
        },
      },
      user: { id: 'u', name: 'Sam Viewer' },
      inside,
      look,
      sidebarFold: { wide: false, narrow: true },
      yourPortals: Promise.resolve([]),
      versions: {},
    },
    children: createRawSnippet(() => ({
      render: () => '<p data-part="page"></p>',
    })),
  });
  given = props;
  component = mount(Layout, { target: document.body, props: props as never });
  flushSync();
}

const FRAME = [
  'SidebarRail',
  'FrameTopBar',
  'ActionBar',
  'MobileBottomNav',
  'MobileBottomSheet',
  'look.Start',
  'look.End',
];
const drawn = () =>
  [...document.querySelectorAll<HTMLElement>('[data-part]')].map(
    (el) => el.dataset.part ?? ''
  );
const frame = () => drawn().filter((name) => FRAME.includes(name));
const root = () => document.querySelector<HTMLElement>('.org-layout');
const main = () => document.querySelector<HTMLElement>('main');

describe('the frame round a page', () => {
  it('is today’s in a space without a look, and the look’s in one that has it', () => {
    stand({ route: FOR_YOU });
    expect(frame()).toEqual([
      'SidebarRail',
      'FrameTopBar',
      'ActionBar',
      'MobileBottomNav',
      'MobileBottomSheet',
    ]);
    if (component) unmount(component);
    stand({ route: FOR_YOU, look: DRAWN });
    expect(frame()).toEqual(['look.Start', 'look.End']);
  });
});

describe('the one player', () => {
  const Player = { Tile: 'a tile' };
  const given = () => {
    const { bare, drawn: draws } = parts.given.GlobalPlayer ?? {};
    if (component) unmount(component);
    component = null;
    return { bare, draws };
  };

  it('has no controls of its own on any page of a space with the look, so nothing stops on the way between two', () => {
    stand({ route: FOR_YOU });
    expect(given()).toEqual({ bare: false, draws: undefined });
    stand({ route: FOR_YOU, look: { ...DRAWN, Player } as never, has: true });
    expect(given()).toEqual({ bare: true, draws: Player });
    // A visitor's next page may be today's: the same film, and today's round it.
    stand({ route: PIECE, inside: false, has: true });
    expect(given()).toEqual({ bare: true, draws: undefined });
  });

  it('has the page move over for Up next wherever it plays, where the look draws it', () => {
    player.piece = { id: 'a', kind: 'video' } as PlayablePiece;
    player.upNext = true;
    stand({ route: FOR_YOU });
    expect(root()?.hasAttribute('data-up-next')).toBe(false);
    given();
    stand({ route: FOR_YOU, look: { ...DRAWN, Player } as never, has: true });
    expect(root()?.hasAttribute('data-up-next')).toBe(true);
    given();
    player.close();
  });
});

describe('today’s foot', () => {
  it('says whose platform it is by the one name there is for it', () => {
    stand({ route: PIECE, inside: false });
    expect(document.querySelector('.org-footer .copyright')?.textContent).toBe(
      `© ${new Date().getFullYear()} ${PLATFORM_NAME}. All rights reserved.`
    );
  });
});

describe('a press held open into today’s page', () => {
  it('is there without a look, and not with one: there it is a plain move', () => {
    stand({ route: FOR_YOU });
    expect(drawn()).toContain('PieceHoldHost');
    if (component) unmount(component);
    stand({ route: FOR_YOU, look: DRAWN });
    expect(drawn()).not.toContain('PieceHoldHost');
    // A phone's peek stays.
    expect(drawn()).toContain('PiecePeekHost');
  });
});

describe('a portal’s sales page', () => {
  it('drawn by the look is the whole window, for a member and a visitor alike', () => {
    for (const [inside, look] of [
      [true, DRAWN],
      [false, TYPEFACE],
    ] as const) {
      stand({ route: SALES, inside, look });
      expect(frame()).toEqual([]);
      expect(drawn()).not.toContain('ShaderHero');
      expect(document.querySelector('.org-footer')).toBeNull();
      expect(main()?.classList.contains('org-main--front')).toBe(true);
      // Not lifted over the frame: there is none, and it scrolls with the window.
      expect(main()?.classList.contains('org-main--cover')).toBe(false);
      // No room left for a panel or a dock.
      expect(root()?.hasAttribute('data-frame')).toBe(false);
      // With no bar for it to stand in, what plays floats.
      expect(parts.given.GlobalPlayer?.inside).toBe(false);
      if (component) unmount(component);
      component = null;
    }
  });

  it('is as it was in a space without a look', () => {
    stand({ route: SALES });
    expect(frame()).toContain('SidebarRail');
    expect(main()?.classList.contains('org-main--cover')).toBe(true);
    expect(main()?.classList.contains('org-main--front')).toBe(false);
    expect(root()?.dataset.frame).toBe('inside');
    expect(parts.given.GlobalPlayer?.inside).toBe(true);
    if (component) unmount(component);
    stand({ route: SALES, inside: false });
    expect(frame()).toEqual([
      'SidebarRail',
      'MobileBottomNav',
      'MobileBottomSheet',
    ]);
    expect(document.querySelector('.org-footer')).not.toBeNull();
    expect(main()?.classList.contains('org-main--cover')).toBe(true);
  });

  it('stands the same way in the portal maker’s preview of it, with the look and without', () => {
    stand({ route: SALES_PREVIEW, look: TYPEFACE });
    expect(frame()).toEqual([]);
    expect(drawn()).not.toContain('ShaderHero');
    expect(document.querySelector('.org-footer')).toBeNull();
    expect(main()?.classList.contains('org-main--front')).toBe(true);
    expect(main()?.classList.contains('org-main--cover')).toBe(false);
    expect(root()?.hasAttribute('data-frame')).toBe(false);
    if (component) unmount(component);
    stand({ route: SALES_PREVIEW });
    expect(main()?.classList.contains('org-main--cover')).toBe(true);
    expect(main()?.classList.contains('org-main--front')).toBe(false);
  });

  it('and nothing else is: a portal’s inside and a piece keep the look’s frame', () => {
    for (const route of [INSIDE_OF_ONE, PIECE]) {
      stand({ route, look: DRAWN });
      expect(frame()).toEqual(['look.Start', 'look.End']);
      expect(main()?.classList.contains('org-main--front')).toBe(false);
      if (component) unmount(component);
      component = null;
    }
  });

  it('a portal’s inside is a page of the space in the look, and covers the frame without it', () => {
    stand({ route: INSIDE_OF_ONE, look: DRAWN });
    expect(parts.given['look.Start']?.covered).toBe(false);
    expect(parts.given['look.End']?.covered).toBe(false);
    expect(main()?.classList.contains('org-main--cover')).toBe(false);
    if (component) unmount(component);
    stand({ route: INSIDE_OF_ONE });
    expect(parts.given.GlobalPlayer?.covered).toBe(true);
    expect(main()?.classList.contains('org-main--cover')).toBe(true);
    expect(frame()).not.toContain('MobileBottomNav');
  });
});

describe('a page that failed', () => {
  beforeEach(() => {
    here.page.error = { message: 'Not found' };
  });

  it('stands in the look’s frame, for whoever has it: a portal that is not there, and the front page', () => {
    for (const route of [SALES, FOR_YOU]) {
      for (const inside of [true, false]) {
        stand({ route, inside, look: DRAWN });
        // A visitor's Menu is today's sheet, on every page of theirs.
        expect(frame().filter((name) => name !== 'MobileBottomSheet')).toEqual([
          'look.Start',
          'look.End',
        ]);
        if (component) unmount(component);
        component = null;
      }
    }
  });

  it('stands in the visitors’ frame where a sales page brought it for this, and only then', () => {
    const look = { ...TYPEFACE, lost: DRAWN };
    stand({ route: SALES, inside: false, look });
    expect(root()?.getAttribute('data-look')).toBe('drawn');
    expect(root()?.getAttribute('data-frame')).toBe('visit');
    expect(frame().filter((name) => name !== 'MobileBottomSheet')).toEqual([
      'look.Start',
      'look.End',
    ]);
    expect(document.head.innerHTML).toContain('/look.css');
    if (component) unmount(component);
    component = null;
    here.page.error = null;
    stand({ route: SALES, inside: false, look });
    expect(frame()).toEqual([]);
    expect(document.head.innerHTML).not.toContain('/look.css');
  });

  it('is today’s page whole, for a visitor who has the look’s typeface alone', () => {
    stand({ route: SALES, inside: false, look: TYPEFACE });
    expect(root()?.hasAttribute('data-look')).toBe(false);
    expect(frame()).toEqual([
      'SidebarRail',
      'MobileBottomNav',
      'MobileBottomSheet',
    ]);
    expect(document.querySelector('.org-footer')).not.toBeNull();
  });
});

describe('a move from one page to the next', () => {
  const BROWSE = '/_org/[slug]/(space)/explore';
  const end = (path: string, id: string) => ({
    url: new URL(path, 'http://of-blood-and-bones.lvh.me:3000'),
    route: { id },
  });
  type End = ReturnType<typeof end>;
  let at = $state.raw<{ url: URL; data: object }>({
    url: end('/', FOR_YOU).url,
    data: {},
  });
  let going = $state.raw<{ from: End | null; to: End | null }>({
    from: null,
    to: null,
  });
  const still = { page: { ...here.page }, navigating: { ...here.navigating } };
  beforeEach(() => {
    at = { url: end('/', FOR_YOU).url, data: {} };
    going = { from: null, to: null };
    Object.defineProperties(here.page, {
      url: { configurable: true, get: () => at.url, set: () => {} },
      data: { configurable: true, get: () => at.data },
    });
    Object.defineProperties(here.navigating, {
      from: { configurable: true, get: () => going.from },
      to: { configurable: true, get: () => going.to },
    });
  });
  afterEach(() => {
    for (const [on, was] of [
      [here.page, still.page],
      [here.navigating, still.navigating],
    ]) {
      for (const [name, value] of Object.entries(was)) {
        Object.defineProperty(on, name, {
          configurable: true,
          writable: true,
          value,
        });
      }
    }
  });
  const sheets = () =>
    [...document.head.querySelectorAll('link[rel="stylesheet"]')]
      .map((link) => link.getAttribute('href'))
      .filter((href) => href?.startsWith('/look') || href?.startsWith('/page'));

  it('leaves the sheet of the page that goes: it is still seen for a moment', () => {
    stand({ route: FOR_YOU, look: DRAWN });
    expect(sheets()).toEqual(['/look.css']);
    const to = (data: object) => {
      at = { ...at, data };
      flushSync();
    };
    to({ drawn: { sheet: '/page-one.css' } });
    to({ drawn: { sheet: '/page-two.css' } });
    expect(sheets()).toEqual(['/look.css', '/page-one.css', '/page-two.css']);
    // One not drawn yet, then back: each is there once.
    to({});
    to({ drawn: { sheet: '/page-one.css' } });
    expect(sheets()).toEqual(['/look.css', '/page-one.css', '/page-two.css']);
  });

  const move = () => {
    going = { from: end('/', FOR_YOU), to: end('/explore', BROWSE) };
    flushSync();
    const pressed = main()?.hasAttribute('data-leaving');
    at = { url: end('/explore', BROWSE).url, data: {} };
    flushSync();
    return { pressed, fades: main()?.hasAttribute('data-arriving') };
  };

  it('answers the press and fades the next page in', () => {
    stand({ route: FOR_YOU });
    expect(move()).toEqual({ pressed: true, fades: true });
  });

  it('answers the press the same where a look draws the move, and leaves the rest to it', () => {
    const giveBack = takeMoves(() => ({}));
    stand({ route: FOR_YOU, look: DRAWN });
    expect(move()).toEqual({ pressed: true, fades: false });
    giveBack();
  });
});

describe('the org’s moving background', () => {
  it('is never claimed under a look, which draws none: see-through over nothing', () => {
    stand({ route: SALES, shader: true });
    expect(root()?.hasAttribute('data-hero-shader-active')).toBe(true);
    if (component) unmount(component);
    stand({ route: SALES, shader: true, look: DRAWN });
    expect(root()?.hasAttribute('data-hero-shader-active')).toBe(false);
  });
});

describe('what somebody opens over the page', () => {
  type Opens = { open: boolean; onleave: () => void };
  const search = (name: 'SearchScreenHost' | 'CommandPaletteSearch') =>
    parts.given[name] as unknown as Opens | undefined;
  const press = (name: string, what: string) => {
    (parts.given[name]?.[what] as () => void)();
    flushSync();
  };
  /** They have gone on to another page. */
  const goes = (to: { inside?: boolean; look?: object | null }) => {
    delete parts.given.CommandPaletteSearch;
    here.page.state = {};
    given.data = { ...given.data, ...to };
    flushSync();
  };
  beforeEach(() => {
    vi.mocked(pushState).mockClear();
  });

  it('a visitor in the look’s frame has the look’s Search, a step that Back closes', () => {
    stand({ route: PIECE, inside: false, look: DRAWN });
    expect(search('CommandPaletteSearch')).toBeUndefined();
    press('look.Start', 'onSearch');
    expect(search('SearchScreenHost')?.open).toBe(true);
    expect(vi.mocked(pushState).mock.calls).toEqual([
      ['', { frame: 'search' }],
    ]);
  });

  it('is not open over the page a visitor goes on to, where the look draws no frame', () => {
    for (const [what, how] of [
      ['onSearch', []],
      ['onMenuChange', [true]],
    ] as const) {
      stand({ route: PIECE, inside: false, look: DRAWN });
      (parts.given['look.Start']?.[what] as (...of: unknown[]) => void)(...how);
      flushSync();
      goes({ look: TYPEFACE });
      expect(search('CommandPaletteSearch')?.open, what).toBe(false);
      if (component) unmount(component);
      component = null;
    }
  });

  it('stays today’s, and touches no history, for a visitor without it', () => {
    stand({ route: PIECE, inside: false });
    press('SidebarRail', 'onSearchClick');
    expect(search('CommandPaletteSearch')?.open).toBe(true);
    expect(pushState).not.toHaveBeenCalled();
  });

  it('has no Search on a portal’s drawn sales page, so no key opens today’s over it', () => {
    for (const inside of [true, false]) {
      delete parts.given.SearchScreenHost;
      delete parts.given.CommandPaletteSearch;
      stand({ route: SALES, inside, look: DRAWN });
      expect(search('SearchScreenHost')).toBeUndefined();
      expect(search('CommandPaletteSearch')).toBeUndefined();
      if (component) unmount(component);
      component = null;
    }
    // Without the look it has what it had: the page is today's.
    stand({ route: SALES, inside: true });
    expect(search('SearchScreenHost')).toBeDefined();
    if (component) unmount(component);
    stand({ route: SALES, inside: false });
    expect(search('CommandPaletteSearch')).toBeDefined();
  });

  it('closed by itself goes Back, whatever was pressed before they joined', async () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    stand({ route: PIECE, inside: false });
    // A result was opened: nothing here was a step, so nothing took it back.
    search('CommandPaletteSearch')?.onleave();
    goes({ inside: true });
    press('SidebarRail', 'onSearchClick');
    const screen = search('SearchScreenHost');
    if (screen) screen.open = false;
    await Promise.resolve();
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });
});
