/**
 * Which Explore stands on the page, and what is asked behind it. Today's page
 * keeps a live query on the org's list, which asks the server for it: behind a
 * page the org's look draws, that is a request nobody reads.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const { here, asked } = vi.hoisted(() => ({
  here: {
    url: new URL('http://of-blood-and-bones.lvh.me:3000/explore'),
    params: {},
    state: {},
    data: {},
  },
  /** What the page's live query asks for, as the library would run it. */
  asked: { query: null as null | ((q: object) => unknown) },
}));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({ page: here, navigating: { to: null } }));
vi.mock('$app/navigation', () => ({
  afterNavigate: vi.fn(),
  beforeNavigate: vi.fn(),
  goto: vi.fn(),
  invalidate: vi.fn(),
}));
vi.mock('$lib/collections', async (original) => ({
  ...(await original<object>()),
  getContentCollection: () => ({}),
  hydrateCollection: vi.fn(),
  useLiveQuery: (query: (q: object) => unknown) => {
    asked.query = query;
    return { data: [] };
  },
}));

import ExplorePage from '../+page.svelte';

const ORG = { id: 'o1', slug: 'of-blood-and-bones', name: 'Of Blood & Bones' };
const VISITOR = { shelves: { kinds: {} }, portals: { ok: false }, about: {} };
const TODAY = {
  org: ORG,
  user: null,
  drawn: null,
  visitor: null,
  creator: null,
  content: { items: [], total: 0 },
  categoryOptions: [],
  filters: { q: '', type: 'all', category: '', sort: 'newest', page: 1 },
  journeys: [],
  limit: 12,
};

let shown: ReturnType<typeof mount> | null = null;
let root: HTMLElement;
function show(data: object) {
  root = document.createElement('div');
  document.body.appendChild(root);
  shown = mount(ExplorePage, {
    target: root,
    props: { data: { ...TODAY, ...data } as never },
  });
  flushSync();
}
const from = vi.fn(() => ({}));

describe('which Explore stands on the page', () => {
  afterEach(() => {
    if (shown) unmount(shown);
    shown = null;
    root.remove();
    from.mockClear();
  });

  it("today's, with its own list asked for", () => {
    show({});
    expect(root.querySelector('.explore')).not.toBeNull();
    asked.query?.({ from });
    expect(from).toHaveBeenCalledTimes(1);
  });

  it('neither where nothing was read for it: the address is opened afresh, once', () => {
    const replace = vi.fn();
    vi.stubGlobal('location', { ...window.location, replace });
    show({ notRead: true });
    expect(root.querySelector('.explore')).toBeNull();
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith(here.url.href);
    vi.unstubAllGlobals();
  });

  it("the visitor's, from what the load read, with no list asked for behind it", () => {
    const Page = vi.fn();
    show({ drawn: { Page, sheet: 'a.css' }, visitor: VISITOR });
    expect(Page).toHaveBeenCalledTimes(1);
    expect(Page.mock.calls[0]?.[1]).toMatchObject({
      shelves: VISITOR.shelves,
      signedIn: false,
    });
    expect(root.querySelector('.explore')).toBeNull();
    expect(asked.query?.({ from })).toBeUndefined();
    expect(from).not.toHaveBeenCalled();
  });

  it("the insiders', from the org's sets, with no list asked for either", () => {
    const Page = vi.fn();
    show({
      drawn: { Page, sheet: 'a.css' },
      user: { id: 'u1' },
      sets: null,
      setsLater: null,
    });
    expect(Page).toHaveBeenCalledTimes(1);
    expect(Page.mock.calls[0]?.[1]).toMatchObject({ kind: null, org: ORG });
    expect(root.querySelector('.explore')).toBeNull();
    expect(asked.query?.({ from })).toBeUndefined();
    expect(from).not.toHaveBeenCalled();
  });
});
