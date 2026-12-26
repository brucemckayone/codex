/**
 * A piece that is open, as its reads land: each in its own time, in any
 * order, and never one piece's answer on another.
 */
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ForYouAccess } from '$lib/for-you/types';

const nav = vi.hoisted(() => ({
  goto: vi.fn(),
  invalidate: vi.fn(async () => {}),
  arrived: null as null | ((move: unknown) => void),
}));
vi.mock('$app/navigation', () => ({
  goto: nav.goto,
  invalidate: nav.invalidate,
  afterNavigate: (hear: (move: unknown) => void) => {
    nav.arrived = hear;
  },
}));
const kit = vi.hoisted(() => ({ from: null as null | { url: URL } }));
vi.mock('$app/state', () => ({
  page: { url: new URL('http://space.test/content/one') },
  navigating: {
    get from() {
      return kit.from;
    },
  },
}));
const player = $state({
  piece: null as { id: string } | null,
  started: false,
  queue: [] as unknown[],
  inApp: true,
});
vi.mock('$lib/components/player/global-player.svelte', () => ({
  get player() {
    return player;
  },
}));
vi.mock('$lib/collections', () => ({
  subscriptionCollection: { state: new Map() },
}));

const { createOpenedPiece } = await import('./opened.svelte');
type Opened = Parameters<typeof createOpenedPiece>[0] extends () => infer P
  ? P
  : never;
type Access = Awaited<NonNullable<Opened['accessAndProgress']>>;

const NEVER = new Promise<never>(() => {});
const VISITOR: ForYouAccess = {
  team: false,
  tierId: null,
  following: false,
  bought: [],
};
const SHUT: Access = {
  hasAccess: false,
  streamingUrl: null,
  waveformUrl: null,
  readyVariants: null,
  expiresAt: null,
  revocationReason: null,
  accessCheckFailed: false,
  progress: null,
};
const PLAYS: Access = { ...SHUT, hasAccess: true, streamingUrl: '/one.m3u8' };

const piece = (id: string, over: Partial<Opened> = {}): Opened => ({
  content: {
    id,
    slug: id,
    title: `Piece ${id}`,
    contentType: 'video',
    organizationId: 'org',
    creator: { name: 'Luzura Peralta' },
    isTierGated: false,
  } as Opened['content'],
  org: { name: 'MARROW', slug: 'marrow' },
  hasAccess: null,
  accessAndProgress: NEVER,
  subscriptionContext: null,
  maker: null,
  parentCourses: null,
  cardAccess: Promise.resolve({ ok: true, value: VISITOR }),
  relatedContent: Promise.resolve([]),
  ...over,
});
/** A read that answers when it is told to. */
function later<T>() {
  let come: (value: T) => void = () => {};
  const read = new Promise<T>((ok) => {
    come = ok;
  });
  return { read, come };
}
const settle = async () => {
  for (let i = 0; i < 4; i += 1) await Promise.resolve();
  flushSync();
};

let data = $state.raw<Opened>(piece('one'));
let stop: (() => void) | null = null;
function open(first: Opened) {
  data = first;
  let opened!: ReturnType<typeof createOpenedPiece>;
  stop = $effect.root(() => {
    opened = createOpenedPiece(() => data);
  });
  flushSync();
  return opened;
}
const go = (next: Opened) => {
  data = next;
};

beforeEach(() => {
  vi.clearAllMocks();
  kit.from = null;
  Object.assign(player, {
    piece: null,
    started: false,
    queue: [],
    inApp: true,
  });
});
afterEach(() => {
  stop?.();
  stop = null;
});

