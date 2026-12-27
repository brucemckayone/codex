/**
 * The people of a space, as a look draws them, and that a space without one
 * has today's page. Both are mounted from the route's own page: the title, the
 * tags and the data are the same for the two.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const at = vi.hoisted(() => ({
  page: {
    url: new URL('http://of-blood-and-bones.lvh.me:3000/creators'),
    state: {},
  },
}));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => at);
vi.mock('$app/navigation', () => ({
  afterNavigate: vi.fn(),
  goto: vi.fn(),
  pushState: vi.fn(),
}));

import People from '$lib/look/drawn/pages/People.svelte';
import Page from '../+page.svelte';

const piece = (slug: string, contentType = 'video') => ({
  slug,
  title: `The ${slug}`,
  thumbnailUrl: `https://cdn.test/${slug}/lg.webp`,
  contentType,
});
const LUZURA = {
  id: 'u1',
  name: 'Luzura Peralta',
  username: 'luzura',
  avatarUrl: 'https://cdn.test/u1/md.webp',
  bio: 'Multi-disciplinary artist. Somatic movement artist. Based in Stonehaven.',
  socialLinks: {
    website: 'https://ofbloodandbones.com',
    instagram: 'https://instagram.com/of',
    twitter: 'javascript:alert(1)',
  },
  role: 'owner',
  joinedAt: '2026-09-26T10:50:07.965Z',
  contentCount: 25,
  recentContent: [
    piece('held', 'written'),
    piece('drum', 'audio'),
    piece('earth'),
  ],
  organizations: [] as { name: string; slug: string; logoUrl: null }[],
};
const other = (id: string, over = {}) => ({
  ...LUZURA,
  id,
  name: `Person ${id}`,
  username: id,
  recentContent: [],
  contentCount: 3,
  ...over,
});

let component: ReturnType<typeof mount> | null = null;
function open(
  items: unknown[],
  { total = items.length, page = 1, look = true } = {}
) {
  at.page.url = new URL(
    `http://of-blood-and-bones.lvh.me:3000/creators${page > 1 ? `?page=${page}` : ''}`
  );
  component = mount(Page, {
    target: document.body,
    props: {
      data: {
        org: { id: 'o', slug: 'of-blood-and-bones', name: 'MARROW' },
        creators: { items, total },
        pagination: { page, limit: 12 },
        drawn: look ? { Page: People, sheet: '/people.css' } : null,
      } as never,
    },
  });
  flushSync();
}
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});
const clean = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const words = () => clean(document.body);
const heads = () => [...document.querySelectorAll('h1, h2')].map(clean);
const links = (within = 'body') =>
  [...document.querySelectorAll(`${within} a`)].map((a) => [
    clean(a),
    a.getAttribute('href'),
  ]);
const meta = (name: string) =>
  document.head
    .querySelector(`meta[name="${name}"], meta[property="${name}"]`)
    ?.getAttribute('content');

describe('one person', () => {
  test('is the page: who they are in their own words, and nothing to look through', () => {
    open([LUZURA]);
    expect(heads()).toEqual([
      m.drawn_front_one_head(),
      'Luzura Peralta',
      'Made lately',
    ]);
    expect(clean(document.querySelector('.pe-say'))).toBe(
      'Multi-disciplinary artist.'
    );
    expect(clean(document.querySelector('.pe-words'))).toBe(
      'Somatic movement artist. Based in Stonehaven.'
    );
    expect(document.querySelector('.pe-all')).toBeNull();
    expect(document.querySelector('input, select, button, nav')).toBeNull();
  });

  test('has no portrait, as on the front page, and nothing that only the studio says', () => {
    open([LUZURA]);
    expect(document.querySelector('.pe-face')).toBeNull();
    expect(document.body.innerHTML).not.toContain('u1/');
    expect(words()).not.toMatch(/@luzura|owner|joined|creator/i);
  });

  test('leads to what they made, and to where else they are: never to a page of their own', () => {
    open([LUZURA]);
    expect(links('.pe-made .row__h')).toEqual([
      ['All 25 pieces', '/explore?creator=luzura'],
    ]);
    expect(links('.pe-p')).toEqual([
      ['Website, Luzura Peralta', 'https://ofbloodandbones.com'],
      ['Instagram, Luzura Peralta', 'https://instagram.com/of'],
    ]);
    expect(links().some(([, href]) => href?.includes('/@'))).toBe(false);
  });

  test('what they made lately: one that is never first is last', () => {
    open([LUZURA]);
    expect(
      [...document.querySelectorAll('.pe-made .cd__t')].map(clean)
    ).toEqual(['The drum', 'The earth', 'The held']);
    expect(
      [...document.querySelectorAll('.pe-made .cd__m')].map(clean)
    ).toEqual(['Recording', 'Film', 'Read']);
  });

  test('who says nothing and has made nothing yet is their name, with no empty part', () => {
    open([other('u2', { bio: null, socialLinks: null, contentCount: 0 })]);
    expect(heads()).toEqual([m.drawn_front_one_head(), 'Person u2']);
    expect(document.querySelectorAll('.pe p')).toHaveLength(0);
    expect(links()).toEqual([]);
  });

  test('all of it is there already: no way to more', () => {
    open([{ ...LUZURA, contentCount: 3 }]);
    expect(links('.pe-made .row__h')).toEqual([]);
  });
});

describe('several', () => {
  test('the first large, each other the same and smaller, with their picture where they have one', () => {
    open([
      LUZURA,
      other('u2'),
      other('u3', { avatarUrl: null, contentCount: 1 }),
    ]);
    expect(heads()).toEqual([
      'It begins with three people.',
      'Luzura Peralta',
      'Made lately',
      'Person u2',
      'Person u3',
    ]);
    expect(document.querySelectorAll('.pe-p--one')).toHaveLength(1);
    expect(document.querySelectorAll('.pe-all .pe-face')).toHaveLength(1);
    expect(links('.pe-all li:nth-child(1)')[0]).toEqual([
      'All 3 pieces, Person u2',
      '/explore?creator=u2',
    ]);
    expect(links('.pe-all li:nth-child(2)')[0]).toEqual([
      'One piece, Person u3',
      '/explore?creator=u3',
    ]);
    expect(document.querySelector('nav')).toBeNull();
  });

  test('a picture that does not load leaves no hole', () => {
    open([LUZURA, other('u2')]);
    document.querySelector('.pe-face img')?.dispatchEvent(new Event('error'));
    flushSync();
    expect(document.querySelector('.pe-face')).toBeNull();
  });

  test('the other spaces they are in, by name', () => {
    open([
      LUZURA,
      other('u2', {
        organizations: [
          { name: 'Studio Beta', slug: 'studio-beta', logoUrl: null },
        ],
      }),
    ]);
    const [name, href] = links('.pe-also')[0] ?? [];
    expect(name).toBe('Studio Beta');
    expect(href).toContain('studio-beta.');
  });

  test('more than a page: which page this is, and the ways on, at today’s addresses', () => {
    const twelve = Array.from({ length: 12 }, (_, i) => other(`p${i}`));
    open(twelve, { total: 30 });
    expect(words()).toContain('Page 1 of 3.');
    expect(links('.pe-pages')).toEqual([['More people', '/creators?page=2']]);
    if (component) unmount(component);
    open(twelve, { total: 30, page: 2 });
    expect(document.querySelector('.pe-p--one')).toBeNull();
    expect(document.querySelectorAll('.pe-all li')).toHaveLength(12);
    expect(links('.pe-pages')).toEqual([
      ['The people before', '/creators'],
      ['More people', '/creators?page=3'],
    ]);
  });
});

describe('nobody', () => {
  test('is said, with the way to what there is', () => {
    open([]);
    expect(heads()).toEqual(['Nobody is shown here yet.']);
    expect(links()).toEqual([['Explore', '/explore']]);
  });

  test('on a page past the end is not "nobody at all"', () => {
    open([], { total: 3, page: 9 });
    expect(heads()).toEqual(['There is nobody on this page.']);
    expect(links()).toEqual([['To the first page', '/creators']]);
  });
});

describe('the title, the tags and what search engines read', () => {
  test.each([true, false])('are the same in either look (%s)', (look) => {
    open([LUZURA], { look });
    expect(document.title).toBe(`${m.org_creators_title()} | MARROW`);
    expect(meta('description')).toBe(m.org_creators_subtitle());
    expect(meta('og:title')).toBe(`${m.org_creators_title()} | MARROW`);
    expect(
      document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')
    ).toBe('http://of-blood-and-bones.lvh.me:3000/creators');
    const told = [
      ...document.querySelectorAll('script[type="application/ld+json"]'),
    ]
      .map((s) => s.textContent)
      .join('');
    expect(told).toContain('/explore?creator=luzura');
  });

  test('today’s page past the last one says so too, and leads to the first', () => {
    open([], { total: 3, page: 9, look: false });
    expect(words()).toContain('There is nobody on this page.');
    expect(words()).not.toContain(m.org_creators_empty());
    expect(links()).toEqual([['To the first page', '/creators']]);
    if (component) unmount(component);
    open([], { look: false });
    expect(words()).toContain(m.org_creators_empty());
  });

  test('a space without a look has today’s page', () => {
    open([LUZURA], { look: false });
    expect(document.querySelector('.pe')).toBeNull();
    expect(document.querySelector('.creators__grid')).not.toBeNull();
    expect(
      document.querySelector('button[aria-haspopup="dialog"]')
    ).not.toBeNull();
  });
});
