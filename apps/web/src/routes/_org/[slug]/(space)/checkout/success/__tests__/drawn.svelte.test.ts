/**
 * Back from paying for a piece, as a look draws it. The states, the checks and
 * the one refresh are `$lib/checkout/piece-arrival`'s, and today's page has its
 * own tests of them; here is that the drawn page says each state truly, offers
 * what today's offers, and never asks the server more than today's does.
 *
 * Mounts the route's own page, so each check hands it new data as Kit does.
 */
import type { CheckoutSessionVerifyResult } from '@codex/purchase';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { supportMailto } from '$lib/utils/support-mailto';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const { invalidateMock, invalidateCollectionMock, refreshMock } = vi.hoisted(
  () => ({
    invalidateMock: vi.fn((_: string): Promise<void> => Promise.resolve()),
    invalidateCollectionMock: vi.fn(() => Promise.resolve()),
    refreshMock: vi.fn(() => Promise.resolve(true)),
  })
);
vi.mock('$app/navigation', () => ({ invalidate: invalidateMock }));
vi.mock('$app/state', () => ({
  page: {
    url: new URL('http://of-blood-and-bones.lvh.me:3000/checkout/success'),
    data: { org: { id: 'org-1', slug: 'space' } },
  },
}));
vi.mock('$lib/collections', () => ({
  invalidateCollection: invalidateCollectionMock,
}));

vi.mock('$lib/org-copy/org-copy.svelte', () => ({
  orgCopy: { refresh: refreshMock },
}));

import PaidPiece from '$lib/look/drawn/pages/PaidPiece.svelte';
import Page from '../+page.svelte';

const CONTENT = {
  id: 'c1',
  title: 'Earth Dragon',
  contentType: 'video',
  thumbnailUrl: 'https://cdn.test/earth/lg.webp',
};
type Verified = CheckoutSessionVerifyResult;
const read = (
  state: Verified['state'],
  over: Partial<Verified> = {}
): Verified => ({
  sessionStatus: 'complete',
  state,
  amountTotalCents: 1250,
  content: CONTENT,
  ...over,
});
const UNLOCKED = read('unlocked', {
  purchase: {
    id: 'p1',
    contentId: 'c1',
    amountPaidCents: 1200,
    purchasedAt: '2026-10-22T10:00:00.000Z',
  },
});

let component: ReturnType<typeof mount> | null = null;
const props = $state<{ data: never }>({ data: {} as never });

function given(over: {
  verification: Verified | null;
  verifyFailed?: boolean;
  unlock?: Promise<unknown> | null;
}) {
  // Kit's own: a new object, and a new `drawn`, at every load.
  props.data = {
    verifyFailed: false,
    unlock: null,
    contentSlug: 'earth-dragon',
    org: { id: 'org-1', slug: 'space', name: 'Of Blood and Bones' },
    drawn: { Page: PaidPiece, sheet: '/paid.css' },
    ...over,
  } as never;
}
function open(over: Parameters<typeof given>[0]) {
  given(over);
  component = mount(Page, { target: document.body, props });
  flushSync();
}

const clean = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const title = () => clean(document.querySelector('h1'));
const words = () => clean(document.body);
const links = () =>
  [...document.querySelectorAll('a')].map((a) => [
    clean(a),
    a.getAttribute('href'),
  ]);
const button = () => document.querySelector('button');
const shut = () =>
  document.querySelector('.ow__art')?.hasAttribute('data-ajar');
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
  invalidateCollectionMock.mockClear();
  refreshMock.mockClear();
});

async function theMinute() {
  await vi.advanceTimersByTimeAsync(60_000);
  flushSync();
}

