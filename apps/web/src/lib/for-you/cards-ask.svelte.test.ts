/**
 * No shared card asks a price of somebody for what they have (Codex-3p1wp),
 * whatever page draws it: the plans page, Explore, or one that is still to
 * come. A visitor, and somebody it is known not to be the case for, sees the
 * price. While it is not known, and where it could not be read, there is none,
 * and nothing more is asked of the server.
 */
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
const remote = vi.hoisted(() => ({ readOrgSetsNow: vi.fn() }));
vi.mock('$lib/remote/org-sets.remote', () => remote);
const asking = vi.hoisted(() => ({ readMayOpenNow: vi.fn() }));
vi.mock('$lib/remote/held.remote', () => asking);

import { _resetOrgCopyForTest, orgCopy } from '$lib/org-copy/org-copy.svelte';
import type { OrgSets } from '$lib/org-copy/sets';
import Cards from './__fixtures__/Cards.svelte';
import type { ForYouAccess } from './types';

// The two files that come once a card asks, read ahead: a slow machine reading
// them is not a card that says nothing.
beforeAll(async () => {
  await import('./held-here.svelte');
  await import('$lib/remote/held.remote');
});

const PORTAL = {
  pageId: 'p1',
  courseId: 'c1',
  title: 'Deep',
  kicker: null,
  tagline: null,
  coverImageUrl: null,
  featured: false,
  stageCount: 2,
  practiceCount: 4,
  priceCents: 4900,
  includedInTierIds: ['gold'],
};
const PIECE = {
  id: 'film',
  slug: 'film',
  title: 'A film',
  description: null,
  contentType: 'video',
  isPurchasable: true,
  isTierGated: true,
  priceCents: 1200,
  includedInTierIds: ['gold'],
  featured: false,
  thumbnailUrl: null,
  mediaItem: null,
};
const NOBODY: ForYouAccess = {
  team: false,
  tierId: null,
  following: true,
  bought: [],
};
const NONE = { ok: true as const, pieces: [], total: 0, capped: false };
const FAILED = { ok: false as const };

interface Read {
  access?: ForYouAccess | null;
  yours?: string[] | null;
  /** The catalogue holds the piece. */
  holds?: boolean;
}
function take({ access = NOBODY, yours = [], holds = true }: Read = {}) {
  orgCopy.take({
    orgId: 'org-1',
    at: Date.now(),
    catalogue: {
      kinds: {
        video: holds
          ? { ok: true, pieces: [PIECE], total: 1, capped: false }
          : NONE,
        audio: NONE,
        written: NONE,
      },
    },
    standing: access ? { ok: true, value: access } : FAILED,
    activity: {
      yours: yours
        ? { ok: true, value: yours.map((pageId) => ({ pageId })) }
        : FAILED,
    },
  } as unknown as OrgSets);
}

let app: ReturnType<typeof mount> | null = null;
beforeEach(() => {
  _resetOrgCopyForTest();
  asking.readMayOpenNow.mockReset();
});
afterEach(async () => {
  if (app) await unmount(app);
  app = null;
  document.body.innerHTML = '';
  expect(remote.readOrgSetsNow).not.toHaveBeenCalled();
});

const seen = () => ({
  portal: document
    .querySelector('#portal')
    ?.textContent?.match(/£[\d.]+|Membership/)?.[0],
  piece:
    document.querySelector('.price-badge')?.textContent?.trim() || undefined,
});
async function settled() {
  // The rule's own file comes once a card asks.
  for (let i = 0; i < 40; i++) {
    flushSync();
    await new Promise((done) => setTimeout(done, 5));
  }
  return seen();
}
function open(inside?: boolean, style?: 'editorial') {
  app = mount(Cards, {
    target: document.body,
    props: { inside, portal: PORTAL as never, piece: PIECE, style },
  });
  flushSync();
}
const ASKS = { portal: '£49.00', piece: '£12.00' };
const SILENT = { portal: undefined, piece: undefined };