describe('whether it is theirs', () => {
  it('is on its way, then as the server says', async () => {
    const { read, come } = later<Access>();
    const opened = open(piece('one', { accessAndProgress: read }));
    expect(opened.access).toMatchObject({ hasAccess: false, loading: true });
    come(PLAYS);
    await settle();
    expect(opened.access).toEqual({ ...PLAYS, loading: false });
  });

  it('is open at once where it is anybody’s, with its stream still to come', () => {
    const opened = open(piece('one', { hasAccess: true }));
    expect(opened.access).toMatchObject({ hasAccess: true, loading: true });
  });

  it('a stranger waits for nothing', () => {
    const free = open(
      piece('one', { hasAccess: true, accessAndProgress: null })
    );
    expect(free.access).toMatchObject({ hasAccess: true, loading: false });
    expect(free.signedIn).toBe(false);
    expect(free.save).toBeNull();
  });

  it('is never the last piece’s, not even for a moment', async () => {
    const opened = open(
      piece('one', { accessAndProgress: Promise.resolve(PLAYS) })
    );
    await settle();
    expect(opened.access.streamingUrl).toBe('/one.m3u8');
    go(piece('two', { accessAndProgress: NEVER }));
    // Before anything has run: the first frame reads this.
    expect(opened.access).toMatchObject({
      hasAccess: false,
      streamingUrl: null,
      loading: true,
    });
    flushSync();
    expect(opened.access.streamingUrl).toBeNull();
  });

  it('a slow answer about the last piece does not land on this one', async () => {
    const slow = later<Access>();
    const opened = open(piece('one', { accessAndProgress: slow.read }));
    go(piece('two', { accessAndProgress: Promise.resolve(SHUT) }));
    flushSync();
    await settle();
    slow.come(PLAYS);
    await settle();
    expect(opened.access.hasAccess).toBe(false);
  });

  it('asked again of the same piece, what plays is kept until the answer is in', async () => {
    const opened = open(
      piece('one', { accessAndProgress: Promise.resolve(PLAYS) })
    );
    await settle();
    const again = later<Access>();
    go(piece('one', { accessAndProgress: again.read }));
    flushSync();
    expect(opened.access).toMatchObject({
      streamingUrl: '/one.m3u8',
      loading: true,
    });
    again.come({ ...PLAYS, streamingUrl: '/one-again.m3u8' });
    await settle();
    expect(opened.access.streamingUrl).toBe('/one-again.m3u8');
  });

  it('given back, its stream is asked for', async () => {
    const opened = open(
      piece('one', {
        accessAndProgress: Promise.resolve({
          ...SHUT,
          revocationReason: 'payment_failed',
        }),
      })
    );
    await settle();
    opened.restored();
    expect(opened.access.revocationReason).toBeNull();
    expect(nav.invalidate).toHaveBeenCalledWith('app:auth');
  });

  it('is the membership’s only when their plan is what opens it', async () => {
    const plan = (over: object) =>
      Promise.resolve({
        requiresSubscription: true,
        hasSubscription: true,
        subscriptionCoversContent: true,
        tiers: [],
        ...over,
      });
    const members = {
      ...piece('one').content,
      isTierGated: true,
    } as Opened['content'];
    const opened = open(
      piece('one', {
        content: members,
        accessAndProgress: Promise.resolve(PLAYS),
        subscriptionContext: plan({}),
      })
    );
    await settle();
    expect(opened.byMembership).toBe(true);
    go(
      piece('one', {
        content: members,
        accessAndProgress: Promise.resolve(PLAYS),
        subscriptionContext: plan({ subscriptionCoversContent: false }),
      })
    );
    flushSync();
    await settle();
    expect(opened.byMembership).toBe(false);
  });
});