describe('back from paying for a piece, drawn', () => {
  test('it is theirs: its picture open, what they paid, the way in, and the library told once', () => {
    open({ verification: UNLOCKED });
    expect(title()).toBe('It is yours.');
    expect(document.querySelector('h1')?.hasAttribute('data-long')).toBe(false);
    expect(document.title).toBe('It is yours. | Of Blood and Bones');
    expect(words()).toContain('Earth Dragon');
    expect(words()).toContain('You paid £12.');
    expect(shut()).toBe(false);
    expect(links()[0]?.[0]).toBe('Watch it');
    expect(links()[0]?.[1]).toContain('/content/earth-dragon');
    expect(links()[1]?.[1]).toBe('/explore');
    expect(invalidateCollectionMock).toHaveBeenCalledExactlyOnceWith('library');
    // They landed with it: what they hold was read with it.
    expect(refreshMock).not.toHaveBeenCalled();
  });

  test.each([
    ['audio', 'Listen to it'],
    ['written', 'Read it'],
  ])('%s: %s', (contentType, verb) => {
    open({
      verification: { ...UNLOCKED, content: { ...CONTENT, contentType } },
    });
    expect(links()[0]?.[0]).toBe(verb);
  });

  test('paid, being opened: it never says it is theirs, and there is nothing to press yet', () => {
    open({ verification: read('recording'), unlock: new Promise(() => {}) });
    expect(title()).toBe(m.checkout_arrival_title());
    expect(words()).toContain('You paid £12.50.');
    expect(shut()).toBe(true);
    expect(links()).toEqual([]);
    expect(button()).toBeNull();
    expect(invalidateCollectionMock).not.toHaveBeenCalled();
  });

  test('then the answer comes, and it opens', async () => {
    open({
      verification: read('recording'),
      unlock: Promise.resolve(UNLOCKED),
    });
    await vi.waitFor(() => {
      flushSync();
      expect(title()).toBe('It is yours.');
    });
    expect(shut()).toBe(false);
    expect(invalidateMock).not.toHaveBeenCalled();
    // It became theirs here: what they hold is read again, or the next page asks its price.
    await vi.dynamicImportSettled();
    expect(refreshMock).toHaveBeenCalledExactlyOnceWith(
      { id: 'org-1', slug: 'space' },
      ['standing']
    );
  });

  test('six asks in the first minute, each with new data, then none until it is pressed', async () => {
    vi.useFakeTimers();
    invalidateMock.mockImplementation(async () => {
      given({ verification: read('recording'), unlock: Promise.resolve(null) });
    });
    open({ verification: read('recording'), unlock: Promise.resolve(null) });
    await theMinute();
    await theMinute();
    await theMinute();
    expect(invalidateMock).toHaveBeenCalledTimes(6);
    expect(title()).toBe(m.checkout_late_title());
    expect(links()).toEqual([LIBRARY]);

    button()?.click();
    await vi.advanceTimersByTimeAsync(120_000);
    flushSync();
    expect(invalidateMock).toHaveBeenCalledTimes(7);
  });

  test('pressed, and it is there: the title takes the focus the button had', async () => {
    vi.useFakeTimers();
    open({ verification: read('recording'), unlock: Promise.resolve(null) });
    await theMinute();
    invalidateMock.mockImplementation(async () =>
      given({ verification: UNLOCKED })
    );
    button()?.focus();
    button()?.click();
    await vi.advanceTimersByTimeAsync(10);
    flushSync();
    expect(title()).toBe('It is yours.');
    expect(document.activeElement).toBe(document.querySelector('h1'));
  });

  test('and whoever has gone on to something else meanwhile keeps it', async () => {
    vi.useFakeTimers();
    open({ verification: read('recording'), unlock: Promise.resolve(null) });
    await theMinute();
    invalidateMock.mockImplementation(async () =>
      given({ verification: UNLOCKED })
    );
    const elsewhere = document.body.appendChild(
      document.createElement('input')
    );
    button()?.click();
    elsewhere.focus();
    await vi.advanceTimersByTimeAsync(10);
    flushSync();
    expect(title()).toBe('It is yours.');
    expect(document.activeElement).toBe(elsewhere);
  });

  test("nothing will record it: we're on it, support with the reference, and it never asks", async () => {
    vi.useFakeTimers();
    open({
      verification: read('recording'),
      unlock: Promise.resolve({
        kind: 'not_recorded',
        reference: 'cs_1 / err_1',
      }),
    });
    await theMinute();
    expect(title()).toBe(m.checkout_not_recorded_title());
    // A whole sentence, so it is set smaller than "It is yours."
    expect(document.querySelector('h1')?.hasAttribute('data-long')).toBe(true);
    expect(words()).toContain(m.checkout_not_recorded_description());
    expect(links()).toEqual([
      [
        m.checkout_contact_support(),
        supportMailto('Checkout help, reference cs_1 / err_1'),
      ],
      LIBRARY,
    ]);
    expect(invalidateMock).not.toHaveBeenCalled();
  });

  test('paid twice: they own it, the money is coming back, and no sum is said', () => {
    open({ verification: read('duplicate', { duplicatePayment: true }) });
    expect(title()).toBe(m.checkout_duplicate_title({ item: 'Earth Dragon' }));
    expect(words()).toContain(m.checkout_duplicate_description());
    expect(words()).not.toContain('£');
    expect(links()).toHaveLength(1);
    expect(links()[0]?.[1]).toContain('/content/earth-dragon');
    expect(invalidateCollectionMock).not.toHaveBeenCalled();
  });

  test.each([
    'refunded',
    'paused',
  ] as const)('%s: one plain line, and their payments', (state) => {
    open({ verification: read(state) });
    expect(title()).toBe(m.checkout_inactive_title());
    expect(document.querySelector('.ow__art')).toBeNull();
    expect(links()).toHaveLength(1);
    expect(links()[0]?.[1]).toContain('/account/payment');
  });

  test('not finished in time: no money was taken, and the way to start again', () => {
    open({
      verification: read('expired', {
        sessionStatus: 'expired',
        content: undefined,
      }),
    });
    expect(words()).toContain('no money was taken');
    expect(links()).toEqual([['Start again', '/explore']]);
  });

  test.each([
    ['the read failed for good', { verification: null, verifyFailed: true }],
    ['it was not paid', { verification: read('unpaid') }],
  ])('%s: it says so, and never asks', async (_, load) => {
    vi.useFakeTimers();
    open(load);
    await theMinute();
    expect(title()).toBe('We could not check your payment.');
    expect(links()).toEqual([LIBRARY]);
    expect(invalidateMock).not.toHaveBeenCalled();
  });

  test('no answer: it claims no payment, asks six times, and then offers the button', async () => {
    vi.useFakeTimers();
    open({ verification: null });
    expect(title()).toBe('Finding your payment.');
    expect(document.querySelector('.ow__wait')).not.toBeNull();
    expect(links()).toEqual([]);
    await theMinute();
    expect(invalidateMock).toHaveBeenCalledTimes(6);
    expect(title()).toBe('Not there yet.');
    expect(document.querySelector('.ow__wait')).toBeNull();
    expect(clean(button())).toBe(m.checkout_check_again());
    expect(links()).toEqual([LIBRARY]);
  });
});