describe('a card with a price', () => {
  it.each([
    ['a visitor to a space', false],
    ['anybody on a page outside a space', undefined],
  ])('%s sees it, at once', async (_, inside) => {
    open(inside);
    expect(seen()).toEqual(ASKS);
    expect(await settled()).toEqual(ASKS);
  });

  it('inside, and nothing is theirs: it is said once that is known', async () => {
    open(true);
    expect(seen()).toEqual(SILENT);
    expect(await settled()).toEqual(SILENT);
    take();
    expect(await settled()).toEqual(ASKS);
  });

  it.each<[string, Read, ReturnType<typeof seen>]>([
    [
      'they bought both',
      { access: { ...NOBODY, bought: ['c1', 'film'] } },
      { portal: undefined, piece: 'Bought' },
    ],
    [
      'they bought the piece, and it is not in the copy',
      { access: { ...NOBODY, bought: ['film'] }, holds: false },
      { portal: '£49.00', piece: 'Bought' },
    ],
    [
      'their plan opens both',
      { access: { ...NOBODY, tierId: 'gold' } },
      { portal: undefined, piece: 'Included' },
    ],
    [
      'their plan opens neither',
      { access: { ...NOBODY, tierId: 'tin' } },
      ASKS,
    ],
    [
      'they are in the portal, which opens the piece',
      { access: { ...NOBODY, inPortals: ['film'] }, yours: ['p1'] },
      { portal: undefined, piece: 'Included' },
    ],
    [
      'their portals could not be read',
      { yours: null },
      { portal: undefined, piece: '£12.00' },
    ],
    ['what they have could not be read', { access: null }, SILENT],
    [
      'they have a plan, and the piece is not in the copy',
      { access: { ...NOBODY, tierId: 'gold' }, holds: false },
      SILENT,
    ],
  ])('%s', async (_, read, says) => {
    take(read);
    open(true);
    expect(await settled()).toEqual(says);
  });

  // The answer comes after the page: no card may grow or shrink as it does.
  it.each([
    ['today’s cards', undefined, '.jec__cta', ['.jec__price']],
    [
      'a card style',
      'editorial' as const,
      '.sc__foot',
      ['.sc__price', '.sc__price'],
    ],
  ])('%s keep the price’s line, empty, before it is known and once it is theirs', async (_, style, foot, lines) => {
    const held = () =>
      [...document.querySelectorAll<HTMLElement>(foot)].flatMap((el) =>
        [...el.children].slice(0, -1).map((line) => ({
          is: `.${line.classList[0]}`,
          says: line.textContent?.trim(),
          seen: (line as HTMLElement).style.visibility !== 'hidden',
        }))
      );
    const EMPTY = lines.map((is) => ({ is, says: '', seen: false }));
    open(true, style);
    expect(held()).toEqual(EMPTY);
    take({ access: { ...NOBODY, tierId: 'gold' } });
    await settled();
    expect(held()).toEqual(EMPTY);
    take();
    await settled();
    expect(held().map(({ is, seen }) => ({ is, seen }))).toEqual(
      lines.map((is) => ({ is, seen: true }))
    );
  });
});

// The creators' own address: no sets come there, so the card asks, once.
describe('a piece’s card outside any space', () => {
  const openThere = (person: string | null) => {
    const props = $state({ person, portal: PORTAL as never, piece: PIECE });
    app = mount(Cards, { target: document.body, props });
    flushSync();
    return props;
  };

  it('a visitor sees its price at once, and nothing is asked', async () => {
    openThere(null);
    expect(seen()).toEqual(ASKS);
    expect(await settled()).toEqual(ASKS);
    expect(asking.readMayOpenNow).not.toHaveBeenCalled();
  });

  it.each([
    ['it is not theirs', () => Promise.resolve([false]), '£12.00'],
    ['it is theirs', () => Promise.resolve([true]), undefined],
    ['it could not be read', () => Promise.resolve([null]), undefined],
    ['nobody answers', () => Promise.reject(new Error('gone')), undefined],
  ])('signed in, and %s: said once that is known, and asked once', async (_, answer, says) => {
    asking.readMayOpenNow.mockImplementation(answer);
    openThere('sam');
    expect(seen().piece).toBeUndefined();
    expect((await settled()).piece).toBe(says);
    expect(asking.readMayOpenNow.mock.calls).toEqual([[['film']]]);
    // It still leads to the piece.
    expect(document.querySelector('#piece a[href="/content/film"]')).not.toBe(
      null
    );
  });

  // Signed in as somebody else in another tab, this one takes them over
  // without a load.
  it('another person is asked about for themselves, and is told nothing of the first one’s', async () => {
    asking.readMayOpenNow.mockResolvedValueOnce([false]);
    const props = openThere('sam');
    expect((await settled()).piece).toBe('£12.00');

    asking.readMayOpenNow.mockResolvedValueOnce([true]);
    props.person = 'priya';
    flushSync();
    expect(seen().piece).toBeUndefined();
    expect((await settled()).piece).toBeUndefined();
    expect(asking.readMayOpenNow).toHaveBeenCalledTimes(2);

    // The first one again: what was said of them still stands, unasked.
    props.person = 'sam';
    expect((await settled()).piece).toBe('£12.00');
    expect(asking.readMayOpenNow).toHaveBeenCalledTimes(2);
  });

  it('an answer that comes once somebody else is there is not taken for theirs', async () => {
    let answer: (may: boolean[]) => void = () => {};
    asking.readMayOpenNow.mockReturnValueOnce(
      new Promise((done) => {
        answer = done;
      })
    );
    const props = openThere('sam');
    await settled();
    asking.readMayOpenNow.mockResolvedValueOnce([null]);
    props.person = 'priya';
    await settled();
    answer([false]);
    expect((await settled()).piece).toBeUndefined();
  });
});
