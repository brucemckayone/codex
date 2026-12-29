/**
 * The drawn Explore, whole, in the states a live site rarely shows: nothing
 * in yet, one kind not read, an empty space, eight pieces, nothing that
 * passes. What is chosen, counted and put in order is tested where it is
 * worked out (`../explore/*.test.ts`).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import type { Piece } from '$lib/kinds/filters';
import type { ExploreData, ExploreShelves } from '$lib/org-copy/views/explore';
import type { TopicPortal } from '$lib/topics/page';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const { here, claimed } = vi.hoisted(() => ({
  here: {
    url: new URL('http://of-blood-and-bones.lvh.me:3000/explore'),
    state: {},
  },
  claimed: { tools: null as null | (() => { searchLabel: string | null }) },
}));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({ page: here }));
vi.mock('$app/navigation', () => ({
  afterNavigate: vi.fn(),
  goto: vi.fn(),
  pushState: vi.fn(),
}));
vi.mock('$lib/collections', () => ({
  progressCollection: {},
  useLiveQuery: () => ({ data: [] }),
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: undefined,
  savePiece: vi.fn(),
  unsavePiece: vi.fn(),
  loadSavedFromServer: vi.fn(),
}));
vi.mock('$lib/components/layout/ActionBar/bar-tools.svelte', () => ({
  claimBarTools: (get: () => { searchLabel: string | null }) => {
    claimed.tools = get;
  },
}));

import { aPiece, aTopic, FOLLOWER, SOLD } from '../explore/__fixtures__/pieces';
import Explore from './Explore.svelte';

const read = (pieces: Piece[], capped = false) => ({
  ok: true as const,
  pieces,
  total: pieces.length,
  capped,
});
const ORG = { id: 'o', slug: 'of-blood-and-bones', name: 'Of Blood and Bones' };
const HEALING = Array.from({ length: 9 }, (_, i) => aPiece(`film ${i}`));
const SOUNDS = Array.from({ length: 7 }, (_, i) =>
  aPiece(`sound ${i}`, {
    contentType: 'audio',
    categorySlugs: ['breath'],
    ...(i > 3 ? SOLD : {}),
  })
);

const shelves = (over: Partial<ExploreShelves> = {}): ExploreShelves => ({
  kinds: { video: read(HEALING), audio: read(SOUNDS), written: read([]) },
  topics: {
    ok: true,
    value: [aTopic('healing', { leadIn: 'To mend' }), aTopic('breath')],
  },
  people: [],
  access: { ok: true, value: FOLLOWER },
  ...over,
});
const data = (
  over: Partial<ExploreData> & { on?: Partial<ExploreShelves> } = {}
): ExploreData => {
  const { on, ...rest } = over;
  return {
    shelves: shelves(on),
    portals: { ok: true, value: [] },
    yours: { ok: true, value: [] },
    underWay: { ok: true, value: [] },
    ...rest,
  };
};

let shown: ReturnType<typeof mount> | null = null;
let root: HTMLElement;
const again = vi.fn();
async function show(
  props: ExploreData = data(),
  address = '/explore',
  kind: 'watch' | 'listen' | 'read' | null = null
) {
  here.url = new URL(address, here.url);
  root = document.createElement('div');
  document.body.appendChild(root);
  shown = mount(Explore, {
    target: root,
    props: { data: props, kind, org: ORG, again },
  });
  flushSync();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
}
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  root?.remove();
  again.mockReset();
});

const text = () => root.textContent?.replace(/\s+/g, ' ') ?? '';
const headings = () =>
  [...root.querySelectorAll('h2')].map((h) => h.textContent?.trim());
const titles = (of: Element = root) =>
  [...of.querySelectorAll('.cd__t')].map((t) => t.textContent?.trim());
const link = (words: string) =>
  [...root.querySelectorAll('a')].find((a) => a.textContent?.includes(words));

describe('Explore, drawn', () => {
  it('has a way in for each topic, then a row for what is new and for each of them', async () => {
    await show();
    expect(root.querySelector('h1')).not.toBeNull();
    expect(link('To mend')?.getAttribute('href')).toBe('/topics/healing');
    expect(headings()).toEqual([m.drawn_explore_new(), 'To mend', 'Breath']);
    expect(text()).toContain('16 films and recordings. 13 are open to you.');
  });

  it('stands in its own shape until its shelves are in, and then becomes them', async () => {
    let land: (value: ExploreShelves) => void = () => {};
    const coming = new Promise<ExploreShelves>((done) => {
      land = done;
    });
    await show(data({ shelves: coming }));
    expect(root.querySelectorAll('.dr-wait').length).toBeGreaterThan(0);
    expect(titles().filter(Boolean)).toEqual([]);
    expect(root.querySelector('h1')).not.toBeNull();
    land(shelves());
    await vi.waitFor(() => {
      flushSync();
      expect(headings()).toContain(m.drawn_explore_new());
    });
  });

  it('says which kind was not read, still shows the others, and asks again', async () => {
    await show(
      data({ on: { kinds: { ...shelves().kinds, audio: { ok: false } } } })
    );
    expect(text()).toContain(m.drawn_explore_recordings_failed());
    expect(headings()).toContain('To mend');
    link(m.drawn_try_again())?.click();
    expect(again).toHaveBeenCalledTimes(1);
  });

  it('says which are not in yet, draws the others, and has nothing to press for them', async () => {
    const not = { ok: false as const };
    await show(
      data({
        on: {
          kinds: { ...shelves().kinds, audio: not },
          topics: not,
          late: ['audio', 'topics'],
        },
      })
    );
    expect(text()).toContain(m.drawn_explore_recordings_late());
    expect(text()).toContain(m.drawn_topics_late());
    expect(text()).not.toContain(m.drawn_explore_recordings_failed());
    // With no topics to sort them by, the pieces stand in one list.
    expect(headings()).toContain('Everything');
    expect(link(m.drawn_try_again())).toBeFalsy();
  });

  it('never calls a space empty when none of it was read', async () => {
    const failed = { ok: false as const };
    await show(
      data({
        on: {
          kinds: { video: failed, audio: failed, written: failed },
          topics: failed,
          access: failed,
        },
      })
    );
    expect(text()).toContain(m.drawn_pieces_failed());
    expect(text()).toContain(m.drawn_topics_failed());
    expect(text()).not.toContain(m.drawn_empty());
  });

  it('says so when there is nothing yet', async () => {
    const none = read([]);
    await show(
      data({ on: { kinds: { video: none, audio: none, written: none } } })
    );
    expect(text()).toContain(m.drawn_empty());
    expect(root.querySelector('.fl-b')).toBeNull();
  });

  it('has no rows and no filter for eight pieces: one stream holds them all', async () => {
    const few = {
      video: read(HEALING.slice(0, 5)),
      audio: read([]),
      written: read([]),
    };
    await show(data({ on: { kinds: few } }));
    expect(root.querySelectorAll('.tp-i')).toHaveLength(5);
    expect(root.querySelectorAll('.card-row')).toHaveLength(0);
    expect(text()).toContain(m.drawn_explore_last());
  });

  it('says the portals were not read, and keeps the rest', async () => {
    await show(data({ portals: { ok: false } }));
    expect(text()).toContain(m.drawn_gates_failed());
    expect(headings()).toContain('Breath');
  });
});

describe('what a portal asks for', () => {
  const portal = {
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
    coverImageUrl: '/cover.webp',
  } as TopicPortal;
  const portals = { ok: true as const, value: [portal] };

  it('is said once it is known that it is not theirs', async () => {
    await show(data({ portals }));
    expect(text()).toContain(m.drawn_how_keep({ price: '£876' }));
  });

  it('is nothing at all when theirs were not read, or are not in yet', async () => {
    await show(data({ portals, yours: { ok: false } }));
    expect(titles()).toContain('Bone Deep');
    expect(text()).not.toContain('£876');
    unmount(shown as NonNullable<typeof shown>);
    root.remove();
    await show(data({ portals, yours: new Promise(() => {}) }));
    expect(headings()).toContain('To mend');
    expect(text()).not.toContain('£876');
  });

  it('has a toned place until its picture is in, and a sign where there is none', async () => {
    await show(data({ portals }));
    const place = () => root.querySelector<HTMLElement>('.cd__p--art');
    expect(place()?.dataset.waits).toBe('');
    place()?.querySelector('img')?.dispatchEvent(new Event('load'));
    flushSync();
    expect(place()?.dataset.waits).toBeUndefined();
    unmount(shown as NonNullable<typeof shown>);
    root.remove();
    const bare = { ...portal, coverImageUrl: null };
    await show(data({ portals: { ok: true, value: [bare] } }));
    expect(place()?.querySelector('.cd__none svg')).not.toBeNull();
  });
});

describe('a kind, and what is chosen', () => {
  it('lists one kind, what is open first, and says how the rest is had', async () => {
    await show(data(), '/listen', 'listen');
    expect(headings()[0]).toBe(m.drawn_filter_recordings());
    expect(titles()).toHaveLength(7);
    expect(titles().slice(0, 4)).toEqual([
      'sound 0',
      'sound 1',
      'sound 2',
      'sound 3',
    ]);
    expect(root.querySelector('.fl-un')?.textContent).toBe('To keep');
    expect(claimed.tools?.().searchLabel).toBe('Search recordings');
  });

  it('narrows by the address, and each choice comes off by itself', async () => {
    await show(data(), '/explore?topic=breath&who=open');
    expect(headings()[0]).toBe(m.drawn_explore_what_open({ what: 'Breath' }));
    expect(titles()).toHaveLength(4);
    const off = [...root.querySelectorAll('.fl-w a')].map((a) =>
      a.getAttribute('href')
    );
    // "Open to you" is marked in the line above, and comes off there.
    expect(off).toEqual(['/explore?who=open']);
    expect(
      root.querySelector('.xp-c a[aria-current]')?.getAttribute('href')
    ).toBe('/explore?topic=breath');
  });

  it('says when nothing is all of what was chosen, with a way back', async () => {
    await show(data(), '/watch?topic=breath', 'watch');
    expect(text()).toContain(m.drawn_explore_none());
    expect(link(m.drawn_explore_show_all())?.getAttribute('href')).toBe(
      '/watch'
    );
  });

  it('tells a kind that was not read from one with nothing in it', async () => {
    await show(data(), '/read', 'read');
    expect(text()).toContain(m.kind_empty_written());
    unmount(shown as NonNullable<typeof shown>);
    root.remove();
    await show(
      data({ on: { kinds: { ...shelves().kinds, written: { ok: false } } } }),
      '/read',
      'read'
    );
    expect(text()).toContain(m.drawn_explore_reads_failed());
    expect(text()).not.toContain(m.kind_empty_written());
  });

  it('says when only the newest are kept', async () => {
    const kinds = { ...shelves().kinds, video: read(HEALING, true) };
    await show(data({ on: { kinds } }), '/watch', 'watch');
    expect(text()).toContain(m.kind_capped({ count: '9' }));
  });

  it('shows 24 of a long list, then the rest at a press', async () => {
    const many = Array.from({ length: 40 }, (_, i) => aPiece(`f${i}`));
    const kinds = { ...shelves().kinds, video: read(many) };
    await show(data({ on: { kinds } }), '/watch', 'watch');
    expect(titles()).toHaveLength(24);
    root.querySelector<HTMLButtonElement>('.fl-m button')?.click();
    await vi.waitFor(() => {
      flushSync();
      expect(titles()).toHaveLength(40);
    });
    expect(document.activeElement?.textContent).toContain('f24');
  });

  it('never guesses what is open when that was not read', async () => {
    const access: ForYouRead<ForYouAccess> = { ok: false };
    await show(data({ on: { access } }), '/listen', 'listen');
    expect(text()).toContain('Seven things here.');
    expect(text()).not.toContain('open to you');
    expect(root.querySelector('.fl-un')).toBeNull();
  });

  it('lists every topic when there are more than have a stream', async () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const pieces = names.flatMap((name) => [
      aPiece(`${name}1`, { categorySlugs: [name] }),
      aPiece(`${name}2`, { categorySlugs: [name] }),
    ]);
    const on = {
      kinds: { ...shelves().kinds, video: read(pieces), audio: read([]) },
      topics: { ok: true as const, value: names.map((name) => aTopic(name)) },
    };
    await show(data({ on }));
    expect(root.querySelectorAll('.xp-t')).toHaveLength(6);
    expect(link('eight topics')?.getAttribute('href')).toBe(
      '/explore?topics=1'
    );
    unmount(shown as NonNullable<typeof shown>);
    root.remove();
    await show(data({ on }), '/explore?topics=1');
    expect(root.querySelectorAll('.xp-i li')).toHaveLength(8);
    expect(link('eight topics')?.getAttribute('aria-current')).toBe('true');
  });
});
