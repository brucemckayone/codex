/**
 * Explore for somebody who has not joined, whole: what it says is free, that
 * every choice keeps today's address, and what it does when a read failed.
 * The addresses and the finding are tested in `../explore/visitor.test.ts`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import type { Piece } from '$lib/kinds/filters';
import type { ExploreShelves } from '$lib/org-copy/views/explore';
import type { TopicPortal } from '$lib/topics/page';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const { here, goto } = vi.hoisted(() => ({
  here: {
    url: new URL('http://of-blood-and-bones.lvh.me:3000/explore'),
    state: {},
    data: {},
  },
  goto: vi.fn(),
}));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({ page: here, navigating: { to: null } }));
vi.mock('$app/navigation', () => ({
  afterNavigate: vi.fn(),
  beforeNavigate: vi.fn(),
  goto,
  pushState: vi.fn(),
}));
vi.mock('$lib/piece/join', () => ({ joinSpace: vi.fn() }));
const { startWater } = vi.hoisted(() => ({ startWater: vi.fn() }));
vi.mock('../water/start', () => ({ startWater }));

import {
  aPiece,
  aTopic,
  SOLD,
  WITH_PLAN,
} from '../explore/__fixtures__/pieces';
import ExploreVisit from './ExploreVisit.svelte';

const NOBODY: ForYouAccess = {
  team: false,
  tierId: null,
  following: false,
  bought: [],
};
const JOINERS = { isFree: false, isFollowerGated: true };
const PIECES: Piece[] = [
  ...Array.from({ length: 6 }, (_, i) => aPiece(`film ${i}`)),
  aPiece('for joiners', JOINERS),
  aPiece('a free read', { contentType: 'written' }),
  aPiece('a sold read', { contentType: 'written', ...SOLD }),
  aPiece('a sound', {
    contentType: 'audio',
    categorySlugs: ['breath'],
    ...WITH_PLAN,
  }),
];
const read = (pieces: Piece[], capped = false) => ({
  ok: true as const,
  pieces,
  total: pieces.length,
  capped,
});
const byKind = (pieces: Piece[], capped = false): ExploreShelves['kinds'] => ({
  video: read(
    pieces.filter((piece) => piece.contentType === 'video'),
    capped
  ),
  audio: read(
    pieces.filter((piece) => piece.contentType === 'audio'),
    capped
  ),
  written: read(
    pieces.filter((piece) => piece.contentType === 'written'),
    capped
  ),
});
const PORTAL = {
  pageId: 'p1',
  slug: 'bone-deep',
  title: 'Bone Deep',
  kicker: null,
  tagline: null,
  courseId: 'c1',
  courseSlug: 'bone-deep',
  priceCents: 87600,
  stageCount: 3,
  practiceCount: 4,
  featured: true,
  coverImageUrl: null,
  categorySlugs: ['healing'],
} as TopicPortal;

let shown: ReturnType<typeof mount> | null = null;
let root: HTMLElement;
async function show(
  over: Partial<ExploreShelves> = {},
  address = '/explore',
  more: {
    signedIn?: boolean;
    portals?: ForYouRead<TopicPortal[]>;
    membership?: boolean;
  } = {}
) {
  here.url = new URL(address, here.url.origin);
  root = document.createElement('div');
  document.body.appendChild(root);
  shown = mount(ExploreVisit, {
    target: root,
    props: {
      shelves: {
        kinds: byKind(PIECES),
        topics: {
          ok: true,
          value: [aTopic('healing', { leadIn: 'To mend' }), aTopic('breath')],
        },
        people: [
          {
            id: 'luzura',
            name: 'Luzura Peralta',
            username: 'luzura',
            avatarUrl: null,
          },
        ],
        access: { ok: true, value: NOBODY },
        ...over,
      },
      portals: more.portals ?? { ok: true, value: [PORTAL] },
      about: { 'film 1': 'Slow work with the breath.' },
      makers: {
        luzura: {
          bio: 'Sits with people.',
          links: [{ to: 'website', href: 'https://luzura.example' }],
        },
      },
      org: { id: 'o', slug: 'of-blood-and-bones', name: 'MARROW' },
      signedIn: more.signedIn ?? false,
      membership: more.membership ?? true,
    },
  });
  flushSync();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
}
const close = () => {
  if (shown) unmount(shown);
  shown = null;
  root?.remove();
};
afterEach(() => {
  close();
  vi.clearAllMocks();
});

const text = () => root.textContent?.replace(/\s+/g, ' ') ?? '';
const headings = () =>
  [...root.querySelectorAll('h2')].map((h) => h.textContent?.trim());
const listed = () =>
  [...root.querySelectorAll('.xp-g .cd__t')].map((t) => t.textContent?.trim());
const how = (title: string) =>
  [...root.querySelectorAll('.cd')]
    .find((card) => card.textContent?.includes(title))
    ?.querySelector('.cd__how')?.textContent;
const link = (words: string, of: Element = root) =>
  [...of.querySelectorAll('a')].find((a) => a.textContent?.includes(words));
const field = () => root.querySelector<HTMLInputElement>('.fl-q input');
function type(words: string) {
  const input = field();
  if (!input) throw new Error('no field');
  input.value = words;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

describe('Explore, for a visitor', () => {
  it('says how much there is, and how much of it is free once they join', async () => {
    await show();
    expect(text()).toContain(
      'Ten films, recordings and reads, and one portal. Eight are free once you join.'
    );
    expect(headings()).toEqual([
      m.drawn_explore_new(),
      m.drawn_explore_free_some({ count: 'Eight' }),
      m.drawn_gates(),
      m.frame_kind_watch(),
      m.frame_kind_listen(),
      m.frame_kind_read(),
      'To mend',
      'Breath',
      m.drawn_explore_come(),
    ]);
  });

  it('says on each card how it is had, and never that it is open to them', async () => {
    await show({}, '/explore?sort=title');
    expect(how('film 1')).toBe(m.drawn_how_join());
    expect(how('for joiners')).toBe(m.drawn_how_join());
    // A free read opens to anybody.
    expect(how('a free read')).toBe(m.drawn_explore_free());
    expect(how('a sold read')).toBe(m.drawn_how_keep({ price: '£12.99' }));
    expect(how('a sound')).toBe(m.drawn_how_member());
    expect(text()).not.toMatch(/open to you/i);
  });

  it('knows what somebody signed in can have already', async () => {
    const access = {
      ok: true as const,
      value: { ...NOBODY, bought: ['a sold read'] },
    };
    await show({ access }, '/explore?sort=title', { signedIn: true });
    expect(how('film 1')).toBe(m.drawn_explore_free());
    expect(how('for joiners')).toBe(m.drawn_how_join());
    expect(how('a sold read')).toBe(m.drawn_explore_yours());
  });

  it("keeps today's addresses for every choice, and marks a topic that is chosen", async () => {
    await show({}, '/explore?category=healing&type=written');
    expect(headings()[0]).toBe(
      m.drawn_explore_kind_in({
        kind: m.drawn_filter_reads(),
        topic: 'Healing',
      })
    );
    expect(listed()).toEqual(['a free read', 'a sold read']);
    expect(link('Breath')?.getAttribute('href')).toBe(
      '/explore?category=breath'
    );
    // The one that is on goes off when it is pressed again.
    expect(link('To mend')?.getAttribute('aria-current')).toBe('true');
    expect(link('To mend')?.getAttribute('href')).toBe('/explore');
    for (const a of root.querySelectorAll<HTMLAnchorElement>('.xp-c a')) {
      expect(a.getAttribute('href')).not.toMatch(/topic=|kind=|\/watch/);
    }
  });

  it('finds by a word at once, among portals too, and the address follows', async () => {
    vi.useFakeTimers();
    try {
      await Promise.all([show(), vi.advanceTimersByTimeAsync(5)]);
      type('slow');
      expect(listed()).toEqual(['film 1']);
      vi.advanceTimersByTime(400);
      expect(goto).toHaveBeenCalledWith('/explore?q=slow', expect.anything());
      type('bone');
      expect(root.querySelector('#portals')?.textContent).toContain(
        'Bone Deep'
      );
      expect(text()).not.toContain(m.drawn_explore_none());
      type('nothing like it');
      expect(text()).toContain(m.drawn_explore_none());
    } finally {
      vi.useRealTimers();
    }
  });

  it('has the newest to take instead where nothing is found, and only there', async () => {
    const day = (n: number) => `2026-12-0${n}T00:00:00.000Z`;
    const pieces = [1, 2, 3, 4, 5].map((n) =>
      aPiece(`of day ${n}`, { publishedAt: day(n) } as Partial<Piece>)
    );
    // The newest of all is never put first: it is one of the five.
    pieces.push(
      aPiece('held', { slug: 'held', publishedAt: day(9) } as Partial<Piece>)
    );
    const kinds = byKind(pieces);
    await show({ kinds }, '/explore?q=nothing+like+it');
    expect(text()).toContain(m.drawn_explore_none());
    expect(headings()).toContain(m.drawn_explore_new());
    expect(listed()).toEqual(['of day 5', 'of day 4', 'of day 3', 'of day 2']);
    close();
    await show({ kinds }, '/explore?q=day');
    expect(headings()).not.toContain(m.drawn_explore_new());
  });

  it('brings the choices up from the short line of a phone, and never the keyboard', async () => {
    await show();
    const short = root.querySelector<HTMLElement>('.xv-pin button');
    expect(short?.getAttribute('aria-expanded')).toBe('false');
    short?.click();
    flushSync();
    expect(short?.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).not.toBe(field());
  });

  it('keeps the page where it is when the focus comes back to the short line', () => {
    const css = readFileSync(
      join(import.meta.dirname, '../styles/explore-visit.css'),
      'utf8'
    );
    // The page keeps this much clear above whatever takes the focus. The line
    // stands in it, so its own buttons give the same back.
    const clear = css.match(
      /:root:has\(\.xv-find\)\{scroll-padding-top:([\d.]+rem)\}/
    );
    const back = css.match(
      /\.xv-pin :is\(a,button\)\{scroll-margin-top:-([\d.]+rem)\}/
    );
    expect(clear?.[1]).toBeTruthy();
    expect(back?.[1]).toBe(clear?.[1]);
  });

  it('counts the portals that were found by themselves, and each kind of thing under its name', async () => {
    const more = {
      portals: {
        ok: true as const,
        value: [PORTAL, { ...PORTAL, pageId: 'p2', categorySlugs: [] }],
      },
    };
    await show({}, '/explore?category=healing', more);
    const list = root.querySelector('.xp-r');
    const names = [...(list?.querySelectorAll('h2') ?? [])].map(
      (h) => h.textContent
    );
    expect(names.slice(1)).toEqual([m.drawn_gates(), m.drawn_menu_explore()]);
    expect(list?.querySelector('header p')?.textContent).toMatch(
      /things here.* And one portal\.$/
    );
    close();

    // No piece is found, and a portal is: it is counted as what it is.
    await show({}, '/explore?q=bone', more);
    expect(root.querySelector('.xp-r header p')?.textContent).toBe(
      'Two portals here.'
    );
    expect(text()).not.toContain(m.drawn_explore_none());
    expect(text()).not.toContain(m.drawn_menu_explore());
  });

  it('says who made them, once one maker is asked for', async () => {
    await show();
    expect(text()).not.toContain('Sits with people.');
    close();
    await show({}, '/explore?creator=luzura');
    expect(root.querySelector('.xp-r')?.textContent).toContain(
      'Sits with people.'
    );
    const away = link(m.account_social_website());
    expect(away?.getAttribute('href')).toBe('https://luzura.example');
    expect(away?.textContent).toContain('Luzura Peralta');
  });

  it('sifts by a letter or two, and never puts them in the address', async () => {
    vi.useFakeTimers();
    try {
      await Promise.all([show(), vi.advanceTimersByTimeAsync(5)]);
      type('sl');
      expect(listed()).toEqual(['film 1']);
      vi.advanceTimersByTime(1000);
      expect(goto).not.toHaveBeenCalled();
      expect(link(m.drawn_filter_films())?.getAttribute('href')).toBe(
        '/explore?type=video'
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('has the way in where what is free ends, and at the end of the page', async () => {
    await show();
    for (const where of ['.xv-join', '.xv-find', '.xv-pin', '.xv-come']) {
      const way = root.querySelector(`${where} a.dr-btn`);
      expect(way?.getAttribute('href'), where).toBe(
        '/register?redirect=%2Fexplore'
      );
    }
    expect(link(m.topic_see_membership())?.getAttribute('href')).toBe(
      '/pricing'
    );
    close();
    await show({}, '/explore', { membership: false });
    expect(link(m.topic_see_membership())).toBeUndefined();
  });

  it('turns the water to the topic that is chosen, lets go of it, and stands still where there is none', async () => {
    const stop = vi.fn();
    startWater.mockReturnValue({ stop, again: vi.fn() });
    await show({}, '/explore?category=breath');
    await vi.waitFor(() => expect(startWater).toHaveBeenCalled());
    const [, ask] = startWater.mock.calls[0] ?? [];
    const slugs = [...root.querySelectorAll('.xv-t')].map((way) =>
      way.getAttribute('href')
    );
    // The one that is on: its way leads off again.
    expect(ask.turned()).toBe(slugs.indexOf('/explore'));
    expect(root.querySelector('.xv-top .st')).toBeNull();
    // It cannot be drawn after all: the streams are.
    ask.onstill();
    flushSync();
    expect(root.querySelector('.xv')?.hasAttribute('data-still')).toBe(true);
    expect(root.querySelectorAll('.xv-top .st')).toHaveLength(slugs.length);
    close();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('says what was not read, keeps the rest, and never calls it empty', async () => {
    const failed = { ok: false as const };
    await show(
      { kinds: { video: failed, audio: failed, written: failed } },
      '/explore'
    );
    expect(text()).toContain(m.drawn_pieces_failed());
    expect(text()).toContain('Bone Deep');
    expect(text()).not.toContain(m.drawn_empty());
    close();
    await show(
      { kinds: { video: failed, audio: failed, written: failed } },
      '/explore?type=video'
    );
    expect(text()).toContain(m.drawn_pieces_failed());
    expect(text()).not.toContain(m.drawn_explore_none());
    close();
    await show({}, '/explore', { portals: failed });
    expect(text()).toContain(m.drawn_gates_failed());
    expect(headings()).toContain(m.frame_kind_watch());
  });

  it('counts nothing as free when what they have was not read', async () => {
    await show({ access: { ok: false } }, '/explore', { signedIn: true });
    expect(text()).not.toMatch(/free once you join\./);
    expect(root.querySelector('.cd__how')).toBeNull();
  });

  it('has one list and no finding line for next to nothing, and says when there is nothing', async () => {
    await show({ kinds: byKind(PIECES.slice(0, 3)) });
    expect(listed()).toHaveLength(3);
    expect(root.querySelector('.xv-find')).toBeNull();
    close();
    await show({ kinds: byKind([]) }, '/explore', {
      portals: { ok: true, value: [] },
    });
    expect(text()).toContain(m.drawn_empty());
  });
});
