/**
 * The drawn front page, mounted for real: what a stranger can do on it and
 * what somebody signed in can, what it says when a part was not read, and
 * that it lets go of what draws it. The drawing itself is not seen here.
 */
import { tick } from 'svelte';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type { FrontPage } from '$lib/front/front-page';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const requestFreePreview = vi.fn();
const joinSpace = vi.fn();
const land = { cover: vi.fn(), stop: vi.fn() };
const startLand = vi.fn(() => land);
const pageData: { user: { name: string } | null } = { user: null };

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/navigation', () => ({
  invalidate: vi.fn(),
  replaceState: vi.fn(),
}));
vi.mock('$app/state', () => ({
  page: {
    url: new URL('http://of-blood-and-bones.lvh.me:3000/'),
    get data() {
      return pageData;
    },
    state: {},
  },
}));
vi.mock('$lib/remote/org.remote', () => ({ requestOrgFilm: vi.fn() }));
vi.mock('$lib/remote/front.remote', () => ({
  requestFreePreview: (id: string) => requestFreePreview(id),
}));
vi.mock('$lib/piece/join', () => ({
  joinSpace: (id: string) => joinSpace(id),
}));
vi.mock('../land/world', () => ({ startLand }));
vi.mock('$lib/components/player/hls-attach', () => ({
  attachHls: vi.fn(async () => () => {}),
}));

import { NOTHING } from '../explore/choose';
import { readVisitor, visitorAddress } from '../explore/visitor';
import Front from './Front.svelte';

const front = (input: object = {}, more: object = {}): FrontPage =>
  ({
    org: { id: 'o', name: 'MARROW', logoUrl: null },
    input: {
      name: 'MARROW',
      line: 'What the space says of itself',
      settings: { focus: 'mixed', lead: 'idea' },
      pieces: [
        {
          id: 'film',
          slug: 'a-film',
          title: 'A film',
          kind: 'video',
          image: { src: 'http://cdn/film.webp', w: 1600, h: 900 },
          seconds: 1200,
          by: null,
          topic: null,
          access: 'free',
          priceCents: null,
          preview: true,
          publishedAt: null,
          desc: '<b>Not markup</b>',
        },
      ],
      catalogue: { joinCount: 13, cheapestCents: 499 },
      portals: [],
      counts: {
        pieces: 29,
        films: 7,
        recordings: 7,
        essays: 15,
        portals: 1,
        people: 1,
        hours: 1,
      },
      plans: { monthlyCents: 1500, yearlyCents: null },
      picture: null,
      film: null,
      leadTopics: null,
      leadPeople: null,
      ...input,
    },
    poster: null,
    picture: null,
    film: null,
    portalRows: [
      {
        pageId: 'deep',
        slug: 'deep',
        title: 'Deep',
        kicker: null,
        tagline: 'Slow work.',
        priceCents: null,
        onPlan: true,
        stageCount: 2,
        stageNames: ['The near ones', 'The far ones'],
        practiceCount: 4,
        featured: true,
        coverImageUrl: null,
        world: null,
        lettered: false,
      },
    ],
    topics: Promise.resolve(null),
    people: Promise.resolve(null),
    ...more,
  }) as unknown as FrontPage;
const people = [
  {
    id: 'p',
    name: 'Ada Moss',
    username: null,
    avatarUrl: null,
    bio: 'Works with clay. Lives by the sea.',
    contentCount: 3,
  },
];

let shown: ReturnType<typeof mount> | null = null;
function open(props: object = {}, of: FrontPage = front()) {
  shown = mount(Front, {
    target: document.body,
    props: { front: of, topics: [], people, tiers: [{}], failed: [], ...props },
  });
  flushSync();
}
const all = (selector: string) => [
  ...document.querySelectorAll<HTMLElement>(selector),
];
const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const link = (words: string) =>
  all('a').find((a) => a.textContent?.trim().startsWith(words));

beforeAll(async () => {
  await import('$lib/components/ui/IntroVideoModal');
}, 60_000);
beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(async () => {
  if (shown) unmount(shown);
  shown = null;
  pageData.user = null;
  document.body.innerHTML = '';
  vi.clearAllMocks();
  await vi.dynamicImportSettled();
  // The player brings a good deal with it, and this Mac may be busy.
}, 60_000);

describe('for a stranger', () => {
  it('every way in goes to making an account, and back here', () => {
    open();
    const ways = all('.fp a[href^="/register"]');
    expect(ways.map((a) => a.getAttribute('href'))).toEqual(
      Array(3).fill('/register?redirect=%2F')
    );
    expect(ways.at(-1)?.textContent).toContain('Begin');
  });

  it('the space’s own words are on every way in', () => {
    const settings = {
      focus: 'mixed',
      lead: 'idea',
      cta: 'own',
      ctaWords: 'Step inside',
    };
    open({}, front({ settings }));
    for (const a of all('.fp a[href^="/register"]'))
      expect(a.textContent).toContain('Step inside');
  });

  it('says what there is, and a creator’s words are only words', () => {
    open();
    expect(text()).toContain(
      '29 films, recordings and reads, and one portal that goes deeper.'
    );
    expect(text()).toContain('<b>Not markup</b>');
    expect(text()).toContain('Ada Moss');
    expect(text()).toContain('Two stages, four practices. With membership.');
    expect(all('.fp-stages li').map((li) => li.textContent)).toEqual([
      'The near ones',
      'The far ones',
    ]);
    expect(link('Look inside')?.getAttribute('href')).toContain(
      '/journeys/deep'
    );
    expect(all('.vf a').map((a) => a.textContent)).toEqual([
      'Explore',
      'Portals',
      'Membership',
      'Creators',
      'Sign in',
      'About',
      'Terms',
      'Privacy',
    ]);
  });
});

