/**
 * Back from paying for a portal, as a look draws it. The states and the checks
 * are `$lib/checkout/portal-arrival`'s, and today's page has its own tests of
 * them; here is that the drawn page says each truly, offers what today's
 * offers, and that only ONE of the two pages ever asks.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { supportMailto } from '$lib/utils/support-mailto';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const { invalidateMock, refreshMock } = vi.hoisted(() => ({
  invalidateMock: vi.fn((_: string): Promise<void> => Promise.resolve()),
  refreshMock: vi.fn(() => Promise.resolve(true)),
}));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/navigation', () => ({ invalidate: invalidateMock }));
vi.mock('$app/state', () => ({
  page: {
    url: new URL(
      'http://of-blood-and-bones.lvh.me:3000/journeys/bone-deep/checkout/success'
    ),
    params: { journeySlug: 'bone-deep' },
  },
}));
vi.mock('$lib/org-copy/org-copy.svelte', () => ({
  orgCopy: { sets: () => null, refresh: refreshMock, take: vi.fn() },
}));

import PaidPortal from '$lib/look/drawn/pages/PaidPortal.svelte';
import Page from '../+page.svelte';

const PORTAL = {
  pageId: 'p1',
  slug: 'bone-deep',
  coverImageUrl: 'https://cdn.test/bone/lg.webp',
  coverEngraving: {
    paper: 'https://cdn.test/bone-paper.webp',
    dark: 'https://cdn.test/bone-dark.webp',
  },
};
const BASE = {
  courseTitle: 'Bone Deep',
  dashboardPath: '/journeys/bone-deep/dashboard',
  checkoutPath: '/journeys/bone-deep/checkout',
  libraryPath: '/library',
  arrivedFromStripe: true,
  duplicate: null,
  inactive: false,
  notRecorded: null,
  org: { id: 'org-1', slug: 'space', name: 'MARROW' },
  sets: {
    orgId: 'org-1',
    at: 1,
    catalogue: { portals: { ok: true, value: [PORTAL] } },
  },
  setsLater: null,
};

let component: ReturnType<typeof mount> | null = null;
const props = $state<{ data: never }>({ data: {} as never });
function given(over: Record<string, unknown> = {}) {
  // Kit's own: a new object, and a new `drawn`, at every load.
  props.data = {
    ...BASE,
    drawn: { Page: PaidPortal, sheet: '/paid.css' },
    ...over,
  } as never;
}
function open(over: Record<string, unknown> = {}) {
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
const LIBRARY = [m.checkout_success_go_to_library(), '/library'];

beforeEach(() => {
  vi.useFakeTimers();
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
  refreshMock.mockClear();
});
async function theMinute() {
  await vi.advanceTimersByTimeAsync(60_000);
  flushSync();
}

describe('back from paying for a portal, drawn', () => {
  test('waiting: its name, its engraving ajar, and nothing said of a payment that nobody saw', () => {
    open();
    expect(title()).toBe('Finding your payment.');
    expect(document.title).toBe('Finding your payment. | MARROW');
    expect(words()).toContain('the way in opens by itself');
    expect(words()).toContain('Bone Deep');
    expect(document.querySelector('.ow__art')?.hasAttribute('data-ajar')).toBe(
      true
    );
    expect(
      document.querySelector('.ow__art img')?.getAttribute('src')
    ).toContain('bone-paper');
    expect(links()).toEqual([]);
  });

  test('no sets held: no picture, and none is asked for', () => {
    open({ sets: null });
    expect(document.querySelector('.ow__art')).toBeNull();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  test('it does not come: six asks and not twelve, and it NEVER says the payment went through', async () => {
    invalidateMock.mockImplementation(async () => given());
    open();
    await theMinute();
    await theMinute();
    expect(invalidateMock).toHaveBeenCalledTimes(6);
    expect(title()).toBe('Not there yet.');
    expect(words()).not.toContain(m.checkout_late_title());
    expect(links()).toEqual([LIBRARY]);
    document.querySelector('button')?.click();
    await theMinute();
    expect(invalidateMock).toHaveBeenCalledTimes(7);
  });

  test("nothing will record it: we're on it, support with the reference, and it never asks", async () => {
    open({ notRecorded: { kind: 'not_recorded', reference: 'cs_1 / err_1' } });
    await theMinute();
    expect(title()).toBe(m.checkout_not_recorded_title());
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

  test.each([
    [
      'purchase',
      () => m.checkout_duplicate_title({ item: 'Bone Deep' }),
      () => m.checkout_duplicate_description(),
    ],
    [
      'subscription',
      () => m.subscription_duplicate_course_title({ course: 'Bone Deep' }),
      () => m.subscription_duplicate_description(),
    ],
  ])('paid twice (%s): it says so, leads in, and never asks', async (kind, say, body) => {
    open({ duplicate: { kind } });
    await theMinute();
    expect(title()).toBe(say());
    expect(words()).toContain(body());
    expect(links()).toEqual([
      [m.checkout_duplicate_go_to({ name: 'Bone Deep' }), BASE.dashboardPath],
    ]);
    expect(document.querySelector('.ow__art')?.hasAttribute('data-ajar')).toBe(
      false
    );
    expect(invalidateMock).not.toHaveBeenCalled();
  });

  test('paid twice, for another plan: the one they keep, and Change plan', () => {
    open({
      duplicate: {
        kind: 'tier',
        organizationName: 'MARROW',
        keptTierName: 'Deep Path',
        otherTierName: 'Soul Path',
      },
    });
    expect(title()).toBe(
      m.subscription_duplicate_title({ org: 'MARROW', tier: 'Deep Path' })
    );
    expect(words()).toContain(
      m.subscription_duplicate_change_plan_hint({ tier: 'Soul Path' })
    );
    expect(links().map(([, href]) => href)).toEqual(['/', '/pricing']);
  });

  test('no longer active: one plain line, and their payments', async () => {
    open({ inactive: true });
    await theMinute();
    expect(title()).toBe(m.checkout_inactive_title());
    expect(document.querySelector('.ow__art')).toBeNull();
    expect(links()).toHaveLength(1);
    expect(links()[0]?.[1]).toContain('/account/payment');
    expect(invalidateMock).not.toHaveBeenCalled();
  });

  test('opened with no payment behind it: the ways in, and it never asks', async () => {
    open({ arrivedFromStripe: false });
    await theMinute();
    expect(title()).toBe('There is no payment to look for.');
    expect(links()).toEqual([['See the ways in', BASE.checkoutPath]]);
    expect(invalidateMock).not.toHaveBeenCalled();
  });
});
