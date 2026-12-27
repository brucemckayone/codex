/**
 * A list of what is theirs that could not be read is not "none are theirs"
 * (Codex-3p1wp). On today's three pages that price a portal for somebody
 * inside, over the same sets: read, a portal asks its price; not read, no
 * price is said and no Buy is held out, and it still leads to the portal.
 *
 * A visitor never comes to these pages (their loads send them on), so what a
 * visitor is told is held with the rule itself (`takes.test.ts`).
 */
import type { Component } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({
  page: { url: new URL('http://bones.lvh.me:3000/for-you'), state: {} },
}));
vi.mock('$app/navigation', () => ({
  goto: vi.fn(),
  invalidate: vi.fn(),
  afterNavigate: vi.fn(),
  beforeNavigate: vi.fn(),
}));
vi.mock('$lib/collections', () => ({
  progressCollection: undefined,
  libraryCollection: undefined,
  useLiveQuery: () => ({ data: [], isLoading: false }),
}));
vi.mock('$lib/remote/subscription.remote', () => ({}));
vi.mock('$lib/remote/checkout.remote', () => ({}));
vi.mock('$lib/remote/library.remote', () => ({}));
vi.mock('$lib/collections/progress', () => ({}));

import ForYou from '$lib/components/for-you/ForYou.svelte';
import PortalsPage from '$lib/components/portals/PortalsPage.svelte';
import TopicPage from '$lib/components/topics/TopicPage.svelte';
import type { PlaceSets } from '$lib/org-copy/place-sets';
import type { OrgSets } from '$lib/org-copy/sets';
import { forYouPageOf } from '$lib/org-copy/views/for-you';
import { portalsPageOf } from '$lib/org-copy/views/portals';
import { topicPageOf } from '$lib/org-copy/views/topic';

const FAILED = { ok: false as const };
const portal = (id: string, priceCents: number) => ({
  pageId: id,
  slug: id,
  title: `Portal ${id}`,
  kicker: null,
  tagline: null,
  courseId: `c-${id}`,
  courseSlug: id,
  priceCents,
  stageCount: 2,
  practiceCount: 4,
  featured: false,
  coverImageUrl: null,
  includedInTierIds: [],
  categorySlugs: ['breath'],
});
const IDS = ['a', 'b', 'c', 'd'];
const NONE = { ok: true as const, pieces: [], total: 0, capped: false };

/** The org's sets, with what of this person's was read. */
function setsOf(read: { yours: boolean; access: boolean }): PlaceSets {
  const sets = {
    catalogue: {
      kinds: { video: NONE, audio: NONE, written: NONE },
      topics: {
        ok: true,
        value: [{ id: 't', slug: 'breath', name: 'Breath', count: 4 }],
      },
      portals: { ok: true, value: IDS.map((id, i) => portal(id, 4900 + i)) },
      people: { ok: true, value: [] },
      plans: { ok: true, value: [] },
      appIcon: false,
      startHere: null,
    },
    standing: read.access
      ? {
          ok: true,
          value: {
            team: false,
            tierId: null,
            following: true,
            bought: [],
            membership: null,
          },
        }
      : FAILED,
    activity: {
      underWay: { ok: true, value: { items: [], total: 0 } },
      underWayIds: { ok: true, value: {} },
      yours: read.yours ? { ok: true, value: [] } : FAILED,
      since: { ok: true, value: { from: '2026-12-01', first: false } },
      courses: { ok: true, value: [] },
    },
  } as unknown as OrgSets;
  return {
    now: (name) => sets[name],
    later: async (name) => sets[name],
  } as PlaceSets;
}

const org = { id: 'org-1', slug: 'bones', name: 'Bones' };
type Page = [string, Component<never>, (sets: PlaceSets) => unknown];
const PAGES: Page[] = [
  ['Portals', PortalsPage as never, (sets) => ({ data: portalsPageOf(sets) })],
  [
    'For you',
    ForYou as never,
    (sets) => ({
      data: forYouPageOf(sets, {
        now: '2026-12-27T09:00:00.000Z',
        picksMemory: null,
      })?.data,
      org,
      user: { name: 'Sam' },
    }),
  ],
  [
    'a topic',
    TopicPage as never,
    (sets) => ({
      data: topicPageOf(sets, 'breath'),
      orgName: org.name,
      orgSlug: org.slug,
    }),
  ],
];

let app: ReturnType<typeof mount> | null = null;
afterEach(async () => {
  if (app) await unmount(app);
  app = null;
  document.body.innerHTML = '';
});

async function open([, Page, props]: Page, sets: PlaceSets) {
  app = mount(Page, { target: document.body, props: props(sets) as never });
  for (let i = 0; i < 5; i++) {
    flushSync();
    await new Promise((done) => setTimeout(done, 0));
  }
  const text = document.body.textContent ?? '';
  return {
    prices: text.match(/£[\d.]+/g) ?? [],
    buys: /Buy|Members/.test(text),
    /** The portals the page leads to. */
    leadsTo: IDS.filter((id) =>
      document.querySelector(`a[href*="/journeys/${id}"]`)
    ),
  };
}

describe.each(PAGES)('%s', (...page) => {
  it('read, and none are theirs: each asks its price', async () => {
    const seen = await open(page, setsOf({ yours: true, access: true }));
    expect(seen.leadsTo).toEqual(IDS);
    expect(new Set(seen.prices)).toEqual(
      new Set(['£49.00', '£49.01', '£49.02', '£49.03'])
    );
  });

  it.each([
    ['which are theirs', { yours: false, access: true }],
    ['what opens them', { yours: true, access: false }],
    ['either', { yours: false, access: false }],
  ])('%s could not be read: no price, no Buy, and it leads there', async (_, read) => {
    const seen = await open(page, setsOf(read));
    expect(seen.leadsTo).toEqual(IDS);
    expect(seen.prices).toEqual([]);
    expect(seen.buys).toBe(false);
  });
});
