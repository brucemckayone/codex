/**
 * For you in the drawn look, in the states a live site rarely shows: a read
 * that failed, an empty space, a library of one piece. The choices themselves
 * are tested where they are made (`./foryou.test.ts`, `../say.test.ts`).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  ForYouAccess,
  ForYouData,
  ForYouPiece,
  ForYouPortal,
} from '$lib/for-you/types';
import type { JourneyCardView } from '$lib/page-builder';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({
  page: { url: new URL('http://of-blood-and-bones.lvh.me:3000/'), state: {} },
}));
const held = vi.hoisted(() => ({
  library: [] as unknown[],
  never: vi.fn(() => false),
  read: vi.fn(async () => true),
}));
vi.mock('$lib/collections', () => ({
  progressCollection: { is: 'progress' },
  libraryCollection: { is: 'library' },
  loadLibraryFromServer: held.read,
  useLiveQuery: (
    query: (q: { from: (s: { item?: { is?: string } }) => unknown }) => unknown
  ) => {
    let of: string | undefined;
    query({
      from: (source) => {
        of = source.item?.is;
        return {};
      },
    });
    return { data: of === 'library' ? held.library : [] };
  },
  removeFromContinue: vi.fn(),
  markFinished: vi.fn(),
}));
vi.mock('$lib/collections/library', () => ({
  libraryNeverRead: held.never,
  libraryCollection: { state: new Map() },
  onLibraryRead: () => {},
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: undefined,
  savePiece: vi.fn(),
  unsavePiece: vi.fn(),
  loadSavedFromServer: vi.fn(),
}));
vi.mock('$lib/components/membership/PayLine.svelte', () => ({
  default: () => {},
}));
vi.mock('../sky/Sky.svelte', () => ({ default: () => {} }));

import ForYou from './ForYou.svelte';
import { EXPLORE } from './foryou';

const NOW = '2026-12-25T09:00:00.000Z';
const ok = <T>(value: T) => Promise.resolve({ ok: true as const, value });
const failed = () => Promise.resolve({ ok: false as const });
const NOBODY: ForYouAccess = {
  team: false,
  tierId: null,
  following: true,
  bought: [],
};

const piece = (id: string, more: Partial<ForYouPiece> = {}): ForYouPiece => ({
  id,
  slug: id,
  title: `Piece ${id}`,
  description: null,
  contentType: 'video',
  thumbnailUrl: null,
  mediaItem: { durationSeconds: 600, thumbnailUrl: null },
  readingSeconds: null,
  publishedAt: NOW,
  featured: false,
  organization: { slug: 'of-blood-and-bones' },
  creator: { id: 'c', name: null },
  isFree: true,
  isPurchasable: false,
  priceCents: null,
  isTierGated: false,
  isFollowerGated: false,
  isTeamOnly: false,
  includedInTierIds: null,
  ...more,
});
const PAID = { isFree: false, isPurchasable: true, priceCents: 1299 };

const underWay = (id: string): ContinueWatchingItem =>
  ({
    id,
    title: `Piece ${id}`,
    slug: id,
    organizationSlug: 'of-blood-and-bones',
    thumbnail: null,
    contentType: 'video',
    duration: 600,
    progress: {
      positionSeconds: 120,
      durationSeconds: 600,
      completed: false,
      percentComplete: 20,
      updatedAt: NOW,
      practiceCompletedAt: null,
      dismissedAt: null,
    },
    accessType: 'membership',
    purchaseDisputedAt: null,
  }) as ContinueWatchingItem;

const gate = (pageId: string): JourneyCardView => ({
  pageId,
  slug: pageId,
  title: `Portal ${pageId}`,
  kicker: null,
  tagline: null,
  courseId: `course-${pageId}`,
  courseSlug: pageId,
  priceCents: 4900,
  stageCount: 1,
  practiceCount: 2,
  featured: false,
  coverImageUrl: null,
});
const mine = (pageId: string): ForYouPortal =>
  ({
    ...gate(pageId),
    status: 'in-progress',
    completedPractices: 1,
    totalPractices: 2,
    path: {
      done: 1,
      total: 2,
      minutesLeft: 10,
      next: {
        contentId: `${pageId}-2`,
        slug: null,
        title: 'The second practice',
        contentType: 'audio',
        durationSeconds: 600,
        thumbnailUrl: null,
        stageNumeral: 'I',
        stageName: 'Arriving',
        stageGloss: null,
      },
      stages: [
        {
          id: `${pageId}-s`,
          numeral: 'I',
          name: 'Arriving',
          gloss: null,
          done: 1,
          total: 2,
          state: 'now',
          dots: ['done', 'next'],
          practices: ['done', 'next'].map((state, n) => ({
            n,
            contentId: `${pageId}-${n + 1}`,
            slug: null,
            title: `Practice ${n + 1}`,
            contentType: 'audio',
            seconds: 600,
            state,
          })),
        },
      ],
    },
  }) as unknown as ForYouPortal;

interface Parts {
  yours?: Partial<ForYouData['yours']>;
  fromOrg?: Partial<ForYouData['fromOrg']>;
}
const dataOf = ({ yours = {}, fromOrg = {} }: Parts): ForYouData => ({
  yours: {
    standing: ok({ kind: 'other' as const, following: true, offer: null }),
    continue: ok({ items: [], total: 0 }),
    portals: ok([]),
    newSince: ok({ from: NOW, first: true, items: [], total: 0 }),
    access: ok(NOBODY),
    ...yours,
  },
  startPick: null,
  now: NOW,
  fromOrg: {
    picks: [],
    pickedAtFoot: false,
    newest: [],
    portals: [],
    portalsAtCap: false,
    topics: ok([]),
    unread: { pieces: false, portals: false },
    ...fromOrg,
  },
});

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  held.library = [];
  held.never.mockReturnValue(false);
  held.read.mockClear();
});

async function draw(parts: Parts) {
  component = mount(ForYou, {
    target: document.body,
    props: {
      data: dataOf(parts),
      org: { id: 'org', slug: 'of-blood-and-bones', name: 'MARROW' },
      user: { name: 'Sam Viewer' },
    } as never,
  });
  // Every part settles in its own turn.
  for (let i = 0; i < 12; i++) {
    await new Promise((done) => setTimeout(done, 0));
    flushSync();
  }
}
const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const headings = () =>
  [...document.querySelectorAll('h2, h3')].map((h) => h.textContent?.trim());
const ids = () =>
  [...document.querySelectorAll('[data-id]')].map((e) =>
    e.getAttribute('data-id')
  );

const FULL: Parts = {
  yours: {
    continue: ok({ items: [underWay('a')], total: 1 }),
    portals: ok([mine('in')]),
    newSince: ok({
      from: NOW,
      first: true,
      items: [piece('a'), piece('n')],
      total: 2,
    }),
  },
  fromOrg: {
    picks: [
      {
        kind: 'piece',
        piece: piece('p', { ...PAID, featured: true }),
        topUp: false,
      },
      { kind: 'piece', piece: piece('n'), topUp: false },
    ],
    newest: [piece('a'), piece('n'), piece('p', PAID), piece('z')],
    portals: [gate('in'), gate('out')],
  },
};

describe('For you, drawn', () => {
  it('shows each piece once, in the first part that has it', async () => {
    await draw(FULL);
    expect(ids()).toEqual(['a', 'n', 'p', 'z']);
    expect(headings()).toContain(m.drawn_carry_on());
    // Theirs is the band; the other is the way to the next one.
    expect(document.querySelectorAll('.ps-b')).toHaveLength(1);
    expect(
      [...document.querySelectorAll('.px')].map((a) => a.getAttribute('href'))
    ).toEqual([expect.stringContaining('out')]);
  });

  describe('a portal of theirs that is closed to them now', () => {
    const shut = (
      more: Pick<ForYouPortal, 'disputeHold'>,
      ids = ['in']
    ): Parts => ({
      yours: {
        portals: ok(
          ids.map((id) => ({
            ...mine(id),
            open: false,
            path: null,
            noPath: 'closed' as const,
            ...more,
          }))
        ),
      },
    });
    const band = () =>
      document.querySelector('.ps-b')?.textContent?.replace(/\s+/g, ' ') ?? '';
    const ways = () =>
      [...document.querySelectorAll('.ps-b a')].map((a) =>
        a.getAttribute('href')
      );

    it('says how it is had, and leads there, when nothing holds it back', async () => {
      await draw(shut({ disputeHold: null }));
      expect(band()).toContain(m.drawn_portals_closed());
      expect(band()).toContain('£49 to keep.');
      expect(band()).toContain(m.drawn_portals_back());
      expect(ways()).toHaveLength(2);
      for (const way of ways()) expect(way).not.toContain('dashboard');
    });

    it.each([
      ['one', ['in']],
      ['a slider', ['in', 'too']],
    ])('asks nothing of them while a payment holds it back: %s', async (_, ids) => {
      await draw(shut({ disputeHold: 'purchase_dispute' }, ids));
      expect(band()).toContain(m.drawn_held());
      expect(band()).not.toMatch(/£|membership|get back in/i);
      expect(ways()).toEqual([]);
      const tabs = [...document.querySelectorAll('[role=tab] span span')];
      expect(tabs.map((tab) => tab.textContent)).toEqual(
        ids.length > 1 ? ids.map(() => m.drawn_held()) : []
      );
    });

    it('offers nothing where nobody said why', async () => {
      await draw(shut({}));
      expect(band()).toContain(m.drawn_portals_closed());
      expect(band()).not.toMatch(/£|membership|get back in/i);
      expect(ways()).toEqual([]);
    });
  });

  describe('what they finished in another browser', () => {
    const done = {
      content: { id: 'z' },
      progress: { completed: true, updatedAt: NOW },
    };
    const said = (id: string) =>
      document
        .querySelector(`[data-id="${id}"]`)
        ?.textContent?.includes(m.drawn_finished()) ?? null;

    it('is said here too: the library has it', async () => {
      held.library = [done];
      await draw(FULL);
      expect(said('z')).toBe(true);
      expect(said('p')).toBe(false);
    });

    it('a browser that never read the library reads it, one that has does not', async () => {
      await draw(FULL);
      expect(held.read).not.toHaveBeenCalled();
      if (component) unmount(component);
      held.never.mockReturnValue(true);
      await draw(FULL);
      expect(held.read).toHaveBeenCalledTimes(1);
    });
  });

  it('stands whole while nothing is in yet, each part in its own shape', async () => {
    const never = () => new Promise<never>(() => {});
    await draw({
      yours: {
        standing: never(),
        continue: never(),
        portals: never(),
        newSince: never(),
        access: never(),
      },
      fromOrg: { ...FULL.fromOrg, topics: never() },
    });
    expect(
      [...document.querySelectorAll('.dr-wait')].map(
        (e) => /dr-wait--(\w+)/.exec(e.className)?.[1]
      )
    ).toEqual(['carry', 'band', 'new', 'picked', 'topics', 'cards', 'gates']);
    // As many picks as are coming.
    expect(document.querySelectorAll('.dr-wait--picked .cd')).toHaveLength(2);
  });

  it('keeps the focus on a portals arrow that has come to its end', async () => {
    await draw({ yours: { portals: ok([mine('one'), mine('two')]) } });
    const back = document.querySelector<HTMLButtonElement>(
      `.fy-portal [aria-label="${m.drawn_portal_before()}"]`
    );
    expect(back?.getAttribute('aria-disabled')).toBe('true');
    expect(back?.disabled).toBe(false);
  });

  it('says what could not be read, and never that there is nothing', async () => {
    await draw({
      yours: {
        standing: failed(),
        continue: failed(),
        portals: failed(),
        newSince: failed(),
        access: failed(),
      },
      fromOrg: { ...FULL.fromOrg, topics: failed() },
    });
    for (const words of [
      m.drawn_carry_failed(),
      m.for_you_portals_failed(),
      m.drawn_new_failed(),
      m.drawn_topics_failed(),
    ]) {
      expect(text()).toContain(words);
    }
    expect(document.querySelectorAll('.dr-quiet a')).toHaveLength(4);
    // Not known to have nothing under way, so not told where to begin.
    expect(headings()).not.toContain(m.drawn_begin());
    expect(headings()).not.toContain(m.drawn_begin_here());
    expect(text()).not.toContain(m.drawn_empty());
    // The library is still there.
    expect(ids()).toContain('z');
  });

  it('asks nobody to begin a portal while it is not known which they are in', async () => {
    const access = ok({ ...NOBODY, team: true });
    await draw({ ...FULL, yours: { ...FULL.yours, access } });
    expect(text()).toContain(m.drawn_gate_open());
    if (component) unmount(component);
    await draw({
      ...FULL,
      yours: { ...FULL.yours, access, portals: failed() },
    });
    expect(document.querySelectorAll('.px')).toHaveLength(2);
    expect(text()).not.toContain(m.drawn_gate_open());
  });

  it('says no price on a portal until theirs are read: it may be one of them', async () => {
    const prices = () =>
      [...document.querySelectorAll('.px')].filter((gate) =>
        /£|membership/i.test(gate.textContent ?? '')
      ).length;
    // Read: the other one is for sale, and says so.
    await draw(FULL);
    expect(prices()).toBe(1);
    if (component) unmount(component);
    // Refused: both stand, and neither says a price.
    await draw({ ...FULL, yours: { ...FULL.yours, portals: failed() } });
    expect(document.querySelectorAll('a.px')).toHaveLength(2);
    expect(prices()).toBe(0);
    if (component) unmount(component);
    // Not in yet: shapes, and no portal at all.
    await draw({
      ...FULL,
      yours: { ...FULL.yours, portals: new Promise<never>(() => {}) },
    });
    expect(document.querySelectorAll('a.px')).toHaveLength(0);
    expect(prices()).toBe(0);
  });

  it('promises nothing about a paid piece when what they hold was not read', async () => {
    await draw({ ...FULL, yours: { ...FULL.yours, access: failed() } });
    const way = document.querySelector('.fy-picked .fy-v');
    expect(way?.textContent).toContain(m.drawn_pick_page());
    expect(way?.textContent).not.toContain('£');
  });

  it('says that the library or the portals were not read, and never that there are none', async () => {
    await draw({ fromOrg: { unread: { pieces: true, portals: true } } });
    expect(text()).toContain(m.drawn_pieces_failed());
    expect(text()).toContain(m.drawn_gates_failed());
    expect(text()).not.toContain(m.drawn_empty());
    if (component) unmount(component);
    // One of the two: what is above is not "everything here".
    await draw({
      fromOrg: {
        newest: [piece('only')],
        unread: { pieces: false, portals: true },
      },
    });
    expect(text()).toContain(m.drawn_gates_failed());
    expect(text()).not.toContain('everything here so far');
  });

  it('says Picked only of what was picked', async () => {
    const at = (own: boolean) =>
      draw({
        fromOrg: {
          picks: [
            {
              kind: 'piece',
              piece: piece('p', { featured: own }),
              topUp: false,
            },
            { kind: 'piece', piece: piece('q'), topUp: own },
          ],
        },
      });
    await at(false);
    expect(headings()).toContain(m.for_you_picked_newest({ org: 'MARROW' }));
    expect(headings()).not.toContain(m.drawn_picked({ org: 'MARROW' }));
    if (component) unmount(component);
    await at(true);
    expect(headings()).toContain(m.drawn_picked({ org: 'MARROW' }));
    const says = (id: string) =>
      document.querySelector(`[data-id="${id}"] .cd__m`)?.textContent?.trim();
    expect(says('p')).not.toMatch(/^New/);
    expect(says('q')).toMatch(/^New/);
  });

  it('opens every topic in place, and Explore is the panel’s', async () => {
    const topics = Array.from({ length: 8 }, (_, i) => ({
      id: `t${i}`,
      slug: `t${i}`,
      name: `Topic ${i}`,
      contentCount: 2,
    }));
    await draw({
      fromOrg: { newest: [piece('z')], topics: ok(topics as never) },
    });
    const shown = () => document.querySelectorAll('.fy-t').length;
    expect(shown()).toBe(6);
    const all = [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.includes(m.drawn_topics_all({ count: '8' }))
    );
    all?.click();
    flushSync();
    expect(shown()).toBe(8);
    expect(all?.getAttribute('aria-expanded')).toBe('true');
    const ways = [...document.querySelectorAll('a')].map((a) =>
      a.getAttribute('href')
    );
    expect(ways).not.toContain('/browse');
    const { drawnPlaces } = await import('../frame/places');
    expect(drawnPlaces().map((place) => place.href)).toContain(EXPLORE);
  });

  it('names each thing that also stands on the page it leads to', async () => {
    const topics = ['breath', 'grief'].map((slug) => ({
      id: `id-${slug}`,
      slug,
      name: slug,
      contentCount: 2,
    }));
    await draw({
      ...FULL,
      fromOrg: { ...FULL.fromOrg, topics: ok(topics as never) },
    });
    /** What is named beside a way in: a move looks nowhere else (`move/travel.ts`). */
    const named = (way: string) =>
      [
        ...(document
          .querySelector(way)
          ?.closest('article, li')
          ?.querySelectorAll('[data-travels]') ?? []),
      ].map((el) => el.getAttribute('data-travels'));
    // A line, a card, a topic, a portal.
    expect(named('a.it__l')).toEqual(['picture:piece/n', 'words:piece/n']);
    expect(named('.cd[data-id="p"] a')).toEqual([
      'picture:piece/p',
      'words:piece/p',
    ]);
    expect(named('a.fy-t')).toEqual([
      'picture:topic/breath',
      'words:topic/breath',
    ]);
    // By its course: that is what every page about it knows.
    expect(named('.ps-t a')).toEqual([
      'drawing:portal/course-in',
      'words:portal/course-in',
    ]);
  });

  it('says how far they are in their only portal', async () => {
    await draw({ yours: { portals: ok([mine('in')]) } });
    expect(document.querySelector('.ps-far')?.textContent).toContain('1 of 2');
  });

  it('is one line in an empty space', async () => {
    await draw({});
    expect(text()).toContain(m.drawn_empty());
    expect(ids()).toEqual([]);
    expect(document.querySelectorAll('.row')).toHaveLength(0);
  });

  it('with one piece, begins with it and says that is all', async () => {
    await draw({ fromOrg: { newest: [piece('only')] } });
    expect(headings()).toContain(m.drawn_begin_here());
    expect(ids()).toEqual(['only']);
    expect(text()).toContain(
      m.drawn_all_here({ pieces: m.drawn_pieces_one() })
    );
  });

  it('puts picks they have seen before under the rest', async () => {
    const order = () => {
      const at = headings();
      return (
        at.indexOf(m.drawn_picked({ org: 'MARROW' })) <
        at.indexOf(m.drawn_also())
      );
    };
    await draw(FULL);
    expect(order()).toBe(true);
    if (component) unmount(component);
    await draw({ ...FULL, fromOrg: { ...FULL.fromOrg, pickedAtFoot: true } });
    expect(order()).toBe(false);
  });

  it('writes a creator’s own words as words', async () => {
    const title = '<img src=x onerror=alert(1)>';
    const odd = mine('in');
    const [stage] = odd.path?.stages ?? [];
    if (stage) stage.name = title;
    await draw({
      yours: { portals: ok([{ ...odd, title }]) },
      fromOrg: { newest: [piece('z', { title })] },
    });
    expect(document.querySelectorAll('img[src="x"]')).toHaveLength(0);
    expect(text()).toContain(title);
  });
});
