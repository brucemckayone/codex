/**
 * A topic in the drawn look, whole, in the states a live site rarely shows.
 * What hangs from the stream and in what order is tested where it is worked
 * out (`../explore/order.test.ts`), and the drawing in `draw.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ForYouPortal } from '$lib/for-you/types';
import type { Piece } from '$lib/kinds/filters';
import type { ExploreData, ExploreShelves } from '$lib/org-copy/views/explore';
import type { TopicPortal } from '$lib/topics/page';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const here = vi.hoisted(() => ({
  url: new URL('http://of-blood-and-bones.lvh.me:3000/topics/healing'),
  state: {},
  data: {} as { topic?: object | null },
}));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({ page: here, navigating: { to: null } }));
vi.mock('$app/navigation', async () =>
  (await import('$tests/utils/kit')).navigation()
);
/** This browser's own rows of what they played. */
const rows = vi.hoisted(() => ({ data: [] as object[] }));
vi.mock('$lib/collections', () => ({
  progressCollection: {},
  useLiveQuery: () => rows,
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: undefined,
  savePiece: vi.fn(),
  unsavePiece: vi.fn(),
  loadSavedFromServer: vi.fn(),
}));
/** Nothing is fetched in a test: the share drawer's stylesheet is taken as there. */
vi.mock('../../sheet-is-here', () => ({ sheetIsHere: (url: string) => url }));

import {
  aPiece,
  aTopic,
  FOLLOWER,
  MEMBER,
  SOLD,
  WITH_PLAN,
} from '../explore/__fixtures__/pieces';
import Topic from './Topic.svelte';

const TOPIC = aTopic('healing', { leadIn: 'To mend' });
const ORG = { id: 'o', slug: 'of-blood-and-bones', name: 'Of Blood and Bones' };
const read = (pieces: Piece[]) => ({
  ok: true as const,
  pieces,
  total: pieces.length,
  capped: false,
});
const PIECES = [
  aPiece('one'),
  aPiece('two', { contentType: 'audio' }),
  aPiece('three'),
  aPiece('four', SOLD),
  aPiece('five', WITH_PLAN),
  aPiece('six'),
  aPiece('elsewhere', { categorySlugs: ['breath'] }),
];
const byKind = (pieces: Piece[]): ExploreShelves['kinds'] => ({
  video: read(pieces.filter((piece) => piece.contentType === 'video')),
  audio: read(pieces.filter((piece) => piece.contentType === 'audio')),
  written: read([]),
});
const PORTAL: TopicPortal = {
  pageId: 'p1',
  slug: 'come-home',
  title: 'Come home',
  kicker: null,
  tagline: 'Back into the body.',
  courseId: 'c1',
  courseSlug: 'come-home',
  priceCents: 4900,
  stageCount: 2,
  practiceCount: 5,
  featured: true,
  coverImageUrl: null,
  categorySlugs: ['healing'],
};
const underWay = (id: string) =>
  ({
    id,
    title: id,
    duration: 600,
    progress: {
      positionSeconds: 300,
      durationSeconds: 600,
      completed: false,
      percentComplete: 50,
      updatedAt: '2026-12-25T09:00:00.000Z',
    },
  }) as ContinueWatchingItem;

const data = (
  over: Partial<ExploreData> & { on?: Partial<ExploreShelves> } = {}
): ExploreData => {
  const { on, ...rest } = over;
  return {
    shelves: {
      kinds: byKind(PIECES),
      topics: { ok: true, value: [TOPIC, aTopic('breath')] },
      people: [
        {
          id: 'luzura',
          name: 'Luzura Peralta',
          username: 'luzura',
          avatarUrl: null,
        },
      ],
      access: { ok: true, value: FOLLOWER },
      ...on,
    },
    portals: { ok: true, value: [PORTAL] },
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
  address = '/topics/healing',
  more: { waiting?: string[]; portalCount?: number } = {}
) {
  here.url = new URL(address, here.url);
  root = document.createElement('div');
  document.body.appendChild(root);
  shown = mount(Topic, {
    target: root,
    props: {
      topic: TOPIC,
      data: props,
      waiting: more.waiting ?? [],
      portalCount: more.portalCount ?? 0,
      org: ORG,
      again,
    },
  });
  flushSync();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
}
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  root?.remove();
  rows.data = [];
  vi.clearAllMocks();
});

const text = () => root.textContent?.replace(/\s+/g, ' ') ?? '';
const hung = () =>
  [...root.querySelectorAll('.tp-i .cd__t')].map((t) => t.textContent?.trim());
const lines = () =>
  [...root.querySelectorAll('.it__t')].map((t) => t.textContent?.trim());
const link = (words: string) =>
  [...root.querySelectorAll('a')].find((a) => a.textContent?.includes(words));