describe('where it belongs, and who made it', () => {
  const COURSE = {
    id: 'c1',
    slug: 'bone-deep',
    title: 'Bone Deep',
    organizationSlug: 'marrow',
  };

  it('the portal over its name waits until it is known whether there is one', async () => {
    const { read, come } = later<{ courses: (typeof COURSE)[] } | null>();
    const opened = open(piece('one', { parentCourses: read }));
    expect([opened.portal, opened.portalPending]).toEqual([null, true]);
    come({ courses: [COURSE] });
    await settle();
    expect(opened.portal?.title).toBe('Bone Deep');
    expect(opened.portalPending).toBe(false);
    go(piece('two'));
    flushSync();
    expect([opened.portal, opened.portalPending]).toEqual([null, false]);
  });

  it('the portals it is in: a read that failed is not "in none"', async () => {
    const of = async (over: Partial<Opened>) => {
      const opened = open(piece('one', over));
      const rows = await opened.portals;
      stop?.();
      return rows;
    };
    const found = Promise.resolve({ courses: [COURSE] });
    const none = Promise.resolve({ courses: [] });
    expect(await of({ parentCourses: none })).toEqual([]);
    expect(await of({ parentCourses: Promise.resolve(null) })).toBeNull();
    // How far in they are could not be read either: nothing is guessed.
    expect(
      await of({ parentCourses: found, yourPortals: Promise.resolve(null) })
    ).toBeNull();
    expect(await of({ parentCourses: found })).toMatchObject([
      { id: 'c1', mine: null },
    ]);
  });

  it('what a portal takes is said of a stranger, and never guessed for somebody whose access was not read', async () => {
    const priced = { ...COURSE, priceCents: 9900 };
    const takes = async (over: Partial<Opened>) => {
      const opened = open(
        piece('one', {
          parentCourses: Promise.resolve({ courses: [priced] }),
          cardAccess: Promise.resolve({ ok: false }),
          ...over,
        })
      );
      const rows = await opened.portals;
      stop?.();
      return rows?.[0]?.takes ?? null;
    };
    expect(await takes({ accessAndProgress: null })).toContain('99');
    expect(await takes({})).toBeNull();
  });

  it('who made it is never the last piece’s maker', async () => {
    const maker = {
      name: 'Luzura Peralta',
      username: 'luzura',
      avatarUrl: null,
      bio: null,
      contentCount: 23,
    };
    const opened = open(piece('one', { maker: Promise.resolve(maker) }));
    expect(opened.makerName).toBe('Luzura Peralta');
    await settle();
    expect(opened.maker?.username).toBe('luzura');
    go(piece('two', { maker: NEVER }));
    flushSync();
    expect(opened.maker).toBeNull();
  });
});

describe('Back', () => {
  it('is their own step back when they came from the app', () => {
    kit.from = { url: new URL('http://space.test/library') };
    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    const opened = open(piece('one'));
    opened.back();
    expect(back).toHaveBeenCalled();
    expect(nav.goto).not.toHaveBeenCalled();
    back.mockRestore();
  });

  it('is For you from a link straight here, and says another word for it', () => {
    const opened = open(piece('one'));
    const straight = opened.backLabel;
    opened.back();
    expect(nav.goto).toHaveBeenCalledWith('/');
    nav.arrived?.({
      type: 'link',
      from: { url: new URL('http://space.test/library') },
    });
    flushSync();
    expect(opened.backLabel).not.toBe(straight);
  });
});

it('knows what waits after it only while it is the one playing', () => {
  const opened = open(piece('one'));
  Object.assign(player, { piece: { id: 'two' }, started: true, queue: [{}] });
  expect(opened.upNext).toBe(false);
  player.piece = { id: 'one' };
  expect(opened.upNext).toBe(true);
});

describe('what they hold here', () => {
  it('is nothing known until it is read, and stays from one piece to the next', async () => {
    const opened = open(piece('one'));
    expect(opened.held).toBeNull();
    await settle();
    expect(opened.held).toEqual(VISITOR);
    go(piece('two', { cardAccess: NEVER }));
    await settle();
    expect(opened.held).toEqual(VISITOR);
  });

  it('is not taken for nothing when it could not be read', async () => {
    const opened = open(
      piece('one', { cardAccess: Promise.resolve({ ok: false }) })
    );
    await settle();
    expect(opened.held).toBeNull();
  });
});
