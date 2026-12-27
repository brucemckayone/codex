/**
 * The drawn New, whole, in the states a live site rarely shows: not read,
 * nothing new, a first visit, a long list, what they hold not known. The order
 * and the words are tested where they are worked out (`../new/arrivals.test.ts`).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlaybackProgress } from '$lib/collections';
import type { Piece } from '$lib/kinds/filters';
import type { NewSinceList, NewSincePageData } from '$lib/new-since/page';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const {
  here,
  live,
  words: about,
} = vi.hoisted(() => ({
  words: {
    held: null as null | { lines: Record<string, string>; portals: object },
    asking: true,
    ask: vi.fn(),
  },
  here: {
    url: new URL('http://of-blood-and-bones.lvh.me:3000/new'),
    state: {},
  },
  live: { rows: [] as unknown[] },
}));
// As the server draws it first: what the frame brought is all there is.
vi.mock('$app/environment', () => ({ browser: false, dev: true }));
vi.mock('$app/state', () => ({ page: here }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn() }));
vi.mock('$lib/collections', () => ({
  progressCollection: {},
  useLiveQuery: () => ({ data: live.rows }),
}));
vi.mock('$lib/org-copy/words.svelte', () => ({
  orgWords: {
    of: () => about.held,
    asking: () => about.asking,
    ask: about.ask,
  },
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: undefined,
  savePiece: vi.fn(),
  unsavePiece: vi.fn(),
  loadSavedFromServer: vi.fn(),
}));

import {
  aPiece,
  FOLLOWER,
  MEMBER,
  SOLD,
  WITH_PLAN,
} from '../explore/__fixtures__/pieces';
import New from './New.svelte';

const NOW = '2026-12-25T10:00:00.000Z';
const ORG = { id: 'o', slug: 'of-blood-and-bones', name: 'Of Blood and Bones' };
const FRESH = [
  aPiece('Bone Song', { publishedAt: '2026-12-24T09:00:00.000Z' }),
  aPiece('Moon Milk', {
    publishedAt: '2026-12-24T08:00:00.000Z',
    contentType: 'audio',
    ...SOLD,
  }),
  aPiece('River Notes', {
    publishedAt: '2026-12-22T08:00:00.000Z',
    contentType: 'written',
    durationSeconds: 240,
    ...WITH_PLAN,
  }),
];
const OLD = Array.from({ length: 8 }, (_, i) =>
  aPiece(`Old ${i}`, {
    publishedAt: new Date(Date.UTC(2026, 11, 10 - i)).toISOString(),
  })
);

const list = (
  pieces: Piece[],
  over: Partial<NewSinceList> = {}
): NewSincePageData['newSince'] => ({
  ok: true,
  value: {
    from: '2026-12-20T09:00:00.000Z',
    first: false,
    pieces,
    total: pieces.length,
    capped: false,
    ...over,
  },
});
const row = (contentId: string, over: Partial<PlaybackProgress>) => ({
  contentId,
  positionSeconds: 0,
  durationSeconds: 1200,
  completed: false,
  updatedAt: NOW,
  ...over,
});

let shown: ReturnType<typeof mount> | null = null;
let root: HTMLElement;
function show(
  over: Partial<NewSincePageData> = {},
  every: Piece[] | null = [...FRESH, ...OLD]
) {
  const read = (type: string) => {
    const pieces = (every ?? []).filter((p) => p.contentType === type);
    return { ok: true, pieces, total: pieces.length, capped: false };
  };
  root = document.createElement('div');
  document.body.appendChild(root);
  shown = mount(New, {
    target: root,
    props: {
      data: {
        newSince: list(FRESH),
        access: { ok: true, value: FOLLOWER },
        now: NOW,
        ...over,
      },
      frame: {
        sets: {
          catalogue: {
            kinds: every && {
              video: read('video'),
              audio: read('audio'),
              written: read('written'),
            },
          },
        } as never,
        setsLater: null,
      },
      org: ORG,
    },
  });
  flushSync();
}
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  root?.remove();
  live.rows = [];
  about.held = null;
  about.ask.mockClear();
});

const words = (of: Element | null | undefined) =>
  of?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const all = (query: string) => [...root.querySelectorAll<HTMLElement>(query)];
const said = (title: string) =>
  words(
    all('.it')
      .find((item) => words(item.querySelector('.it__t')) === title)
      ?.querySelector('.it__m')
  );

describe('New, drawn', () => {
  it('has a heading for each day, then where they were, and what came before', () => {
    show();
    expect(words(root.querySelector('h1'))).toBe('New since Sunday');
    expect(all('h2').map(words)).toEqual([
      'Yesterday',
      'Tuesday',
      m.drawn_new_here(),
    ]);
    expect(all('.nw__day .it__t').map(words)).toEqual([
      'Bone Song',
      'Moon Milk',
      'River Notes',
    ]);
    expect(all('.nw__was .it')).toHaveLength(6);
    expect(said('Old 0')).toBe('Film, 20 min. 10 December');
  });

  it('draws the first two large, and asks for their pictures first', () => {
    show({
      newSince: list(FRESH.map((p) => ({ ...p, thumbnail: `/${p.id}.webp` }))),
    });
    expect(all('.nw__big .it__t').map(words)).toEqual([
      'Bone Song',
      'Moon Milk',
    ]);
    expect(
      all('.nw__day img').map((img) => img.getAttribute('loading'))
    ).toEqual(['eager', 'eager', 'lazy']);
  });

  it('says how each is had, and leads to its page', () => {
    show();
    expect(said('Bone Song')).toBe('Film, 20 min');
    expect(said('Moon Milk')).toBe('Recording, 20 min. £12.99 to keep');
    expect(said('River Notes')).toContain('With membership');
    expect(
      root.querySelector('.nw__day a[data-peek]')?.getAttribute('href')
    ).toBe('/content/Bone Song');
    expect(all('.it')).toHaveLength(all('.it__b').length);
  });

  it('to a member the same read is open, and with what they hold not read nothing is said', () => {
    show({ access: { ok: true, value: MEMBER } });
    expect(said('River Notes')).toBe('Read, 4 min');
    if (shown) unmount(shown);
    root.remove();
    show({ access: { ok: false } });
    expect(said('Moon Milk')).toBe('Recording, 20 min');
  });

  it('says what each is about; one with no description has no gap for it', () => {
    about.held = {
      lines: { 'Bone Song': 'A slow song for the bones.' },
      portals: {},
    };
    show();
    expect(about.ask).toHaveBeenCalledWith(ORG);
    const [first, second] = all('.nw__day .it');
    expect(words(first?.querySelector('.it__s'))).toBe(
      'A slow song for the bones.'
    );
    expect(second?.querySelector('.it__s')).toBeNull();
    expect(all('.nw__was .it__s')).toEqual([]);
  });

  it('until that is here its place is kept, and it is read to nobody', () => {
    show();
    const places = all('.nw__day .it__s');
    expect(places).toHaveLength(3);
    expect(places.every((p) => p.getAttribute('aria-hidden') === 'true')).toBe(
      true
    );
    expect(all('.nw__was .it__s')).toEqual([]);
  });

  it('says how far they are, and ticks what they have finished', () => {
    live.rows = [
      row('Bone Song', { positionSeconds: 480 }),
      row('Moon Milk', { completed: true, positionSeconds: 1200 }),
    ];
    show();
    expect(said('Bone Song')).toBe('Film, 12 min left');
    expect(all('[role=progressbar]')).toHaveLength(1);
    expect(said('Moon Milk')).toContain(m.drawn_finished());
  });

  it('not read, it says so and can be asked again: never that nothing is new', () => {
    show({ newSince: { ok: false } });
    expect(words(root.querySelector('h1'))).toBe(m.new_since_page_title());
    expect(words(root.querySelector('.dr-quiet'))).toContain(
      m.drawn_new_unread()
    );
    expect(root.querySelector('.dr-quiet a')?.getAttribute('href')).toBe(
      '/new'
    );
    expect(all('.it, .nw__line')).toEqual([]);
  });

  it('nothing new: it says since when, and what came before is all there is', () => {
    show({ newSince: list([]) });
    expect(words(root.querySelector('h1'))).toBe('Nothing new since Sunday');
    expect(all('.nw__day')).toEqual([]);
    expect(all('.nw__was .it')).toHaveLength(6);
  });

  it('an empty space has its one sentence, no line, and the way back', () => {
    show({ newSince: list([], { first: true }) }, []);
    expect(words(root.querySelector('.nw__say'))).toBe(m.drawn_empty());
    expect(all('.nw__line')).toEqual([]);
    expect(root.querySelector('.nw__back a')?.getAttribute('href')).toBe('/');
  });

  it('what there is besides not read: what came in is still there', () => {
    show({}, null);
    expect(all('.nw__day .it')).toHaveLength(3);
    expect(all('.nw__was')).toEqual([]);
  });

  it('a long list is 24 at a time, and says so when it is only the newest', async () => {
    const many = Array.from({ length: 60 }, (_, i) =>
      aPiece(`Piece ${i}`, {
        publishedAt: new Date(Date.UTC(2026, 11, 24) - i * 36e5).toISOString(),
      })
    );
    show({ newSince: list(many, { capped: true, total: 260 }) });
    expect(all('.nw__day .it')).toHaveLength(24);
    expect(words(root.querySelector('.nw__cap'))).toBe(
      m.new_since_capped({ count: '60' })
    );
    root.querySelector<HTMLElement>('.fl-m button')?.click();
    flushSync();
    await vi.waitFor(() =>
      expect(words(document.activeElement)).toBe('Piece 24')
    );
    expect(all('.nw__day .it')).toHaveLength(48);
  });
});
