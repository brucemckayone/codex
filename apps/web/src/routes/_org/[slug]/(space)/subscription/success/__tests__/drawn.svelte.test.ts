/**
 * Back from paying for a membership, as a look draws it. The states, the
 * checks and the refresh are `$lib/checkout/member-arrival`'s, and today's
 * page has its own tests of them; here is that the drawn page says each truly,
 * offers what today's offers, and that only ONE of the two pages ever asks.
 *
 * Mounts the route's own page, so each check hands it new data as Kit does.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const { invalidateMock, invalidateCollectionMock, loadMock, refreshMock } =
  vi.hoisted(() => ({
    invalidateMock: vi.fn((_: string): Promise<void> => Promise.resolve()),
    invalidateCollectionMock: vi.fn(() => Promise.resolve()),
    loadMock: vi.fn(() => Promise.resolve()),
    refreshMock: vi.fn(() => Promise.resolve(true)),
  }));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/navigation', () => ({
  invalidate: invalidateMock,
  afterNavigate: vi.fn(),
  goto: vi.fn(),
  pushState: vi.fn(),
}));
vi.mock('$app/state', () => ({
  page: {
    url: new URL('http://space.test/subscription/success'),
    state: {},
    data: { org: { id: 'org-1', slug: 'space' } },
  },
}));
vi.mock('$lib/collections', () => ({
  invalidateCollection: invalidateCollectionMock,
  loadSubscriptionFromServer: loadMock,
  progressCollection: {},
  useLiveQuery: () => ({ data: [] }),
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: undefined,
  savePiece: vi.fn(),
  unsavePiece: vi.fn(),
  loadSavedFromServer: vi.fn(),
}));
vi.mock('$lib/org-copy/org-copy.svelte', () => ({
  orgCopy: { sets: () => null, refresh: refreshMock, take: vi.fn() },
}));

import { aPiece, WITH_PLAN } from '$lib/look/drawn/explore/__fixtures__/pieces';
import PaidMember from '$lib/look/drawn/pages/PaidMember.svelte';
import Page from '../+page.svelte';

const ORG = { id: 'org-1', slug: 'space', name: 'MARROW' };
const SUBSCRIPTION = {
  id: 'sub-1',
  organizationId: 'org-1',
  tierId: 'soul-path',
  tierName: 'Soul Path',
  organizationName: 'MARROW',
  organizationSlug: 'space',
  startedAt: '2026-10-22T10:00:00.000Z',
};
const STANDS = { sessionStatus: 'complete', subscription: SUBSCRIPTION };
const second = (tierId: string) => ({
  sessionStatus: 'complete',
  subscription: {
    ...SUBSCRIPTION,
    duplicateOf: { id: 'sub-0', tierId, tierName: 'Deep Path' },
  },
});
const setsWith = (
  pieces = [aPiece('one', WITH_PLAN), aPiece('two', WITH_PLAN), aPiece('free')]
) => ({
  orgId: 'org-1',
  at: 1,
  catalogue: {
    kinds: { video: { ok: true, pieces, total: pieces.length, capped: false } },
    portals: { ok: true, value: [] },
    plans: { ok: true, value: [] },
  },
  standing: {
    ok: true,
    value: { team: false, tierId: null, following: true, bought: [] },
  },
  activity: { yours: { ok: true, value: [] } },
});

let component: ReturnType<typeof mount> | null = null;
const props = $state<{ data: never }>({ data: {} as never });
function given({
  sets = setsWith(),
  ...over
}: {
  verification: unknown;
  verifyFailed?: boolean;
  sets?: unknown;
}) {
  // Kit's own: a new object, and a new `drawn`, at every load.
  props.data = {
    verifyFailed: false,
    org: ORG,
    // As this page is landed on: the frame streams them.
    sets: null,
    setsLater: Promise.resolve(sets),
    drawn: { Page: PaidMember, sheet: '/membership.css' },
    ...over,
  } as never;
}
const settle = async () => {
  for (let i = 0; i < 12; i++) {
    await Promise.resolve();
    flushSync();
  }
};
async function open(over: Parameters<typeof given>[0]) {
  given(over);
  component = mount(Page, { target: document.body, props });
  flushSync();
  await settle();
}
const clean = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const title = () => clean(document.querySelector('h1'));
const words = () => clean(document.body);
const links = () =>
  [...document.querySelectorAll('.ow__act a')].map((a) => [
    clean(a),
    a.getAttribute('href'),
  ]);
const LIBRARY = [m.checkout_success_go_to_library(), '/library'];

beforeEach(() => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => 'visible',
  });
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
  invalidateMock.mockReset().mockResolvedValue(undefined);
  for (const fn of [invalidateCollectionMock, loadMock, refreshMock])
    fn.mockClear();
});
async function theMinute() {
  await vi.advanceTimersByTimeAsync(60_000);
  await settle();
}

describe('back from paying for a membership, drawn', () => {
  test('it stands: how much is open, each as a picture that opens in its turn', async () => {
    await open({ verification: STANDS });
    expect(title()).toBe('You are a member.');
    expect(document.title).toBe('You are a member. | MARROW');
    expect(words()).toContain('Two pieces are open to you now.');
    const turns = [
      ...document.querySelectorAll<HTMLElement>('.mb--joined li'),
    ].map((li) => li.style.getPropertyValue('--i'));
    expect(turns).toEqual(['0', '1']);
    expect(links()).toEqual([LIBRARY, ['Your membership', '/membership']]);
    expect(loadMock).toHaveBeenCalledExactlyOnceWith('org-1', 'space');
    expect(invalidateCollectionMock).toHaveBeenCalledExactlyOnceWith('library');
    expect(invalidateMock).not.toHaveBeenCalled();
    // They landed with it: what they hold was read with it.
    expect(refreshMock).not.toHaveBeenCalled();
  });

  test('one piece is one', async () => {
    await open({
      verification: STANDS,
      sets: setsWith([aPiece('one', WITH_PLAN)]),
    });
    expect(words()).toContain('One piece is open to you now.');
  });

  test('what it opens was not read: the plan by name, and never a number', async () => {
    const sets = {
      ...setsWith(),
      catalogue: { kinds: { video: { ok: false } }, portals: { ok: false } },
    };
    await open({ verification: STANDS, sets });
    expect(words()).toContain('Soul Path is open to you now.');
  });

  test('it lands while they wait: what they hold is read again, once', async () => {
    vi.useFakeTimers();
    invalidateMock.mockImplementation(async () =>
      given({ verification: STANDS })
    );
    await open({ verification: { sessionStatus: 'complete' } });
    expect(title()).toBe('Finding your payment.');
    expect(document.querySelector('.mb--joined')).toBeNull();
    await theMinute();
    expect(title()).toBe('You are a member.');
    await vi.dynamicImportSettled();
    expect(refreshMock).toHaveBeenCalledExactlyOnceWith(
      { id: 'org-1', slug: 'space' },
      ['standing']
    );
    expect(invalidateMock).toHaveBeenCalledTimes(1);
  });

  test.each([
    [
      'Stripe says paid',
      { sessionStatus: 'complete' },
      () => m.checkout_late_title(),
    ],
    ['no answer', null, () => 'Not there yet.'],
  ])('%s, and it does not land: six asks and not twelve, then the button', async (_, verification, say) => {
    vi.useFakeTimers();
    invalidateMock.mockImplementation(async () => given({ verification }));
    await open({ verification });
    await theMinute();
    await theMinute();
    expect(invalidateMock).toHaveBeenCalledTimes(6);
    expect(title()).toBe(say());
    expect(links()).toEqual([LIBRARY]);
    document.querySelector('button')?.click();
    await theMinute();
    expect(invalidateMock).toHaveBeenCalledTimes(7);
    expect(refreshMock).not.toHaveBeenCalled();
  });

  test('a second one: the plan they keep, that it is coming back, and Change plan if it was for another', async () => {
    await open({ verification: second('deep') });
    expect(title()).toBe(
      m.subscription_duplicate_title({ org: 'MARROW', tier: 'Deep Path' })
    );
    expect(words()).toContain(m.subscription_duplicate_description());
    expect(words()).toContain(
      m.subscription_duplicate_change_plan_hint({ tier: 'Soul Path' })
    );
    expect(links()).toEqual([
      [m.checkout_duplicate_go_to({ name: 'MARROW' }), '/'],
      [m.subscription_duplicate_change_plan(), '/pricing'],
    ]);
    expect(loadMock).not.toHaveBeenCalled();
  });

  test('a second one for the same plan has no Change plan', async () => {
    await open({ verification: second('soul-path') });
    expect(links()).toHaveLength(1);
  });

  test('not finished in time: no money was taken, and the plans', async () => {
    await open({ verification: { sessionStatus: 'expired' } });
    expect(words()).toContain('no money was taken');
    expect(links()).toEqual([['Start again', '/pricing']]);
  });

  test('the read failed for good: it says so, and never asks', async () => {
    vi.useFakeTimers();
    await open({ verification: null, verifyFailed: true });
    await theMinute();
    expect(title()).toBe('We could not check your payment.');
    expect(links()).toEqual([LIBRARY]);
    expect(invalidateMock).not.toHaveBeenCalled();
  });
});
