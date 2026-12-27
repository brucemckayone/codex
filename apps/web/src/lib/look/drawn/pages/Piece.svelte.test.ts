/**
 * A piece's own page in the drawn look, as somebody meets it: each of its
 * reads has three answers, what is open plays or is read here, and what is
 * shut offers its one way in and never what was taken away. What is open is
 * the gate's own test (`$lib/piece/gate.test.ts`), and the words of the step
 * are `../piece/step.test.ts`.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaybackProgress } from '$lib/collections/progress';
import type { ForYouAccess } from '$lib/for-you/types';
import { pieceOf } from '$lib/kinds/filters';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import type { DrawnPieceProps } from '../piece/props';

type Data = DrawnPieceProps['data'];
type Opened = DrawnPieceProps['opened'];
type Item = Awaited<Opened['more']>['items'][number];

vi.mock('$app/environment', () => ({ browser: true, dev: false }));
const invalidate = vi.hoisted(() => vi.fn(async () => {}));
/** What the page asked to be told once it has been moved to. */
const arrived = vi.hoisted(() => ({ tell: () => {} }));
vi.mock('$app/navigation', async () =>
  (await import('$tests/utils/kit')).navigation({
    invalidate,
    afterNavigate: (told: () => void) => {
      arrived.tell = told;
    },
  })
);
const readOn = vi.hoisted(() => ({
  readOn: vi.fn(),
  takeReadOn: vi.fn((_: string) => null as number | null),
  keepStill: vi.fn((_: HTMLElement) => () => {}),
}));
vi.mock('../piece/read-on', () => readOn);
const landMove = vi.hoisted(() => vi.fn());
vi.mock('../move/while-it-stands', () => ({ landMove }));
const who = vi.hoisted(() => ({ user: null as null | { id: string } }));
vi.mock('$app/state', () => ({
  page: {
    url: new URL('http://marrow.test/content/bone-song'),
    state: {},
    data: who,
  },
  navigating: { to: null },
}));
let rows = $state<Partial<PlaybackProgress>[]>([]);
vi.mock('$lib/collections', () => ({
  progressCollection: {},
  useLiveQuery: () => ({
    get data() {
      return rows;
    },
  }),
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: undefined,
  savePiece: vi.fn(),
  unsavePiece: vi.fn(),
  loadSavedFromServer: vi.fn(),
}));
const player = $state({
  piece: null as { id: string } | null,
  started: false,
  loading: false,
  paused: true,
  queue: [] as unknown[],
  upNext: false,
  queueNext: vi.fn(),
  jump: vi.fn(),
  start: vi.fn(),
});
vi.mock('$lib/components/player/global-player.svelte', () => ({
  get player() {
    return player;
  },
  hasPlayerHost: () => true,
}));
/** What each of the app's own players was last given. */
const given = vi.hoisted(() => ({
  stage: null as null | Record<string, unknown>,
  taste: null as null | Record<string, unknown>,
}));
/** Nothing is fetched in a test: the share drawer's stylesheet is taken as there. */
vi.mock('../../sheet-is-here', () => ({ sheetIsHere: (url: string) => url }));
vi.mock('../player/Stage.svelte', () => ({
  default: (_: unknown, props: Record<string, unknown>) => {
    given.stage = props;
  },
}));
vi.mock('$lib/components/player/PreviewPlayer.svelte', () => ({
  default: (_: unknown, props: Record<string, unknown>) => {
    given.taste = props;
  },
}));
vi.mock('$lib/components/membership/PayLine.svelte', () => ({
  default: () => {},
}));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock('$lib/components/ui/Toast', () => ({ toast }));
const account = vi.hoisted(() => ({ openBillingPortal: vi.fn() }));
vi.mock('$lib/remote/account.remote', () => account);
const join = vi.hoisted(() => ({ joinSpace: vi.fn(async () => true) }));
vi.mock('$lib/piece/join', () => join);
const letGo = vi.hoisted(() => vi.fn());
const reading = vi.hoisted(() => ({ keepReadingPlace: vi.fn(() => letGo) }));
vi.mock('$lib/piece/reading', async (load) => ({
  ...(await load<typeof import('$lib/piece/reading')>()),
  ...reading,
}));
vi.mock('$lib/remote/checkout.remote', () => ({
  createCheckout: {
    for: () => ({
      method: 'POST',
      action: '?/remote=checkout',
      enhance: () => ({ method: 'POST', action: '?/remote=checkout' }),
      pending: 0,
      result: undefined,
    }),
  },
}));

/** On a phone a card opens its piece in a sheet over the page. */
const peek = vi.hoisted(() => ({
  controls: undefined as undefined | { toFull: () => void },
}));
vi.mock('$lib/piece/peek-state.svelte', () => ({
  getPeekControls: () => peek.controls,
}));

/** What this browser holds of the space: nothing, for a visitor. */
const copy = vi.hoisted(() => ({
  catalogue: undefined as unknown,
  activity: undefined as unknown,
}));
vi.mock('$lib/org-copy/org-copy.svelte', () => ({
  orgCopy: {
    sets: () => ({ catalogue: copy.catalogue, activity: copy.activity }),
  },
}));

const { default: Piece } = await import('./Piece.svelte');