describe('what is for sale', () => {
  it('is what Explore shows by its own choice of it', () => {
    open();
    const href = link(m.drawn_front_keep_go())?.getAttribute('href') ?? '';
    expect(href).toBe(visitorAddress({ ...NOTHING, who: 'buy' }));
    const { searchParams } = new URL(href, 'http://here.test');
    expect(readVisitor(searchParams, []).who).toBe('buy');
  });
});

describe('the others who make things here', () => {
  it('each lead to what they made, or to all of it', () => {
    const one = { ...people[0], bio: null };
    open({
      people: [
        ...people,
        { ...one, id: 'q', name: 'Bo Reed', username: 'bo reed' },
        { ...one, id: 'r', name: 'Cy Lund', username: null },
      ],
    });
    expect(link('Bo Reed')?.getAttribute('href')).toBe(
      '/explore?creator=bo%20reed'
    );
    expect(link('Cy Lund')?.getAttribute('href')).toBe('/explore');
  });
});

describe('for somebody signed in', () => {
  it('Begin joins, here and now', async () => {
    pageData.user = { name: 'Sam' };
    joinSpace.mockResolvedValue(true);
    open();
    expect(all('.fp a[href^="/register"]')).toEqual([]);
    expect(link('Sign in')).toBeUndefined();
    document.querySelector<HTMLElement>('button.fp-begin__b')?.click();
    await tick();
    expect(joinSpace).toHaveBeenCalledExactlyOnceWith('o');
  });
});

describe('what was not read, and what there is none of', () => {
  it('says so of who carries it, and offers to ask again', () => {
    open({ people: null });
    expect(text()).toContain('Who carries this could not be read just now.');
    expect(link('Try again')).toBeDefined();
  });

  it.each([
    ['the portals', ['portals'], 'The portals could not be read just now.'],
    ['the pieces', ['catalogue'], 'The library could not be read just now.'],
  ])('says so of %s, and offers to ask again', (_what, failed, said) => {
    const none = front({ pieces: [] }, { portalRows: [] });
    open({ failed }, none);
    expect(text()).toContain(said);
    expect(all('.fp .dr-quiet')).toHaveLength(1);
    expect(link('Try again')?.getAttribute('href')).toBe('/');
    if (shown) unmount(shown);
    // None of either is not a failure, and nothing is said of it.
    open({}, none);
    expect(all('.fp .dr-quiet')).toHaveLength(0);
  });

  it('with nothing read at all, says it of what is in here once', () => {
    const counts = { pieces: 0, films: 0, recordings: 0, essays: 0, people: 0 };
    const none = front({ pieces: [], counts }, { portalRows: [] });
    open({ failed: ['catalogue', 'stats'], topics: null }, none);
    expect(text()).toContain('What is in here could not be read just now.');
    expect(all('.fp .dr-quiet')).toHaveLength(1);
  });

  it('says nothing of nobody', () => {
    open({ people: [] });
    expect(text()).not.toContain('It begins with one person.');
    expect(link('Try again')).toBeUndefined();
  });

  it('never says a count, a price or a portal it does not have', () => {
    const none = {
      pieces: 0,
      films: 0,
      recordings: 0,
      essays: 0,
      portals: 0,
      people: 0,
      hours: 1,
    };
    open(
      { topics: null, people: null, tiers: null },
      front(
        {
          pieces: [],
          catalogue: { joinCount: 0, cheapestCents: null },
          counts: none,
          plans: null,
        },
        { portalRows: [] }
      )
    );
    // The one number is the year, in the foot's line about rights.
    const year = String(new Date().getFullYear());
    expect(text().replace(`© ${year}`, '')).not.toMatch(/\d/);
    expect(text()).not.toContain('£');
    expect(text()).toContain('What is in here could not be read just now.');
    // The way to the membership stays: it was not read, and may be there.
    expect(link('See membership')).toBeDefined();
    expect(text()).toContain('Begin');
  });
});

describe('what draws it', () => {
  it('begins after the page is painted, and is let go of with it', async () => {
    open();
    expect(startLand).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(startLand).toHaveBeenCalledOnce());
    if (shown) unmount(shown);
    shown = null;
    expect(land.stop).toHaveBeenCalledOnce();
  });

  it('never begins when they left first', async () => {
    open();
    if (shown) unmount(shown);
    shown = null;
    await new Promise((done) => setTimeout(done, 60));
    expect(startLand).not.toHaveBeenCalled();
  });

  it('stands still while thirty seconds play', async () => {
    requestFreePreview.mockReturnValue(new Promise(() => {}));
    open();
    await vi.waitFor(() => expect(startLand).toHaveBeenCalledOnce());
    document.querySelector<HTMLElement>('button.fp-shot__b')?.click();
    await tick();
    expect(requestFreePreview).toHaveBeenCalledExactlyOnceWith('film');
    expect(land.cover).toHaveBeenLastCalledWith(true);
  });
});
