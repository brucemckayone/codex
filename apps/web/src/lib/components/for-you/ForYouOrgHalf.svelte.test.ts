/**
 * For you's org half (Codex-4mxee.5.3): Picked's heading and its one-pick
 * form, Explore by topic's three rows then "All N topics", and its failed
 * read keeping its box.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type { ForYouPick } from '$lib/for-you/org';
import { picksOf } from '$lib/for-you/picks';
import type { ForYouPiece } from '$lib/for-you/types';
import type { JourneyCardView } from '$lib/page-builder';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
// Still to buy, a pick's verb is its checkout (Codex-4mxee.10.6).
vi.mock('$lib/remote/checkout.remote', () => ({
  createCheckout: {
    for: () => ({
      method: 'POST',
      action: '?/checkout',
      pending: 0,
      enhance: () => ({ method: 'POST', action: '?/checkout' }),
    }),
  },
}));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return new URL('http://studio-alpha.lvh.me:3000/');
    },
    state: {},
  },
}));

import ForYouLibrary from './ForYouLibrary.svelte';
import ForYouPicked from './ForYouPicked.svelte';
import ForYouTopics from './ForYouTopics.svelte';

let component: ReturnType<typeof mount> | null = null;

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

function piece(id: string, topUp: boolean): ForYouPick {
  return {
    kind: 'piece',
    topUp,
    piece: {
      id,
      title: `Piece ${id}`,
      slug: id,
      contentType: 'video',
      featured: !topUp,
      thumbnailUrl: null,
      organization: { slug: 'studio-alpha' },
      mediaItem: { durationSeconds: 600 },
    } as unknown as ForYouPiece,
  };
}

const PORTAL: ForYouPick = {
  kind: 'portal',
  portal: {
    pageId: 'portal-1',
    slug: 'the-path',
    title: 'The path',
    featured: true,
    practiceCount: 8,
    coverImageUrl: null,
  } as JourneyCardView,
};

function topics(n: number): TopicItem[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `t${i}`,
    name: `Topic ${i}`,
    slug: `topic-${i}`,
    coverImageUrl: null,
    contentCount: i + 1,
  }));
}

describe('Picked', () => {
  test('says Picked by the org when the org picked; marks the top-ups New', () => {
    component = mount(ForYouPicked, {
      target: document.body,
      props: {
        picks: [PORTAL, piece('a', true), piece('b', true)],
        orgName: 'Studio Alpha',
        orgSlug: 'studio-alpha',
      },
    });
    flushSync();
    expect(document.querySelector('h2')?.textContent).toBe(
      'Picked by Studio Alpha'
    );
    const kickers = [...document.querySelectorAll('.fy-pick__kicker')].map(
      (k) => k.textContent
    );
    expect(kickers).toEqual([
      'Portal · 8 practices',
      'New · Video · 10:00',
      'New · Video · 10:00',
    ]);
    // A portal pick goes to its sales page, a piece to its own page.
    // The card's link is the whole card, under its words (Codex-4mxee.10.6).
    const hrefs = [...document.querySelectorAll('a.fy-pick__hit')].map((a) =>
      a.getAttribute('href')
    );
    expect(hrefs[0]).toContain('the-path');
    expect(hrefs[1]).toContain('a');
  });

  test('with none of the org’s own, the row is the newest, and says so', () => {
    const newest = ['a', 'b', 'c'].map((id) => ({
      ...(piece(id, true) as Extract<ForYouPick, { kind: 'piece' }>).piece,
      featured: false,
      thumbnailUrl: `https://cdn.test/${id}/md.webp`,
    }));
    component = mount(ForYouPicked, {
      target: document.body,
      props: {
        picks: picksOf([], newest),
        orgName: 'Studio Alpha',
        orgSlug: 'studio-alpha',
      },
    });
    flushSync();
    expect(document.querySelector('h2')?.textContent).toBe(
      'The newest from Studio Alpha'
    );
    // Not New beside nothing: the heading already says it.
    const kickers = [...document.querySelectorAll('.fy-pick__kicker')].map(
      (k) => k.textContent
    );
    expect(kickers).toEqual([
      'Video · 10:00',
      'Video · 10:00',
      'Video · 10:00',
    ]);
  });

  test('each pick says what it takes once the access is read (5.4)', async () => {
    component = mount(ForYouPicked, {
      target: document.body,
      props: {
        picks: [PORTAL, piece('a', true)],
        orgName: 'Studio Alpha',
        orgSlug: 'studio-alpha',
        words: Promise.resolve((pick: ForYouPick) =>
          pick.kind === 'portal'
            ? { line: 'Members', cta: null, locked: false, open: true }
            : {
                line: 'A single purchase',
                cta: 'Buy for £12.00',
                locked: true,
                open: false,
              }
        ),
      },
    });
    await vi.waitFor(() => {
      const words = [...document.querySelectorAll('.fy-pick__takes')].map(
        (line) => line.textContent?.trim()
      );
      expect(words).toEqual(['Members', 'A single purchase']);
    });
    // Still to buy, its button is the price (H), and its line has a lock;
    // the portal keeps its verb.
    const ctas = [...document.querySelectorAll('.fy-pick__cta')].map((cta) =>
      cta.textContent?.trim()
    );
    expect(ctas).toEqual(['Look inside', 'Buy for £12.00']);
    const locks = [...document.querySelectorAll('.fy-pick__takes')].map(
      (line) => line.querySelector('svg') !== null
    );
    expect(locks).toEqual([false, true]);
  });

  // Prototype H places a row's arrows in its head, beside its link (kit/app.js
  // `title`), never over a card: New since's arrow sat on a card's title.
  test('a sliding row keeps its arrows in its head, never over a card', () => {
    component = mount(ForYouPicked, {
      target: document.body,
      props: {
        picks: [PORTAL, piece('a', true), piece('b', true)],
        orgName: 'Studio Alpha',
        orgSlug: 'studio-alpha',
      },
    });
    flushSync();
    const steps = document.querySelectorAll('.fy-head .carousel__step');
    expect(steps).toHaveLength(2);
    expect(document.querySelector('.carousel__arrow')).toBeNull();
    // At the row's start, the way back is dimmed, not gone (H).
    expect(steps[0]?.getAttribute('aria-disabled')).toBe('true');
  });

  test('one pick takes the row: no slider', () => {
    component = mount(ForYouPicked, {
      target: document.body,
      props: {
        picks: [PORTAL],
        orgName: 'Studio Alpha',
        orgSlug: 'studio-alpha',
      },
    });
    flushSync();
    expect(document.querySelector('.carousel')).toBeNull();
    expect(
      document.querySelector('.fy-pick')?.getAttribute('data-layout')
    ).toBe('row');
  });

  test('no picks: no part', () => {
    component = mount(ForYouPicked, {
      target: document.body,
      props: { picks: [], orgName: 'Studio Alpha', orgSlug: 'studio-alpha' },
    });
    flushSync();
    expect(document.querySelector('[data-part="picked"]')).toBeNull();
  });
});

describe('Explore by topic', () => {
  test('past three rows, the rest wait behind All N topics, which opens them', () => {
    component = mount(ForYouTopics, {
      target: document.body,
      props: { read: { ok: true, value: topics(14) } },
    });
    flushSync();
    const places = [...document.querySelectorAll('.fy-tps__place')];
    // Fourteen tiles and the button.
    expect(places).toHaveLength(15);
    // A phone's cap: the sixth place is the button's, so five tiles show.
    expect(places.filter((p) => p.hasAttribute('data-over'))).toHaveLength(9);
    // A desktop's: twelve places, the last the button's.
    expect(places.filter((p) => p.hasAttribute('data-over-wide'))).toHaveLength(
      3
    );

    const more = document.querySelector<HTMLButtonElement>('.fy-tp--more');
    expect(more?.textContent?.trim()).toBe('All 14 topics');
    expect(more?.getAttribute('aria-expanded')).toBe('false');
    more?.click();
    flushSync();
    expect(more?.getAttribute('aria-expanded')).toBe('true');
    expect(more?.textContent?.trim()).toBe('Fewer topics');
    expect(document.querySelector('.fy-tps')?.hasAttribute('data-open')).toBe(
      true
    );
  });

  // Codex-4mxee.6.2: a tile opens the topic's own page.
  test('each tile goes to its topic’s own page, with how many pieces', () => {
    component = mount(ForYouTopics, {
      target: document.body,
      props: { read: { ok: true, value: topics(3) } },
    });
    flushSync();
    const tiles = [...document.querySelectorAll('a.fy-tp')];
    expect(tiles.map((t) => t.getAttribute('href'))).toEqual([
      '/topics/topic-0',
      '/topics/topic-1',
      '/topics/topic-2',
    ]);
    expect(tiles[0]?.querySelector('.fy-tp__n')?.textContent).toBe('1 piece');
    expect(tiles[1]?.querySelector('.fy-tp__n')?.textContent).toBe('2 pieces');
    // Few enough to all be in sight: no button.
    expect(document.querySelector('.fy-tp--more')).toBeNull();
  });

  test('an empty topic is left out, and fewer than two is no part', () => {
    const one = [...topics(1), { ...topics(2)[1], contentCount: 0 }];
    component = mount(ForYouTopics, {
      target: document.body,
      props: { read: { ok: true, value: one } },
    });
    flushSync();
    expect(document.querySelector('[data-part="topics"]')).toBeNull();
  });

  test('a failed read keeps its box and says so', () => {
    component = mount(ForYouTopics, {
      target: document.body,
      props: { read: { ok: false } },
    });
    flushSync();
    expect(document.querySelector('[data-part="topics"]')).not.toBeNull();
    expect(document.querySelector('[role="status"]')?.textContent).toBe(
      'Couldn’t load the topics. Reload the page to try again.'
    );
  });
});

describe('Also in the library (5.4)', () => {
  test('a card not open to you says Members or its price; a bought one, Bought', () => {
    const lib = (id: string, over: Record<string, unknown>) =>
      ({
        ...(piece(id, true) as Extract<ForYouPick, { kind: 'piece' }>).piece,
        ...over,
      }) as ForYouPiece;
    component = mount(ForYouLibrary, {
      target: document.body,
      props: {
        pieces: [
          lib('gated', { isTierGated: true, includedInTierIds: ['inner'] }),
          lib('sale', { isPurchasable: true, priceCents: 1200 }),
          lib('mine', { isPurchasable: true, priceCents: 900 }),
          lib('free', { isFree: true }),
        ],
        orgSlug: 'studio-alpha',
        access: {
          ok: true,
          value: {
            team: false,
            tierId: null,
            following: true,
            bought: ['mine'],
          },
        },
      },
    });
    flushSync();
    const said = (title: string) => {
      const card = [...document.querySelectorAll('.cc')].find((c) =>
        c.textContent?.includes(title)
      );
      return (
        card?.querySelector('.cc__takes')?.textContent ??
        card?.querySelector('.cc__price-badge')?.textContent?.trim() ??
        null
      );
    };
    expect(said('Piece gated')).toBe('Members');
    expect(said('Piece sale')).toBe('£12.00');
    expect(said('Piece mine')).toBe('Bought');
    expect(said('Piece free')).toBeNull();
  });
});