const NEVER = new Promise<never>(() => {});
const HOLDS: ForYouAccess = {
  team: false,
  tierId: null,
  following: true,
  bought: [],
};
const row = (id: string, over: Partial<Item> = {}): Item =>
  ({
    id,
    slug: id,
    title: `Piece ${id}`,
    contentType: 'video',
    thumbnailUrl: null,
    publishedAt: '2026-12-01T00:00:00Z',
    categorySlugs: ['healing'],
    creator: { id: 'maker', name: 'Luzura Peralta' },
    isFree: true,
    mediaItem: { durationSeconds: 600 },
    ...over,
  }) as Item;

const OPEN = {
  hasAccess: true,
  loading: false,
  streamingUrl: '/one.m3u8',
  waveformUrl: null,
  readyVariants: null,
  expiresAt: null,
  revocationReason: null,
  accessCheckFailed: false,
  progress: null,
};
const SHUT = { ...OPEN, hasAccess: false, streamingUrl: null };

function dataOf(
  content: Partial<Data['content']> = {},
  over: Partial<Data> = {}
): Data {
  return {
    content: {
      id: 'here',
      slug: 'bone-song',
      title: 'Bone Song',
      description: 'A slow one.\n\nFor the evening.',
      contentType: 'video',
      organizationId: 'org',
      creator: { id: 'maker', name: 'Luzura Peralta' },
      categorySlugs: ['healing'],
      priceCents: null,
      isPurchasable: !!content.priceCents,
      includedInTierIds: [],
      mediaItem: { durationSeconds: 1200, thumbnailUrl: null },
      ...content,
    },
    contentBodyHtml: null,
    org: { id: 'org', name: 'MARROW', slug: 'marrow' },
    topic: { name: 'Healing', slug: 'healing' },
    ...over,
  } as Data;
}
function openedOf(
  access: Partial<Opened['access']> = {},
  over: Partial<Opened> = {}
): Opened {
  return {
    access: { ...OPEN, ...access },
    signedIn: true,
    subscription: {
      requiresSubscription: false,
      hasSubscription: false,
      subscriptionCoversContent: false,
    },
    plans: { tiers: [], current: null, loading: false },
    byMembership: false,
    portal: null,
    portalPending: false,
    makerName: 'Luzura Peralta',
    maker: null,
    held: HOLDS,
    portals: Promise.resolve([]),
    more: Promise.resolve({ items: [], access: { ok: true, value: HOLDS } }),
    save: null,
    upNext: false,
    ...over,
  } as unknown as Opened;
}

let component: ReturnType<typeof mount> | null = null;
async function draw(data = dataOf(), opened = openedOf()) {
  component = mount(Piece, {
    target: document.body.appendChild(document.createElement('div')),
    props: { data, opened },
  });
  await settle();
}
const settle = async () => {
  for (let i = 0; i < 3; i++) {
    flushSync();
    await new Promise((ok) => setTimeout(ok));
  }
  flushSync();
};
const find = <T extends HTMLElement>(css: string) =>
  document.querySelector<T>(css);
const words = (css: string) =>
  find(css)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('button, a')].find(
    (el) => el.textContent?.replace(/\s+/g, ' ').trim() === name
  ) ?? null;