describe("a topic's page, drawn", () => {
  it('says its few words large, and hangs what is open before what is not', async () => {
    await show();
    expect(root.querySelector('h1')?.textContent).toBe('To mend');
    expect(text()).toContain('Six things here, four open to you.');
    expect(hung()).toHaveLength(6);
    expect(hung()).not.toContain('elsewhere');
    expect(hung().slice(4).sort()).toEqual(['five', 'four']);
    expect(root.querySelector('.tp-k')?.textContent).toBe(m.drawn_begin_here());
  });

  it('puts what they are part way through first, and says what is left', async () => {
    await show(data({ underWay: { ok: true, value: [underWay('three')] } }));
    expect(hung()[0]).toBe('three');
    expect(root.querySelector('.tp-k')?.textContent).toBe(m.drawn_topic_here());
    expect(root.querySelector('.tp-i .cd__go')?.textContent).toContain('5 min');
  });

  it('says in its list how far they are in each, and ticks what is finished', async () => {
    const at = { durationSeconds: 600, updatedAt: '2026-12-25T09:00:00.000Z' };
    rows.data = [
      { ...at, contentId: 'two', positionSeconds: 300, completed: false },
      { ...at, contentId: 'three', positionSeconds: 600, completed: true },
    ];
    await show();
    const line = (title: string) =>
      [...root.querySelectorAll('.it')].find(
        (it) => it.querySelector('.it__t')?.textContent?.trim() === title
      );
    const under = (title: string) =>
      line(title)?.querySelector('.it__m')?.textContent?.trim();
    expect(under('two')).toBe('Recording, 5 min left');
    expect(line('two')?.querySelector('[role=progressbar]')).not.toBeNull();
    expect(under('three')).toContain(m.drawn_finished());
    expect(line('three')?.querySelector('[role=progressbar]')).toBeNull();
    expect(under('one')).not.toContain('left');
  });

  it('keeps that place while how far they are is on its way', async () => {
    await show(data({ underWay: new Promise(() => {}) }), '/topics/healing', {
      waiting: ['three'],
    });
    expect(hung()[0]).toBe('three');
  });

  it('ends in the portal that goes deeper, with how it is had', async () => {
    await show();
    const ground = root.querySelector('.tp-u');
    expect(ground?.textContent).toContain('Come home');
    expect(ground?.querySelector('a.dr-btn')?.textContent).toContain(
      m.drawn_gate_see()
    );
    expect(ground?.textContent).toContain('£49');
    expect(link('Breath')?.getAttribute('href')).toBe('/topics/breath');
  });

  it('asks no price for it when theirs were not read, or are not in yet', async () => {
    await show(data({ yours: { ok: false } }));
    const ground = root.querySelector('.tp-u');
    expect(ground?.textContent).toContain('Come home');
    expect(ground?.textContent).not.toContain('£');
    expect(ground?.textContent).not.toContain(m.drawn_gate_open());
    unmount(shown as NonNullable<typeof shown>);
    root.remove();
    await show(data({ yours: new Promise(() => {}) }), '/topics/healing', {
      portalCount: 1,
    });
    expect(root.querySelector('.tp-u')).not.toBeNull();
    expect(root.querySelector('.tp-u')?.textContent).not.toContain('£');
  });

  it('carries on in one of theirs, and says how far they are', async () => {
    const mine = {
      ...PORTAL,
      status: 'in-progress',
      completedPractices: 2,
      totalPractices: 5,
      path: { next: { contentId: 'x' } },
    } as unknown as ForYouPortal;
    await show(data({ yours: { ok: true, value: [mine] } }));
    const way = root.querySelector<HTMLAnchorElement>('.tp-u a.dr-btn');
    expect(way?.textContent).toContain(m.drawn_portal_carry());
    expect(way?.getAttribute('href')).toContain('/dashboard');
    expect(text()).toContain(m.topic_you_are_in({ done: '2', total: '5' }));
  });

  it('goes back into a finished one, whether its path was read or not', async () => {
    const mine = {
      ...PORTAL,
      status: 'completed',
      completedPractices: 5,
      totalPractices: 5,
      path: null,
    } as unknown as ForYouPortal;
    await show(data({ yours: { ok: true, value: [mine] } }));
    expect(root.querySelector('.tp-u a.dr-btn')?.textContent).toContain(
      m.drawn_portal_back_in()
    );
  });

  describe('one of theirs that is closed to them now', () => {
    const ground = async (more: Pick<ForYouPortal, 'disputeHold'>) => {
      const mine = {
        ...PORTAL,
        status: 'in-progress',
        completedPractices: 2,
        totalPractices: 5,
        open: false,
        path: null,
        noPath: 'closed',
        ...more,
      } as unknown as ForYouPortal;
      await show(data({ yours: { ok: true, value: [mine] } }));
      const found = root.querySelector('.tp-u');
      return {
        says: found?.textContent ?? '',
        way: found?.querySelector('a.dr-btn')?.getAttribute('href') ?? null,
      };
    };

    it('says how to get back in, when nothing holds it back', async () => {
      const { says, way } = await ground({ disputeHold: null });
      expect(says).toContain(m.drawn_portals_closed());
      expect(says).toContain('£49');
      expect(way).not.toBeNull();
      expect(way).not.toContain('dashboard');
    });

    it.each([
      ['a payment holds it back', { disputeHold: 'purchase_dispute' }],
      ['nobody said why', {}],
    ] as const)('asks nothing and leads nowhere: %s', async (_, more) => {
      const { says, way } = await ground(more);
      expect(says).toContain('Come home');
      expect(says).not.toContain('£');
      expect(way).toBeNull();
    });
  });

  it('keeps the ground for a portal on its way, and none where there is none', async () => {
    const portals = new Promise<never>(() => {});
    await show(data({ portals }), '/topics/healing', { portalCount: 1 });
    expect(root.querySelector('.tp-u')).not.toBeNull();
    unmount(shown as NonNullable<typeof shown>);
    root.remove();
    await show(data({ portals: { ok: true, value: [] } }));
    expect(root.querySelector('.tp-u')).toBeNull();
    expect(root.querySelector('.tp-e')).not.toBeNull();
  });

  it('says the portals were not read, and never that there are none', async () => {
    await show(data({ portals: { ok: false } }));
    expect(text()).toContain(m.drawn_gates_failed());
    expect(hung()).toHaveLength(6);
  });

  it('says its pieces were not read, and never that it is empty', async () => {
    const failed = { ok: false as const };
    const kinds = { video: failed, audio: failed, written: failed };
    await show(data({ on: { kinds } }));
    expect(text()).toContain(m.drawn_pieces_failed());
    expect(text()).not.toContain(m.topic_nothing_yet());
    link(m.drawn_try_again())?.click();
    expect(again).toHaveBeenCalledTimes(1);
  });

  it('says when nothing is in it yet', async () => {
    await show(data({ on: { kinds: byKind([]) } }));
    expect(text()).toContain(m.topic_nothing_yet());
    expect(root.querySelector('.tp-a')).toBeNull();
  });

  it('has no list under a stream that is everything', async () => {
    await show(data({ on: { kinds: byKind(PIECES.slice(0, 3)) } }));
    expect(hung()).toHaveLength(3);
    expect(root.querySelector('.tp-a')).toBeNull();
  });

  it('narrows its list by the address, and the stream stays whole', async () => {
    await show(data(), '/topics/healing?kind=audio');
    expect(lines()).toEqual(['two']);
    expect(hung()).toHaveLength(6);
    expect(link(m.topic_kind_all())?.getAttribute('href')).toBe(
      '/topics/healing'
    );
  });

  it('offers a membership to somebody with none, and not to a member', async () => {
    await show();
    expect(link(m.topic_see_membership())?.getAttribute('href')).toBe(
      '/pricing'
    );
    unmount(shown as NonNullable<typeof shown>);
    root.remove();
    await show(data({ on: { access: { ok: true, value: MEMBER } } }));
    expect(link(m.topic_see_membership())).toBeUndefined();
  });

  it('says who made all of it, with the way to their page', async () => {
    await show();
    expect(text()).toContain(m.drawn_topic_by({ name: 'Luzura Peralta' }));
    expect(link(m.topic_their_page())?.getAttribute('href')).toContain(
      '/luzura'
    );
  });

  describe('Share', () => {
    const drawer = () => document.querySelector('[role="dialog"]');
    const picture = () =>
      drawer()?.querySelector<HTMLImageElement>('figure img')?.src;
    async function share() {
      root.querySelector<HTMLButtonElement>('.tp-sh')?.click();
      await vi.waitFor(
        () => expect(drawer()?.querySelector('.shr__w')).toBeTruthy(),
        // Read for the first time on a busy machine.
        { timeout: 20_000 }
      );
    }
    beforeEach(() => {
      vi.stubGlobal('matchMedia', () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      here.data = {};
    });

    it('sends its own address, not the choices made on it', async () => {
      await show(data(), '/topics/healing?kind=audio');
      await share();
      const whatsapp = drawer()?.querySelector<HTMLAnchorElement>('.shr__w a');
      expect(new URL(whatsapp?.href ?? '').searchParams.get('text')).toBe(
        'Healing, on Of Blood and Bones\nhttp://of-blood-and-bones.lvh.me:3000/topics/healing'
      );
      expect(drawer()?.textContent).toContain(
        'Anybody can open it and look at all six.'
      );
    });

    it('counts nothing when a shelf of it could not be read', async () => {
      await show(
        data({ on: { kinds: { ...byKind(PIECES), written: { ok: false } } } })
      );
      await share();
      expect(drawer()?.textContent).toContain('Anybody can open it.');
    });

    it('shows the picture of a link only where the page came with its own', async () => {
      const of = (slug: string) => ({
        topic: { slug, share: { url: `http://api.test/${slug}.jpg` } },
      });
      here.data = of('healing');
      await show();
      await share();
      expect(picture()).toBe('http://api.test/healing.jpg');
      if (shown) unmount(shown);
      root.remove();
      // They went on from the topic they opened: that one's picture is not this one's.
      here.data = of('breath');
      await show();
      await share();
      expect(picture()).toContain('mark-288');
    });
  });
});
