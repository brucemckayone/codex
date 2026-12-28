/**
 * Today's list beside the portal maker: the way over, and a portal that was
 * published from the maker, which is changed there and is refused here.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { JourneyListItem } from '$lib/page-builder/journey-queries';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const server = vi.hoisted(() => ({ list: {} as unknown }));
vi.mock('$lib/remote/journeys.remote', () => ({
  listJourneys: () => server.list,
  listJourneyRevenue: () => ({ current: {} }),
  deleteJourney: vi.fn(),
  duplicateJourney: vi.fn(),
  setJourneyFeatured: vi.fn(),
  setJourneyStatus: vi.fn(),
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/state', () => ({
  page: { url: new URL('https://marrow.example/studio/journeys') },
}));

import Page from '../+page.svelte';

const portal = (over: Partial<JourneyListItem>): JourneyListItem => ({
  id: 'p1',
  pageType: 'sales',
  subjectType: 'course',
  slug: 'salt',
  title: 'Salt',
  status: 'published',
  tagline: null,
  stageCount: 2,
  practiceCount: 4,
  enrolledCount: 0,
  revenueCents: null,
  featured: false,
  updatedAt: '2026-12-26T12:00:00Z',
  ...over,
});

let component: ReturnType<typeof mount> | null = null;
const show = (...items: JourneyListItem[]) => showIn('studio-alpha', items);
function showIn(slug: string, items: JourneyListItem[]) {
  server.list = { current: items, loading: false, refresh: vi.fn() };
  component = mount(Page, {
    target: document.body,
    props: {
      data: { org: { id: 'o', name: 'Alpha', slug } },
    } as never,
  });
  flushSync();
}
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

const leads = (el: Document | HTMLElement) =>
  [...el.querySelectorAll('a')].map((a) => [
    a.textContent?.replace(/\s+/g, ' ').trim(),
    a.getAttribute('href'),
  ]);
const row = (title: string) =>
  [...document.querySelectorAll('.journey-row')].find((el) =>
    el.textContent?.includes(title)
  ) as HTMLElement;
const presses = (title: string) =>
  [...row(title).querySelectorAll('button')].map((b) => b.textContent?.trim());

describe('the way into the maker', () => {
  it('is there once, also in a space that has no portal yet', () => {
    show();
    const over = leads(document).filter(([, to]) => to === '/studio/portals');
    expect(over).toEqual([['Open the portal maker', '/studio/portals']]);
  });

  it('is on each row that was published from there, which has nothing else to press', () => {
    show(portal({ inMaker: true }));
    expect(leads(row('Salt'))).toEqual([
      ['Salt', '/studio/portals/p1/path'],
      ['View live ↗', '/journeys/salt?preview=1'],
      ['Insights', '/studio/journeys/p1/insights'],
      ['Open in the portal maker', '/studio/portals/p1/path'],
    ]);
    expect(presses('Salt')).toEqual([]);
  });

  it('changes nothing for every other row', () => {
    show(portal({ id: 'p2', title: 'Bone' }), portal({ inMaker: true }));
    expect(leads(row('Bone')).map(([, to]) => to)).toEqual([
      '/studio/journeys/p2/page',
      '/journeys/salt?preview=1',
      '/studio/journeys/p2/curriculum',
      '/studio/journeys/p2/insights',
      '/studio/journeys/p2/page',
    ]);
    expect(presses('Bone')).toEqual([
      'Unpublish',
      'Archive',
      'Duplicate',
      'Delete',
      'Feature',
    ]);
  });

  it('offers to draw no cover that is the maker’s, and still those of the others', () => {
    const coverImageUrl = 'https://c.test/cover.webp';
    // Only a space that may choose the drawn look has covers drawn at all.
    showIn('of-blood-and-bones', [
      portal({ id: 'p2', title: 'Bone', coverImageUrl }),
      portal({ inMaker: true, coverImageUrl }),
    ]);
    expect(document.querySelector('.covers__count')?.textContent?.trim()).toBe(
      '1 cover isn’t drawn yet'
    );
  });
});