const press = async (name: string) => {
  const el = button(name);
  if (!el) throw new Error(`nothing says ${name}`);
  el.click();
  await settle();
};

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal('scrollTo', vi.fn());
  given.stage = null;
  given.taste = null;
  peek.controls = undefined;
  copy.catalogue = undefined;
  copy.activity = undefined;
  who.user = null;
  rows = [];
  Object.assign(player, { piece: null, started: false, queue: [] });
  vi.clearAllMocks();
});
/** The page as it stands goes, for the next one in the same test. */
function drop() {
  if (component) unmount(component);
  component = null;
}
afterEach(() => {
  drop();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('a film that is open', () => {
  it('has its next step on it, and its title under it', async () => {
    await draw();
    expect(given.stage?.step).toMatchObject({ main: { act: 'play' } });
    expect(given.stage?.head).toBeUndefined();
    expect(find('.pc-a h1')).not.toBeNull();
  });

  it('is on the stage, from where they were, with no second button in its head', async () => {
    await draw(
      dataOf(),
      openedOf({
        progress: {
          positionSeconds: 480,
          durationSeconds: 1200,
          completed: false,
        },
      })
    );
    expect(given.stage).toMatchObject({
      piece: { id: 'here', kind: 'video' },
      stream: { src: '/one.m3u8', initialProgress: 480 },
    });
    expect(find('.pc-a .st')).toBeNull();
    expect(words('.pc-a h1')).toBe('Bone Song');
    expect(words('.pc-what')).toBe('Film, 20 min. In Healing.');
    expect(find('.pc-what a')?.getAttribute('href')).toBe('/topics/healing');
  });

  it('is told as finished once it is', async () => {
    rows = [
      { contentId: 'here', completed: true, updatedAt: '2026-12-20T00:00:00Z' },
    ];
    await draw();
    expect(words('.pc-what')).toContain('finished');
  });

  it('holds no place for a step while its stream is asked for: that will stand on it', async () => {
    await draw(dataOf(), openedOf({ loading: true, streamingUrl: null }));
    expect(find('.pc-a .st')).toBeNull();
  });

  it('that is not theirs, or may not be, keeps the place of its step', async () => {
    await draw(dataOf(), openedOf({ ...SHUT, loading: true }));
    expect(find('.pc-a .st .skeleton')).not.toBeNull();
  });

  it('names all its topics from the start, and none twice', async () => {
    await draw(
      dataOf(
        {},
        {
          topics: [
            { name: 'Healing', slug: 'healing' },
            { name: 'Sound', slug: 'sound' },
          ],
        }
      ),
      openedOf({ loading: true, streamingUrl: null })
    );
    expect(words('.pc-what')).toBe('Film, 20 min. In Healing, Sound.');
  });

  it('with nothing to play says so, in place of the step', async () => {
    await draw(dataOf(), openedOf({ streamingUrl: null }));
    expect(given.stage).toBeNull();
    expect(words('.pc-a .st__l')).toBe(m.drawn_inside_not_ready_film());
    expect(find('.pc-a .st .dr-btn')).toBeNull();
  });
});

describe('a recording', () => {
  it('that is open gives its title to the room it is heard in', async () => {
    await draw(dataOf({ contentType: 'audio' }));
    expect(given.stage).toMatchObject({
      piece: { kind: 'audio' },
      step: { main: { act: 'play' } },
    });
    expect(given.stage?.head).toBeTypeOf('function');
    // Once: the stage draws it, and here that is a stand-in.
    expect(find('.pc-a')).toBeNull();
  });

  it('that is anybody’s is its room already while it is asked, with nothing to press', async () => {
    await draw(
      dataOf({ contentType: 'audio' }),
      openedOf({ loading: true, streamingUrl: null })
    );
    expect(given.stage).toMatchObject({ stream: null, step: null });
    expect(given.stage?.head).toBeTypeOf('function');
    expect(find('.pc-shut__box')).toBeNull();
  });

  it('that is not is drawn as shut while it is asked', async () => {
    await draw(
      dataOf({ contentType: 'audio' }),
      openedOf({ ...SHUT, loading: true })
    );
    expect(given.stage).toBeNull();
    expect(words('.pc-a h1')).toBe('Bone Song');
  });

  it('that is shut keeps its title on the page', async () => {
    await draw(
      dataOf({ contentType: 'audio' }),
      openedOf({ streamingUrl: null })
    );
    expect(given.stage).toBeNull();
    expect(words('.pc-a h1')).toBe('Bone Song');
  });
});

it('a film with nothing in it yet says so without waiting for an answer that cannot change it', async () => {
  await draw(
    dataOf({ mediaItem: null }),
    openedOf({ loading: true, streamingUrl: null })
  );
  expect(words('.pc-a .st__l')).toBe(m.drawn_inside_not_ready_film());
  expect(find('.pc-a .st .skeleton')).toBeNull();
});

it('a film with nothing in it yet has its picture beside the words, as one that is shut', async () => {
  await draw(dataOf({ mediaItem: null }), openedOf({ streamingUrl: null }));
  expect(find('.pc')?.hasAttribute('data-shut')).toBe(true);
  expect(words('.pc-a .st__l')).toBe(m.drawn_inside_not_ready_film());
});

describe('a read', () => {
  const read = (over: Partial<Data> = {}) =>
    dataOf(
      { contentType: 'written', mediaItem: null, readingSeconds: 300 },
      { contentBodyHtml: '<p>Bone is slow.</p>', ...over }
    );

  it('has its picture over its words, and a line in the margin that a machine does not read', async () => {
    await draw(
      dataOf(
        {
          contentType: 'written',
          mediaItem: null,
          thumbnailUrl: 'http://cdn.test/bone.webp',
        },
        { contentBodyHtml: '<p>Bone is slow.</p>' }
      ),
      openedOf({ streamingUrl: null })
    );
    expect(find('.rd__p img')).not.toBeNull();
    expect(find('.rd__m')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('that the server says is theirs is drawn open while the rest is asked, so nothing moves', async () => {
    const page = read();
    const parts = () =>
      [...(find('.pc')?.children ?? [])].map((part) => part.className);
    await draw(page, openedOf({ loading: true, streamingUrl: null }));
    const waiting = parts();
    expect(find('.pc')?.hasAttribute('data-shut')).toBe(false);
    expect(find('.pc-shut__box')).toBeNull();
    expect(words('.rd')).toContain('Bone is slow.');
    document.body.replaceChildren();
    await draw(page, openedOf({ streamingUrl: null }));
    expect(parts()).toEqual(waiting);
  });

  it('that is open has its words, and keeps the place in them until it goes', async () => {
    await draw(read(), openedOf({ streamingUrl: null }));
    expect(words('.dr-read')).toBe('Bone is slow.');
    expect(reading.keepReadingPlace).toHaveBeenCalledWith(
      find('.dr-read'),
      'here',
      300
    );
    if (component) unmount(component);
    component = null;
    expect(letGo).toHaveBeenCalledOnce();
  });

  describe('pressed in Carry on', () => {
    /** What was asked for in the browser's next frame, in turn. */
    const frames = new Map<number, () => void>();
    const draws = () => {
      for (const [id, run] of [...frames]) {
        if (frames.delete(id)) run();
      }
    };
    beforeEach(() => {
      frames.clear();
      let id = 0;
      vi.stubGlobal('requestAnimationFrame', (run: () => void) => {
        frames.set(++id, run);
        return id;
      });
      vi.stubGlobal('cancelAnimationFrame', (one: number) =>
        frames.delete(one)
      );
    });

    /** As the root layout does with every new page, and it asks first. */
    const guard = () => requestAnimationFrame(() => scrollTo(0, 0));
    const come = async () => {
      await draw(read(), openedOf({ loading: true, streamingUrl: null }));
      const text = find('.dr-read');
      if (!text) throw new Error('no words');
      text.getBoundingClientRect = () =>
        ({ top: 500, height: innerHeight + 2000 }) as DOMRect;
      frames.clear();
      vi.mocked(scrollTo).mockClear();
      guard();
      arrived.tell();
      return text;
    };
    const arrive = async () => {
      const text = await come();
      draws();
      return text;
    };

    it('stands at their place as it is shown, and stays there', async () => {
      readOn.takeReadOn.mockReturnValueOnce(0.5);
      const letIt = vi.fn();
      readOn.keepStill.mockReturnValueOnce(letIt);
      const text = await arrive();
      expect(readOn.takeReadOn).toHaveBeenCalledWith('here');
      // After the top it is put to, and never eased: nobody is to see it move.
      expect(vi.mocked(scrollTo).mock.calls).toEqual([
        [0, 0],
        [{ top: scrollY + 500 + 1000, behavior: 'instant' }],
      ]);
      // What was flying to the page's top is ended before they are taken there.
      const [landed] = landMove.mock.invocationCallOrder;
      expect(landed).toBeLessThan(
        vi.mocked(scrollTo).mock.invocationCallOrder[1] ?? 0
      );
      expect(document.activeElement).toBe(text);
      expect(readOn.keepStill).toHaveBeenCalledWith(text);
      if (component) unmount(component);
      component = null;
      expect(letIt).toHaveBeenCalledOnce();
    });

    it('is told of it at once, and holds the words only when it is there', async () => {
      readOn.takeReadOn.mockReturnValueOnce(0.5);
      await come();
      expect(readOn.takeReadOn).toHaveBeenCalledOnce();
      expect(readOn.keepStill).not.toHaveBeenCalled();
      draws();
      expect(readOn.keepStill).toHaveBeenCalledOnce();
    });

    it.each([
      [
        'gone',
        () => {
          if (component) unmount(component);
          component = null;
        },
      ],
      ['another one', () => arrived.tell()],
    ])('goes nowhere when the page is %s before it is shown', async (_, then) => {
      readOn.takeReadOn.mockReturnValueOnce(0.5);
      await come();
      then();
      draws();
      expect(vi.mocked(scrollTo).mock.calls).toEqual([[0, 0]]);
      expect(readOn.keepStill).not.toHaveBeenCalled();
    });

    it('is left where it is when it was opened any other way', async () => {
      await arrive();
      expect(vi.mocked(scrollTo).mock.calls).toEqual([[0, 0]]);
      expect(readOn.keepStill).not.toHaveBeenCalled();
      // The page comes as every other does.
      expect(landMove).not.toHaveBeenCalled();
    });

    it('is not asked about in the phone’s sheet: that was opened to look', async () => {
      peek.controls = { toFull: vi.fn() };
      await arrive();
      expect(readOn.takeReadOn).not.toHaveBeenCalled();
    });
  });

  it('has no ring round all its words, which are no stop of the keyboard', async () => {
    const css = readFileSync(
      resolve(import.meta.dirname, '../styles/piece.css'),
      'utf8'
    );
    await draw(read(), openedOf({ streamingUrl: null }));
    expect(find('.pc .dr-read')?.getAttribute('tabindex')).toBe('-1');
    expect(css).toMatch(
      /\.pc \.dr-read:focus-visible \{\s*outline: none;\s*\}/
    );
  });

  it('takes them to the words, and the focus with them', async () => {
    await draw(read(), openedOf({ streamingUrl: null }));
    await press(m.drawn_step_read());
    expect(scrollTo).toHaveBeenCalled();
    expect(document.activeElement).toBe(find('.dr-read'));
  });

  describe('at its end', () => {
    /** Its last line comes onto the screen. */
    const toTheEnd = async () => {
      const text = find('.dr-read');
      if (!text) throw new Error('no words');
      text.getBoundingClientRect = () =>
        ({ top: -5000, height: 5200 }) as DOMRect;
      dispatchEvent(new Event('scroll'));
      await new Promise((ok) => requestAnimationFrame(ok));
      flushSync();
    };

    it('says so, and what comes then is under it, said once', async () => {
      who.user = { id: 'sam' };
      const one = row('one');
      await draw(
        read(),
        openedOf({ streamingUrl: null }, {
          more: Promise.resolve({
            items: [one],
            access: { ok: true, value: HOLDS },
          }),
        } as Partial<Opened>)
      );
      // Its room is there from the start, so nothing under the read moves.
      expect(find('.rd-end')?.hasAttribute('data-waits')).toBe(true);
      await toTheEnd();
      expect(find('.rd-end')?.hasAttribute('data-waits')).toBe(false);
      expect(words('.fin')).toBe('Finished.');
      const next = find('.pc-stage')?.nextElementSibling;
      expect(next?.className).toBe('pc-n');
      expect(next?.querySelector('a')?.getAttribute('href')).toContain('one');
    });

    it('with nothing after it, that it is in their library', async () => {
      who.user = { id: 'sam' };
      await draw(read(), openedOf({ streamingUrl: null }));
      await toTheEnd();
      expect(words('.fin')).toBe('Finished. It is in your library');
    });

    it('has nothing to do with what plays, or waits to', async () => {
      player.queue = [
        {
          id: 'q',
          kind: 'audio',
          title: 'Lined Up',
          href: '/content/q',
          poster: null,
          line: 'A recording, 5 min',
        },
      ];
      await draw(read(), openedOf({ streamingUrl: null }));
      await toTheEnd();
      expect(words('.fin')).toBe('Finished.');
    });
  });

  it('whose words could not be fetched says that, and never that it has none', async () => {
    await draw(
      read({ contentBodyHtml: null, contentBodyUnavailable: true }),
      openedOf({ streamingUrl: null })
    );
    expect(document.body.textContent).toContain(m.drawn_inside_failed_read());
    expect(document.body.textContent).not.toContain(m.drawn_inside_no_words());
  });

  it('that is shut shows its picture and keeps no place', async () => {
    await draw(
      dataOf({ contentType: 'written', priceCents: 799, mediaItem: null }),
      openedOf(SHUT)
    );
    expect(find('.dr-read')).toBeNull();
    expect(find('.pc-shut')).not.toBeNull();
    expect(reading.keepReadingPlace).not.toHaveBeenCalled();
  });
});

describe('what is not open to them', () => {
  it('has a price, and one press that pays it', async () => {
    await draw(dataOf({ priceCents: 799 }), openedOf(SHUT));
    expect(words('.pc-a .st .dr-btn')).toBe('Keep it for £7.99');
    expect(find<HTMLInputElement>('.pc-a form [name="contentId"]')?.value).toBe(
      'here'
    );
  });

  it('is not guessed at while it is asked: bones, and no way to pay', async () => {
    await draw(
      dataOf({ priceCents: 799 }),
      openedOf({ ...SHUT, loading: true })
    );
    expect(find('.pc-a .st__wait')).not.toBeNull();
    expect(find('.pc-a form')).toBeNull();
    expect(document.body.textContent).not.toContain('£');
  });

  it('whose check failed asks again, and offers nothing to pay', async () => {
    await draw(
      dataOf({ priceCents: 799 }),
      openedOf({ ...SHUT, accessCheckFailed: true })
    );
    expect(document.body.textContent).not.toContain('£');
    await press(m.drawn_step_retry());
    expect(invalidate).toHaveBeenCalledWith('app:auth');
  });

  it('whose payment failed: the card’s own page, and back to this piece', async () => {
    account.openBillingPortal.mockRejectedValue(new Error('down'));
    await draw(
      dataOf({ priceCents: 799 }),
      openedOf({ ...SHUT, revocationReason: 'payment_failed' })
    );
    expect(document.querySelector('a[href="/membership"]')).toBeNull();
    await press(m.membership_change_card());
    expect(account.openBillingPortal).toHaveBeenCalledExactlyOnceWith({
      returnUrl: 'http://marrow.test/content/bone-song',
    });
    // It did not open: said, and it can be pressed again.
    expect(toast.error).toHaveBeenCalledWith(m.membership_card_open_failed());
    await press(m.membership_change_card());
    expect(account.openBillingPortal).toHaveBeenCalledTimes(2);
  });

  it('that was given back never shows its price', async () => {
    await draw(
      dataOf({ priceCents: 799 }),
      openedOf({ ...SHUT, revocationReason: 'refund' })
    );
    expect(words('.pc-a .st__l')).toBe(m.drawn_step_refunded());
    expect(document.body.textContent).not.toContain('£');
  });

  it('for followers: they join here, and are told when it did not get through', async () => {
    const followers = dataOf({ isFollowerGated: true });
    await draw(followers, openedOf(SHUT));
    join.joinSpace.mockResolvedValueOnce(false);
    await press(m.drawn_pick_join());
    expect(join.joinSpace).toHaveBeenCalledWith('org');
    expect(toast.error).toHaveBeenCalledWith(m.offline_could_not_reach());
    // And the button is theirs to press again.
    expect(button(m.drawn_pick_join())?.getAttribute('aria-disabled')).toBe(
      'false'
    );
  });

  it('plays its preview when that is pressed, and ends on the same step', async () => {
    await draw(
      dataOf({
        priceCents: 799,
        mediaItem: { durationSeconds: 1200, hlsPreviewUrl: '/taste.m3u8' },
      } as Partial<Data['content']>),
      openedOf(SHUT)
    );
    expect(given.taste).toBeNull();
    await press(m.piece_preview_line());
    expect(given.taste).toMatchObject({
      previewUrl: '/taste.m3u8',
      end: { action: { kind: 'buy', label: 'Keep it for £7.99' } },
    });
  });
});

it('off sale but still theirs says so, and until when', async () => {
  await draw(
    dataOf({}, {
      withdrawnHeld: { by: 'subscription', until: '2027-01-10T00:00:00Z' },
    } as Partial<Data>)
  );
  expect(words('.pc-note')).toMatch(/no longer on sale.*until .*January/);
});

describe('the portals it is part of', () => {
  const portal = (over: object) => ({
    id: 'p1',
    slug: 'bone-deep',
    title: 'Bone Deep',
    coverImageUrl: null,
    place: null,
    mine: null,
    takes: null,
    ...over,
  });
  const inPortals = (rows: unknown[] | null) =>
    openedOf({}, { portals: Promise.resolve(rows) } as Partial<Opened>);

  it('are drawn as nothing while they are read, or when there are none', async () => {
    await draw(dataOf(), openedOf({}, { portals: NEVER }));
    expect(find('.pc-of')).toBeNull();
    expect(find('.pc-b .failed')).toBeNull();
  });

  it('failed is said, and never taken for none', async () => {
    await draw(dataOf(), inPortals(null));
    expect(document.body.textContent).toContain(m.drawn_piece_portals_failed());
  });

  it('one of theirs leads to this practice inside it; another to what it is', async () => {
    await draw(
      dataOf(),
      inPortals([
        portal({ mine: { done: 2, total: 9 } }),
        portal({
          id: 'p2',
          slug: 'long-dark',
          title: 'The Long Dark',
          priceCents: 12000,
        }),
      ])
    );
    const [mine, other] = [...document.querySelectorAll('.pc-of')];
    expect(mine.getAttribute('href')).toContain('bone-song');
    expect(mine.textContent).toContain('2 of 9');
    expect(other.getAttribute('href')).toContain('long-dark');
    expect(other.textContent).toContain('£120 to keep.');
  });
});

it('names nothing of what a portal takes while what they hold is not known', async () => {
  await draw(
    dataOf(),
    openedOf({}, {
      held: null,
      portals: Promise.resolve([
        {
          id: 'p2',
          slug: 'long-dark',
          title: 'The Long Dark',
          coverImageUrl: null,
          place: {
            position: 3,
            total: 4,
            stageNumber: 2,
            stageName: 'Holding',
          },
          mine: null,
          takes: null,
          priceCents: 12000,
        },
      ]),
    } as Partial<Opened>)
  );
  expect(words('.pc-of')).toBe(
    'Part of The Long Dark Practice 3 of 4, in Holding.'
  );
});

describe('what goes with it', () => {
  const beside = (items: Item[], over: Partial<Opened> = {}) =>
    openedOf({}, {
      more: Promise.resolve({ items, access: { ok: true, value: HOLDS } }),
      ...over,
    } as Partial<Opened>);

  it('says how far they are in each, and ticks what is finished', async () => {
    const at = { durationSeconds: 600, updatedAt: '2026-12-25T09:00:00.000Z' };
    rows = [
      { ...at, contentId: 'half', positionSeconds: 300, completed: false },
      { ...at, contentId: 'over', positionSeconds: 600, completed: true },
    ];
    await draw(dataOf(), beside([row('one'), row('half'), row('over')]));
    expect(words('.pc-near [data-id="half"] .cd__m')).toBe('Film, 5 min left');
    expect(find('.pc-near [data-id="half"] [role=progressbar]')).not.toBeNull();
    expect(words('.pc-near [data-id="over"] .cd__m')).toContain(
      m.drawn_finished()
    );
  });

  it('waits as bones, then is more from who made it, with one of them after it', async () => {
    await draw(dataOf(), openedOf({}, { more: NEVER }));
    expect(find('.pc-near__w')).not.toBeNull();
    if (component) unmount(component);
    await draw(
      dataOf(),
      beside([row('one'), row('far', { categorySlugs: [] })])
    );
    expect(find('.pc-near__w')).toBeNull();
    expect(words('.pc-n h2')).toBe(m.drawn_piece_after());
    expect(words('.pc-nx b')).toBe('Piece one');
    expect(words('.pc-near h2')).toBe('More from Luzura Peralta');
    expect(words('.pc-near')).toContain('Piece far');
    // The one beside it is not said twice.
    expect(words('.pc-near')).not.toContain('Piece one');
  });

  it('is more in its topic where the whole space is held, and says every topic it has', async () => {
    const held = [
      row('one'),
      row('two'),
      row('far', { categorySlugs: ['money'] }),
    ].map((piece) => pieceOf(piece));
    copy.catalogue = {
      kinds: {
        video: { ok: true, pieces: held },
        audio: { ok: true, pieces: [] },
        written: { ok: true, pieces: [] },
      },
      topics: {
        ok: true,
        value: [
          { id: 't2', name: 'Somatics', slug: 'somatics' },
          { id: 't1', name: 'Healing', slug: 'healing' },
          { id: 't3', name: 'Money', slug: 'money' },
        ],
      },
    };
    await draw(
      dataOf({ categorySlugs: ['somatics', 'healing'] }),
      openedOf({}, { more: NEVER })
    );
    expect(words('.pc-near h2')).toBe('More in Healing');
    expect(words('.pc-near')).not.toContain('Piece far');
    expect(words('.pc-what')).toBe('Film, 20 min. In Healing, Somatics.');
  });

  it('tells a stranger what each takes: they hold nothing, and that is known', async () => {
    await draw(
      dataOf({ isFollowerGated: true }),
      beside(
        [row('one', { isFree: false, isPurchasable: true, priceCents: 1299 })],
        {
          held: null,
          signedIn: false,
          access: { ...OPEN, ...SHUT },
        } as Partial<Opened>
      )
    );
    expect(words('.pc-near')).toContain('£12.99 to keep');
  });

  it('asks once more at its end what it takes, of somebody it is shut to', async () => {
    const shut = {
      ...beside([row('one')]),
      access: { ...OPEN, ...SHUT },
    } as Opened;
    await draw(dataOf({ priceCents: 799 }), shut);
    const end = find('.pc-near ~ .pc-in');
    expect(end?.querySelector('h2')?.textContent).toBe('£7.99 to keep');
    // The same step as at the top, with a form of its own.
    expect(end?.querySelector('form button')?.textContent?.trim()).toBe(
      'Keep it for £7.99'
    );
    expect(find('.pc-a form')).not.toBeNull();
    drop();
    await draw(dataOf({ isFollowerGated: true }), {
      ...shut,
      held: null,
      signedIn: false,
    } as Opened);
    expect(words('.pc-in h2')).toBe(m.drawn_how_join());
    expect(find('.pc-in .dr-btn')?.getAttribute('href')).toContain('/register');
  });

  it.each([
    ['open to them', {}],
    ['given back', { ...SHUT, revocationReason: 'refund' }],
    ['not known yet', { ...SHUT, loading: true }],
  ] as const)('asks nothing at the end of a piece that is %s', async (_, access) => {
    await draw(dataOf({ priceCents: 799 }), {
      ...beside([row('one'), row('two')]),
      access: { ...OPEN, ...access },
    } as Opened);
    expect(find('.pc-near')).not.toBeNull();
    expect(find('.pc-in')).toBeNull();
  });

  it('asks nothing twice in a phone’s sheet, or where nothing stands between', async () => {
    peek.controls = { toFull: vi.fn() };
    const shut = {
      ...beside([row('one')]),
      access: { ...OPEN, ...SHUT },
    } as Opened;
    await draw(dataOf({ priceCents: 799 }), shut);
    expect(find('.pc-in')).toBeNull();
    peek.controls = undefined;
    drop();
    await draw(dataOf({ priceCents: 799 }), {
      ...beside([]),
      access: { ...OPEN, ...SHUT },
    } as Opened);
    expect(find('.pc-in')).toBeNull();
  });

  it('with nothing beside it has no row, no heading and no bones', async () => {
    await draw(dataOf(), beside([]));
    expect(find('.pc-near')).toBeNull();
    expect(find('aside')).toBeNull();
  });

  it('offers nothing after a piece that is not open to them', async () => {
    await draw(dataOf({ priceCents: 799 }), {
      ...beside([row('one')]),
      access: { ...OPEN, ...SHUT },
    } as Opened);
    expect(find('aside')).toBeNull();
    expect(words('.pc-near')).toContain('Piece one');
  });

  it('is the next practice of a portal of theirs it is in, before anything near it', async () => {
    copy.activity = {
      yours: {
        ok: true,
        value: [
          {
            title: 'Bone Deep',
            courseId: 'c',
            courseSlug: 'bone-deep',
            open: true,
            disputeHold: null,
            path: {
              stages: [
                {
                  practices: [
                    {
                      n: 0,
                      contentId: dataOf().content.id,
                      slug: 'this',
                      title: 'This',
                      contentType: 'video',
                      seconds: 1200,
                      state: 'next',
                    },
                    {
                      n: 1,
                      contentId: 'far',
                      slug: 'far',
                      title: 'Night Breathing',
                      contentType: 'audio',
                      seconds: 600,
                      state: 'later',
                    },
                  ],
                },
              ],
            },
          },
        ],
      },
    };
    await draw(dataOf(), beside([row('one'), row('far')]));
    expect(words('.pc-n h2')).toBe('Next in Bone Deep');
    expect(words('.pc-nx b')).toBe('Night Breathing');
    expect(words('.pc-nx')).toContain('Recording, 10 min');
    expect(find('.pc-nx')?.getAttribute('href')).toBe(
      '/journeys/bone-deep/dashboard?at=far'
    );
    // Said there, so not again in the row.
    expect(words('.pc-near')).toContain('Piece one');
    expect(words('.pc-near')).not.toContain('Piece far');
  });

  it('is what they lined up, when something is', async () => {
    player.queue = [
      {
        id: 'q',
        kind: 'audio',
        title: 'Lined Up',
        href: '/content/q',
        poster: null,
        line: 'A recording, 5 min',
      },
    ];
    await draw(dataOf(), beside([row('one')], { upNext: true }));
    expect(words('.pc-n h2')).toBe(m.drawn_piece_up_next());
    const named = find('aside')?.getAttribute('aria-labelledby');
    expect(document.getElementById(named ?? '')?.textContent).toBe(
      m.drawn_piece_up_next()
    );
    expect(words('.pc-nx b')).toBe('Lined Up');
    expect(document.querySelectorAll('.pc-nx')).toHaveLength(1);
  });

  it('plays at a press, with the rest of them one press away', async () => {
    const lined = (id: string) => ({
      id,
      kind: 'audio' as const,
      title: `Lined ${id}`,
      href: `/content/${id}`,
      poster: null,
      line: 'A recording, 5 min',
    });
    player.queue = ['q', 'r', 's'].map(lined);
    player.jump.mockClear();
    await draw(dataOf(), beside([row('one')], { upNext: true }));
    const next = find<HTMLAnchorElement>('.pc-nx');
    const press = (init: MouseEventInit = {}) => {
      const event = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        ...init,
      });
      next?.dispatchEvent(event);
      return event.defaultPrevented;
    };
    // In a tab of its own it is a link like any other.
    next?.addEventListener('click', (e) => e.metaKey && e.preventDefault());
    press({ metaKey: true });
    expect(player.jump).not.toHaveBeenCalled();
    expect(press()).toBe(true);
    expect(player.jump).toHaveBeenCalledExactlyOnceWith('q');

    player.upNext = false;
    expect(words('.pc-all')).toBe('And 2 more');
    find('.pc-all')?.click();
    expect(player.upNext).toBe(true);
  });
});

describe('Share, pressed by a member', () => {
  const drawer = () => find('[role="dialog"]');
  async function share(content: Partial<Data['content']>) {
    who.user = { id: 'sam', name: 'Sam Rivers' } as typeof who.user;
    await draw(dataOf(content));
    await press(m.piece_share());
    await vi.waitFor(() => expect(find('.shr__w')).not.toBeNull(), {
      // Read for the first time on a busy machine.
      timeout: 20_000,
    });
  }

  it('says how the other person gets it, not how the member did', async () => {
    await share({ isTierGated: true, includedInTierIds: ['soul'] });
    expect(words('.shr__n')).toBe(
      'Anybody can open its page. The film comes with membership.'
    );
    expect(drawer()?.textContent).not.toContain('Anybody can open it.');
  });

  it('carries the piece and nothing of who sends it', async () => {
    await share({});
    // The space's own address, on the host of this test.
    const link = 'http://marrow.marrow.test/content/bone-song';
    const hrefs = [...(drawer()?.querySelectorAll('a') ?? [])].map(
      (a) => new URL(a.href)
    );
    expect(hrefs[0]?.searchParams.get('text')).toBe(
      `Bone Song, on MARROW\n${link}`
    );
    expect(Object.fromEntries(hrefs[1]?.searchParams ?? [])).toEqual({
      subject: 'Bone Song, on MARROW',
      body: `Bone Song, on MARROW\n${link}`,
    });
    expect(drawer()?.innerHTML).not.toMatch(/\bsam\b|rivers/i);
  });

  it('in a phone’s peek it is the piece’s address, not the page’s under it', async () => {
    peek.controls = { toFull: vi.fn() };
    await share({ slug: 'another-song' });
    expect(
      drawer()?.querySelector<HTMLAnchorElement>('.shr__w a')?.href
    ).toContain(encodeURIComponent('/content/another-song'));
  });
});

describe('in a phone’s peek, over another page', () => {
  it('is named as the peek asks, and says its own address, not the page’s', async () => {
    peek.controls = { toFull: vi.fn() };
    await draw(dataOf({ slug: 'another-song' }));
    expect(words('#pcTitle')).toBe('Bone Song');
    expect(given.stage).toMatchObject({
      piece: { href: expect.stringContaining('/content/another-song') },
    });
  });

  it('brings somebody who joins from it back to it', async () => {
    peek.controls = { toFull: vi.fn() };
    await draw(
      dataOf({ slug: 'another-song', isFollowerGated: true }),
      openedOf(SHUT, { signedIn: false })
    );
    expect(button(m.drawn_pick_join())?.getAttribute('href')).toBe(
      '/register?redirect=%2Fcontent%2Fanother-song'
    );
  });

  it('brings somebody who turns back from paying to it, not to the page under it', async () => {
    peek.controls = { toFull: vi.fn() };
    await draw(
      dataOf({ slug: 'another-song', priceCents: 799 }),
      openedOf(SHUT)
    );
    const back = find<HTMLInputElement>('.pc-a form [name="cancelUrl"]')?.value;
    expect(new URL(back ?? '').pathname).toBe('/content/another-song');
  });

  it('comes up whole when they begin to read, and it is the sheet that moves', async () => {
    peek.controls = { toFull: vi.fn() };
    const sheet = document.body.appendChild(document.createElement('div'));
    sheet.setAttribute('data-piece-peek', '');
    const moves = vi.fn();
    sheet.scrollTo = moves;
    component = mount(Piece, {
      target: sheet,
      props: {
        data: dataOf(
          { contentType: 'written', mediaItem: null, readingSeconds: 300 },
          { contentBodyHtml: '<p>Bone is slow.</p>' }
        ),
        opened: openedOf({ streamingUrl: null }),
      },
    });
    await settle();
    await press(m.drawn_step_read());
    expect(peek.controls.toFull).toHaveBeenCalled();
    expect(moves).toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
